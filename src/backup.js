// WebDAV 备份：把 KV 里的站点数据打包成 JSON，上传到用户自己的 WebDAV 目录
// 只用标准 fetch（MKCOL / PUT / PROPFIND / DELETE），Workers 和 Docker 两种运行时通用。

import { DEFAULT_SITE, normalizeSite } from './defaults.js';

const CFG_KEY = 'backup';
const SITE_KEY = 'site';
const STATS_KEY = 'stats';
const NAME_RE = /^cf-nav-\d{8}-\d{6}\.json$/;
const DAV_TIMEOUT_MS = 15_000;
const MAX_STATS_CHARS = 200_000;

export const DEFAULT_BACKUP = {
  url: '', // WebDAV 根地址，如 https://dav.jianguoyun.com/dav
  dir: '', // 相对 url 的子目录，如 nav-backup（可留空，写到根）
  username: '',
  password: '',
  keep: 7, // 远端保留份数
  autoDays: 0, // 0 = 关闭自动备份；1 = 每天；7 = 每周
  lastRun: 0,
  lastResult: '',
  lastFile: '',
};

function clampInt(v, fallback, min, max) {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export function normalizeBackup(input) {
  const b = input && typeof input === 'object' ? input : {};
  const url = String(b.url || '').trim().slice(0, 500);
  return {
    url: /^https?:\/\/[^\s"'<>]+$/i.test(url) ? url : '',
    dir: String(b.dir || '')
      .trim()
      .replace(/^\/+|\/+$/g, '')
      .slice(0, 200),
    username: String(b.username || '').trim().slice(0, 200),
    password: String(b.password || '').slice(0, 400),
    keep: clampInt(b.keep, DEFAULT_BACKUP.keep, 1, 50),
    autoDays: clampInt(b.autoDays, 0, 0, 30),
    lastRun: Number(b.lastRun) || 0,
    lastResult: String(b.lastResult || '').slice(0, 200),
    lastFile: String(b.lastFile || '').slice(0, 200),
  };
}

/* ───────────────────────── 安全校验与超时封装 ───────────────────────── */

const BLOCKED_META_HOSTS = new Set([
  '169.254.169.254',
  '169.254.170.2',
  'metadata.google.internal',
  'metadata.goog',
]);

function isPrivateOrLoopback(host) {
  if (host === 'localhost' || host === '::1' || host === '[::1]') return true;
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
  return false;
}

function assertSafeWebDavUrl(rawUrl, env) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('WebDAV 地址格式无效');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('WebDAV 仅支持 http/https 协议');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    BLOCKED_META_HOSTS.has(host) ||
    /^169\.254\./.test(host) ||
    host === '[fd00:ec2::254]' ||
    host.startsWith('[fe80:')
  ) {
    throw new Error('出于安全限制，禁止访问云元数据或链路本地地址');
  }
  // 家庭局域网 NAS/Alist 默认可用；如在公网多租户环境部署，可设 ALLOW_PRIVATE_WEBDAV=false 禁用内网地址
  if (env && String(env.ALLOW_PRIVATE_WEBDAV).toLowerCase() === 'false' && isPrivateOrLoopback(host)) {
    throw new Error('当前配置禁止访问内网或回环 WebDAV 地址');
  }
}

async function davFetch(url, options = {}, timeoutMs = DAV_TIMEOUT_MS, env = null) {
  assertSafeWebDavUrl(url, env);
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) });
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

/* ───────────────────────── 配置读写 ───────────────────────── */

export async function loadBackup(env) {
  if (!env.NAV) return { ...DEFAULT_BACKUP };
  try {
    const raw = await env.NAV.get(CFG_KEY);
    if (!raw) return { ...DEFAULT_BACKUP };
    return normalizeBackup(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_BACKUP };
  }
}

/** patch.password 不传（undefined）= 保留原密码；传空串 = 清空 */
export async function saveBackup(env, patch = {}) {
  const cur = await loadBackup(env);
  const merged = { ...cur, ...patch };
  if (patch.password === undefined) merged.password = cur.password;
  else if (!String(patch.password)) merged.password = '';
  const cfg = normalizeBackup(merged);
  if (env.NAV) await env.NAV.put(CFG_KEY, JSON.stringify(cfg));
  return cfg;
}

/** 返回给浏览器的版本：永远不带密码原文 */
export function publicBackup(cfg) {
  return {
    url: cfg.url,
    dir: cfg.dir,
    username: cfg.username,
    hasPassword: !!cfg.password,
    keep: cfg.keep,
    autoDays: cfg.autoDays,
    lastRun: cfg.lastRun,
    lastResult: cfg.lastResult,
    lastFile: cfg.lastFile,
    configured: !!cfg.url,
  };
}

/* ───────────────────────── WebDAV 基础操作 ───────────────────────── */

