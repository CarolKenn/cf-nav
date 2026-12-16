// 根目录入口（兼容面板托管的默认启动命令 `node index.js`）
// 真正的实现都在 server.mjs，这里只是转接一下，方便 Bot-Hosting.net / Pterodactyl 等
// 默认入口写死为 index.js 的平台直接运行，不用改 Entry file。
import './server.mjs';
