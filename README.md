# 局域网传输 · LAN Transfer Hub

在同一个局域网内，让电脑、手机、平板之间**直接互传文件、文字和图片**的轻量工具。
本项目完整复刻了 **FlashLink（闪联）** 的全部核心功能，并新增 **文本 / 图片转发**：

- 同网段设备自动发现（UDP 广播，兼容原版 `FLASHLINK_*` 协议）
- 6 位配对码双向配对、配对后长期互信
- 远程浏览对方共享目录、排队下载、断点续传、取消 / 重试
- 随机网址访问、本机会话令牌、配对码错误限速
- **新增**：已配对设备之间互发文字与图片，未读提醒、图片预览 / 保存、粘图发送、失败重试
- **新增（合并自「信息管理」模块）**：信息收藏（文本 / 链接 / 图片拆分、截图 OCR 识别快递单号与代金券、物流查询）、归档、以及一体化设置页（外观、信息页筛选项、类型 / 平台 / 账号选项、数据导入导出、坚果云 WebDAV 备份）；字体统一采用 Inkline 2.1.0 系统字族方案（不打包字体文件、无字体切换器）

服务端零第三方依赖，只需要 **Node.js 18+**，一条命令即可启动；页面同时适配桌面与手机浏览器。
界面采用 Inkline 设计系统（`public/assets/tokens.css`），底部为 Inkline 实体导航栏（solid）共 5 项：设备 · 文件 · 转发 · 信息 · 设置——贴底通栏、顶部 1px 分隔线、无圆角无阴影，图标 22px 在上、标签 11px 在下，选中项以主色加粗并带 18×3 单下划线滑块。
安卓 App 内界面延伸到屏幕底部：系统手势小横条悬浮在页面之上，滚动内容可从横条下方穿过，实体导航栏与底部留白按实际手势条高度自动避让。

安卓 App 首次启动会弹出授权引导：授予「所有文件访问权限」后共享整个内部存储目录（`/storage/emulated/0`），下载文件直接保存到系统公共 `下载` 目录（`/storage/emulated/0/Download`）；选择「暂不」则仅共享应用专属「共享」目录，下次启动会再次提醒，也可在系统设置中随时开启。

| 设备页 | 转发页 |
| --- | --- |
| ![设备页](docs/screenshots/devices.png) | ![转发页](docs/screenshots/chat.png) |

<p align="center"><img src="docs/screenshots/chat-mobile.png" alt="手机端转发页" width="300"></p>

---

## 快速开始

```bash
# 任选其一
node server.js
./start.sh              # Linux / macOS
start.bat               # Windows
```

启动后终端会打印本机访问地址、局域网地址、随机网址、配对码和目录：

```
  局域网传输 v2.0.2 已启动
  设备名称：my-pc
  配对码：026411
  本机访问：http://127.0.0.1:47890/
  局域网地址：http://192.168.1.8:47890/
  随机网址：http://192.168.1.8:47890/r/<token>/
  共享目录：/home/me/LanTransferHub-Share
  保存目录：/home/me/LanTransferHub-Downloads
```

- 在本机浏览器打开 `http://127.0.0.1:47890/` 即可看到完整界面。
- 要在**另一台设备**上打开页面（无需安装任何东西）：
  1. 在对方设备上再启动一个局域网传输实例（`node server.js --name 我的手机 --port 47890`），然后两端"配对"；或
  2. 把本机页面上的**随机网址**发给同一局域网内的设备，用浏览器直接打开（打开的是本机界面，可用于浏览本机共享的文件）。
- Windows 首次启动时请在防火墙弹窗中勾选"专用网络"并允许访问，否则其它设备连不上 47890/47891 端口。

### 启动参数

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `--port <n>` | `47890` | HTTP 服务端口（同时也是对端配对时填写的端口） |
| `--disco-port <n>` | `47891` | UDP 自动发现端口，同一局域网内各设备需一致 |
| `--name <名字>` | 主机名 | 本机显示名称（最多 32 字） |
| `--share <目录>` | `~/LanTransferHub-Share` | **共享目录**：允许其它设备浏览、下载的根目录 |
| `--downloads <目录>` | `~/LanTransferHub-Downloads` | 下载文件的保存目录 |
| `--data <目录>` | `~/.lan-transfer-hub` | 配置、配对信息、消息记录与图片的存储目录 |
| `--host <地址>` | `0.0.0.0` | 监听地址 |
| `--concurrency <n>` | `2` | 同时进行的下载任务数（1–8） |
| `--no-discovery` | 关闭 | 不启动 UDP 自动发现（只能手动填写 IP 配对） |
| `--no-shutdown` | 关闭 | 禁止页面上的"停止服务"接口 |