function b64utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function headers(cfg, extra = {}) {
  const h = { ...extra };
  if (cfg.username || cfg.password) h.authorization = 'Basic ' + b64utf8(`${cfg.username}:${cfg.password}`);
  return h;
}

function baseUrl(cfg) {
  return cfg.url.replace(/\/+$/, '');
}

/** 拼接远端文件地址；dir 的每一段单独转义，文件名也转义 */
function fileUrl(cfg, name) {
  const segs = (cfg.dir || '').split('/').filter(Boolean).map(encodeURIComponent);
  return baseUrl(cfg) + '/' + [...segs, encodeURIComponent(name)].join('/');
}

async function ensureDir(cfg, env) {
  if (!cfg.dir) return;
  let path = baseUrl(cfg);
  for (const seg of cfg.dir.split('/').filter(Boolean)) {
    path += '/' + encodeURIComponent(seg);
    const res = await davFetch(path, { method: 'MKCOL', headers: headers(cfg) }, DAV_TIMEOUT_MS, env);
    // 405 = 已存在；403/409 = 多半也是已存在，真正的错误留给后面的 PUT 报
    if (res.status >= 400 && ![403, 405, 409].includes(res.status)) {
      throw new Error(`创建远端目录失败（HTTP ${res.status}）`);
    }
  }
}

function stamp(d = new Date()) {
  const s = d.toISOString().replace(/[-:]/g, '').replace('T', '-');
  return s.slice(0, 15); // 20261213-095622
}

function pickHref(block) {
  const m = block.match(/<[a-z0-9]*:?href[^>]*>([\s\S]*?)<\/[a-z0-9]*:?href>/i);
  return m ? decodeXml(m[1]).trim() : '';
}

function decodeXml(s) {
  return String(s)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&');
}

function pickNum(block, tag) {
  const m = block.match(new RegExp(`<[a-z0-9]*:?${tag}[^>]*>([^<]*)<`, 'i'));
  return m ? Number(m[1]) || 0 : 0;
}

