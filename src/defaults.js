// KV 中没有任何数据时使用的默认站点配置
// 结构：{ config 字段平铺 + apps[] }，全部存在 KV 的 "site" 键里

export const DEFAULT_SITE = {
  title: 'Sun-Panel',
  desc: '我的导航站 · Cloudflare Worker + KV',
  footer: 'Worker + KV',
  showStats: true,
  // 背景：bgImage 可为 http(s) 外链、data:image/jpeg;base64 或 CSS 渐变；
  // bgBlur 高斯模糊像素，bgDim 压暗百分比
  bgImage: '',
  bgBlur: 0,
  bgDim: 35,
  groupOrder: ['APP', '工具', '娱乐'],
  apps: [
    { id: 'sunpanel', name: 'Sun-Panel', url: 'https://github.com/naiba/nav', icon: 'S', color: '#2563eb', group: 'APP', desc: '开源导航面板' },
    { id: 'about', name: '关于作者', url: 'https://example.com/about', icon: '👤', color: '#334155', group: 'APP', desc: '个人主页' },
    { id: 'github', name: 'Author Home', url: 'https://github.com/', icon: '🐙', color: '#24292f', group: 'APP', desc: 'GitHub 仓库' },
    { id: 'ssh', name: 'SSH', url: 'https://example.com/ssh', icon: '>_', color: '#f97316', group: 'APP', desc: '终端入口' },
    { id: 'baidu', name: 'Baidu', url: 'https://www.baidu.com', icon: '百', color: '#1c3fbf', group: 'APP', desc: '搜索' },

    { id: 'xunlei', name: 'XunLei', url: 'https://www.xunlei.com', icon: '⚡', color: '#0ea5e9', group: '工具', desc: '下载' },
    { id: 'openwrt', name: 'OpenWRT', url: 'http://192.168.1.1', icon: '📶', color: '#0f766e', group: '工具', desc: '路由器后台' },
    { id: 'files', name: 'Files', url: 'https://example.com/files', icon: '📁', color: '#eab308', group: '工具', desc: '文件管理' },
    { id: 'hass', name: 'Home Assistant', url: 'https://www.home-assistant.io', icon: '🏠', color: '#38bdf8', group: '工具', desc: '智能家居' },
    { id: 'notes', name: 'Notes', url: 'https://example.com/notes', icon: '📝', color: '#64748b', group: '工具', desc: '随手记' },

    { id: 'translate', name: 'Translation', url: 'https://translate.google.com', icon: '文', color: '#475569', group: '娱乐', desc: '翻译' },
    { id: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com', icon: '✳', color: '#10a37f', group: '娱乐', desc: 'AI 对话' },
    { id: 'google', name: 'Google', url: 'https://www.google.com', icon: 'G', color: '#ea4335', group: '娱乐', desc: '搜索' },
    { id: 'docker', name: 'docker', url: 'https://hub.docker.com', icon: '🐳', color: '#2496ed', group: '娱乐', desc: '镜像中心' },
    { id: 'calendar', name: 'Li-Calendar', url: 'https://example.com/calendar', icon: '📅', color: '#8b5cf6', group: '娱乐', desc: '日历' },
  ],
};

function clampNum(v, fallback, min, max) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

/**
 * 统一校验应用跳转链接，防止整站覆盖或备份导入写入 javascript:/data: 等危险协议
 */
export function cleanUrl(raw) {
  const v = String(raw ?? '').trim();
  if (!v) return '#';
  if (/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(v)) return v.slice(0, 500);
  // 拦截含其它 scheme 的地址（如 javascript:、vbscript:、data:）
  if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return '#';
  return ('https://' + v).slice(0, 500);
}

/**
 * 统一校验卡片色值，仅允许合法的 Hex 颜色
 */
export function cleanColor(raw, fallback = '#3b82f6') {
  const v = String(raw ?? '').trim();
  return /^#[0-9a-f]{3,8}$/i.test(v) ? v : fallback;
}

/**
 * 背景值只放行三类，避免把任意字符串塞进 CSS：
 *  - CSS 渐变（linear/radial/conic-gradient）
 *  - data:image/...;base64（本地上传后被压缩成 JPEG）
 *  - http(s) 外链
 */
export function cleanBgImage(raw) {
  const v = String(raw ?? '').trim();
  if (!v) return '';
  if (v.length > 1_500_000) return '';

  if (/^(linear|radial|conic)-gradient\(/i.test(v)) {
    return /^[a-z0-9#%.,()\s-]+$/i.test(v) && v.length <= 400 ? v : '';
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif|avif);base64,[a-z0-9+/=]+$/i.test(v)) return v;
  if (/^https?:\/\/[^\s"'()\\]+$/i.test(v)) return v.slice(0, 2000);
  return '';
}

export function normalizeSite(input) {
  const s = input && typeof input === 'object' ? input : {};
  const base = { ...DEFAULT_SITE, ...s };

  const groupOrder = [];
  const seenGroups = new Set();
  if (Array.isArray(base.groupOrder)) {
    for (const g of base.groupOrder) {
      const name = String(g ?? '').trim().slice(0, 24);
      if (!name || seenGroups.has(name)) continue;
      seenGroups.add(name);
      groupOrder.push(name);
      if (groupOrder.length >= 20) break;
    }
  }

  const usedIds = new Set();
  const apps = (Array.isArray(base.apps) ? base.apps : []).map((a, i) => {
    const item = a && typeof a === 'object' ? a : {};
    const rawId = String(item.id || 'app-' + i).trim().slice(0, 64) || 'app-' + i;
    let id = rawId;
    let suffix = 1;
    while (usedIds.has(id)) {
      id = `${rawId}-${suffix++}`;
    }
    usedIds.add(id);

    return {
      id,
      name: String(item.name || '未命名').slice(0, 40),
      url: cleanUrl(item.url),
      icon: String(item.icon || '').slice(0, 200),
      color: cleanColor(item.color),
      group: String(item.group || '其他').slice(0, 24),
      desc: String(item.desc || '').slice(0, 60),
    };
  });

  return {
    title: String(base.title || 'Sun-Panel').slice(0, 60),
    desc: String(base.desc || '').slice(0, 120),
    footer: String(base.footer || '').slice(0, 80),
    showStats: base.showStats !== false,
    bgImage: cleanBgImage(base.bgImage),
    bgBlur: clampNum(base.bgBlur, 0, 0, 24),
    bgDim: clampNum(base.bgDim, 35, 0, 85),
    groupOrder,
    apps,
  };
}