也可以用环境变量：`LTH_PORT`、`LTH_DISCO_PORT`、`LTH_NAME`、`LTH_SHARE`、`LTH_DOWNLOADS`、`LTH_DATA`、`LTH_CONCURRENCY`、`LTH_NO_DISCOVERY=1`、`LTH_NO_SHUTDOWN=1`。

## 安卓 App（APK）

本仓库已内置完整安卓工程 `android/`（WebView 壳 + 内嵌 nodejs-mobile 本地服务，界面与上方网页版完全一致：Inkline 实体导航栏、「局域网传输」命名、黑底白色闪电图标）。

- **直接安装**：从 GitHub [Releases](../../releases) 下载 `lan-transfer-2.0.2.apk`（标签「局域网传输-2.0.2.apk」）（包名 `com.lwj.lantransfer`，versionCode 22，仅 `arm64-v8a`，minSdk 24 / targetSdk 34）。发布包使用项目正式签名密钥（与私有 `keys` 仓库 `lan-transfer-hub/lth-release.keystore` 一致）签名，覆盖旧版 2.0.x 安装不会丢失数据。
- **端口避让**：安卓端默认尝试 HTTP 47890 端口；若被旧版 App 或其它进程占用，会自动顺延选择可用端口并把实际端口写入端口文件，WebView 校验为本服务页面后才加载，避免误连旧版悬浮导航栏页面。
- **自行构建**（需 JDK 17、Android SDK build-tools 34.0.0 / platform android-34、NDK r25c、`nodejs-mobile-cordova@0.4.3` 的 `libnode.so`）：

  ```bash
  # 密钥请从私有 keys 仓库下载到本机仓库外目录，切勿提交到本公开仓库
  export LTH_KS=/path/to/lth-release.keystore
  export LTH_KS_PASS="$(cat /path/to/keystore.pass)"
  python android/build-apk.py
  ```

  产物默认输出到 `release/局域网传输-2.0.2.apk`（该目录已被 `.gitignore` 忽略），脚本会生成 `nodejs-project-manifest.txt` 精确文件清单供安卓端逐文件释放（避免 `AssetManager.list()` 把 `.js` 文件误判为目录），并自动校验 badging、签名证书指纹（`f407ffb3…`）以及全部内嵌文件与清单、仓库源码逐字节一致。
- **已知限制**：内嵌运行时为 Node 12.19（入口 `android/nodejs/main.js` 已补齐 `crypto.randomInt`）；`libnode.so` 为 4KB 页对齐，Android 15 16KB 页机型可能不兼容。

### 在手机上运行

- **Android（Termux）**：安装 Node.js（`pkg install nodejs-lts`）后把本项目拷入手机，执行 `node server.js --name 我的手机`，用手机浏览器打开 `http://127.0.0.1:47890/`。
- **iPhone / 其它设备**：保持一台设备常驻运行局域网传输，其它设备直接用浏览器打开它的**随机网址**即可浏览并下载文件；若要双向互传文件或互发消息，在另一台设备上也运行一个实例并配对。

---

## 功能说明

### 设备页

- **本机设备**：平台、版本、6 位配对码（对方输入即可配对）、局域网地址、随机网址、共享目录、保存目录；"重新生成随机网址"会让旧链接立即失效。
- **我的设备**：已配对设备列表，可"浏览文件"或"解除配对"；在线状态每 4 秒探测一次。
- **附近设备**：同一局域网内自动出现，点"配对"后输入对方屏幕上的 6 位配对码；一次配对，双向互访。
- **手动连接**：填写对方 IP + 端口 + 配对码，适合跨网段或关闭了自动发现的场景。

### 文件页

