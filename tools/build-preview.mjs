// 用真实模板生成静态预览（无需部署即可查看视觉效果）
// 用法：npm run preview → preview.html / preview-edit.html / preview-admin.html / preview-setup.html
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_SITE } from '../src/defaults.js';
import { renderGate, renderPage, renderSetup } from '../src/page.js';
import { renderAdmin } from '../src/admin.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const strip = (html) =>
  html.replace('<link rel="icon" href="/favicon.svg" type="image/svg+xml">', '').replace(/href="\/admin"/g, 'href="#"');

/* 前台：游客视角 */
const home = strip(renderPage({ site: DEFAULT_SITE, stats: { pv: 128, colo: 'HKG', latency: 3.2 } }));
writeFileSync(join(root, 'preview.html'), home, 'utf8');

/* 前台：登录 + 编辑态（fetch 打桩，改动不会真的落盘） */
const stub = `<script>
(function(){
  var fake = JSON.parse(JSON.stringify(window.__SITE__.site));
  window.fetch = function(url, opt){
    var b = opt && opt.body ? JSON.parse(opt.body) : {};
    if (/apps$/.test(url)) {
      fake.apps.push({ id:'new' + Date.now(), name:b.name, url:b.url, group:b.group, icon:b.icon, color:b.color, desc:b.desc });
    } else if (/apps\\//.test(url) && opt.method === 'PATCH') {
      var id = decodeURIComponent(url.split('/').pop());
      fake.apps.forEach(function(a){ if (a.id === id) for (var k in b) a[k] = b[k]; });
    } else if (/apps\\//.test(url) && opt.method === 'DELETE') {
      var id2 = decodeURIComponent(url.split('/').pop());
      fake.apps = fake.apps.filter(function(a){ return a.id !== id2; });
    } else if (/admin\\/site$/.test(url)) {
      ['bgImage','bgBlur','bgDim'].forEach(function(k){ if (b[k] != null) fake[k] = b[k]; });
    }
    return Promise.resolve({ ok:true, status:200, text:function(){
      return Promise.resolve(JSON.stringify({ ok:true, site:fake }));
    }});
  };
})();
</script>`;
const edit = strip(
  renderPage({ site: DEFAULT_SITE, stats: { pv: 128, colo: 'HKG', latency: 3.2 }, canEdit: true })
).replace('</body>', stub + '</body>');
writeFileSync(join(root, 'preview-edit.html'), edit, 'utf8');

/* 后台（同样打桩，避免静态打开时报错） */
const adminStub = `<script>
window.fetch = function(url, opt){
  if (/\\/api\\/admin\\/backup\\/run$/.test(url)) {
    return Promise.resolve({ ok:true, json:function(){
      return Promise.resolve({ ok:true, file:'cf-nav-20261213-095622.json', size:184320,
        backup:{ url:'https://dav.jianguoyun.com/dav', dir:'cf-nav', username:'me@example.com',
        hasPassword:true, keep:7, autoDays:1, lastRun:Date.now(), lastResult:'ok',
        lastFile:'cf-nav-20261213-095622.json', configured:true } });
    }});
  }
  if (/\\/api\\/admin\\/backup\\/download$/.test(url)) {
    var body = JSON.stringify({ app:'cf-nav', version:2, exportedAt:new Date().toISOString(),
      site:{ title:'Sun-Panel', apps:[], groupOrder:[] } });
    return Promise.resolve({
      ok:true, status:200,
      headers:{ get:function(k){ k=String(k).toLowerCase();
        if(k==='content-disposition') return 'attachment; filename="cf-nav-preview.json"';
        if(k==='content-type') return 'application/json; charset=utf-8';
        return null; } },
      blob:function(){ return Promise.resolve(new Blob([body],{ type:'application/json' })); },
      json:function(){ return Promise.resolve(JSON.parse(body)); }
    });
  }
  if (/\\/api\\/admin\\/backup\\/upload$/.test(url)) {
    return Promise.resolve({ ok:true, json:function(){
      return Promise.resolve({ ok:true, apps:15, site:{ title:'Sun-Panel', apps:[] } });
    }});
  }
  return Promise.resolve({ ok:true, json:function(){ return Promise.resolve({ ok:true }); } });
};
</script>`;
const demoBackup = {
  url: 'https://dav.jianguoyun.com/dav',
  dir: 'cf-nav',
  username: 'me@example.com',
  hasPassword: true,
  keep: 7,
  autoDays: 1,
  lastRun: Date.now() - 3600_000,
  lastResult: 'ok',
  lastFile: 'cf-nav-20261213-095622.json',
  configured: true,
};
const admin = renderAdmin({
  site: DEFAULT_SITE,
  backup: demoBackup,
  auth: { enabled: true, source: 'kv', username: 'admin', hasPassword: true },
}).replace(
  '<script>window.__EDIT__',
  `${adminStub}<script>window.__EDIT__`
);
writeFileSync(join(root, 'preview-admin.html'), admin, 'utf8');

