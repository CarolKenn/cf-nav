const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const CSS = `
*{box-sizing:border-box}
:root{--fg:#fff;--muted:rgba(255,255,255,.6);--muted2:rgba(255,255,255,.4);
--card:rgba(11,14,30,.42);--brd:rgba(255,255,255,.11);--r:14px;
--bg1:#060916;--bg2:#111c46;--bg3:#2b0f3c;--b1:#ff2d95;--b2:#4a63ff;--b3:#ff77d0}
body{margin:0;min-height:100vh;color:var(--fg);
font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;
-webkit-font-smoothing:antialiased;
background:radial-gradient(70% 55% at 4% 102%,var(--b1) 0%,transparent 60%),
radial-gradient(60% 55% at 88% 96%,var(--b3) 0%,transparent 62%),
radial-gradient(60% 50% at 50% -10%,rgba(84,116,255,.3) 0%,transparent 60%),
linear-gradient(158deg,var(--bg2),var(--bg1) 55%,var(--bg3))}
a{color:#9ec1ff;text-decoration:none}
.topbar{position:sticky;top:0;z-index:9;display:flex;align-items:center;justify-content:space-between;gap:12px;
padding:12px 20px;background:rgba(6,9,22,.62);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);
border-bottom:1px solid rgba(255,255,255,.08)}
.topbar b{font-size:14px;letter-spacing:-.01em}
.topbar .acts{display:flex;align-items:center;gap:10px;font-size:12.5px}
main{max-width:980px;margin:0 auto;padding:26px 20px 80px}
.card{background:var(--card);border:1px solid var(--brd);border-radius:var(--r);padding:18px;
-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);margin-bottom:16px}
.card h2{margin:0 0 14px;font-size:13px;font-weight:700;display:flex;align-items:center;justify-content:space-between;gap:10px}
.card h2 small{font-weight:500;color:var(--muted2);font-size:11.5px}
label{display:block;font-size:12px;color:var(--muted);margin-bottom:12px}
input[type=text],input[type=password],input[type=url],select,textarea{
width:100%;margin-top:6px;height:36px;padding:0 10px;border-radius:9px;font:inherit;font-size:13px;color:#fff;
background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.13);outline:0;transition:.16s}
textarea{height:auto;padding:10px;line-height:1.6;resize:vertical;min-height:130px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px}
input:focus,select:focus,textarea:focus{border-color:rgba(150,180,255,.6);background:rgba(255,255,255,.1)}
select{appearance:none;background-image:linear-gradient(45deg,transparent 50%,#fff 50%),linear-gradient(135deg,#fff 50%,transparent 50%);
background-position:calc(100% - 16px) 15px,calc(100% - 11px) 15px;background-size:5px 5px,5px 5px;background-repeat:no-repeat}
option{background:#12172e}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:0 16px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:34px;padding:0 14px;border-radius:9px;
border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.07);color:#fff;font:inherit;font-size:12.5px;
cursor:pointer;transition:.16s;white-space:nowrap}
.btn:hover{background:rgba(255,255,255,.14)}
.btn.primary{background:linear-gradient(135deg,#4f7dff,#ff5fb4);border-color:transparent;font-weight:600;
box-shadow:0 6px 18px rgba(90,110,255,.32)}
.btn.primary:hover{filter:brightness(1.08)}
.btn.ghost{background:none;border-color:transparent;color:var(--muted)}
.btn.ghost:hover{color:#fff;background:rgba(255,255,255,.08)}
.rows{display:flex;flex-direction:column;gap:8px}
.rhead{display:grid;grid-template-columns:38px 1fr 1.4fr .8fr 1fr .55fr 40px auto;gap:8px;padding:0 8px 6px;
font-size:11px;color:var(--muted2)}
.row{display:grid;grid-template-columns:38px 1fr 1.4fr .8fr 1fr .55fr 40px auto;gap:8px;align-items:center;
padding:8px;border-radius:11px;background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.07)}
.row .ic{width:34px;height:34px;border-radius:9px;display:grid;place-items:center;font-size:14px;font-weight:800;
overflow:hidden;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14)}
.row .ic img{width:100%;height:100%;object-fit:cover}
.row input[type=text],.row input[type=url]{height:32px;margin:0;font-size:12.5px}
.row input[type=color]{width:100%;height:32px;padding:2px;border-radius:8px;border:1px solid rgba(255,255,255,.13);background:rgba(255,255,255,.06);cursor:pointer}
.row .ops{display:flex;gap:4px}
.row .ops button{width:26px;height:26px;border-radius:7px;border:1px solid rgba(255,255,255,.12);
background:rgba(255,255,255,.06);color:#fff;cursor:pointer;font-size:12px;line-height:1}
.row .ops button:hover{background:rgba(255,255,255,.16)}
.row .ops button.del:hover{background:rgba(255,60,90,.35);border-color:rgba(255,60,90,.6)}
.hint{font-size:11.5px;color:var(--muted2);margin:-4px 0 12px}
.login{max-width:360px;margin:14vh auto;padding:26px;border-radius:16px;background:var(--card);
border:1px solid var(--brd);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}
.login h1{margin:0 0 6px;font-size:19px}
.login p{margin:0 0 18px;font-size:12.5px;color:var(--muted)}
.err{margin-top:10px;font-size:12px;color:#ff9db0;min-height:16px}
.warn{margin-top:10px;padding:8px 10px;border-radius:8px;font-size:11.5px;line-height:1.65;
background:rgba(255,196,0,.12);border:1px solid rgba(255,196,0,.28);color:#ffe0a3}
.warn code{font-family:ui-monospace,monospace;color:#fff}
#toast{position:fixed;left:50%;bottom:26px;transform:translate(-50%,20px);opacity:0;pointer-events:none;
padding:10px 18px;border-radius:10px;background:rgba(20,24,46,.92);border:1px solid rgba(255,255,255,.16);
font-size:12.5px;transition:.24s;z-index:20}
#toast.on{opacity:1;transform:translate(-50%,0)}
.dirty{width:7px;height:7px;border-radius:50%;background:#ffd166;display:none;margin-right:2px}
.dirty.on{display:inline-block}
.btnrow{display:flex;flex-wrap:wrap;gap:8px;margin-top:2px}
.bstat{margin-top:12px;font-size:12px;color:var(--muted);line-height:1.75;min-height:16px;word-break:break-all}
.bstat b{color:#fff;font-weight:600}
.bstat .bad{color:#ff9db0}
.filelist{margin-top:10px;display:none;flex-direction:column;gap:6px;max-height:240px;overflow:auto}
.filelist.on{display:flex}
.filelist .f{display:flex;justify-content:space-between;gap:10px;font-size:12px;padding:7px 10px;border-radius:8px;
background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.07)}
.filelist .f span:last-child{color:var(--muted2);white-space:nowrap}
input[type=number]{width:100%;margin-top:6px;height:36px;padding:0 10px;border-radius:9px;font:inherit;font-size:13px;
color:#fff;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.13);outline:0}
input[type=number]:focus{border-color:rgba(150,180,255,.6);background:rgba(255,255,255,.1)}
.linkbtn{display:none;margin-top:5px;font-size:11.5px;color:#9ec1ff;cursor:pointer;user-select:none}
.linkbtn:hover{text-decoration:underline}
@media(max-width:760px){
  .row{grid-template-columns:34px 1fr 1fr;grid-auto-rows:auto}
  .rhead{display:none}
  .row .ops{grid-column:1/-1;justify-content:flex-end}
  .grid2{grid-template-columns:1fr}
  .topbar b{font-size:13px}
}
`;