- 选择已配对设备，浏览对方的**共享目录**；支持面包屑导航、返回上级、刷新、当前目录内搜索。
- 文件列表显示名称、大小、修改时间、类型图标，按"文件夹优先 + 名称自然排序"排列。
- 点击"下载"加入队列：默认 2 个任务并发，其余排队；实时显示进度、速度、剩余时间。
- 下载采用 `.part` 临时文件 + HTTP Range 续传：网络中断自动重试（最多 6 次，指数退避），取消后再次下载会从断点继续；完成后原子重命名，遇到重名自动保存为 `文件名 (1).ext`。
- 传输抽屉支持：查看进行中 / 已完成 / 失败任务，取消、重试、清除已完成、打开保存文件夹。

### 信息页 / 归档 / 设置页（合并自「信息管理」模块）

- **信息页**：卡片式收藏文本、链接、图片（支持按行列切块 / 自由裁剪拆分）；顶部一行依次为「信息」页签、搜索框、「归档」页签（三者等高），搜索同时过滤信息与归档；按类型筛选（全部 / 文本 / 链接 / 图片 / 快递 / 代金券）；添加键固定悬浮在底部居中（实体导航栏上方）。
- **截图识别（OCR）**：上传或粘贴截图，自动提取快递公司、单号、收货人、地址，或代金券面额 / 有效期 / 适用渠道；引擎（tesseract.js）与中文语言包按需从 CDN 加载，首次约 1.7MB，失败可手动粘贴识别文字。
- **物流查询**：点击快递卡片上的单号胶囊查看轨迹（需在 App 内，通过原生桥接请求）。
- **归档**：信息页顶部可切换到归档；归档内容可恢复或彻底删除。
- **设置页**：外观（日间 / 夜间 / 跟随系统 / 日落日出；字体统一 Inkline 系统字族栈 `Helvetica Neue / Roboto / PingFang SC / Noto Sans CJK SC`）、信息页筛选项开关、类型 / 平台 / 账号选项管理、数据导入导出与清空、坚果云 WebDAV 备份（测试 / 上传 / 恢复；上传时自动创建云端不存在的目录）。

> 信息数据保存在浏览器 / WebView 的 `localStorage`（键 `info-hub-v1`），与传输记录相互独立；换设备请用设置页「导出 / 导入」或坚果云备份迁移。

### 转发页（新增）

- 左侧（手机端为顶部横条）列出所有已配对设备及最近一条消息、未读数；未读总数显示在顶部"转发"页签角标。
- 支持发送：
  - **文字**：最多 20000 字，保留换行；`Enter` 发送，`Shift+Enter` 换行（中文输入法组合输入时不会误发送）。
  - **图片**：PNG / JPG / GIF / WebP / BMP，单张 ≤ 10 MB；点图片按钮选择，或直接在输入框 `Ctrl+V` 粘贴截图；发送前可预览、移除。
- 收到消息后：未读角标 + 会话高亮；打开会话自动标记已读。
- 消息气泡：发送方右侧渐变、接收方左侧白色；显示时间、送达状态（发送中 / 已送达 / 发送失败·可重试）、复制文字、保存图片、删除、清空会话。
- 图片支持点击大图预览（关闭按钮 / 点击遮罩 / `Esc`）。
- 对方离线时消息仍会保存在本机并标记"发送失败"，对方上线后点"重试"即可补发。
- 会话记录与图片保存在 `--data` 目录（每个会话最多保留 500 条）。

---

## 与原版 FlashLink 的功能对照

