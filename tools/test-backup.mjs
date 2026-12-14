// 端到端测试：假 WebDAV 服务器 + 直接调用 Worker 入口（内存 KV）
import http from 'node:http';
import worker from '../src/index.js';

const AUTH = 'Basic ' + Buffer.from('u:p').toString('base64');
const files = new Map();
const dirs = new Set();
const log = [];
let failNextPut = 0;

const dav = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const path = decodeURIComponent(u.pathname);
  log.push(`${req.method} ${path}`);
  if (req.headers.authorization !== AUTH) {
    res.writeHead(401, { 'www-authenticate': 'Basic realm=dav' });
    return res.end('no auth');
  }
  if (req.method === 'MKCOL') {
    dirs.add(path);
    res.writeHead(dirs.size > 1 && !files.size ? 201 : 405);
    return res.end();
  }
  if (req.method === 'PUT') {
    if (failNextPut) {
      failNextPut--;
      res.writeHead(403);
      return res.end('read only');
    }
    const chunks = [];
    for await (const c of req) chunks.push(c);
    files.set(path, Buffer.concat(chunks));
    res.writeHead(201);
    return res.end();
  }
  if (req.method === 'PROPFIND') {
    const children = [...files.keys()].filter((p) => p.startsWith(path) && p !== path);
    const body =
      '<?xml version="1.0" encoding="utf-8"?><d:multistatus xmlns:d="DAV:">' +
      children
        .map(
          (p) =>
            `<d:response><d:href>${p}</d:href><d:propstat><d:prop>` +
            `<d:getcontentlength>${files.get(p).length}</d:getcontentlength>` +
            `<d:getlastmodified>${new Date().toUTCString()}</d:getlastmodified>` +
            `</d:prop></d:propstat></d:response>`
        )
        .join('') +
      '</d:multistatus>';
    res.writeHead(207, { 'content-type': 'application/xml' });
    return res.end(body);
  }
  if (req.method === 'GET') {
    if (!files.has(path)) {
      res.writeHead(404);
      return res.end('nope');
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(files.get(path));
  }
  if (req.method === 'DELETE') {
    files.delete(path);
    res.writeHead(204);
    return res.end();
  }
  res.writeHead(405);
  res.end();
});