function safeDecodeURIComponent(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** 列出远端目录里的备份文件，按时间倒序 */
export async function listRemote(cfg, env = null) {
  if (!cfg.url) throw new Error('还没配置 WebDAV 地址');
  const dirPath = cfg.dir ? '/' + cfg.dir.split('/').filter(Boolean).map(encodeURIComponent).join('/') : '';
  const res = await davFetch(
    baseUrl(cfg) + dirPath + '/',
    {
      method: 'PROPFIND',
      headers: headers(cfg, { depth: '1', 'content-type': 'application/xml; charset=utf-8' }),
      body: '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:getcontentlength/><d:getlastmodified/></d:prop></d:propfind>',
    },
    DAV_TIMEOUT_MS,
    env
  );
  if (res.status === 401) throw new Error('WebDAV 认证失败（401），请检查用户名和密码');
  if (res.status === 404) return [];
  if (!res.ok && res.status !== 207) throw new Error(`列取远端目录失败（HTTP ${res.status}）`);

  const xml = await res.text();
  const files = [];
  for (const block of xml.split(/<[a-z0-9]*:?response[\s>]/i).slice(1)) {
    const href = pickHref(block);
    if (!href) continue;
    const rawName = href.split('/').filter(Boolean).pop() || '';
    const name = safeDecodeURIComponent(rawName);
    if (!NAME_RE.test(name)) continue;
    files.push({ name, size: pickNum(block, 'getcontentlength'), modified: pickNum(block, 'getlastmodified') });
  }
  return files.sort((a, b) => (a.name < b.name ? 1 : -1));
}

/* ───────────────────────── 备份 / 恢复 ───────────────────────── */

// 背景图是 base64，单张几百 KB 就能把备份撑到几十万字节；
// 备份只留「网址 + 设置」，这三项不进备份文件（恢复时也不会覆盖本地背景）。
const BG_KEYS = ['bgImage', 'bgBlur', 'bgDim'];

function slimSite(site) {
  const out = { ...site };
  for (const k of BG_KEYS) delete out[k];
  return out;
}

export function backupFileName(d = new Date()) {
  return `cf-nav-${stamp(d)}.json`;
}

/** 组装一份备份内容（不含背景）。WebDAV 上传与本地下载共用这个格式。 */
export async function buildBackup(env) {
  if (!env.NAV) throw new Error('没有绑定 KV，没东西可备份');
  const rawSite = await env.NAV.get(SITE_KEY);
  const rawStats = await env.NAV.get(STATS_KEY);
  return {
    app: 'cf-nav',
    version: 2, // 2 = 不含背景图，文件只有几 KB
    exportedAt: new Date().toISOString(),
    site: slimSite(rawSite ? normalizeSite(JSON.parse(rawSite)) : DEFAULT_SITE),
    stats: rawStats ? JSON.parse(rawStats) : null,
  };
}

export async function backupNow(env) {
  const cfg = await loadBackup(env);
  if (!cfg.url) throw new Error('还没配置 WebDAV 地址');

  const payload = await buildBackup(env);
  const name = backupFileName();
  const body = JSON.stringify(payload, null, 2);
  const byteSize = new TextEncoder().encode(body).byteLength;

  await ensureDir(cfg, env);
  const res = await davFetch(
    fileUrl(cfg, name),
    {
      method: 'PUT',
      headers: headers(cfg, { 'content-type': 'application/json; charset=utf-8' }),
      body,
    },
    DAV_TIMEOUT_MS,
    env
  );
  if (res.status === 401) throw new Error('WebDAV 认证失败（401），请检查用户名和密码');
  if (res.status === 403) throw new Error('WebDAV 拒绝写入（403），检查账号是否有该目录的写权限');
  if (!res.ok) throw new Error(`上传失败（HTTP ${res.status}）`);

  // 清理超出保留份数的旧备份（只删自己命名的文件）
  let pruned = 0;
  try {
    const files = await listRemote(cfg, env);
    for (const f of files.slice(cfg.keep)) {
      const r = await davFetch(fileUrl(cfg, f.name), { method: 'DELETE', headers: headers(cfg) }, DAV_TIMEOUT_MS, env);
      if (r.ok || r.status === 404) pruned++;
    }
  } catch {
    /* 清理失败不影响备份本身 */
  }

  await saveBackup(env, {
    lastRun: Date.now(),
    lastResult: 'ok',
    lastFile: name,
    password: undefined,
  });

  return { file: name, size: byteSize, pruned };
}

/** 用一份备份内容覆盖 KV。WebDAV 恢复与本地文件恢复共用。 */
export async function applyBackup(env, data) {
  if (!env.NAV) throw new Error('没有绑定 KV，无法恢复');
  const src = data && typeof data === 'object' && data.site ? data.site : null;
  if (!src || !Array.isArray(src.apps)) throw new Error('备份文件里没有 apps 数组');

  const site = normalizeSite(src);

  // 新版备份不含背景：沿用本地当前的背景，别把用户设好的图抹掉；
  // 旧备份（version 1）带着背景，就按备份里的来。
  if (!('bgImage' in src)) {
    const curRaw = await env.NAV.get(SITE_KEY);
    if (curRaw) {
      try {
        const cur = normalizeSite(JSON.parse(curRaw));
        site.bgImage = cur.bgImage;
        site.bgBlur = cur.bgBlur;
        site.bgDim = cur.bgDim;
      } catch {
        /* 本地数据坏了就按无背景恢复 */
      }
    }
  }

  await env.NAV.put(SITE_KEY, JSON.stringify(site));
  if (data.stats && typeof data.stats === 'object') {
    const statsJson = JSON.stringify(data.stats);
    // 避免直接 .slice() 截断导致写入非法 JSON 损坏 stats
    if (statsJson.length <= MAX_STATS_CHARS) {
      await env.NAV.put(STATS_KEY, statsJson);
    }
  }
  return site;
}

export async function restoreLatest(env) {
  const cfg = await loadBackup(env);
  if (!cfg.url) throw new Error('还没配置 WebDAV 地址');
  if (!env.NAV) throw new Error('没有绑定 KV，无法恢复');

  const files = await listRemote(cfg, env);
  if (!files.length) throw new Error('远端没有找到备份文件');

  const target = files[0].name;
  const res = await davFetch(fileUrl(cfg, target), { headers: headers(cfg) }, DAV_TIMEOUT_MS, env);
  if (res.status === 401) throw new Error('WebDAV 认证失败（401），请检查用户名和密码');
  if (!res.ok) throw new Error(`下载 ${target} 失败（HTTP ${res.status}）`);

  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error('备份文件不是合法 JSON');
  }
  const site = await applyBackup(env, data);

  await saveBackup(env, { lastRun: Date.now(), lastResult: `restored:${target}`, password: undefined });
  return { file: target, site };
}

/** 定时任务调用：到了设定的间隔才真正备份 */
export async function autoBackupIfDue(env) {
  const cfg = await loadBackup(env);
  if (!cfg.url || !cfg.autoDays) return { skipped: 'disabled' };
  const due = Date.now() - (cfg.lastRun || 0) >= cfg.autoDays * 86_400_000;
  if (!due) return { skipped: 'not-due' };
  try {
    const out = await backupNow(env);
    return { ok: true, ...out };
  } catch (err) {
    await saveBackup(env, {
      lastRun: Date.now(),
      lastResult: '失败：' + (err && err.message ? err.message : '未知错误'),
      password: undefined,
    }).catch(() => {});
    return { ok: false, error: err && err.message };
  }
}