| 原版功能 | 复刻情况 |
| --- | --- |
| Android WebView 壳 + 内置本地 HTTP 服务（47890） | ✅ 跨平台 Node.js 服务 + 浏览器界面（桌面 / 手机通用） |
| UDP 47891 自动发现（`FLASHLINK_DISCOVER_V1` / `FLASHLINK_ANNOUNCE_V1`） | ✅ 协议兼容，可和原版设备互相发现 |
| 6 位配对码、`/peer/pair` 双向令牌、Bearer 鉴权 | ✅ 同协议同字段，配对码错误 5 次锁定 60 秒 |
| 文件浏览 `/peer/list`、下载 `/peer/download`、Range 断点续传 | ✅ 含 206 / 416、`Content-Range`、`Accept-Ranges` |
| 下载队列（并发 2、进度 / 速度 / ETA、取消、重试、清除） | ✅ 并增强为自动续传与失败重试 |
| 本机令牌 `X-Local-Token`、随机网址 `/r/<token>/`、重新生成 | ✅ 行为一致，旧网址立即失效 |
| 页面：设备 / 文件 / 传输抽屉 | ✅ 沿用原版视觉与交互 |
| "打开保存文件夹" | ✅ 桌面环境可用（Windows / macOS / Linux） |
| "重新生成随机网址后跳转新链接" | ✅ |
| 导出内置 Windows 电脑端 / Android APK 卡片 | ➖ 不适用：Web 版无需分发安装包，其它设备用浏览器打开即可 |
| 浏览整机存储（Android 所有文件访问权限） | ✅ 安卓 App 首次启动引导授予「所有文件访问权限」，授权后共享手机内部存储根目录（整机目录）；未授权时退回应用专属「共享」文件夹。桌面端用 `--share /`（Linux/macOS）或 `--share C:\`（Windows）放开整个磁盘 |

---

## 协议与 API

### 端口与发现

- TCP `47890`：HTTP 页面、本机 API、设备间接口。
- UDP `47891`：每 3 秒向广播地址发送 `FLASHLINK_DISCOVER_V1` 与 `FLASHLINK_ANNOUNCE_V1 {"v":1,"id","name","platform","port"}`；收到 `DISCOVER` 时单播回复 `ANNOUNCE`。发现结果 15 秒内有效。

### 配对流程

1. B 调用 `POST /api/peers/pair {host, port, code}`。
2. B 生成 `reverseToken`，向 A 的 `POST /peer/pair` 发送 `{code, reverseToken, listenPort, client:{id,name,platform}}`。
3. A 校验 6 位配对码（常数时间比较、按 IP 限速），保存 B 并返回 `{token, device, port}`。
4. 之后 B 访问 A 用 `Authorization: Bearer <token>`，A 访问 B 用 `Authorization: Bearer <reverseToken>`。

### 本机 API（需要 `X-Local-Token`：本机页面用 localToken，随机网址页面用 webToken）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/state` | 本机信息、配对码、地址、随机网址、已配对 / 附近设备 |
| POST | `/api/peers/pair` | 主动配对 `{host, port, code}` |
| POST | `/api/peers/remove` | 解除配对 `{id}` |
| POST | `/api/remote/list` | 浏览对方目录 `{peerId, path}` |
| POST | `/api/pull` | 加入下载 `{peerId, path, name, size}` |
| GET | `/api/transfers` | 下载任务列表 |
| POST | `/api/transfers/cancel` | 取消任务 `{id}` |
| POST | `/api/transfers/clear` | 清除已结束任务 |
| GET | `/api/messages/threads` | 会话列表与总未读数 |
| GET | `/api/messages?peerId=&read=1` | 某个会话的消息（`read=1` 同时标记已读） |
| POST | `/api/messages/send` | 发送 `{peerId, kind:"text", text}` 或 `{peerId, kind:"image", dataUrl, name}` |
| POST | `/api/messages/retry` | 重发失败消息 `{id}` |
| POST | `/api/messages/read` | 标记会话已读 `{peerId}` |
| POST | `/api/messages/delete` | 删除消息 `{ids:[...]}` |
| POST | `/api/messages/clear` | 清空会话 `{peerId}` |
| GET | `/api/messages/image/<id>` | 读取图片（需令牌） |
| POST | `/api/web-link/rotate` | 重新生成随机网址 |
| POST | `/api/open-folder` | 打开保存目录 |
| POST | `/api/shutdown` | 停止服务 |

### 设备间接口（`/peer/*`，除 `/pair` 外均需 Bearer 令牌）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/peer/pair` | 配对握手（校验配对码） |
| GET | `/peer/ping` | 在线探测 |
| GET | `/peer/list?path=` | 列出共享目录（返回 `{path, parent, entries}`） |
| GET/HEAD | `/peer/download?path=` | 下载文件（`Range` 续传，支持 206 / 416） |
| POST | `/peer/messages` | **新增**：接收文本 / 图片消息（`kind=text` 或 `kind=image`） |

### 安全设计

