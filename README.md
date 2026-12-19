# cf-nav · Cloudflare Worker 网址导航

一个 Sun-Panel 风格的导航首页：渐变光斑背景、实时时钟、搜索过滤、指标卡片、**无边框的纯图标宫格**，外加一个密码保护的后台。
**代码跑在 Cloudflare Workers，数据存在 Cloudflare KV**，没有服务器、没有数据库、没有构建步骤。
登录后可以**直接在首页改卡片**（新增 / 修改 / 删除），不用每次进后台。
后台还能把数据**定时备份到自己的 WebDAV**（坚果云 / Nextcloud / 群晖 / Alist）。
需要隐私保护时，可以再开一层**用户名 + 密码访问验证**（见「访问验证」小节）：
没通过验证的访客只看到一张登录卡片，看不到导航内容和任何站点数据。
不想用 Cloudflare 也行：仓库带 `Dockerfile`，镜像由 Actions 构建推到 GHCR，`docker run` 一条命令就能跑起来；
或者当作普通 Node 程序放到 Bot-Hosting.net 这类面板托管里（见「六、面板托管」）。

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/CarolKenn/cf-nav)

---

## 一、一键部署（推荐）

点上面的按钮，然后：

1. 用 GitHub 登录并授权（Cloudflare 会把仓库克隆到你自己的账号下，之后这份副本归你维护）
2. 用 Cloudflare 登录（免费账号即可）
3. 在配置页填三样东西：
   - **Worker 名**：随便，默认 `cf-nav`
   - **KV namespace 名**：默认 `cf-nav-NAV`，**自动创建并绑好**，不用手动建
   - **ADMIN_PASSWORD**：后台密码，自己定一个（建议 12 位以上）
4. 点 **Deploy**，等一两分钟，拿到 `https://<worker名>.<你的子域>.workers.dev`
5. 打开 `https://<你的地址>/admin` 登录，改标题、加应用

> 项目里 `wrangler.toml` 的 KV 绑定**故意不写 id**，靠 Wrangler 4.45+ 的自动资源供给（automatic provisioning）：
> 首次部署时自动创建 `cf-nav-NAV` 这个 namespace 并关联，之后按名字复用，不会重复建、也不会丢数据。
> 点完按钮，Cloudflare 还会给这个仓库开启 Workers Builds —— **以后只要往仓库 main 分支提交，就会自动重新部署**。

不想多一个仓库副本？也可以：Cloudflare 面板 → Workers & Pages → Create → **Import a repository** → 选 `CarolKenn/cf-nav`，
效果相同（同样会开启 push 自动部署）。

## 二、以后怎么更新

| 想改什么 | 怎么做 | 是否需要重新部署 |
| --- | --- | --- |
| 新增 / 修改 / 删除某个网址 | 首页右下角 **✎** 进入编辑模式，点卡片直接改 | 不需要，存 KV 即时生效 |
| 站点标题、分组、批量排序 | 打开 `/admin` 后台改，点保存 | 不需要，存 KV 即时生效 |
| 开启 / 修改 / 关闭访问验证（隐私保护） | `/admin` →「访问验证」填用户名密码保存 / 关闭 | 不需要，存 KV 即时生效 |
| 备份配置、立即备份 / 恢复 | `/admin` 底部「WebDAV 备份」卡片 | 不需要，配置存 KV |
| 把数据存到自己电脑 / 换机器 | `/admin` →「本地备份」→ 下载 / 从文件恢复 | 不需要，删的是 KV 里的数据 |
| 页面样式、交互、接口逻辑 | 在 GitHub 网页上直接编辑 `src/*.js` 并提交 | 自动部署，约 1 分钟 |
| 本地改完再提交 | `git clone` → 改 → `git commit && git push` | 自动部署 |

用 Docker 的：push 到 main 后 Actions 会重建镜像，容器里 `docker compose pull && docker compose up -d` 即可升级，`/data` 卷不动、数据不丢。

