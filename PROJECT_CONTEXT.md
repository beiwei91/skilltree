# SkillTree 项目背景

个人学习工具，采用 React、TypeScript、Vite、Dexie 和 Zustand。技能依赖图使用 React Flow 与 Dagre，排期可离线运行。AI 和远程仓库功能按需使用。

## 数据边界

- 一份源码服务本机和静态部署。仓库内不保存用户画像、学习目标、计划、笔记、学习记录或真实备份。
- 只有未初始化的本机工作区可读取可选的 local-data/plan.json。这个文件是只读初始数据，和日常工作区分开维护。对不存在的文件返回空白界面。
- 日常数据存放在当前来源的 IndexedDB 中。保留 SkillTree 数据库、current 与 history 表和 local 主键。跨设备或端口需手动迁移。
- 使用 src/repositories 进行读写及迁移。更新前备份，禁止清空浏览器存储或通过模板重建已有工作区。