/* 访问验证登录页（开启隐私保护后，未登录访客看到的页面） */
const gate = renderGate();
writeFileSync(join(root, 'preview-gate.html'), gate, 'utf8');

/* 未配置 ADMIN_PASSWORD 时的引导页（Workers / Docker 两种） */
const setup = renderSetup({ workerName: 'cf-nav-demo', host: 'cf-nav-demo.example.workers.dev' }).replace(
  'href="https://dash.cloudflare.com/"',
  'href="#"'
);
writeFileSync(join(root, 'preview-setup.html'), setup, 'utf8');

const setupDocker = renderSetup({ runtime: 'docker', host: 'localhost:8787' });
writeFileSync(join(root, 'preview-setup-docker.html'), setupDocker, 'utf8');

/* 面板托管平台（Bot-Hosting.net 等，SERVER_PORT 环境变量）的引导页 */
const setupPanel = renderSetup({ runtime: 'panel', host: 'my-nav.apps.bot-hosting.cloud' });
writeFileSync(join(root, 'preview-setup-panel.html'), setupPanel, 'utf8');

/* 内联脚本语法自检：模板字符串里的 \n、\/ 渲染后很容易变成非法 JS，
   让页面按钮全部静默失效。构建时先解析一遍，别等打开页面才发现。 */
function checkInlineScripts(file, html) {
  const problems = [];
  const re = /<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi;
  let m;
  let n = 0;
  while ((m = re.exec(html))) {
    n += 1;
    const code = m[1];
    if (!code.trim()) continue;
    try {
      new Function(code);
    } catch (err) {
      problems.push(`  第 ${n} 个 <script>：${err.message}`);
    }
  }
  if (!problems.length) return true;
  console.error(`✗ ${file} 内联脚本语法错误（页面上的按钮会全部失效）：`);
  console.error(problems.join('\n'));
  process.exitCode = 1;
  return false;
}

const built = [
  ['preview.html', home],
  ['preview-edit.html', edit],
  ['preview-admin.html', admin],
  ['preview-gate.html', gate],
  ['preview-setup.html', setup],
  ['preview-setup-docker.html', setupDocker],
  ['preview-setup-panel.html', setupPanel],
];
for (const [file, html] of built) checkInlineScripts(file, html);

console.log('preview → preview.html', `${(home.length / 1024).toFixed(1)} KB`);
console.log('preview → preview-edit.html', `${(edit.length / 1024).toFixed(1)} KB`);
console.log('preview → preview-admin.html', `${(admin.length / 1024).toFixed(1)} KB`);
console.log('preview → preview-gate.html', `${(gate.length / 1024).toFixed(1)} KB`);
console.log('preview → preview-setup.html', `${(setup.length / 1024).toFixed(1)} KB`);
console.log('preview → preview-setup-docker.html', `${(setupDocker.length / 1024).toFixed(1)} KB`);
console.log('preview → preview-setup-panel.html', `${(setupPanel.length / 1024).toFixed(1)} KB`);