const ADMIN_JS = `
(function(){
  var S = window.__EDIT__;
  if (!S) return;
  var listEl = document.getElementById('list');
  var dirtyEl = document.getElementById('dirty');
  var toastEl = document.getElementById('toast');
  var tId = 0;

  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
    });
  }
  function toast(msg){
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(tId);
    tId = setTimeout(function(){ toastEl.classList.remove('on'); }, 1800);
  }
  function markDirty(){
    if (dirtyEl) dirtyEl.classList.add('on');
  }
  function iconPreview(a){
    var ic = a.icon || '';
    if (/^(https?:|data:)/i.test(ic)) {
      return '<span class="ic" style="background:rgba(255,255,255,.94)"><img src="' + esc(ic) + '" alt=""></span>';
    }
    return '<span class="ic" style="background:' + esc(a.color || '#3b82f6') + '">'
      + esc(ic || (a.name || '?').slice(0, 1)) + '</span>';
  }

  function render(){
    listEl.innerHTML = S.apps.map(function(a, i){
      return '<div class="row" data-i="' + i + '">'
        + iconPreview(a)
        + '<input type="text" data-f="name" value="' + esc(a.name) + '" placeholder="名称">'
        + '<input type="url" data-f="url" value="' + esc(a.url) + '" placeholder="https://">'
        + '<input type="text" data-f="group" value="' + esc(a.group) + '" placeholder="分组">'
        + '<input type="text" data-f="desc" value="' + esc(a.desc) + '" placeholder="描述">'
        + '<input type="text" data-f="icon" value="' + esc(a.icon) + '" placeholder="图标">'
        + '<input type="color" data-f="color" value="' + esc(a.color || '#3b82f6') + '" title="图标底色">'
        + '<div class="ops">'
        + '<button type="button" data-act="up" title="上移">\\u2191</button>'
        + '<button type="button" data-act="down" title="下移">\\u2193</button>'
        + '<button type="button" class="del" data-act="del" title="删除">\\u00d7</button>'
        + '</div></div>';
    }).join('');
  }

  listEl.addEventListener('change', function(e){
    var t = e.target;
    var row = t.closest('.row');
    if (!row) return;
    var i = Number(row.dataset.i);
    var f = t.dataset.f;
    if (f) {
      S.apps[i][f] = t.value;
      if (f === 'icon' || f === 'name' || f === 'color') {
        var fresh = document.createElement('div');
        fresh.innerHTML = iconPreview(S.apps[i]);
        row.replaceChild(fresh.firstChild, row.firstChild);
      }
      markDirty();
    }
  });

  listEl.addEventListener('click', function(e){
    var b = e.target.closest('button[data-act]');
    if (!b) return;
    var row = b.closest('.row');
    var i = Number(row.dataset.i);
    var act = b.dataset.act;
    if (act === 'up' && i > 0) { var t1 = S.apps[i - 1]; S.apps[i - 1] = S.apps[i]; S.apps[i] = t1; render(); markDirty(); }
    if (act === 'down' && i < S.apps.length - 1) { var t2 = S.apps[i + 1]; S.apps[i + 1] = S.apps[i]; S.apps[i] = t2; render(); markDirty(); }
    if (act === 'del') {
      if (!confirm('删除「' + S.apps[i].name + '」？')) return;
      S.apps.splice(i, 1); render(); markDirty();
    }
  });

  function bind(id, field, isCheck){
    var el = document.getElementById(id);
    if (!el) return;
    if (isCheck) { el.checked = S[field] !== false; }
    else if (field === 'groupOrder') { el.value = (S.groupOrder || []).join(', '); }
    else { el.value = S[field] || ''; }
    el.addEventListener('change', function(){
      if (isCheck) S[field] = el.checked;
      else if (field === 'groupOrder') S.groupOrder = el.value.split(',').map(function(x){ return x.trim(); }).filter(Boolean);
      else S[field] = el.value;
      markDirty();
    });
  }
  bind('f-title', 'title');
  bind('f-desc', 'desc');
  bind('f-groups', 'groupOrder');
  bind('f-stats', 'showStats', true);

  /* ───────────── 访问验证（隐私保护） ───────────── */
  var A = window.__AUTH__ || {};
  function showAuth(auth){
    if (auth) A = auth;
    var st = document.getElementById('a-stat');
    var userEl = document.getElementById('a-user');
    var passEl = document.getElementById('a-pass');
    var offBtn = document.getElementById('a-off');
    if (!st) return;
    if (A.enabled) {
      if (userEl && document.activeElement !== userEl) userEl.value = A.username || '';
      if (passEl) { passEl.value = ''; passEl.placeholder = '留空表示不修改密码'; }
      var src = A.source === 'env'
        ? '来自环境变量 ACCESS_USERNAME / ACCESS_PASSWORD；在这里保存会用后台配置覆盖它'
        : '后台配置（存 KV）';
      st.innerHTML = '<b>已开启</b> · 用户名：<b>' + esc(A.username || '') + '</b> · ' + esc(src);
      if (offBtn) offBtn.style.display = '';
    } else {
      if (userEl) userEl.value = '';
      if (passEl) { passEl.value = ''; passEl.placeholder = '至少 6 位'; }
      st.innerHTML = '<span class="bad">未开启</span> · 任何知道网址的人都能直接打开首页';
      if (offBtn) offBtn.style.display = 'none';
    }
  }
  showAuth();

  function authCall(method, payload, okMsg){
    return fetch('/api/admin/auth', {
      method: method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload || {})
    }).then(function(r){
      return r.json().then(function(d){ return { ok: r.ok, d: d }; });
    }).then(function(res){
      if (!res.ok || !res.d.ok) throw new Error(res.d.error || 'HTTP 请求失败');
      showAuth(res.d.auth);
      if (okMsg) toast(okMsg);
    });
  }

  var authSave = document.getElementById('a-save');
  if (authSave) authSave.addEventListener('click', function(){
    var btn = this;
    var userEl = document.getElementById('a-user');
    var passEl = document.getElementById('a-pass');
    var payload = { username: (userEl.value || '').trim() };
    var pw = passEl.value || '';
    if (pw) payload.password = pw;
    btn.disabled = true; btn.textContent = '保存中…';
    authCall('PUT', payload, '访问验证已保存')
      .catch(function(e){ toast('保存失败：' + e.message); })
      .then(function(){ btn.disabled = false; btn.textContent = '保存访问验证'; });
  });

  var authOff = document.getElementById('a-off');
  if (authOff) authOff.addEventListener('click', function(){
    if (!confirm('关闭后任何知道网址的人都能直接打开首页和后台登录页，确定关闭访问验证？')) return;
    var btn = this;
    btn.disabled = true; btn.textContent = '关闭中…';
    authCall('PUT', { clear: true }, '访问验证已关闭')
      .catch(function(e){ toast('操作失败：' + e.message); })
      .then(function(){ btn.disabled = false; btn.textContent = '关闭访问验证'; });
  });

  /* ───────────── WebDAV 备份 ───────────── */
  var B = window.__BACKUP__ || {};
  var $ = function(id){ return document.getElementById(id); };

  function pad(n){ return n < 10 ? '0' + n : '' + n; }
  function fmtTime(ts){
    if (!ts) return '从未';
    var d = new Date(ts);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' '
      + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function resultText(res){
    if (!res) return '无记录';
    if (res === 'ok') return '成功';
    if (res.indexOf('restored:') === 0) return '已从 ' + res.slice(9) + ' 恢复';
    return res;
  }
  function showBackup(cfg){
    if (cfg) B = cfg;
    if (!$('b-url')) return;
    $('b-url').value = B.url || '';
    $('b-dir').value = B.dir || '';
    $('b-user').value = B.username || '';
    $('b-pass').value = '';
    $('b-pass').placeholder = B.hasPassword ? '留空表示不修改' : 'WebDAV 密码 / 应用专用密码';
    $('b-clear').style.display = B.hasPassword ? 'inline-block' : 'none';
    $('b-keep').value = B.keep || 7;
    $('b-auto').value = B.autoDays || 0;
    var tip = B.lastRun
      ? '上次：' + fmtTime(B.lastRun) + ' · ' + resultText(B.lastResult)
      : '还没有备份过';
    var head = B.configured ? '' : '<span class="bad">还没填 WebDAV 地址</span> · ';
    $('b-stat').innerHTML = head + esc(tip) + (B.lastFile ? ' · <b>' + esc(B.lastFile) + '</b>' : '');
  }
  showBackup();

  function backupCall(url, opt, okMsg){
    return fetch(url, opt || {})
      .then(function(r){ return r.json().then(function(d){ return { ok: r.ok, d: d }; }); })
      .then(function(res){
        if (!res.ok || !res.d.ok) throw new Error(res.d.error || 'HTTP 请求失败');
        if (res.d.backup) showBackup(res.d.backup);
        if (okMsg) toast(okMsg(res.d));
        return res.d;
      });
  }

  if ($('b-save')) $('b-save').addEventListener('click', function(){
    var btn = this;
    btn.disabled = true; btn.textContent = '保存中…';
    var payload = {
      url: $('b-url').value.trim(),
      dir: $('b-dir').value.trim(),
      username: $('b-user').value.trim(),
      keep: Number($('b-keep').value) || 7,
      autoDays: Number($('b-auto').value) || 0
    };
    var pw = $('b-pass').value;
    if (pw) payload.password = pw;
    backupCall('/api/admin/backup', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    }, function(){ return '备份配置已保存'; })
      .catch(function(e){ toast('保存失败：' + e.message); })
      .then(function(){ btn.disabled = false; btn.textContent = '保存配置'; });
  });

  if ($('b-clear')) $('b-clear').addEventListener('click', function(e){
    e.preventDefault();
    if (!confirm('清除已保存的 WebDAV 密码？清除后备份会认证失败，直到重新填一次。')) return;
    backupCall('/api/admin/backup', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        url: $('b-url').value.trim(),
        dir: $('b-dir').value.trim(),
        username: $('b-user').value.trim(),
        keep: Number($('b-keep').value) || 7,
        autoDays: Number($('b-auto').value) || 0,
        clearPassword: true
      })
    }, function(){ return '密码已清除'; })
      .catch(function(err){ toast('清除失败：' + err.message); });
  });

  if ($('b-run')) $('b-run').addEventListener('click', function(){
    var btn = this;
    btn.disabled = true; btn.textContent = '备份中…';
    backupCall('/api/admin/backup/run', { method: 'POST' }, function(d){
      return '已上传 ' + d.file + '（' + Math.round(d.size / 1024) + ' KB）';
    }).catch(function(e){ toast('备份失败：' + e.message); })
      .then(function(){ btn.disabled = false; btn.textContent = '立即备份'; });
  });

  if ($('b-restore')) $('b-restore').addEventListener('click', function(){
    if (!confirm('会用 WebDAV 上最新的备份覆盖当前站点数据，确定继续？')) return;
    var btn = this;
    btn.disabled = true; btn.textContent = '恢复中…';
    backupCall('/api/admin/backup/restore', { method: 'POST' }, function(d){
      setTimeout(function(){ location.href = '/'; }, 900);
      return '已恢复 ' + d.file + '，正在返回首页';
    }).catch(function(e){ toast('恢复失败：' + e.message); })
      .then(function(){ btn.disabled = false; btn.textContent = '用远端最新备份恢复'; });
  });

  if ($('b-files')) $('b-files').addEventListener('click', function(){
    var box = $('b-list');
    if (box.classList.contains('on')) { box.classList.remove('on'); box.innerHTML = ''; return; }
    var btn = this;
    btn.disabled = true;
    backupCall('/api/admin/backup/files', {}, null)
      .then(function(d){
        var files = d.files || [];
        box.innerHTML = files.length
          ? files.map(function(f){
              return '<div class="f"><span>' + esc(f.name) + '</span><span>'
                + (f.size ? Math.round(f.size / 1024) + ' KB · ' : '') + fmtTime(f.modified) + '</span></div>';
            }).join('')
          : '<div class="f"><span>远端没有备份文件</span></div>';
        box.classList.add('on');
      })
      .catch(function(e){ toast('列取失败：' + e.message); })
      .then(function(){ btn.disabled = false; });
  });

  /* ───────────── 本地备份（下载到本机 / 用本机文件恢复） ───────────── */
  function fmtSize(n){
    if (!n) return '0 B';
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(1) + ' MB';
  }

  function saveLocalStat(text){
    var el = $('l-stat');
    if (el) el.textContent = text;
  }

  if ($('l-down')) $('l-down').addEventListener('click', function(){
    var btn = this;
    btn.disabled = true; btn.textContent = '准备中…';
    fetch('/api/admin/backup/download', { credentials: 'same-origin' })
      .then(function(r){
        var cd = r.headers.get('content-disposition') || '';
        if (!r.ok || cd.indexOf('attachment') < 0) {
          return r.json().then(function(d){ throw new Error(d.error || ('HTTP ' + r.status)); },
                             function(){ throw new Error('HTTP ' + r.status); });
        }
        return r.blob().then(function(blob){
          var m = cd.match(/filename="?([^";]+)"?/);
          var name = (m && m[1]) || 'cf-nav-backup.json';
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url; a.download = name;
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
          saveLocalStat('上次下载：' + fmtTime(Date.now()) + ' · ' + name + ' · ' + fmtSize(blob.size));
          toast('已下载 ' + name + '（' + fmtSize(blob.size) + '）');
        });
      })
      .catch(function(e){ toast('下载失败：' + e.message); })
      .then(function(){ btn.disabled = false; btn.textContent = '下载备份文件'; });
  });

  function restoreFromLocalFile(file){
    var fr = new FileReader();
    fr.onerror = function(){ toast('读取文件失败'); };
    fr.onload = function(){
      var data;
      try { data = JSON.parse(String(fr.result || '')); }
      catch (e) { toast('这不是合法的 JSON 文件'); return; }
      var src = data && data.site ? data.site : null;
      if (!src || !Array.isArray(src.apps)) { toast('文件里没有 apps 数组，可能不是本站的备份'); return; }

      var when = data.exportedAt ? Date.parse(data.exportedAt) : 0;
      var nl = String.fromCharCode(10); // 模板串里不能写反斜杠 n，用它拼换行
      var msg = '用这份备份覆盖当前数据？' + nl + nl
        + '备份：' + (src.title || '(无标题)') + ' · ' + src.apps.length + ' 个应用'
        + (when ? nl + '备份时间：' + fmtTime(when) : '')
        + nl + '当前：' + (S.apps ? S.apps.length : 0) + ' 个应用'
        + nl + nl + '背景图不受影响，覆盖后页面会自动刷新。';
      if (!confirm(msg)) return;

      var btn = $('l-pick');
      btn.disabled = true; btn.textContent = '恢复中…';
      fetch('/api/admin/backup/upload', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(data)
      })
        .then(function(r){ return r.json().then(function(d){ return { ok: r.ok, d: d }; }); })
        .then(function(res){
          if (!res.ok || !res.d.ok) throw new Error(res.d.error || '恢复失败');
          saveLocalStat('已从本地文件恢复 · ' + fmtTime(Date.now()) + ' · ' + res.d.apps + ' 个应用');
          toast('已恢复 ' + res.d.apps + ' 个应用，正在刷新…');
          setTimeout(function(){ location.href = '/admin'; }, 900);
        })
        .catch(function(e){ toast('恢复失败：' + e.message); })
        .then(function(){ btn.disabled = false; btn.textContent = '从本地文件恢复'; });
    };
    fr.readAsText(file);
  }

  if ($('l-pick')) $('l-pick').addEventListener('click', function(){ $('l-file').click(); });
  if ($('l-file')) $('l-file').addEventListener('change', function(){
    var f = this.files && this.files[0];
    this.value = '';
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) { toast('文件太大（上限 10 MB）'); return; }
    restoreFromLocalFile(f);
  });

  document.getElementById('add').addEventListener('click', function(){
    S.apps.push({
      id: 'app-' + Date.now().toString(36),
      name: '新应用', url: 'https://', icon: '\\u2b50',
      color: '#4b7bec', group: (S.groupOrder && S.groupOrder[0]) || 'APP', desc: ''
    });
    render(); markDirty();
    listEl.lastElementChild.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });

  document.getElementById('save').addEventListener('click', function(){
    var btn = this;
    btn.disabled = true; btn.textContent = '保存中…';
    fetch('/api/admin/site', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(S)
    }).then(function(r){
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function(){
      if (dirtyEl) dirtyEl.classList.remove('on');
      toast('已保存到 KV');
    }).catch(function(err){
      toast('保存失败：' + err.message);
    }).then(function(){
      btn.disabled = false; btn.textContent = '保存';
    });
  });

  document.getElementById('logout').addEventListener('click', function(){
    fetch('/api/logout', { method: 'POST' }).then(function(){ location.reload(); });
  });

  document.getElementById('dump').addEventListener('click', function(){
    document.getElementById('json').value = JSON.stringify(S, null, 2);
    toast('已导出到文本框');
  });
  document.getElementById('apply').addEventListener('click', function(){
    try {
      var obj = JSON.parse(document.getElementById('json').value);
      if (!obj || !Array.isArray(obj.apps)) throw new Error('缺少 apps 数组');
      S = obj;
      window.__EDIT__ = obj;
      document.getElementById('f-title').value = obj.title || '';
      document.getElementById('f-desc').value = obj.desc || '';
      document.getElementById('f-groups').value = (obj.groupOrder || []).join(', ');
      document.getElementById('f-stats').checked = obj.showStats !== false;
      render(); markDirty(); toast('已应用到编辑器，记得点保存');
    } catch (e) { toast('JSON 解析失败：' + e.message); }
  });

  render();
})();
`;

