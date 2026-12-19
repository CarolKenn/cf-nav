// 端到端测试：访问验证（用户名 + 密码隐私保护）
// 直接调用 Worker 入口，内存 Map 模拟 KV；覆盖 开启 / 登录 / 改密 / 改用户名 / 退出 / 关闭 / 环境变量 回退 / 备份不覆盖
import worker from '../src/index.js';

const store = new Map();
const ctx = { waitUntil() {}, passThroughOnException() {} };
const baseEnv = {
  ADMIN_PASSWORD: 'admin-secret-123',
  SESSION_SECRET: 'sess-secret-xyz',
  ACCESS_USERNAME: '',
  ACCESS_PASSWORD: '',
  NAV: {
    async get(k) {
      return store.has(k) ? store.get(k) : null;
    },
    async put(k, v) {
      store.set(k, String(v));
    },
    async delete(k) {
      store.delete(k);
    },
  },
};

let cookies = {};
let setCookies = [];

async function call(path, opt = {}) {
  const { method = 'GET', body, headers = {}, env = baseEnv, protocol = 'http:' } = opt;
  const h = { ...headers };
  const ck = Object.entries(cookies)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
  if (ck) h.cookie = ck;
  let payload;
  if (body !== undefined) {
    h['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const req = new Request(`${protocol}//nav.test${path}`, { method, headers: h, body: payload });
  const res = await worker.fetch(req, env, ctx);
  setCookies = typeof res.headers.getSetCookie === 'function'
    ? res.headers.getSetCookie()
    : [res.headers.get('set-cookie')].filter(Boolean);
  for (const sc of setCookies) {
    const pair = sc.split(';')[0];
    const i = pair.indexOf('=');
    const name = pair.slice(0, i).trim();
    const val = pair.slice(i + 1).trim();
    if (!val || /Max-Age=0/i.test(sc)) delete cookies[name];
    else cookies[name] = val;
  }
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {}
  return { status: res.status, data, text, headers: res.headers };
}

let failed = 0;
function check(name, cond, extra = '') {
  if (!cond) failed += 1;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  ← ' + extra}`);
}

/* ── 1. 默认关闭：和以前一样公开 ── */
let r = await call('/');
check('默认未开启访问验证：首页直接可看', r.status === 200 && r.text.includes('window.__SITE__') && !r.text.includes('id="gateForm"'));
r = await call('/api/site');
check('默认 /api/site 公开', r.status === 200 && r.data.ok && Array.isArray(r.data.site.apps));
r = await call('/admin');
check('未登录后台显示管理登录页', r.status === 200 && r.text.includes('管理登录'));

/* ── 2. 后台登录与配置校验 ── */
r = await call('/api/login', { method: 'POST', body: { password: 'wrong' } });
check('后台错误密码 401', r.status === 401 && r.data.ok === false);
r = await call('/api/login', { method: 'POST', body: { password: 'admin-secret-123' } });
check('后台登录成功', r.status === 200 && !!cookies.nav_session && /HttpOnly/.test(setCookies[0] || ''));
r = await call('/api/admin/auth');
check('后台读取访问验证状态：未开启', r.status === 200 && r.data.auth.enabled === false && r.data.auth.source === 'none');
r = await call('/admin');
check('后台页面含访问验证卡片', r.status === 200 && r.text.includes('访问验证') && r.text.includes('id="a-save"') && r.text.includes('id="a-off"'));

// 未登录不能改
const adminSession = cookies.nav_session;
cookies = {};
r = await call('/api/admin/auth', { method: 'PUT', body: { username: 'alice', password: 'vpass123' } });
check('未登录不能改访问验证配置', r.status === 401);
cookies.nav_session = adminSession;

r = await call('/api/admin/auth', { method: 'PUT', body: { username: '', password: 'vpass123' } });
check('用户名为空被拒绝', r.status === 400 && /用户名/.test(r.data.error || ''));
r = await call('/api/admin/auth', { method: 'PUT', body: { username: 'alice', password: '123' } });
check('密码太短（<6 位）被拒绝', r.status === 400 && /6 位/.test(r.data.error || ''));
r = await call('/api/admin/auth', { method: 'PUT', body: { username: 'a b', password: 'vpass123' } });
check('用户名含空格被拒绝', r.status === 400 && /空格/.test(r.data.error || ''));
r = await call('/api/admin/auth', { method: 'PUT', body: { username: 'alice' } });
check('没有已存密码且密码留空被拒绝', r.status === 400 && /密码/.test(r.data.error || ''));

r = await call('/api/admin/auth', { method: 'PUT', body: { username: 'alice', password: 'vpass123' } });
check(
  '保存访问验证成功',
  r.status === 200 && r.data.auth.enabled === true && r.data.auth.username === 'alice' && r.data.auth.source === 'kv' && r.data.auth.hasPassword === true
);
const stored = JSON.parse(store.get('auth') || '{}');
check('KV 存的是加盐 PBKDF2 哈希，不是明文', !JSON.stringify(stored).includes('vpass123') && !!stored.hash && !!stored.salt && stored.iter === 100000 && stored.algo === 'pbkdf2-sha256');
check('接口响应不泄露哈希、salt 或密码', !JSON.stringify(r.data).includes(stored.hash) && !JSON.stringify(r.data).includes(stored.salt) && !JSON.stringify(r.data).includes('vpass123'));

/* ── 3. 后台已登录视为已通过验证 ── */
r = await call('/');
check('开启后已登录后台仍可看首页', r.status === 200 && r.text.includes('window.__SITE__') && r.text.includes('id="logoutBtn"'));
check('后台登录时首页仍保留编辑入口', r.text.includes('后台设置') && r.text.includes('编辑模式'));

/* ── 4. 匿名访客只看到访问验证页 ── */
cookies = {};
r = await call('/');
check('未登录访客看到访问验证页', r.status === 200 && r.text.includes('id="gateForm"') && r.text.includes('访问验证'));
check('验证页不泄露站点内容', !r.text.includes('window.__SITE__') && !r.text.includes('Sun-Panel') && !r.text.includes('api/admin/apps') && !r.text.includes('后台设置'));
r = await call('/api/site');
check('开启后 /api/site 需要登录（401）', r.status === 401 && r.data.ok === false);
r = await call('/api/admin/apps', { method: 'POST', body: { name: 'x', url: 'x' } });
check('开启后未登录写接口仍 401', r.status === 401);
r = await call('/api/hit', { method: 'POST', body: { id: null } });
check('/api/hit 计数仍可用', r.status === 200 && r.data.ok === true);

/* ── 5. 登录校验 ── */
r = await call('/api/access/login', { method: 'POST', body: { username: 'alice', password: 'wrongpass' } });
check('访客密码错误 401', r.status === 401 && r.data.error === '用户名或密码不正确');
r = await call('/api/access/login', { method: 'POST', body: { username: 'bob', password: 'vpass123' } });
check('访客用户名错误 401', r.status === 401 && r.data.error === '用户名或密码不正确');
r = await call('/api/access/login', { method: 'POST', body: { username: 'alice', password: '' } });
check('空密码 401', r.status === 401);
check('登录失败不下发 Cookie', !cookies.nav_view);

r = await call('/api/access/login', { method: 'POST', body: { username: ' alice ', password: 'vpass123' }, protocol: 'https:' });
check('访客登录成功（用户名两侧空格可容忍）', r.status === 200 && r.data.ok === true && !!cookies.nav_view);
check(
  '访客 Cookie 属性正确（HttpOnly / SameSite=Lax / 7天 / HTTPS 下 Secure）',
  /HttpOnly/.test(setCookies[0] || '') && /SameSite=Lax/.test(setCookies[0] || '') && /Max-Age=604800/.test(setCookies[0] || '') && /; Secure/.test(setCookies[0] || '')
);

/* ── 6. 通过验证后：只读查看，编辑仍需后台密码 ── */
r = await call('/');
check('通过验证后能打开首页并看到站点内容', r.status === 200 && r.text.includes('window.__SITE__') && r.text.includes('Sun-Panel'));
check('普通访客没有后台入口（只读）', !r.text.includes('后台设置') && r.text.includes('登录后才能编辑') && r.text.includes('id="logoutBtn"'));
r = await call('/api/site');
check('通过验证后 /api/site 可读', r.status === 200 && r.data.ok === true);
r = await call('/api/admin/apps', { method: 'POST', body: { name: 'x', url: 'https://x.test' } });
check('普通访客不能改卡片（仍需后台登录 401）', r.status === 401);
r = await call('/api/admin/auth');
check('普通访客不能读访问验证配置（401）', r.status === 401);

/* ── 7. 修改密码后旧访客 Cookie 立即失效 ── */
const oldViewCookie = cookies.nav_view;
r = await call('/api/login', { method: 'POST', body: { password: 'admin-secret-123' } });
check('后台登录（与访客 Cookie 并存）', r.status === 200 && !!cookies.nav_session);
r = await call('/api/admin/auth', { method: 'PUT', body: { username: 'alice', password: 'newpass456' } });
check('修改访问密码成功', r.status === 200 && r.data.auth.enabled === true);
delete cookies.nav_session;
cookies.nav_view = oldViewCookie;
r = await call('/');
check('改密码后旧访客 Cookie 失效', r.status === 200 && r.text.includes('id="gateForm"'));
r = await call('/api/access/login', { method: 'POST', body: { username: 'alice', password: 'vpass123' } });
check('旧密码不能再登录', r.status === 401);
r = await call('/api/access/login', { method: 'POST', body: { username: 'alice', password: 'newpass456' } });
check('新密码可以登录', r.status === 200 && r.data.ok && !!cookies.nav_view);

/* ── 8. 只改用户名、密码留空：沿用原密码哈希 ── */
const beforeRename = JSON.parse(store.get('auth') || '{}');
await call('/api/login', { method: 'POST', body: { password: 'admin-secret-123' } });
r = await call('/api/admin/auth', { method: 'PUT', body: { username: 'bob' } });
check('只改用户名（密码留空沿用）', r.status === 200 && r.data.auth.username === 'bob' && r.data.auth.enabled === true);
const stored2 = JSON.parse(store.get('auth') || '{}');
check('沿用旧密码时哈希未变', stored2.hash === beforeRename.hash && stored2.salt === beforeRename.salt);
delete cookies.nav_session;
cookies = {};
r = await call('/api/access/login', { method: 'POST', body: { username: 'alice', password: 'newpass456' } });
check('旧用户名失效', r.status === 401);
r = await call('/api/access/login', { method: 'POST', body: { username: 'bob', password: 'newpass456' } });
check('新用户名 + 原密码可登录', r.status === 200 && r.data.ok && !!cookies.nav_view);

/* ── 9. 退出登录 ── */
r = await call('/api/access/logout', { method: 'POST' });
check('退出登录成功', r.status === 200 && r.data.ok === true);
check(
  '退出登录同时清除 nav_view 与 nav_session 两枚 Cookie',
  setCookies.length === 2 &&
    setCookies.some((s) => /^nav_view=;/.test(s)) &&
    setCookies.some((s) => /^nav_session=;/.test(s)) &&
    setCookies.every((s) => /Max-Age=0/.test(s))
);
check('退出后清除访客 Cookie', !cookies.nav_view);
r = await call('/');
check('退出后回到访问验证页', r.status === 200 && r.text.includes('id="gateForm"'));

/* ── 10. 备份 / 恢复不会改动访问验证 ── */
// 开了访问验证后，后台登录前必须先通过首页验证（/admin 与 /api/login 都要求）
await call('/api/access/login', { method: 'POST', body: { username: 'bob', password: 'newpass456' } });
await call('/api/login', { method: 'POST', body: { password: 'admin-secret-123' } });
r = await call('/api/admin/backup/upload', {
  method: 'POST',
  body: { app: 'cf-nav', version: 2, site: { title: 'Restored', apps: [{ id: 'a1', name: 'A', url: 'https://a.test' }] } },
});
check('本地备份恢复成功', r.status === 200 && r.data.ok === true && r.data.apps === 1);
const storedAfterRestore = JSON.parse(store.get('auth') || '{}');
check('恢复备份不会关闭或改动访问验证', storedAfterRestore.username === 'bob' && storedAfterRestore.hash === stored2.hash);

/* ── 11. 关闭访问验证（后台优先级最高） ── */
await call('/api/login', { method: 'POST', body: { password: 'admin-secret-123' } });
r = await call('/api/admin/auth', { method: 'PUT', body: { clear: true } });
check('关闭访问验证', r.status === 200 && r.data.auth.enabled === false && r.data.auth.source === 'none');
const disabledRec = JSON.parse(store.get('auth') || '{}');
check('关闭后写入 disabled 标记', disabledRec.disabled === true && !disabledRec.hash);
await call('/api/logout', { method: 'POST' });
cookies = {};
r = await call('/');
check('关闭后首页重新公开', r.status === 200 && r.text.includes('window.__SITE__') && !r.text.includes('id="logoutBtn"'));
r = await call('/api/access/login', { method: 'POST', body: { username: 'bob', password: 'newpass456' } });
check('关闭后访问验证接口返回 400', r.status === 400);

/* ── 12. 环境变量 ACCESS_USERNAME / ACCESS_PASSWORD ── */
store.clear();
const env2 = { ...baseEnv, ACCESS_USERNAME: 'envuser', ACCESS_PASSWORD: 'envpass123' };
cookies = {};
r = await call('/', { env: env2 });
check('环境变量可开启访问验证', r.status === 200 && r.text.includes('id="gateForm"'));
r = await call('/api/access/login', { method: 'POST', body: { username: 'envuser', password: 'wrongpass' }, env: env2 });
check('环境变量模式密码错误 401', r.status === 401);
r = await call('/api/access/login', { method: 'POST', body: { username: 'envuser', password: 'envpass123' }, env: env2 });
check('环境变量账号可登录', r.status === 200 && r.data.ok === true && !!cookies.nav_view);
r = await call('/', { env: env2 });
check('环境变量验证后可看首页', r.text.includes('window.__SITE__'));

store.clear();
cookies = {};
const envHalf = { ...baseEnv, ACCESS_USERNAME: 'onlyuser' };
r = await call('/', { env: envHalf });
check('只设环境变量用户名不启用访问验证', r.text.includes('window.__SITE__') && !r.text.includes('id="gateForm"'));

// 后台查看环境变量来源（先过首页访问验证）
cookies = {};
store.clear();
await call('/api/access/login', { method: 'POST', body: { username: 'envuser', password: 'envpass123' }, env: env2 });
await call('/api/login', { method: 'POST', body: { password: 'admin-secret-123' }, env: env2 });
r = await call('/admin', { env: env2 });
check('后台能看到来源为环境变量', r.text.includes('"source":"env"') && r.text.includes('envuser'));
// 后台保存覆盖环境变量
r = await call('/api/admin/auth', { method: 'PUT', body: { username: 'kvuser', password: 'kvpass123' }, env: env2 });
check('后台保存覆盖环境变量', r.status === 200 && r.data.auth.source === 'kv' && r.data.auth.username === 'kvuser');
cookies = {};
r = await call('/api/access/login', { method: 'POST', body: { username: 'envuser', password: 'envpass123' }, env: env2 });
check('覆盖后旧环境变量账号不能登录', r.status === 401);
r = await call('/api/access/login', { method: 'POST', body: { username: 'kvuser', password: 'kvpass123' }, env: env2 });
check('覆盖后后台配置账号可登录', r.status === 200 && r.data.ok === true);
// 后台关闭优先于环境变量
await call('/api/login', { method: 'POST', body: { password: 'admin-secret-123' }, env: env2 });
r = await call('/api/admin/auth', { method: 'PUT', body: { clear: true }, env: env2 });
check('后台关闭成功', r.status === 200 && r.data.auth.enabled === false);
cookies = {};
r = await call('/', { env: env2 });
check('后台关闭优先于环境变量：首页重新公开', r.text.includes('window.__SITE__') && !r.text.includes('id="gateForm"'));

/* ── 13. 篡改 / 过期 Cookie 不通过 ── */
store.clear();
cookies = {};
await call('/api/login', { method: 'POST', body: { password: 'admin-secret-123' } });
await call('/api/admin/auth', { method: 'PUT', body: { username: 'alice', password: 'vpass123' } });
await call('/api/logout', { method: 'POST' });
await call('/api/access/login', { method: 'POST', body: { username: 'alice', password: 'vpass123' } });
const good = cookies.nav_view;
cookies.nav_view = good.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A'));
r = await call('/');
check('篡改访客 Cookie 签名不通过', r.text.includes('id="gateForm"'));
cookies.nav_view = 'v1.1.bad';
r = await call('/');
check('伪造 / 过期 Cookie 不通过', r.text.includes('id="gateForm"'));
cookies = {};
r = await call('/api/site');
check('无 Cookie 读 /api/site 401', r.status === 401);

/* ── 14. 开启访问验证后 /admin 也必须先通过首页访问验证 ── */
store.clear();
cookies = {};
await call('/api/login', { method: 'POST', body: { password: 'admin-secret-123' } });
await call('/api/admin/auth', { method: 'PUT', body: { username: 'gateuser', password: 'gatepass123' } });
await call('/api/logout', { method: 'POST' });
cookies = {};
r = await call('/admin');
check(
  '未过访问验证访问 /admin → 302 回首页验证',
  r.status === 302 && String(r.headers.get('location') || '').endsWith('/?next=%2Fadmin'),
  `${r.status} ${r.headers.get('location')}`
);
r = await call('/api/login', { method: 'POST', body: { password: 'admin-secret-123' } });
check('未过访问验证直调 /api/login → 403 且不下发后台 Cookie', r.status === 403 && !cookies.nav_session);
r = await call('/api/access/login', { method: 'POST', body: { username: 'gateuser', password: 'gatepass123' } });
check('通过首页访问验证', r.status === 200 && r.data.ok === true && !!cookies.nav_view);
r = await call('/admin');
check('通过访问验证后 /admin 显示管理登录页', r.status === 200 && r.text.includes('管理登录'));
r = await call('/api/login', { method: 'POST', body: { password: 'admin-secret-123' } });
check('随后可正常登录后台', r.status === 200 && r.data.ok === true && !!cookies.nav_session);
r = await call('/admin');
check('登录后进入后台页面', r.status === 200 && r.text.includes('访问验证') && !r.text.includes('<h1>管理登录</h1>'));
cookies = { nav_session: cookies.nav_session };
r = await call('/admin');
check(
  '已有后台会话但无访客 Cookie 时 /admin 仍先跳回验证页',
  r.status === 302 && String(r.headers.get('location') || '').endsWith('/?next=%2Fadmin'),
  `${r.status} ${r.headers.get('location')}`
);

/* ── 15. 浏览器里残留旧后台会话（无 nav_view）也不能直进 /admin ── */
store.clear();
cookies = {};
await call('/api/login', { method: 'POST', body: { password: 'admin-secret-123' } });
r = await call('/api/admin/auth', { method: 'PUT', body: { username: 'strictuser', password: 'vyntkqp482' } });
const staleAdmin = cookies.nav_session;
cookies = {};
r = await call('/admin', { headers: { cookie: `nav_session=${staleAdmin}` } });
check(
  '旧后台 Cookie 单独访问 /admin → 302 验证页',
  r.status === 302 && String(r.headers.get('location') || '').endsWith('/?next=%2Fadmin'),
  `${r.status} ${r.headers.get('location')}`
);
r = await call('/api/access/login', { method: 'POST', body: { username: 'strictuser', password: 'vyntkqp482' } });
check('严格模式：先过访问验证', r.status === 200 && !!cookies.nav_view);
cookies = { nav_session: staleAdmin, nav_view: cookies.nav_view };
r = await call('/admin');
check('带上访客 Cookie 后可直接进后台（不再要求重登）', r.status === 200 && !r.text.includes('<h1>管理登录</h1>'));

console.log(failed ? `\n✗ ${failed} 项失败` : '\n✓ 全部通过');
if (failed) process.exitCode = 1;
