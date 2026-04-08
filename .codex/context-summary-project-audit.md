# 项目上下文摘要（project-audit）

生成时间：2026-04-07 10:14:13 +0800

## 1. 相似实现分析

- **实现 1**: `apps/server/src/app/build-server.ts`
  - 模式：Fastify 路由插件注册，说明 `server` 正在从单入口拆分为模块化注册。
  - 可复用：`buildServer()` 可作为后续继续拆分 `src/index.ts` 的唯一装配入口。
  - 需注意：当前拆分未收尾，`src/index.ts` 仍保留旧实现和冲突标记。
- **实现 2**: `apps/server/src/team-workflow-read-model.ts`
  - 模式：后端读模型聚合 `OpenClaw`、操作记录、会话、队列任务和 Memory Hub。
  - 可复用：团队工作流的聚合边界已经初步建立，适合作为后续治理语义的收口点。
  - 需注意：审批、阻塞、任务模板等语义仍大量依赖文本推断。
- **实现 3**: `apps/server/src/storage/db.ts` + `apps/server/src/storage/repositories/*.ts`
  - 模式：控制面 SQLite 封装 + repository 分层，并带有从 legacy JSON/JSONL 导入的兼容逻辑。
  - 可复用：`openControlPlaneDb()`、settings/audit/operations/agent-change repository。
  - 需注意：基础设施已存在，但主线接入和本地依赖就绪度还不稳定。
- **实现 4**: `apps/memory-hub/src/index.ts` + `apps/memory-hub/src/provider-factory.ts`
  - 模式：独立服务边界 + provider 工厂，支持 `seed` 与 `postgres` 两种模式。
  - 可复用：Memory Hub 已具备继续产品化的边界形式，不需要再回退到控制面内嵌实现。
  - 需注意：`postgres-provider.ts` 文件体量已很大，且缺少独立测试目录。

## 2. 项目约定

- **命名约定**：代码标识符保持英文，界面文案和多数业务提示已中文化。
- **文件组织**：monorepo 结构为 `apps/web`、`apps/server`、`apps/memory-hub`、`packages/shared`。
- **导入顺序**：大体是外部依赖在前、内部模块在后，但部分文件存在明显复制式导入膨胀。
- **代码风格**：TypeScript + ES module，前端以 hooks 为主，后端以函数式模块和 Fastify 路由为主。
- **工程现实**：根脚本依赖先构建 `shared` 再启动其他包，说明工作区尚有显式构建耦合。

## 3. 可复用组件清单

- `apps/server/src/app/build-server.ts`：Fastify 组装入口。
- `apps/server/src/app/server-utils.ts`：通用请求 ID、分页、审计/操作封装工具。
- `apps/server/src/storage/db.ts`：控制面 SQLite 连接和 migration 初始化。
- `apps/server/src/storage/repositories/settings-repository.ts`：设置仓储和 legacy 导入逻辑。
- `apps/server/src/storage/repositories/operations-repository.ts`：操作记录仓储。
- `apps/memory-hub/src/provider-factory.ts`：记忆平面 provider 选择入口。
- `packages/shared/src/index.ts`：共享 Zod schema 和契约类型。

## 4. 测试策略

- **测试框架**：
  - `apps/server`：`node:test` + `tsx --test`
  - `apps/web`：Playwright E2E
  - `apps/memory-hub`：当前未见独立测试目录
- **测试模式**：
  - `server` 偏集成和 repository 验证
  - `web` 偏整页 E2E
  - `memory-hub` 缺少单元或集成测试入口
- **参考文件**：
  - `apps/server/test/build-server.test.ts`
  - `apps/server/test/team-workflow-read-model.test.ts`
  - `apps/server/test/storage/control-plane-repositories.test.ts`
  - `apps/web/e2e/console.spec.ts`
- **覆盖判断**：
  - 后端基础设施有一定验证
  - 前端缺少 hooks / view model / 组件级测试
  - Memory Hub 缺少针对 provider、compaction、review 的独立回归测试

## 5. 依赖和集成点

- **外部依赖**：
  - `web`：`react`、`vite`、`zod`
  - `server`：`fastify`、`better-sqlite3`
  - `memory-hub`：`fastify`、`pg`
- **内部依赖**：
  - `web` 和 `server` 都依赖 `packages/shared`
  - `server` 同时对接 `OpenClaw runtime` 与 `Memory Hub`
- **集成方式**：
  - 浏览器通过 HTTP / SSE 访问 `server`
  - `server` 再聚合 runtime 数据、控制面存储和 Memory Hub 数据
  - `memory-hub` 独立暴露 API
- **配置来源**：
  - 环境变量：端口、provider、数据库、Memory Hub 地址等
  - 用户目录：`.openclaw` 下的控制面数据、队列任务、会话文件

## 6. 技术选型理由

- **为什么当前方向仍值得继续**：
  - 三平面拆分已经形成雏形：runtime、control plane、memory plane。
  - SQLite 控制面仓储和 Postgres Memory Hub 说明“产品数据”和“记忆数据”边界是清晰的。
  - 前端已经从简单展示页演进为真实控制台。
- **优势**：
  - 共享契约统一、服务边界清楚、Memory Hub 独立性强。
- **劣势和风险**：
  - 文档、实现、构建状态出现漂移。
  - 核心工作流语义仍高度依赖文本解析。
  - 前后端存在契约和类型重复维护。

## 7. 关键风险点

- **主线可运行性**：`apps/server/src/index.ts` 存在未解决冲突标记，直接导致 `server` typecheck 失败。
- **工程治理**：根 `package.json` 没有 `lint` / `format` / CI 入口，仓库中也未见 `.github/workflows`。
- **依赖就绪度**：`server` 的 SQLite 测试运行时缺失 `better-sqlite3` 实际安装，说明本地依赖状态不稳。
- **结构复杂度**：
  - `apps/server/src/index.ts` 3789 行
  - `apps/web/src/views/team-console-view.tsx` 2242 行
  - `apps/web/src/App.tsx` 1636 行
  - `packages/shared/src/index.ts` 1610 行
  - `apps/memory-hub/src/postgres-provider.ts` 1600 行
- **语义稳定性**：审批、阻塞、handoff、state history 仍混用结构化数据和自然语言文本。
- **测试缺口**：前端没有单元测试，Memory Hub 没有独立测试目录，大文件重构风险偏高。
