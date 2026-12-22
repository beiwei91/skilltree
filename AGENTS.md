# 维护约定

先阅读 README.md 和使用说明.md。增量修改已有功能，提交前更新对应文档和回归测试。

## 数据边界

- 仓库只提供空白初始状态。已有 IndexedDB 永远优先，只有空库可预览用户自行保存的 local-data/plan.json。该目录不能加入 Git、静态资源或 PWA 缓存。禁止更新、构建或清理脚本覆盖它。src/config 仅提供通用偏好，src/data 不保存任何用户样本。测试只使用临时构造的合成条目。
- src/models 负责 Zod 校验和稳定 ID、时间、版本。src/stores 串行提交，src/repositories 负责 Dexie 事务、快照、并发冲突和升级。组件不得直接操作数据库。
- 不得通过构建或 PWA 更新重置工作区。数据结构变化必须提供明确的版本迁移、旧库测试和备份兼容说明。保留删除记录的历史关联。
- 不在仓库、public、构建产物或日志包含个人计划、真实笔记、私有配置、密钥或备份。模型密钥只存于内存。外部数据写入前必须验证，批量调整需要用户确认。
- src/services/scheduler.ts 维护纯排期函数，plan.ts 负责增量交换，excel.ts 负责表格读写。src/pages 与 src/components 负责呈现和交互。

## 验收

按 README 执行 ESLint、Vitest、严格 TypeScript 生产构建与 Playwright。修改计划协议后执行 npm run schema 并审阅差异。提交前检查 git diff --cached 以及 dist 和 public 的实际文件。不要在用户日常浏览器配置中运行自动化测试。
