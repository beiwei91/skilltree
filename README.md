# SkillTree · 技能树

个人学习规划 Web 应用。React + TypeScript + Vite，使用 IndexedDB 保存在本机。运行、规划、记笔记和备份均不要求登录或 AI 密钥。

## Windows 快速使用

1. 安装 Node.js 22.12 或更高版本，包含 npm。首次安装依赖需要联网。
2. 双击 `install.cmd` 安装并构建。当前已安装并有 dist 的工作目录可跳过这一步。
3. 双击 `start.cmd`，打开 [技能树](http://localhost:4174/)。脚本自动检查缺失的依赖与构建，保持窗口开启即可。按 Ctrl+C 停止。未自动打开时手动访问链接。
4. 从空白工作区开始，按需要创建路线、添加任务或在设置中导入备份。
5. 每周在设置中导出一次完整 JSON，存放到独立位置。

脚本使用固定端口 4174。重复启动会识别已运行的实例，其他程序占用则提示退出。不要随意换用 IP、端口、浏览器或无痕模式。打开后数据为空时，先确认访问地址和浏览器配置。脚本只提供 dist 中的静态文件。源代码更新后请重新运行 `npm.cmd run build` 并刷新。请勿双击 index.html。

## 手机与部署

- 在可信局域网内关闭原启动窗口并双击 `lan.cmd`。手机连接同一 Wi-Fi，使用控制台显示的电脑 IPv4 地址加 4174 端口。按需允许 Windows 专用网络入站，避免暴露到公网。网络隔离会阻止访问。
- 手机端独立存储。可用完整备份手动迁移，覆盖前先备份目标设备。局域网 HTTP 通常无法使用 PWA 安装、系统通知及剪贴板权限。
- 免费静态托管可选 GitHub Pages 或 Cloudflare Pages。构建命令为 `npm ci && npm run build`，发布目录为 `dist`。也可将 dist 内的文件直接上传至静态站点根目录，保持 assets 结构。部署使用 HTTPS，设置 sw.js 与 index.html 每次重新验证。不要上传个人备份或密钥。
- PWA 仅生产构建启用。首次联网打开，等资源加载完毕后刷新一次。Edge 或 Android Chrome 菜单选择安装应用或添加到主屏幕。在同一来源离线打开。更新时先保存编辑内容，重新联网刷新。浏览器可能回收存储。

## 数据与代码分离

- 应用只初始化空白工作区。默认偏好位于 src/config/defaults.ts，初次创建逻辑位于 src/data/empty.ts，更新默认值不会重写已有工作区。
- 任务、路线、学习记录、笔记、偏好和快照由 src/repositories 统一存入浏览器 IndexedDB。浏览器、主机名、协议或端口变化时会使用独立存储。构建和 Git 更新不需要接触学习数据。
- 使用「设置 → 完整 JSON 备份」迁移当前工作区。恢复前先另存目标工作区。只交换部分类型时使用分类数据包，计划增量更新走助手页的 JSON 校验和预览。
- 请把导出文件放在代码仓库外。不要将个人文件放进 public 或 src，即使被 Git 忽略，构建工具仍可能打包这些文件。public/plan.example.json 是格式示例，不会在启动时加载。
- 升级前备份，在同一地址重新部署。若数据结构变化，先在仓储层提供版本迁移并测试旧版备份。清理站点数据会同时删除本地快照。

## 开发与验收

```powershell
npm.cmd ci
npm.cmd run dev
npm.cmd run schema
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run e2e
```

构建首先运行严格 TypeScript 检查。E2E 使用 Microsoft Edge，自行启停 4181 与 4193 端口的测试服务。可设置 BROWSER_CHANNEL 指向其他已安装的兼容 Chromium 渠道。开发端口、测试配置文件和日常使用地址的数据相互独立。

- [中文使用说明](使用说明.md)
- [计划 Schema](public/plan.schema.json) · [格式示例](public/plan.example.json)