const store = new Map();
const env = {
  ADMIN_PASSWORD: 'pwd123',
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

const ctx = { waitUntil() {}, passThroughOnException() {} };
let cookie = '';
async function call(path, { method = 'GET', body, ctype, text, headers } = {}) {
  const h = { ...(headers || {}) };
  if (body) h['content-type'] = ctype || 'application/json';
  if (cookie) h.cookie = cookie;
  const req = new Request('http://nav.test' + path, {
    method,
    headers: h,
    body: body ? JSON.stringify(body) : text,
  });
  const res = await worker.fetch(req, env, ctx);
  const set = res.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  const raw = await res.text();
  let data = null;
  try {
    data = JSON.parse(raw);
  } catch {}
  return { status: res.status, data, text: raw, headers: res.headers };
}

function check(name, cond, extra = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  ← ' + extra}`);
  if (!cond) process.exitCode = 1;
}

await new Promise((r) => dav.listen(8899, r));

// 1. 登录
let r = await call('/api/login', { method: 'POST', body: { password: 'pwd123' } });
check('登录成功', r.status === 200 && r.data.ok);

// 2. 未配置时读配置
r = await call('/api/admin/backup');
check('初始配置未设置地址', r.data.ok && r.data.backup.configured === false && r.data.backup.hasPassword === false);

// 3. 未配置就备份 → 报错
r = await call('/api/admin/backup/run', { method: 'POST' });
check('未配置备份报错', r.status === 400 && /还没配置/.test(r.data.error), r.text);

// 4. 保存配置
r = await call('/api/admin/backup', {
  method: 'PUT',
  body: { url: 'http://127.0.0.1:8899/dav', dir: 'cf-nav', username: 'u', password: 'p', keep: 3, autoDays: 1 },
});
check('保存配置', r.data.ok && r.data.backup.configured && r.data.backup.hasPassword);
check('配置不回传密码', r.data.backup.password === undefined, JSON.stringify(r.data.backup));

// 5. 密码留空保存不会清空
r = await call('/api/admin/backup', { method: 'PUT', body: { url: 'http://127.0.0.1:8899/dav', dir: 'cf-nav', username: 'u', keep: 3, autoDays: 1 } });
check('留空密码保留原密码', r.data.backup.hasPassword === true);

// 5b. clearPassword 显式清空，再写回
r = await call('/api/admin/backup', {
  method: 'PUT',
  body: { url: 'http://127.0.0.1:8899/dav', dir: 'cf-nav', username: 'u', keep: 3, autoDays: 1, clearPassword: true },
});
check('显式清除密码', r.data.backup.hasPassword === false, JSON.stringify(r.data.backup));
r = await call('/api/admin/backup', {
  method: 'PUT',
  body: { url: 'http://127.0.0.1:8899/dav', dir: 'cf-nav', username: 'u', password: 'p', keep: 3, autoDays: 1 },
});
check('密码可以重新写回', r.data.backup.hasPassword === true);

// 6. 备份（故意塞一张 60KB 的 base64 背景，验证它不会进备份文件）
const BIG_BG = 'data:image/png;base64,' + 'A'.repeat(60_000);
store.set(
  'site',
  JSON.stringify({ title: '备份测试站', apps: [{ id: 'x', name: 'X', url: 'https://x.com' }], bgImage: BIG_BG, bgBlur: 6, bgDim: 50 })
);
store.set('stats', JSON.stringify({ pv: 42, hits: {} }));
r = await call('/api/admin/backup/run', { method: 'POST' });
check('备份成功', r.status === 200 && r.data.ok && /^cf-nav-\d{8}-\d{6}\.json$/.test(r.data.file), r.text);
check('备份文件落到 WEBDAV', files.has('/dav/cf-nav/' + r.data.file), [...files.keys()].join(','));
check('配置记录了上次结果', r.data.backup.lastResult === 'ok' && r.data.backup.lastFile === r.data.file);
const firstFile = r.data.file;

const savedRaw = files.get('/dav/cf-nav/' + firstFile);
const saved = JSON.parse(savedRaw.toString('utf8'));
check('备份不含背景字段', saved.site.bgImage === undefined && saved.site.bgBlur === undefined && saved.site.bgDim === undefined, Object.keys(saved.site).join(','));
check('备份体积不含背景（< 5KB）', savedRaw.length < 5000, savedRaw.length + ' bytes');
check('备份带上了网址与设置', saved.site.apps.length === 1 && saved.site.title === '备份测试站' && saved.site.showStats === true);
check('备份版本号 2', saved.version === 2, String(saved.version));

// 7. 列远端文件
r = await call('/api/admin/backup/files');
check('列取远端文件', r.data.ok && r.data.files.length === 1 && r.data.files[0].name === firstFile, r.text);

// 8. 连续备份 4 次，keep=3 应该只留 3 份
for (let i = 0; i < 4; i++) {
  await new Promise((res) => setTimeout(res, 1100));
  r = await call('/api/admin/backup/run', { method: 'POST' });
  if (!r.data.ok) check(`第 ${i + 2} 次备份`, false, r.text);
}
const names = [...files.keys()].filter((p) => /cf-nav-\d{8}-\d{6}\.json$/.test(p));
check('保留份数生效（keep=3）', names.length === 3, names.join(','));

// 9. 改数据后从备份恢复（本地换了一张新背景，恢复不该把它抹掉）
const NEW_BG = 'data:image/jpeg;base64,' + 'B'.repeat(40_000);
store.set('site', JSON.stringify({ title: '被改坏了', apps: [], bgImage: NEW_BG, bgBlur: 12, bgDim: 60 }));
r = await call('/api/admin/backup/restore', { method: 'POST' });
check('恢复成功', r.data.ok && r.data.site.apps.length === 1 && r.data.site.title === '备份测试站', r.text);
check('恢复写回 KV', JSON.parse(store.get('site')).title === '备份测试站');
check('恢复记录状态', /^restored:/.test(JSON.parse(store.get('backup')).lastResult));
const restored = JSON.parse(store.get('site'));
check('恢复不动本地背景', restored.bgImage === NEW_BG && restored.bgBlur === 12 && restored.bgDim === 60, String(restored.bgImage).slice(0, 30));

// 9b. 老备份（version 1，带背景）恢复时，背景照样能还原
files.set(
  '/dav/cf-nav/cf-nav-29991231-235959.json',
  Buffer.from(
    JSON.stringify({
      app: 'cf-nav',
      version: 1,
      exportedAt: new Date().toISOString(),
      site: { title: '老备份', apps: [{ id: 'o', name: 'O', url: 'https://o.com' }], bgImage: 'data:image/png;base64,OLDOLD', bgBlur: 3, bgDim: 20 },
      stats: null,
    })
  )
);
r = await call('/api/admin/backup/restore', { method: 'POST' });
check('老备份可恢复', r.data.ok && r.data.site.title === '老备份', r.text);
const old = JSON.parse(store.get('site'));
check('老备份自带背景被还原', old.bgImage === 'data:image/png;base64,OLDOLD' && old.bgBlur === 3, String(old.bgImage));
files.delete('/dav/cf-nav/cf-nav-29991231-235959.json');

// 10. 远端文件被清空后恢复要报错
for (const k of [...files.keys()]) files.delete(k);
r = await call('/api/admin/backup/restore', { method: 'POST' });
check('没备份时恢复报错', r.status === 400 && /没有找到备份/.test(r.data.error), r.text);

// 11. 密码错误 → 401 提示
await call('/api/admin/backup', { method: 'PUT', body: { url: 'http://127.0.0.1:8899/dav', dir: 'cf-nav', username: 'u', password: 'bad', keep: 3, autoDays: 0 } });
r = await call('/api/admin/backup/run', { method: 'POST' });
check('认证失败有中文提示', r.status === 400 && /401/.test(r.data.error), r.text);

// 12. 写权限被拒 → 403 提示
await call('/api/admin/backup', { method: 'PUT', body: { url: 'http://127.0.0.1:8899/dav', dir: 'cf-nav', username: 'u', password: 'p', keep: 3, autoDays: 0 } });
failNextPut = 1;
r = await call('/api/admin/backup/run', { method: 'POST' });
check('403 有中文提示', r.status === 400 && /403/.test(r.data.error), r.text);

// 13. 自动备份到点 / 未到点
store.delete('backup');
await call('/api/admin/backup', { method: 'PUT', body: { url: 'http://127.0.0.1:8899/dav', dir: 'cf-nav', username: 'u', password: 'p', keep: 3, autoDays: 1 } });
await new Promise((res) => setTimeout(res, 50));
// 直接把 lastRun 改成 2 天前，再触发 scheduled
const cfg = JSON.parse(store.get('backup'));
cfg.lastRun = Date.now() - 2 * 86400_000;
store.set('backup', JSON.stringify(cfg));
await worker.scheduled({ cron: 'test' }, env, ctx);
await new Promise((res) => setTimeout(res, 600));
check('定时任务到点自动备份', [...files.keys()].some((p) => /cf-nav-\d{8}-\d{6}\.json$/.test(p)), [...files.keys()].join(','));
const cfg2 = JSON.parse(store.get('backup'));
check('定时备份更新 lastRun', cfg2.lastRun > cfg.lastRun);

// 未到点
const before = [...files.keys()].length;
await worker.scheduled({ cron: 'test' }, env, ctx);
await new Promise((res) => setTimeout(res, 600));
check('未到点不重复备份', [...files.keys()].length === before);

// 13b. 本地备份：下载成文件
r = await call('/api/admin/backup/download');
const cd = r.headers.get('content-disposition') || '';
check('本地下载返回附件', r.status === 200 && /attachment/.test(cd), cd);
const dlName = (cd.match(/filename="([^"]+)"/) || [])[1] || '';
check('下载文件名合规', /^cf-nav-\d{8}-\d{6}\.json$/.test(dlName), dlName);
const dl = JSON.parse(r.text);
check('下载内容不含背景', dl.site.bgImage === undefined && dl.version === 2, Object.keys(dl.site).join(','));
check('下载内容含应用与统计', Array.isArray(dl.site.apps) && dl.site.apps.length === 1 && dl.stats && dl.stats.pv === 42);

// 13c. 本地备份：用本机文件恢复（当前 KV 里带背景 OLDOLD，应保留）
const localFile = {
  app: 'cf-nav',
  version: 2,
  exportedAt: new Date().toISOString(),
  site: {
    title: '本地恢复站',
    showStats: false,
    groupOrder: ['X'],
    apps: [
      { id: 'a', name: 'A', url: 'https://a.com' },
      { id: 'b', name: 'B', url: 'https://b.com' },
    ],
  },
  stats: { pv: 7, hits: { a: 3 } },
};
r = await call('/api/admin/backup/upload', { method: 'POST', body: localFile });
check('本地文件恢复成功', r.status === 200 && r.data.ok && r.data.apps === 2, r.text);
const afterLocal = JSON.parse(store.get('site'));
check('本地恢复写入 KV', afterLocal.title === '本地恢复站' && afterLocal.apps.length === 2 && afterLocal.showStats === false);
check('本地恢复不动背景', afterLocal.bgImage === 'data:image/png;base64,OLDOLD', String(afterLocal.bgImage));
check('本地恢复带回统计', JSON.parse(store.get('stats')).pv === 7);

// 13d. 本地备份的异常路径
r = await call('/api/admin/backup/upload', { method: 'POST', text: '{not json' });
check('非法 JSON 有提示', r.status === 400 && /JSON/.test(r.data.error), r.text);
r = await call('/api/admin/backup/upload', { method: 'POST', body: { site: { title: 'x' } } });
check('缺 apps 数组有提示', r.status === 400 && /apps/.test(r.data.error), r.text);
r = await call('/api/admin/backup/upload', { method: 'POST', text: 'x'.repeat(10 * 1024 * 1024 + 16) });
check('超大文件被拒（413）', r.status === 413 && /10 MB/.test(r.data.error), r.status + ' ' + r.text.slice(0, 60));

// 14. 未登录访问备份接口 → 401
const out = cookie;
cookie = '';
r = await call('/api/admin/backup');
check('未登录 401', r.status === 401);
r = await call('/api/admin/backup/download');
check('未登录不能下载本地备份', r.status === 401, r.text.slice(0, 60));
r = await call('/api/admin/backup/upload', { method: 'POST', body: localFile });
check('未登录不能上传备份恢复', r.status === 401, r.text.slice(0, 60));
cookie = out;

// 15. 后台页面能渲染出备份卡片
const home = await worker.fetch(new Request('http://nav.test/admin', { headers: { cookie } }), env, ctx);
const html = await home.text();
check('后台含 WebDAV 卡片', /WebDAV 备份/.test(html) && /window.__BACKUP__/.test(html));
check('页面不含明文密码', !html.includes('"password":"p"'));

dav.close();
console.log('\n--- WebDAV 请求序列（前 12 条） ---');
console.log(log.slice(0, 12).join('\n'));
