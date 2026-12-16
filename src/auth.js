// 访问验证（隐私保护）：默认关闭；开启后访问首页需先输入用户名 + 密码。
// 配置存在 KV 的 auth 键（密码只存加盐 PBKDF2 哈希，不回传浏览器、不进备份）；
// 没写过 KV 时可回退到环境变量 ACCESS_USERNAME / ACCESS_PASSWORD。
// 注意：Cloudflare Workers WebCrypto 的 PBKDF2 迭代次数上限正好是 100000。

const enc = new TextEncoder();

export const AUTH_KEY = 'auth';
const ITERATIONS = 100000;
const SALT_BYTES = 16;
const HASH_BITS = 256;

function b64url(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function unb64url(s) {
  const str = String(s);
  const pad = str.length % 4 ? '='.repeat(4 - (str.length % 4)) : '';
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function safeEqual(a, b) {
  const x = String(a);
  const y = String(b);
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) diff |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0);
  return diff === 0;
}

async function derive(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    key,
    HASH_BITS
  );
  return new Uint8Array(bits);
}

async function readKvAuth(env) {
  if (!env.NAV) return null;
  try {
    const raw = await env.NAV.get(AUTH_KEY);
    if (!raw) return null;
    const rec = JSON.parse(raw);
    return rec && typeof rec === 'object' ? rec : null;
  } catch {
    return null;
  }
}

/**
 * 读取当前生效的访问验证配置：
 *  - KV 里存了 { disabled: true } → 关闭（优先级最高，可在后台一键关掉环境变量）
 *  - KV 里存了用户名 + salt + hash → 开启（来源 kv）
 *  - KV 没写过 → 环境变量 ACCESS_USERNAME + ACCESS_PASSWORD 同时非空则开启（来源 env）
 */
export async function loadAuth(env) {
  const rec = await readKvAuth(env);
  if (rec) {
    if (rec.disabled) return { enabled: false, source: 'none', username: '' };
    if (rec.username && rec.salt && rec.hash) {
      return {
        enabled: true,
        source: 'kv',
        username: String(rec.username),
        salt: String(rec.salt),
        hash: String(rec.hash),
        iter: Number(rec.iter) || ITERATIONS,
      };
    }
  }
  const username = String(env.ACCESS_USERNAME || '').trim();
  const password = String(env.ACCESS_PASSWORD || '');
  if (username && password) return { enabled: true, source: 'env', username, password };
  return { enabled: false, source: 'none', username: '' };
}

/** 给后台页面用的公开状态：不含 salt / hash / 密码 */
export async function publicAuth(env) {
  const a = await loadAuth(env);
  return {
    enabled: a.enabled,
    source: a.source,
    username: a.enabled ? a.username : '',
    hasPassword: a.enabled,
  };
}

/** 校验登录：用户名和密码都正确才返回 true（都先算完再比较，减少时序差异） */
export async function verifyAccess(auth, username, password) {
  if (!auth || !auth.enabled) return false;
  const u = String(username || '').trim();
  const p = String(password || '');
  const uOk = safeEqual(u, auth.username);

  if (auth.source === 'env') {
    const pOk = safeEqual(p, auth.password);
    return uOk && pOk;
  }

  let salt;
  try {
    salt = unb64url(auth.salt);
  } catch {
    return false;
  }
  const hash = await derive(p, salt, auth.iter);
  const pOk = safeEqual(b64url(hash), auth.hash);
  return uOk && pOk;
}

/**
 * 保存访问验证配置到 KV（开启）。
 * 密码留空时只在「KV 里已有有效配置」的情况下沿用旧哈希（适合只改用户名）；
 * 用户名不能有空白，密码 6~128 位。
 */
export async function saveAuth(env, { username, password } = {}) {
  if (!env.NAV) throw new Error('未绑定 KV：请配置 [[kv_namespaces]] 并创建 NAV');
  const name = String(username || '').trim();
  if (!name) throw new Error('请填写用户名');
  if (name.length > 40) throw new Error('用户名最长 40 个字符');
  if (/\s/.test(name)) throw new Error('用户名不能包含空格');

  const pw = password === undefined || password === null ? '' : String(password);
  if (pw && pw.length < 6) throw new Error('密码至少 6 位');
  if (pw.length > 128) throw new Error('密码最长 128 位');

  const old = await readKvAuth(env);
  const keep = old && !old.disabled && old.username && old.salt && old.hash ? old : null;
  if (!pw && !keep) throw new Error('请填写密码（至少 6 位）');

  let salt;
  let hash;
  let iter;
  if (pw) {
    iter = ITERATIONS;
    const saltBytes = new Uint8Array(SALT_BYTES);
    crypto.getRandomValues(saltBytes);
    salt = b64url(saltBytes);
    hash = b64url(await derive(pw, saltBytes, iter));
  } else {
    salt = String(keep.salt);
    hash = String(keep.hash);
    iter = Number(keep.iter) || ITERATIONS;
  }

  const rec = { username: name, salt, hash, iter, algo: 'pbkdf2-sha256', updated: Date.now() };
  await env.NAV.put(AUTH_KEY, JSON.stringify(rec));
}

/** 关闭访问验证（后台开关优先于环境变量） */
export async function disableAuth(env) {
  if (!env.NAV) throw new Error('未绑定 KV：请配置 [[kv_namespaces]] 并创建 NAV');
  await env.NAV.put(AUTH_KEY, JSON.stringify({ disabled: true, updated: Date.now() }));
}

/** Cookie 签名密钥里混入账号/密码指纹：改用户名或密码后旧会话立即失效 */
export async function authFingerprint(auth) {
  if (auth.source === 'env') {
    const d = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(auth.password)));
    return `env|${auth.username}|${b64url(d)}`;
  }
  return `kv|${auth.username}|${auth.hash}`;
}
