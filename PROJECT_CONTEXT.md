# SkillTree 项目背景

2.2.0 的今日建议由 src/services/today.ts 生成，沿用现有任务、节点、分段及记录模型。可选 WebDAV 同步由 src/services/sync.ts 校验并合并条目，src/components/Sync.tsx 提供预览与确认。读取远端数据不会直接写库，提交仍走 change 和仓储。同步文件只含 schemaVersion、items、awards，设备偏好、计时、快照及连接凭据不参与同步。Android 的设备消息与文件导出使用独立端口。

2.1.4 起由 src/stores/updates.ts 协调原生应用更新检查。Windows 调用已有 Tauri 命令，Android 按独立标签匹配 APK，版本号来自 AndroidManifest.xml。检查状态只在内存中保存，Web 不启动检查。

Android 从 2.1.2 起使用 android/MainActivity.java 加载 APK 内置的 android-dist，固定来源为 https://appassets.androidplatform.net。共用 Web 仓储和校验，存储独立，不注册 PWA，不读取本机初始化文件。导出通过仅交给本地首页的消息端口写入用户选定的文件。

2.0 起同时提供 Web 与 Windows 桌面版。桌面生产构建使用 Vite desktop 模式，通过 src/repositories/sqlite.ts 调用 src-tauri 的固定命令。SQLite 工作区和快照独立于浏览器，沿用同一份 Zod 数据校验与 JSON 备份格式。下方 IndexedDB 与本地初始化约定适用于 Web 版。

个人学习工具，采用 React、TypeScript、Vite、Dexie 和 Zustand。技能依赖图使用 React Flow 与 Dagre，排期可离线运行。AI 和远程仓库功能按需使用。

2.1 将「目标」作为独立条目，路线通过可选 goalId 归组，路线 deps 用于子树前置关系。旧数据缺省即独立路线。无需升级数据库表或回填旧记录。src/services/reshape.ts 生成节点结构变更，手动和 AI 两个入口共用预览、版本校验及快照写入机制。

## 数据边界

- 一份源码服务本机和静态部署。仓库内不保存用户画像、学习目标、计划、笔记、学习记录或真实备份。
- 只有未初始化的本机工作区可读取可选的 local-data/plan.json。这个文件是只读初始数据，和日常工作区分开维护。对不存在的文件返回空白界面。
- 日常数据存放在当前来源的 IndexedDB 中。保留 SkillTree 数据库、current 与 history 表和 local 主键。跨设备或端口需手动迁移。
- 使用 src/repositories 进行读写及迁移。更新前备份，禁止清空浏览器存储或通过模板重建已有工作区。
