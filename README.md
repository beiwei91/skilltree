# SkillTree · 技能树

技能树画布和列表支持直接完成节点，也能复制学习提示词，向外部 AI 获取针对该节点的讲解、练习与分次计划。

个人学习规划工具。Windows 桌面版和 Web 版共用 React + TypeScript + Vite 界面。运行、规划、记笔记和备份均不要求登录或 AI 密钥。

## 2.2.0 正式版

首页通过「推荐安排」预览当天可加入的技能与逾期任务。设置中的「跨端同步 · WebDAV」可手动合并学习数据。两项操作均需确认。完整迁移和离线备份仍使用 JSON。

同步需 HTTPS WebDAV 文件地址、Basic 认证、支持 GET 和 PUT、遵守 If-Match 与 If-None-Match 并返回强 ETag。服务器须按客户端来源允许跨域预检，允许 Authorization、Content-Type、If-Match、If-None-Match 请求头，并向客户端暴露 ETag。建议使用独立的受限账号。仅使用可信服务器。文件上限 20 MiB，ST01 格式使用随机盐、PBKDF2-SHA256（600000 次）和 AES-256-GCM。接入真实数据前先用空白工作区验证服务器配置。

## 自动检查更新

2.1.4 起，Windows 和 Android 启动后自动检查更新，前台每 6 小时复查，后台不常驻。同一版本每次运行只自动提示一次。手动入口在设置页。Web 沿用 PWA 更新机制。检查仅访问公开发布信息，不发送工作区内容。

Android 2.2.0 优先读取主分支 android/latest.txt，首行为三段式版本号，后续为更新说明。清单缺失或请求失败时，从 GitHub Releases 最近 50 条中查找 android-v版本号 正式标签，校验附件地址和名称 SkillTree-版本号-android.apk，按数字比较版本。Windows 沿用 v版本号 与 latest.json。两个平台的安装包必须分别发布，保留 Windows 最新正式版入口。使用 `node scripts/test-desktop-updates.mjs` 验证桌面生产页面与模拟 Tauri 调用，Android 测试使用模拟更新响应和触摸事件。

## Android 手机端