改了前端代码后想先在本地看效果：`npm run preview` 生成 `preview.html`，双击打开即可（不用起服务）。

## 三、在首页直接改卡片

登录过 `/admin` 之后，首页右下角会多一枚 **✎** 图标（36×36 的渐变小方块，旁边是 ⚙ 直达后台）：

1. 点 ✎ 进入编辑模式（顶部出现蓝色提示条）
2. **改**：点任意卡片，弹窗里改名称 / 网址 / 分组 / 图标 / 底色 / 描述，`Enter` 或「保存」立即写入 KV
3. **加**：每组末尾的虚线「＋ 新增」卡片，或提示条上的「＋ 新增」。分组填个新名字就是新分组
4. **删**：卡片右上角的 `×`，或弹窗里的「删除」

细节：

- 保存即刻生效，没有「保存全部」这一步，也不会有未保存的改动丢失
- 网址支持简写，填 `github.com` 会自动补成 `https://github.com`
- 图标可填 emoji（🚀）、首字母（G）或图片地址（`https://…/logo.png`）
- 编辑入口按登录态显示：没登录时点 ✎ 会跳到登录页；编辑接口本身也要 Cookie，未登录直接 401
- `Esc` 退出编辑模式 / 关闭弹窗；`/` 仍然是聚焦搜索

> 编辑模式是给「自己用」的场景设计的：登录用的 Cookie 就是后台那一份，7 天有效。别把浏览器会话借给别人。

## 访问验证（隐私保护，可选）

想让导航页不公开、只有拿到账号的人才能看：打开 `/admin` → **访问验证** 卡片 →

1. 填 **用户名**（不能有空格，最长 40 字符）和 **密码**（至少 6 位），点「保存访问验证」
2. 打开首页 `/`：未验证的访客只会看到一张深色登录卡片（不泄露标题、应用、统计等任何数据），输入正确的用户名 + 密码才显示导航页
3. 直接访问 `/admin` 也会先 302 回 `/?next=/admin` 验证，通过后自动回到后台登录页；未通过验证时直接调 `POST /api/login` 会被 403 拒绝
4. 想关掉：`/admin` →「关闭访问验证」，首页立刻恢复公开

细节：

- **验证通过后只是访客**：能看首页、用搜索，点 ✎ 仍会跳到 `/admin` 要求输入 `ADMIN_PASSWORD`，不能直接改卡片；后台已登录的浏览器可以直接查看首页也能编辑，但 `/admin` 页面本身始终要求先通过访问验证（只有后台会话、没有访客 Cookie 也会先跳回 `/?next=/admin`，验证完自动回来）
- **访客会话**：`nav_view` Cookie，HttpOnly + SameSite=Lax，7 天有效，HTTPS 下自动带 Secure；右下角会多一枚 ⏻ 图标可退出登录（同时清掉后台会话）
- **改用户名或改密码后旧会话立即失效**，需要重新登录；改密码时把密码框留空 = 只改用户名、沿用原密码
- **密码只存加盐哈希**：PBKDF2-HMAC-SHA256，100000 次迭代（Cloudflare Workers 的 WebCrypto 上限），16 字节随机盐，只存 KV 的 `auth` 键；接口不会回传哈希或明文，后台也只显示「已设置」
- **不进备份**：WebDAV / 本地备份都不包含访问验证信息，恢复备份不会关闭或改动它（避免拿到备份文件的人绕过访问验证）
- **环境变量方式（可选）**：在部署环境里设 `ACCESS_USERNAME` + `ACCESS_PASSWORD`（两个都非空才生效）也能开启；
  适合 Docker / 面板 / Cloudflare Secrets 统一管理。**但后台「保存 / 关闭」的配置优先级更高**：
  在后台保存会覆盖环境变量，点关闭后即使环境变量还在也保持关闭