export function renderLogin({ error = '', weak = false } = {}) {
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>管理登录</title>
<style>${CSS}</style></head><body>
<form class="login" id="loginForm">
  <h1>管理登录</h1>
  <p>输入 ADMIN_PASSWORD 后即可编辑站点内容</p>
  <label>访问密码<input type="password" id="pwd" autocomplete="current-password" autofocus placeholder="••••••••"></label>
  <button class="btn primary" style="width:100%" type="submit">进入后台</button>
  <div class="err" id="err">${esc(error)}</div>
  ${weak ? '<div class="warn">⚠ 当前仍是示例密码 <code>nav-admin</code>，公网可访问时请到 Worker 设置里改成自己的强密码。</div>' : ''}
  <div style="text-align:center;margin-top:6px"><a href="/" style="font-size:12px">← 返回首页</a></div>
</form>
<script>
document.getElementById('loginForm').addEventListener('submit', function(e){
  e.preventDefault();
  var errEl = document.getElementById('err');
  var btn = e.target.querySelector('button');
  errEl.textContent = ''; btn.disabled = true; btn.textContent = '验证中…';
  fetch('/api/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: document.getElementById('pwd').value })
  }).then(function(r){ return r.json().then(function(d){ return { ok: r.ok, d: d }; }); })
    .then(function(res){
      if (res.ok && res.d.ok) { location.reload(); return; }
      errEl.textContent = res.d.error || '密码错误';
      btn.disabled = false; btn.textContent = '进入后台';
    })
    .catch(function(){ errEl.textContent = '网络错误'; btn.disabled = false; btn.textContent = '进入后台'; });
});
</script></body></html>`;
}

export function renderAdmin({ site, backup = {}, auth = {} }) {
  const boot = JSON.stringify(site).replace(/</g, '\\u003c');
  const bootBackup = JSON.stringify(backup).replace(/</g, '\\u003c');
  const bootAuth = JSON.stringify(auth).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>管理 · ${esc(site.title)}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>${CSS}</style></head><body>
<div class="topbar">
  <b>${esc(site.title)} · 站点管理 <span class="dirty" id="dirty" title="有未保存的修改"></span></b>
  <div class="acts">
    <a href="/" target="_blank" rel="noopener">预览</a>
    <button class="btn primary" id="save" type="button">保存</button>
    <button class="btn ghost" id="logout" type="button">退出</button>
  </div>
</div>
<main>
  <section class="card">
    <h2>基础设置 <small>保存在 KV 的 site 键</small></h2>
    <div class="grid2">
      <label>站点标题<input type="text" id="f-title" maxlength="60"></label>
      <label>副标题<input type="text" id="f-desc" maxlength="120"></label>
      <label>分组顺序（逗号分隔）<input type="text" id="f-groups" placeholder="APP, 工具, 娱乐"></label>
      <label style="display:flex;align-items:center;gap:8px;height:36px;margin-top:18px">
        <input type="checkbox" id="f-stats" style="width:16px;height:16px;margin:0">
        显示「站点概览」指标
      </label>
    </div>
  </section>

  <section class="card">
    <h2>访问验证 <small>开启后需用户名 + 密码才能打开首页和后台 · 保护隐私</small></h2>
    <div class="grid2">
      <label>用户名<input type="text" id="a-user" maxlength="40" autocomplete="off" placeholder="例如 admin"></label>
      <label>密码<input type="password" id="a-pass" maxlength="128" autocomplete="new-password" placeholder="至少 6 位"></label>
    </div>
    <p class="hint">开启后，访问首页会先停在访问验证页，输入正确的用户名和密码才显示内容；直接打开 /admin 也会先跳回首页验证，通过后才能看到后台登录页（仍用 ADMIN_PASSWORD 登录），仅凭之前登录过后台（仅后台 Cookie）进不去。密码只保存加盐哈希，不会回传浏览器；留空密码表示不修改已保存的密码。本地 / WebDAV 备份不包含访问验证信息，恢复备份不会改动它。</p>
    <div class="btnrow">
      <button class="btn primary" id="a-save" type="button">保存访问验证</button>
      <button class="btn" id="a-off" type="button">关闭访问验证</button>
    </div>
    <div class="bstat" id="a-stat"></div>
  </section>

  <section class="card">
    <h2>应用列表 <small>也可在首页点 ✎ 直接增删改；这里适合批量编辑与排序</small></h2>
    <div class="rhead"><span></span><span>名称</span><span>网址</span><span>分组</span><span>描述</span><span>图标</span><span>底色</span><span></span></div>
    <div class="rows" id="list"></div>
    <p class="hint" style="margin:12px 0 10px">图标支持 emoji（如 🚀）、首字母（如 S）或完整图片地址（https://…/logo.png）。</p>
    <button class="btn" id="add" type="button">+ 新增应用</button>
  </section>

  <section class="card">
    <h2>WebDAV 备份 <small>坚果云 / Nextcloud / 群晖 / Alist 都能用</small></h2>
    <div class="grid2">
      <label>WebDAV 地址<input type="url" id="b-url" placeholder="https://dav.jianguoyun.com/dav"></label>
      <label>子目录（可留空）<input type="text" id="b-dir" placeholder="cf-nav"></label>
      <label>用户名<input type="text" id="b-user" autocomplete="off"></label>
      <label>密码<input type="password" id="b-pass" autocomplete="new-password" placeholder="留空表示不修改"><span class="linkbtn" id="b-clear">已保存密码 · 点此清除</span></label>
      <label>远端保留份数<input type="number" id="b-keep" min="1" max="50" step="1"></label>
      <label>自动备份间隔（天）<input type="number" id="b-auto" min="0" max="30" step="1" placeholder="0 = 关闭"></label>
    </div>
    <p class="hint">备份内容是网址和设置（标题、分组、应用列表、访问统计），<b>不含背景图</b>，一份通常只有几 KB。
    自动备份填 1 就是每天一次，0 关闭；Workers 版由 Cron Trigger 每天检查，Docker 版由容器内定时器检查。
    恢复时也不会动你当前的背景。密码只存在服务端 KV 里，不会回传给浏览器。</p>
    <div class="btnrow">
      <button class="btn primary" id="b-save" type="button">保存配置</button>
      <button class="btn" id="b-run" type="button">立即备份</button>
      <button class="btn" id="b-restore" type="button">用远端最新备份恢复</button>
      <button class="btn" id="b-files" type="button">查看远端文件</button>
    </div>
    <div class="bstat" id="b-stat"></div>
    <div class="filelist" id="b-list"></div>
  </section>

  <section class="card">
    <h2>本地备份 <small>下载到本机 / 从文件恢复</small></h2>
    <p class="hint">格式与 WebDAV 备份一致：含标题、分组、应用列表、访问统计，<b>不含背景图</b>，一般几 KB。恢复不会动你当前的背景。</p>
    <div class="btnrow">
      <button class="btn primary" id="l-down" type="button">下载备份文件</button>
      <button class="btn" id="l-pick" type="button">从本地文件恢复</button>
      <input type="file" id="l-file" accept=".json,application/json" style="display:none">
    </div>
    <div class="bstat" id="l-stat">还没下载过</div>
  </section>

  <section class="card">
    <h2>JSON 导入 / 导出 <small>适合批量维护（含背景的完整数据）</small></h2>
    <textarea id="json" placeholder='{"title":"Sun-Panel","apps":[…]}'></textarea>
    <div style="display:flex;gap:10px;margin-top:10px">
      <button class="btn" id="dump" type="button">导出当前数据</button>
      <button class="btn" id="apply" type="button">应用文本框内容</button>
    </div>
  </section>
</main>
<div id="toast"></div>
<script>window.__EDIT__=${boot};</script>
<script>window.__BACKUP__=${bootBackup};</script>
<script>window.__AUTH__=${bootAuth};</script>
<script>${ADMIN_JS}</script>
</body></html>`;
}