[下载 SkillTree 2.2.0 APK](https://github.com/beiwei91/skilltree/releases/download/android-v2.2.0/SkillTree-2.2.0-android.apk) · [发布说明与 SHA256](https://github.com/beiwei91/skilltree/releases/tag/android-v2.2.0)

支持 Android 8.0 及以上，需较新的 Android System WebView。内置离线页面，首次使用无需连接电脑。数据保存在应用内的 IndexedDB，与 Web、Windows 分开。迁移请使用完整 JSON 备份。清除应用数据或卸载前请另存备份。

### Android 构建与发布

使用 PowerShell 7.4+、JDK 17+、Android SDK Platform 35 与 Build Tools 35.0.0。安装 npm 依赖并设置 ANDROID_HOME 后，运行 `npm.cmd run build:android` 可单独检查手机页面。正式构建运行 `./scripts/android.ps1`，也可传入 -Tools 和 -Platform 指定两个 SDK 子目录。脚本使用仓库外的签名目录（默认 `~/.android/skilltree-release`），其中 release.p12 为单密钥 PKCS12，password.dpapi 由当前 Windows 用户用 `Read-Host -AsSecureString | ConvertFrom-SecureString` 生成。请将密钥和密码另行安全备份，换机时需重新保护密码。

Android 版本单独维护。升级时修改 AndroidManifest.xml 的 versionName 并递增 versionCode，打包脚本从清单读取版本。沿用包名、签名密钥和 WebView 本地来源。执行 `node scripts/test-android.mjs <签名APK路径>` 用独立浏览器检查包内资源和模拟文件读写，另在设备检查安装、文件选择和升级。只上传最终 SkillTree APK 和 SHA256.txt 到 android-v版本号 Release，设 make_latest 为 false，保留桌面更新入口。确认 APK 已公开可下载后再更新主分支 android/latest.txt，避免提前提示不可用版本。

## Windows 桌面版 2.2.0

[下载 Windows x64 安装包](https://github.com/beiwei91/skilltree/releases/download/v2.2.0/SkillTree_2.2.0_x64-setup.exe) · [发布说明与 SHA256](https://github.com/beiwei91/skilltree/releases/tag/v2.2.0)

桌面版支持「学习目标 → 子技能树 → 节点 → 任务」。从学习目标归入已有路线，或通过 AI 拆解目标。技能树中点节点旁的星光按钮可单独修改该节点，点「AI 优化路线」可调整整棵树。两种入口都能就地复制需求、粘贴 JSON、预览和确认。完整操作见[使用说明](使用说明.md)。

沿用原有 SQLite、IndexedDB 和备份容器。旧路线没有 goalId 时按独立路线读取，无需重建。新目标及关联字段需要 2.1 或更高版本，安装前建议将 2.0 完整备份另存到应用目录之外。下方 GitHub 链接指向最近公开发布的正式版。

运行 x64 安装程序，安装后从开始菜单打开 SkillTree。无需启动本地服务器。电脑缺少 WebView2 时，安装程序需要联网获取运行时。[下载最新正式版](https://github.com/beiwei91/skilltree/releases/latest)。2.0.0 用户需手动覆盖安装一次。2.0.1 起可在设置中检查更新。更新包使用 Tauri 签名，尚未配置 Windows Authenticode 证书。

桌面版使用 Tauri 2 和 SQLite，文件位于 `%LOCALAPPDATA%\com.beiwei91.skilltree\skilltree.sqlite3`。工作区和历史快照在同一数据库，安装目录不含学习数据。桌面版不读取 Web 的 IndexedDB 或 local-data。两端使用设置中的完整 JSON 备份迁移，恢复会覆盖目标工作区，先导出目标数据。

开发构建需要 Node.js、Rust 和 Windows C++ 工具链。安装依赖后运行 `npm.cmd run desktop`，安装程序生成在 `src-tauri/target/release/bundle/nsis/`。桌面前端单独输出到 desktop-dist，不启用 PWA。原生测试使用 `cargo test --release --manifest-path src-tauri/Cargo.toml`，先执行 `npm.cmd run build:desktop` 准备资源。

### 发布桌面更新

桌面端优先检查 Releases 的 latest.json。连接失败时通过 GitHub API 查询最新正式版及清单附件。发布时保留 v版本号 标签、latest.json 和签名安装包的标准名称，两个通道共用同一公钥和版本校验。

同步修改 package.json、package-lock.json、src-tauri/Cargo.toml、Cargo.lock 和 tauri.conf.json 版本。正式发布者在本机将 TAURI_SIGNING_PRIVATE_KEY 指向与内置公钥配对的仓库外私钥，按需设置 TAURI_SIGNING_PRIVATE_KEY_PASSWORD。禁止上传私钥。执行 `npm.cmd run desktop` 后执行 `node scripts/release.mjs "更新说明"`，核对 release/v版本号 下的安装包、.sig、latest.json 和 SHA256.txt，全部附加到 GitHub 相同 v版本号的正式 Release，最后标记为最新。只有发布正式版才会触发新版提示。自行开发无私钥可用 `npx tauri build --no-bundle`。

## Windows 上使用 Web 版

1. 安装 Node.js 22.12 或更高版本，包含 npm。首次安装依赖需要联网。
2. 双击 `install.cmd` 安装并构建。当前已安装并有 dist 的工作目录可跳过这一步。
3. 双击 `start.cmd`，打开 [技能树](http://localhost:4173/)。脚本自动检查缺失的依赖与构建，保持窗口开启即可。按 Ctrl+C 停止。未自动打开时手动访问链接。
4. 首次使用可新建路线或导入备份。有本机初始化文件时可先预览再启用。
5. 每周在设置中导出一次完整 JSON，存放到独立位置。

脚本使用固定端口 4173。重复启动会识别已运行的实例，其他程序占用则提示退出。不要随意换用 IP、端口、浏览器或无痕模式。打开后数据为空时，先确认访问地址和浏览器配置。脚本只提供 dist 中的静态文件。源代码更新后请重新运行 `npm.cmd run build` 并刷新。请勿双击 index.html。

## 手机与部署

- 在可信局域网内关闭原启动窗口并双击 `lan.cmd`。手机连接同一 Wi-Fi，使用控制台显示的电脑 IPv4 地址加 4173 端口。按需允许 Windows 专用网络入站，避免暴露到公网。网络隔离会阻止访问。
- 手机端独立存储。可用完整备份手动迁移，覆盖前先备份目标设备。局域网 HTTP 通常无法使用 PWA 安装、系统通知及剪贴板权限。
- 免费静态托管可选 GitHub Pages 或 Cloudflare Pages。构建命令为 `npm ci && npm run build`，发布目录为 `dist`。也可将 dist 内的文件直接上传至静态站点根目录，保持 assets 结构。部署使用 HTTPS，设置 sw.js 与 index.html 每次重新验证。不要上传个人备份或密钥。
- PWA 仅生产构建启用。首次联网打开，等资源加载完毕后刷新一次。Edge 或 Android Chrome 菜单选择安装应用或添加到主屏幕。在同一来源离线打开。更新时先保存编辑内容，重新联网刷新。浏览器可能回收存储。

## 数据与代码分离

- 仓库仅提供空白工作区。默认偏好位于 src/config/defaults.ts，初次创建逻辑位于 src/data/empty.ts，更新默认值不会重写已有工作区。
- 任务、路线、学习记录、笔记、偏好和快照由 src/repositories 统一存入浏览器 IndexedDB。浏览器、主机名、协议或端口变化时会使用独立存储。构建和 Git 更新不需要接触学习数据。
- 使用「设置 → 完整 JSON 备份」迁移当前工作区。恢复前先另存目标工作区。只交换部分类型时使用分类数据包，计划增量更新走助手页的 JSON 校验和预览。
- 独立备份请另存到仓库外。不要将个人文件放进 public 或 src，即使被 Git 忽略，构建工具仍可能打包这些文件。public/plan.example.json 是格式示例，不会在启动时加载。
- 升级前备份，在同一地址重新部署。若数据结构变化，先在仓储层提供版本迁移并测试旧版备份。清理站点数据会同时删除本地快照。

### 本地初始化与提交保护

- 只维护一份源码。可将完整备份格式的初始计划存为 local-data/plan.json。此目录由 Git 忽略，不能放进 public、src 或 dist。普通克隆不含任何个人计划。
- start.cmd 使用固定的 http://localhost:4173/。应用始终优先加载该来源已有的 IndexedDB。只有无工作区时才预览可选的本地文件，启用后将副本保存到当前浏览器。应用不会回写初始化文件。日常学习进度请定期在设置中导出完整备份。
- 初始化接口仅在本机启动模式提供，要求同源 POST，响应不缓存。能使用本机服务的其他本机用户也可能查看此文件。共享电脑可移走该文件。局域网模式、静态部署和开发服务器不提供此接口。
- 新克隆可运行 git config --local core.hooksPath .githooks 启用额外检查。提交检查索引，推送检查待发送提交的全部文件路径。忽略规则和钩子无法识别复制到普通源码中的隐私文本。提交前仍需审阅差异。
- 更新时使用 git pull --ff-only，按需执行 npm ci 和 npm run build，再重启服务。不要使用 git clean -x 或清空整个目录。换浏览器或从其他端口迁移时，先在原地址导出，再在目标地址恢复。

## 冒险模式

在右上角切换到冒险模式，首页会显示行星山谷和学习伙伴。探索地图和技能树使用星空背景。可用右上角的太阳或月亮图标切换深浅色。

## 目标路线图

学习目标页可查看子树之间的前后关系，点击路线进入子树。绿色为激活，蓝灰色为锁定，琥珀色为暂停。AI 排期与手动选课只使用激活路线，独立任务仍可使用。

## AI 规划助手

没有路线时，可直接在首页输入学习目标，点击「用 AI 创建路线」进入助手。首页不会自动向模型发送信息。已经有路线时，可从导航栏进入助手创建更多路线。

从零开始时先用「创建学习路线」生成技能节点和前置关系，确认后再用「生成学习计划」安排每天的任务。已有计划可直接选「调整现有计划」。可以复制需求给外部 AI，再将回复粘回，核对技能树和每日任务的变化后确认。详见[使用说明](使用说明.md#ai-和表格)。

## 开发与验收

```powershell
npm.cmd ci
npm.cmd run dev
npm.cmd run schema
npm.cmd run lint
node scripts/test-ignore.mjs
npm.cmd test
npm.cmd run build
npm.cmd run e2e
```

构建首先运行严格 TypeScript 检查。E2E 使用 Microsoft Edge，自行启停 4181 与 4193 端口的测试服务。可设置 BROWSER_CHANNEL 指向其他已安装的兼容 Chromium 渠道。开发端口、测试配置文件和日常使用地址的数据相互独立。

- [中文使用说明](使用说明.md)
- [计划 Schema](public/plan.schema.json) · [格式示例](public/plan.example.json)
