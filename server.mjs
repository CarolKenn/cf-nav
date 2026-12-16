// Docker / Node 运行入口
// 把 Cloudflare Worker 的 fetch 入口挂到 Node 的 HTTP 服务上：
//   - KV 用本地 JSON 文件模拟（默认 /data/kv.json，挂个卷就能持久化）
//   - Cloudflare 的 Cron Trigger 用 setInterval 模拟（每 30 分钟检查一次，是否真跑看后台配置）
// 环境变量：
//   PORT            监听端口，默认 8787
//   SERVER_PORT     面板托管平台（Bot-Hosting / Pterodactyl 类）注入的主端口，优先于 PORT
//   DATA_DIR        KV 文件所在目录，默认 ./data（镜像里是 /data）
//   ADMIN_PASSWORD  后台密码，必填
//   SESSION_SECRET  可选，签名密钥（默认由密码派生）
//   ACCESS_USERNAME / ACCESS_PASSWORD  可选，访问验证（也可在后台「访问验证」里设置，后台设置优先）

import http from 'node:http';
import { accessSync, constants, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import worker from './src/index.js';

// 面板托管平台（Bot-Hosting.net / Pterodactyl 类）只认 SERVER_PORT，且它是主端口，优先用它
const PORT = Number(process.env.SERVER_PORT || process.env.PORT || 8787);
const ON_PANEL = Boolean(process.env.SERVER_PORT);
const DATA_DIR = process.env.DATA_DIR || join(process.cwd(), 'data');
const KV_FILE = join(DATA_DIR, 'kv.json');

try {
  mkdirSync(DATA_DIR, { recursive: true });
  accessSync(DATA_DIR, constants.W_OK);
} catch (err) {
  console.error(`[启动失败] 数据目录 ${DATA_DIR} 不可写：${err.message}`);
  console.error('  容器内以 node 用户（uid 1000）运行。绑定宿主机目录时先执行：');
  console.error(`  sudo chown -R 1000:1000 ${DATA_DIR}`);
  process.exit(1);
}

let store = {};
if (existsSync(KV_FILE)) {
  try {
    const parsed = JSON.parse(readFileSync(KV_FILE, 'utf8'));
    if (parsed && typeof parsed === 'object') store = parsed;
  } catch (err) {
    console.warn(`[kv] ${KV_FILE} 解析失败，按空库启动：${err.message}`);
  }
}

/* 写入串行化 + 临时文件替换，避免断电写出半个 JSON */
let chain = Promise.resolve();
function persist() {
  chain = chain
    .then(() => {
      const tmp = `${KV_FILE}.tmp`;
      writeFileSync(tmp, JSON.stringify(store));
      renameSync(tmp, KV_FILE);
    })
    .catch((err) => console.warn(`[kv] 写入失败：${err.message}`));
  return chain;
}

const NAV = {
  async get(key) {
    return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null;
  },
  async put(key, value) {
    store[key] = String(value);
    await persist();
  },
  async delete(key) {
    delete store[key];
    await persist();
  },
};

const env = {
  NAV,
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || '',
  SESSION_SECRET: process.env.SESSION_SECRET || '',
  ACCESS_USERNAME: process.env.ACCESS_USERNAME || '',
  ACCESS_PASSWORD: process.env.ACCESS_PASSWORD || '',
  __RUNTIME: ON_PANEL ? 'panel' : 'docker',
};

const ctx = {
  waitUntil(p) {
    Promise.resolve(p).catch(() => {});
  },
  passThroughOnException() {},
};

const server = http.createServer(async (req, res) => {
  // 反向代理后面（面板的免费 HTTPS 子域名 / 宝塔 / Nginx）按转发头还原真实协议与域名，
  // 这样登录 Cookie 的 Secure 标记和页面里的链接/表单都跟浏览器看到的一致。
  const fwdHost = req.headers['x-forwarded-host'];
  const host = String(fwdHost || req.headers.host || `localhost:${PORT}`).split(',')[0].trim();
  const fwdProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const proto = fwdProto === 'https' ? 'https' : 'http';
  const url = new URL(req.url || '/', `${proto}://${host}`);

  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);

  let body;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    body = Buffer.concat(chunks);
  }

  const request = new Request(url, { method: req.method, headers, body, redirect: 'manual' });
  // Worker 代码里读 request.cf.colo，这里补一个假值让指标卡显示 DOCKER
  try {
    Object.defineProperty(request, 'cf', { value: { colo: 'LOCAL', country: 'XX' }, enumerable: false });
  } catch {
    /* 定义不上就让它显示默认值 */
  }

  try {
    const response = await worker.fetch(request, env, ctx);
    const out = {};
    // 退出登录会同时清 nav_view / nav_session 两枚 Cookie：Node 端必须按数组回传多条 Set-Cookie，
    // 否则 Headers.forEach 会把它们拼成一条，浏览器只认到第一枚
    const setCookies = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
    response.headers.forEach((v, k) => {
      if (k.toLowerCase() === 'set-cookie' && setCookies.length) return;
      out[k] = v;
    });
    if (setCookies.length) out['set-cookie'] = setCookies;
    // Node 会拒绝 content-length + 分块混用之外的一些组合，交给它自己算
    delete out['content-encoding'];
    res.writeHead(response.status, out);
    if (req.method === 'HEAD') return res.end();
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (err) {
    console.error('[500]', err);
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('server error: ' + (err && err.message ? err.message : String(err)));
  }
});

server.listen(PORT, () => {
  console.log(`cf-nav (${ON_PANEL ? 'panel' : 'docker'}) → http://localhost:${PORT}`);
  console.log(`KV 文件：${KV_FILE}`);
  if (!env.ADMIN_PASSWORD) {
    console.warn(
      ON_PANEL
        ? '⚠ 没有设置 ADMIN_PASSWORD：找到面板的 Environment 标签，加一条 ADMIN_PASSWORD（勾上 Secret）并保存。'
        : '⚠ 没有设置 ADMIN_PASSWORD，后台会一直停在引导页。加上 -e ADMIN_PASSWORD=你的密码 再启动。'
    );
  }
});

/* Cloudflare Cron 的等价物：每 30 分钟触发一次 scheduled 入口 */
const SCHEDULE_MS = 30 * 60 * 1000;
async function tick() {
  try {
    await worker.scheduled({ cron: 'docker-interval', scheduledTime: Date.now() }, env, ctx);
  } catch (err) {
    console.warn('[scheduled]', err && err.message);
  }
}
setTimeout(tick, 30_000);
setInterval(tick, SCHEDULE_MS);

/* 容器收到 SIGTERM 时把内存里的 KV 落盘 */
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    console.log(`\n收到 ${sig}，正在落盘…`);
    server.close();
    persist().then(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000);
  });
}