- 提示：所有接口都走 HTTPS；如果站点在公网，`ADMIN_PASSWORD` 和访问验证密码都别用示例值或太短。失败尝试会延迟 300ms 返回，但仍建议用长密码
- 接口：`POST /api/access/login`（`{username, password}` 换 `nav_view` Cookie）、`POST /api/access/logout`（清除 `nav_view` 与 `nav_session`）、`GET/PUT /api/admin/auth`（后台读取状态 / 保存 / `{clear:true}` 关闭）

## 四、手动部署（命令行，可选）

```bash
git clone https://github.com/CarolKenn/cf-nav && cd cf-nav
npm install
npx wrangler login

# 设置后台密码
npx wrangler secret put ADMIN_PASSWORD

# 部署（首次会自动创建并绑定 KV，无需手动建 namespace）
npm run deploy
```

需要把这些命令压缩成一行：`npm i && npx wrangler secret put ADMIN_PASSWORD && npm run deploy`。

## 五、Docker 部署（可选）

不想用 Cloudflare 也行：同一份 Worker 代码能在容器里跑，KV 换成 `/data/kv.json` 一个文件。
镜像由 GitHub Actions 自动构建推送到 GHCR，多架构（amd64 / arm64），x86 服务器和 ARM 的 NAS 都能拉。
包是 Public 的，**不需要 docker login**。

```bash
docker run -d --name cf-nav \
  -p 8787:8787 \
  -e ADMIN_PASSWORD=换成你的密码 \
  -e ACCESS_USERNAME=换成你的用户名 \
  -e ACCESS_PASSWORD=换成你的密码 \

  -v ./data:/data \
  --restart unless-stopped \
  ghcr.io/carolkenn/cf-nav:latest
```

或者用仓库里的 `docker-compose.yml`：先改掉里面的 `ADMIN_PASSWORD`，再 `docker compose up -d`。
打开 `http://<主机IP>:8787` 就是导航页，`/admin` 是后台。

| 项 | 说明 |
| --- | --- |
| 镜像 | `ghcr.io/carolkenn/cf-nav:latest`；另有 `:sha-ab12cd3`，打 tag 时还会出 `:v1.2.3` |
| 端口 | 容器内固定 8787，宿主机映射随意；`PORT` 环境变量可改容器内端口 |
| 数据 | 全部在 `/data/kv.json`，**务必挂卷**，否则删容器等于删数据 |
| 变量 | `ADMIN_PASSWORD`（必填，不填会停在引导页）、`SESSION_SECRET`（可选，Cookie 签名密钥）、`ACCESS_USERNAME` / `ACCESS_PASSWORD`（可选，开启访问验证，后台配置优先） |
| 自动备份 | 容器内每 30 分钟查一次，后台填了「自动备份间隔」就会到点上传 |
| 健康检查 | 镜像内置 `HEALTHCHECK` 打 `/healthz`，`docker ps` 里能看到 healthy |

容器以 root 启动，entrypoint 先把 `/data` 的属主改成 `node`，再 `su-exec` 降权跑业务进程 —— 所以绑定宿主机目录
（常见是 `root:root`）也不会写不进去。用 `--user 1000:1000` 强制非 root 启动时，需要自己先
`sudo chown -R 1000:1000 ./data`，否则启动会打印一行明确的报错。

自己构建：`docker build -t cf-nav .`，或把 compose 里的 `image:` 换成 `build: .`。
push 到 main 后 `.github/workflows/docker.yml` 会重建并推 `latest`，进度在仓库的 Actions 页。

> 镜像名必须是全小写：workflow 里用 `${GITHUB_REPOSITORY,,}` 自动转换，仓库叫 `CarolKenn/cf-nav`，镜像就是 `ghcr.io/carolkenn/cf-nav`。
> 首次推送若报 `denied: permission_denied`，去仓库 Settings → Actions → General，把 Workflow permissions 改成 Read and write。
> GHCR 包的可见性跟着仓库走：Actions 在**公开仓库**里推出来的包就是 **Public**，谁都能匿名 pull（本仓库即如此，`docker pull ghcr.io/carolkenn/cf-nav:latest` 不需要登录）。
> 如果你的 fork 是私有仓库，包也会是私有的：去 Packages → `cf-nav` → Package settings → Change visibility 改成 Public，
> 或者 `docker login ghcr.io -u <用户名> -p <有 read:packages 权限的 token>` 之后再拉。
>
> 想确认某个镜像能不能匿名拉，看这一步就够了（不需要 docker）：
> ```bash
> curl -s "https://ghcr.io/token?service=ghcr.io&scope=repository:carolkenn/cf-nav:pull" | grep -o '"token"'
> ```
> 私有包这里会返回 `DENIED`，公开包会返回一长串 token。（直接 `curl` manifest 拿到 401 是正常的，那只是 GHCR 的 token 握手。）