- 所有 API 必须携带会话令牌；本机令牌只对来自本机地址的请求生效，远程只能用随机网址对应的 `webToken`；令牌比较使用常数时间比较。
- 配对码 6 位数字、常数时间校验；同一 IP 连续错误 5 次锁定 60 秒（`429 LOCKED` + `Retry-After`）。
- 共享目录使用虚拟路径（`/a/b`），拒绝 `..`、NUL、超长路径；解析后做真实路径校验，符号链接无法逃逸共享目录；目录列表隐藏符号链接。
- 图片仅接受 PNG / JPG / GIF / WebP / BMP，按文件魔数校验，单张 ≤ 10 MB；不接受 SVG（避免脚本注入）；图片响应固定 `Content-Type` + `nosniff`，文件名不使用用户输入作为存储路径。
- 页面设置严格 CSP（`default-src 'self'`、禁止内联脚本与 iframe）、`X-Frame-Options: DENY`、`Referrer-Policy: no-referrer`；所有动态内容做 HTML 转义。
- 配置、配对令牌与消息文件权限为 `0600`（位于 `--data` 目录）。

---

## 目录结构

```
lan-transfer-hub/
├── server.js            # 入口：HTTP 服务、静态页面、路由、启动输出
├── lib/
│   ├── config.js        # 启动参数、设备 ID / 配对码 / 令牌持久化
│   ├── hub.js           # 设备发现、配对、在线探测、/peer 接口、文件列表与下载服务
│   ├── transfers.js     # 下载队列：并发、断点续传、重试、取消
│   ├── messages.js      # 文本 / 图片消息：收发、存储、图片校验
│   ├── store.js         # peers / messages JSON 持久化
│   ├── discovery.js     # UDP 47891 自动发现
│   ├── http-client.js   # 轻量 HTTP 客户端（JSON 与流式下载）
│   └── util.js          # 路径安全、校验、响应工具
├── public/
│   ├── index.html       # 页面结构（设备 / 文件 / 转发 / 信息 / 设置）
│   └── assets/          # app.js / styles.css / info.js / info.css / tokens.css / fonts
├── tests/e2e.mjs        # 端到端测试（真实双实例互传）
├── docs/screenshots/    # 界面截图
├── start.sh / start.bat # 启动脚本
└── package.json
```

## 测试

```bash
npm test
```

端到端测试会在本机启动两个真实实例（不同端口、共享 UDP 发现端口），依次验证：

1. UDP 自动发现（双向）
2. 配对：错误码 401、禁止与本机配对、正确码配对、双向保存、在线状态
3. 远程目录浏览：排序、子目录、根路径、路径穿越拒绝、未配对 404
4. 下载：预置断点半文件后续传（SHA-256 校验）、小文件、4 任务并发 + 排队 + 取消、重名自动改名
5. 文本转发：送达、未读 / 已读、回复、方向与顺序、空文本拒绝
6. 图片转发：送达、字节一致、文件名 / MIME、无令牌 403、伪造图片与 SVG 拒绝
7. 删除消息同步清理图片文件、清空会话不影响对方
8. 随机网址：页面注入令牌、无令牌 403、错误网址 403、轮换后旧链接失效、静态资源穿越拒绝
9. 解除配对后无法再访问
10. 配对码连续错误 5 次触发 429 锁定
11. 停止服务接口使进程退出

### 界面验证

已使用 Chromium 走通完整界面流程（配对 → 浏览 → 下载 → 发文字 → 发图片 → 未读角标 → 图片预览 → 手机端布局 → 随机网址页面），无控制台错误，桌面端与 390×844 手机端均无横向溢出。

## 已知限制

- 截图识别（OCR）需要联网下载识别引擎与语言包；页面 CSP 仅放行 npmmirror / unpkg / jsDelivr / projectnaptha 等必要域名。
- 物流自动查询与坚果云 WebDAV 在浏览器里受跨域限制，需在安卓 App 内通过原生桥接使用（设置页会给出提示）。
- 下载队列保存在内存中，服务重启后"传输列表"清空（已下载的文件和 `.parts` 断点仍保留在磁盘）。
- 消息通过 1.3 秒轮询刷新，不是 WebSocket 实时推送；局域网内延迟感知很低。
- "打开保存目录"依赖桌面环境（`xdg-open` / `open` / `explorer`），无桌面环境（如服务器、Termux）会提示失败，不影响文件已保存。
- 自动发现依赖 UDP 广播；部分企业 Wi-Fi 会隔离客户端（AP Isolation）或屏蔽广播，此时请用"手动连接"填写 IP 与端口。
- 同一台机器运行多个实例时，手动配对请填写 `127.0.0.1` 与各自端口；本机地址不允许与自己配对。