## 六、面板托管（Bot-Hosting.net 等）

没有 Cloudflare 账号、也不想自己开机器：这个项目是**零运行时依赖**的 Node 程序，可以直接放进
[Bot-Hosting.net](https://bot-hosting.net) 的「Application」部署。免费套餐够用（256 MB 内存 / 512 MB 存储，
不休眠，每 4 天去 Billing 页手动续期一次）。
注意别选成 Static Site / PHP Site 这类「Service」——它们是纯静态 / PHP，跑不了 Node 服务端。

1. **新建部署**：`New deployment` → 类型选 **Application** → 来源选 **GitHub**，粘贴仓库地址
   `https://github.com/CarolKenn/cf-nav`（或用 Connect GitHub 选自己的 fork），Branch 选 `main`，
   Runtime 选 **Node.js**（默认 24，≥ 20 都行），Resources 保持最小档即可。
2. **Startup 标签**（关键两步，不对会报 `Cannot find module` 或白占 200 MB 空间）：
   - **Entry file** 保持默认 `index.js` 即可（根目录的 `index.js` 只是转接 `server.mjs`）；想填 `server.mjs` 也行
   - **Start command** 建议从 Default 改成 **Override**，填：
     ```bash
     cd /home/container && exec node server.mjs
     ```
     默认的 Node 启动命令会先跑 `npm install`，而 `devDependencies` 里的 wrangler 有 200 MB+（只给 Cloudflare 部署用）。
     覆盖后跳过安装直接起服务——业务代码零依赖，一个包都不用装。
3. **Environment 标签**：`Add variable`，Key 填 `ADMIN_PASSWORD`，Value 填后台密码，**勾上 Secret**，保存（会自动重启）。
   可选再配 `SESSION_SECRET`（Cookie 签名密钥，不填就由密码派生）。
   想开启首页访问验证，也可以在这里加 `ACCESS_USERNAME` / `ACCESS_PASSWORD`（都勾 Secret）；
   或者直接进后台「访问验证」卡片设置（后台配置优先于环境变量）。
4. **Domains 标签**：一键激活免费 HTTPS 子域名（`xxx.apps.bot-hosting.cloud`），它转发到面板分配给部署的主端口。
   程序会自动读面板注入的 `SERVER_PORT` 来监听，不用手填端口。
5. 打开那个 `*.apps.bot-hosting.cloud` 地址就是首页，`/admin` 登录后台。

数据与更新：

- 数据落在部署里的 `/home/container/data/kv.json`（`server.mjs` 默认 `DATA_DIR=./data`）。
  重启、从 GitHub 拉新代码都不会动它（仓库不含该文件，拉取只覆盖 Git 跟踪的文件）；想换位置加环境变量 `DATA_DIR`。
  别在 Files 里点「Delete all files」，那会把数据一起清掉。
- 更新代码：面板里点 **Pull now** 或 Restart（开了 *Pull automatically at every restart* 就自动拉取）；只推 GitHub 不会自动重启。
- 后台的 **WebDAV 备份**和**本地备份**在这里同样能用；自动备份由容器内每 30 分钟的定时器检查（不再是 Cloudflare Cron）。
- 面板的反向代理会带 `X-Forwarded-Host` / `X-Forwarded-Proto`，程序会识别它们，HTTPS 访问下登录 Cookie 自动带 `Secure`。
- 忘记配置 `ADMIN_PASSWORD` 时，`/admin` 引导页会直接给出「Environment → Add variable」的步骤。
- 这是免费的小规格容器：个人导航站没压力，但别拿它做公网大流量图床（背景图存在 KV 的 JSON 里，上限约 1.5 MB）。

## 七、本地开发

```bash
cp .dev.vars.example .dev.vars   # 里面写 ADMIN_PASSWORD=你的密码
npm run dev                      # http://localhost:8787（wrangler 模拟真 KV）
```

不装 wrangler 也能跑（内存模拟 KV，数据不持久，重启即清空）：

```bash
npm run mock                     # http://localhost:8788
```

Docker 版可以本地直接跑：`PORT=8787 DATA_DIR=./data ADMIN_PASSWORD=nav-admin npm start`。

备份功能自带一个端到端测试（起一个假 WebDAV 服务器，把备份 / 轮转 / 恢复 / 401·403 都过一遍，不需要联网）：

```bash
npm run test:backup
```

访问验证也有端到端测试（内存 KV 模拟，覆盖开启 / 登录 / 改密 / 改用户名 / 退出 / 关闭 / 环境变量回退 / 篡改 Cookie）：

```bash
npm run test:auth
```

## 八、数据结构

KV 里有四个键：

| key      | 内容 |
| -------- | ---- |
| `site`   | 站点配置 + 应用列表（JSON） |
| `stats`  | 访问计数：`{ pv, hits: { appId: 次数 }, updated }` |
| `backup` | WebDAV 备份配置与上次结果（含密码，**不对外暴露**） |
| `auth`   | 访问验证配置：`{ username, salt, hash, iter, algo }` 或 `{ disabled: true }`（**只存哈希，永不回传**） |

`site` 的结构：

```json
{
  "title": "Sun-Panel",
  "desc": "我的导航站",
  "showStats": true,
  "groupOrder": ["APP", "工具", "娱乐"],
  "apps": [
    {
      "id": "github",
      "name": "GitHub",
      "url": "https://github.com",
      "icon": "🐙",
      "color": "#24292f",
      "group": "APP",
      "desc": "代码托管"
    }
  ]
}
```

- `icon` 支持三种写法：emoji（`🚀`）、首字母（`S`）、图片地址（`https://…/logo.png`）。
- `group` 是自由文本，分组顺序由 `groupOrder` 决定，没列出的分组排在后面。
- 外观只有一套固定的深色底，不再提供配色方案：多套主题会和自定义背景图叠色、互相染色，已经移除。
- 首页不再渲染页脚：左下角那行「Worker + KV · 管理」已经去掉，旧数据里的 `footer` 字段仍保留但不再显示。
- 批量维护：后台底部的「JSON 导入/导出」，或直接写 KV：

```bash
npx wrangler kv key put --binding=NAV site --path=./site.json
```

## 九、WebDAV 备份

后台 `/admin` 里的「WebDAV 备份」卡片，可以把数据定时备份到坚果云 / Nextcloud / 群晖 / Alist / 自建 WebDAV 等任何标准 WebDAV 目录。

| 字段 | 例子 | 说明 |
| --- | --- | --- |
| WebDAV 地址 | `https://dav.jianguoyun.com/dav` | 服务商给的根地址，别把文件名写进来 |
| 子目录 | `cf-nav` | 相对上面的地址；不存在会自动 MKCOL 建；留空就写根目录 |
| 用户名 / 密码 | 邮箱 / 应用密码 | 坚果云这类要在「账户信息 → 安全选项」生成**应用密码**，不能直接用登录密码 |
| 远端保留份数 | `7` | 超出份数的旧备份自动删除（只删 `cf-nav-*.json` 这种自己命名的文件） |
| 自动备份间隔 | `1` | 单位天，`0` 关闭 |

三个动作：

- **立即备份**：上传 `cf-nav-20261213-095622.json`（UTC 时间戳），内容是**网址和设置**（标题、描述、分组、应用列表、访问计数），**不含背景图**——base64 背景动辄几百 KB，会让备份膨胀到几十万字节；不含背景时一份只有 3~5 KB
- **用远端最新备份恢复**：下载最新那份覆盖 KV，会先弹确认；恢复完自动回首页。备份里没有背景字段，所以**恢复不会动当前背景**；旧版（`version: 1`，带背景）的备份仍能正常恢复，连背景一起还原
- **查看远端文件**：PROPFIND 列一遍目录，确认是否真的传上去了

自动备份怎么触发：

- **Workers**：`wrangler.toml` 里 `[triggers] crons = ["0 3 * * *"]`，每天 03:00 UTC 触发一次，只有到了间隔才真的上传
- **Docker**：容器内每 30 分钟检查一次，判断逻辑完全相同

细节：

- 密码只存在服务端 KV 的 `backup` 键，接口永不回传（只回 `hasPassword: true`）；后台密码框留空 = 不改密码，框下方「点此清除」可以清掉已存密码
- 只用 `PUT / MKCOL / PROPFIND / DELETE` 四个标准方法，没有私有协议，所以 Alist、rclone serve webdav 这类都行
- 恢复时连 `stats`（PV、点击次数）一起写回
- 失败原因会留在卡片上一行红字：401 密码错、403 没写权限、目录创建失败、上传 HTTP 状态码等

### 本地备份（不用配 WebDAV）

同一张后台页面上还有一张「本地备份」卡片，两个按钮：

- **下载备份文件**：浏览器直接存成 `cf-nav-20261214-021224.json`，内容和 WebDAV 备份完全一致（标题、描述、分组、应用列表、访问统计，**不含背景**），一份几 KB
- **从本地文件恢复**：选一个 `.json`，先弹确认框（显示备份标题、应用数、备份时间，以及当前应用数），确认后覆盖 KV 并刷新页面

几个细节：

- 恢复**只动网址和设置**，背景图保持当前的不变；旧版（`version: 1`、带背景）的备份也认，会连背景一起还原
- 上传上限 **10 MB**（不含背景的正常备份远小于这个数）；不是 JSON、或缺少 `apps` 数组会直接拒绝并给出中文提示
- 全部走 `fetch` + `Blob`，不需要后端存文件，Workers / Docker 行为一致
- 换服务器、重装、给朋友复制一份配置时用它；要**连背景一起搬**就用「JSON 导入 / 导出」里的「导出当前数据」

## 十、接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/` | 导航首页；开启访问验证且未登录时返回访问验证页 |
| GET | `/admin` | 后台（未登录显示登录页；开启访问验证且未通过时 302 到 `/?next=/admin`） |
| GET | `/api/site` | 读取当前站点 JSON（未开启访问验证时公开；开启后需访客或后台登录） |
| POST | `/api/login` | 后台登录：`{password}` → 下发 `nav_session` Cookie（7 天）；开启访问验证时需先持有访客 Cookie，否则 403 |
| POST | `/api/logout` | 清除后台会话（同时清 `nav_view`） |
| POST | `/api/access/login` | 访客登录：`{username, password}` → 下发 `nav_view` Cookie（7 天） |
| POST | `/api/access/logout` | 退出登录，清除 `nav_view` 与 `nav_session` |
| GET/PUT | `/api/admin/auth` | 读取 / 保存访问验证配置，`{clear:true}` 关闭（需后台登录） |
| GET/PUT | `/api/admin/site` | 读取 / 整体保存站点（需登录） |
| POST | `/api/admin/apps` | 新增一条应用（需登录），body 同下面的字段 |
| PATCH | `/api/admin/apps/:id` | 改一条应用的部分字段（需登录） |
| DELETE | `/api/admin/apps/:id` | 删一条应用（需登录） |
| GET/PUT | `/api/admin/backup` | 读取（密码不回传）/ 保存 WebDAV 配置（需登录） |
| POST | `/api/admin/backup/run` | 立即备份，返回文件名与大小（需登录） |
| POST | `/api/admin/backup/restore` | 用远端最新备份覆盖站点（需登录） |
| GET | `/api/admin/backup/files` | 列远端备份文件（需登录） |
| GET | `/api/admin/backup/download` | 下载一份本地备份（`attachment`，不含背景，需登录） |
| POST | `/api/admin/backup/upload` | 上传备份 JSON 覆盖站点，上限 10 MB（需登录） |
| POST | `/api/hit` | `{id}` 记录点击；`{id:null}` 计一次 PV |
| GET | `/healthz` | 健康检查，返回边缘节点 colo |

## 十一、实现要点

- **零构建**：CSS/JS 以字符串内联在 `page.js` / `admin.js` 里，`wrangler deploy` 只打一个 ESM 入口，不用 Vite / webpack。
- **无框架**：前台约 450 行原生 JS，负责时钟、搜索（名称/描述/分组/网址全匹配，`/` 聚焦，`Esc` 清空，`Enter` 打开第一个结果）、点击上报（`sendBeacon`）、以及首页的卡片增删改。
- **首页编辑**：卡片是服务端渲染的，改动走 `/api/admin/apps` 单条接口，服务端「读-改-写」KV 后把整份 `site` 返回，前端就地重渲染，不刷新页面。单条接口只带一个应用的数据，比整体 PUT 更安全，两个人同时改不同卡片不会互相覆盖。
- **纯图标宫格**：卡片本身不画底框（无背景、无边框），只有图标是正方形（44×44），下面一行名称；`grid-template-columns: repeat(auto-fill, minmax(78px,1fr))`，桌面一屏 12 列，窄屏 5~6 列。悬停时图标上浮放大，不需要卡片底框也够明显。
- **直接打开网址**：搜索框输入 `github.com` 这类域名时，结果区顶部会出现「打开网址」直达卡片。
- **角落只有两枚小图标**：右下角固定 36×36 的圆角方块 —— ⚙ 直达后台（仅登录后出现）、✎ 切换编辑模式（编辑中变绿色 ✓），
  都只有 `title` / `aria-label` 没有文字，`right/bottom` 各留 16px，窄屏缩到 34×34 / 12px，不占版面也不挡内容。
- **鉴权**：HMAC-SHA256 签名的无状态 Cookie（`v1.<exp>.<sig>`），密钥由 `ADMIN_PASSWORD`（或单独的 `SESSION_SECRET`）派生，不落库；密码与签名比对都用定长逐字节比较。仍在用示例密码 `nav-admin` 时，登录页会给出警告。
- **访问验证**：`auth` KV 键存用户名 + PBKDF2-SHA256（100000 次迭代，Workers WebCrypto 上限）哈希 + 随机盐；访客 Cookie `nav_view` 与后台 `nav_session` 分开，签名密钥混入账号/密码指纹，改密或改用户名后旧 Cookie 立即失效；验证页为静态模板，不含任何站点数据。
- **指标卡片**：应用数、分组数、PV 来自 KV；边缘节点取自 `request.cf.colo`；KV 读取耗时实测（`performance.now()`，亚毫秒精度）。
- **安全头**：`nosniff`、`referrer-policy`、CSP（只允许 self + inline 样式脚本，图片放开任意 https 域名便于图标）。
- **一套代码两种运行时**：`src/` 里只有 Web 标准 API（`fetch`、`Request`/`Response`、`crypto.subtle`、`TextEncoder`）。
  `server.mjs` 把 Worker 的 `fetch` 入口挂到 Node 的 `http` 上，用 `kv.json` 顶替 KV，用 `setInterval` 顶替 Cron，
  所以 Docker 版和 Workers 版的行为一致，没有第二套业务代码。

## 十二、注意事项

- **KV 是最终一致的**（同一键的写入跨区域生效约 60 秒）。后台改完立刻刷新其他区域的边缘节点可能看到旧内容，属正常现象；`/api/admin/site` 始终直读。
- **计数是读-改-写**：高并发下 PV 可能有少量丢失。要精确计数请换 Durable Object（一个 DO 实例 + 一次写），其余代码不用动。
- **免费额度**：KV 每天 10 万次读、1000 次写。每次页面访问会写 1 次 `stats`，个人导航站够用；流量大了可以把 `track()` 改成只上报应用点击。
- **每个环境一套 KV**：按钮部署建的是你账号下的新 KV，与原作者的实例互不相干。
- 后台没有内置限流，密码请设长一点；要更严格可以加 Cloudflare Access 或 Turnstile。
- **Cron 需要重新部署才生效**：`wrangler.toml` 里新加的 `[triggers]` 要在下一次 deploy（或 Workers Builds 构建）后才挂上。
- **WebDAV 密码在 KV 里是明文**：能读 KV 的人（你自己、以及给你 Cloudflare 账号的人）就能看到。建议给备份账号单独开一个应用密码，别用主账号密码。
- **Docker 版没有多副本共享**：`kv.json` 是单文件，别开多个副本同时写；要横向扩容得换成真正的存储。

## 背景图片

首页右下角的 ✎ 进入编辑模式后，提示条上有一枚 **背景** 按钮，支持三种背景：

- **图片外链**：填 `https://…/photo.jpg` 后点「应用」，即时预览
- **本地上传**：点击或拖入图片，浏览器先缩放到 1600px、转 JPEG 再存进 KV 的 `site` 键（一般 200~400 KB）
- **渐变预设**：6 组纯 CSS 渐变，不占存储

两个可调参数：**模糊** 0–24px、**压暗** 0–85%。
设置图片时光斑会自动收敛到 14%，避免把照片染成一片粉。

服务端只接受三类值（`defaults.js` 的 `cleanBgImage`）：http(s) 外链、`data:image/*;base64`、CSS 渐变，
其它（如 `javascript:`）一律丢弃，避免把任意字符串写进 CSS。

**体积**：背景与站点配置共用 KV 的 `site` 键，base64 会内联进首页的 `__SITE__`。
站点里只有一张压缩图时页面约 600 KB；图片多或追求首屏速度时，建议用外链 CDN。

> `/admin` 的保存只提交标题、分组、应用等字段，会把背景覆盖掉。
> 所以保存背景时前端在 `localStorage` 留了备份，管理员下次打开首页会自动补回并提示一次。

**背景不进 WebDAV 备份**：自动备份只传网址和设置，几 KB 而已；背景图留在 KV 与本地。
需要连背景一起搬家时，用 `/admin` →「JSON 导入 / 导出」→ 导出当前数据（那份是完整的，含背景）。

## 目录结构

```
cf-nav/
├─ wrangler.toml           # Worker 配置 + KV 绑定 + 每日 Cron
├─ index.js                # 根目录转接入口（面板默认 `node index.js` 用）
├─ server.mjs              # Docker / Node 运行入口（文件版 KV + 定时器）
├─ Dockerfile              # node:22-alpine，无第三方依赖，entrypoint 里降权到 node
├─ docker-entrypoint.sh    # 启动时把 /data 权限交给 node，再 su-exec 降权
├─ docker-compose.yml      # 一份能直接 up 的 compose 示例
├─ .github/workflows/
│  └─ docker.yml           # push main / tag → 构建 amd64+arm64 推到 GHCR
├─ src/
│  ├─ index.js             # 入口：路由 / 鉴权 / KV 读写 / 访问统计
│  ├─ page.js              # 前台页面（内联 CSS+JS，服务端渲染）
│  ├─ admin.js             # 后台页面（登录 + 编辑器 + WebDAV 备份）
│  ├─ backup.js            # WebDAV 备份：MKCOL/PUT/PROPFIND/DELETE + 轮转保留
│  └─ defaults.js          # 默认站点数据（KV 为空时使用）
└─ tools/
   ├─ build-preview.mjs    # 生成静态预览 preview*.html
   └─ mock-server.mjs      # 本地无 wrangler 运行（内存 KV）
```

## License

MIT
