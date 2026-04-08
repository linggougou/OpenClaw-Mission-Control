# 项目上下文摘要（agent-route-context-expansion）

生成时间：2026-04-08 11:18:44 +0800

## 1. 相似实现分析

- **实现 1**: `apps/server/src/routes/agent-routes.ts:859`
  - 模式：`restart` 路由已接入 `executeAgentActionRoute()`，只把请求体验证、agent 加载、404 和 `operationId` 注入收口到 helper，副作用与响应语义仍保留在路由内部。
  - 可复用：`executeAgentActionRoute()` 的上下文装配边界已经稳定，可继续覆盖相邻动作路由。
  - 需注意：`restart` 的真正业务差异集中在 `getRestartStrategy()`、`executeRestartByStrategy()`、`appendOperationRecord()`、`appendAuditEvent()` 和 memory ingest 链路，不能误抽成通用 helper。
- **实现 2**: `apps/server/src/routes/agent-routes.ts:995`
  - 模式：`restart-verify` 仍是原生路由实现，包含 `existingOperation` 复用、`restartOperationId` 透传和 verification 结果回写。
  - 可复用：失败路径与 operation/audit/memory ingest 的模板和 `restart` 路由同族，可作为后续扩展 helper 的边界样本。
  - 需注意：它比 `restart` 多出已有 operation 复用和 session 级 verification 输出，当前不适合与 `restart` 一起粗暴并到同一 helper。
- **实现 3**: `apps/server/test/agent-apply-route.test.ts`
  - 模式：通过 fake OpenClaw CLI + Fastify 实例做真实请求级回归，验证响应契约和操作记录，不靠源码文本断言替代行为测试。
  - 可复用：`setupFixture()`、`injectJson()`、fake CLI 夹具组织方式适合继续给 `restart` 路由补集成断言。
  - 需注意：测试通过环境变量和临时目录注入运行时上下文，不能污染全局环境。
- **实现 4**: `apps/server/test/agent-rollback-route.test.ts`
  - 模式：通过 `registerOperationsRoutes` 读取操作记录，锁定动作路由成功后的 `operation` 可观测结果。
  - 可复用：`GET /api/operations/:operationId` 的断言方式可以直接迁移到 `restart` 成功/失败分支。
  - 需注意：回归重点是“真实路由链路 + operation 可观测性”，而不是只断言响应状态码。
- **实现 5**: `docs/superpowers/plans/2026-04-07-agent-route-action-context.md` 与 `docs/superpowers/plans/2026-04-07-agent-team-follow-up-context.md`
  - 模式：计划文档遵循统一头部、任务分解、精确文件路径、验证命令和预期结果。
  - 可复用：本轮新计划文档应延续同样的任务颗粒度和验证口径。
  - 需注意：不能写空泛条目，任务必须和本轮真实推进点一致。

## 2. 项目约定

- **命名约定**：代码标识符保持英文，测试描述、注释、文档和日志使用简体中文。
- **文件组织**：`apps/server/src/routes` 放生产路由与 helper，`apps/server/test` 放对应 `node:test` 回归，`docs/superpowers/plans` 放逐轮实现计划，`.codex` 放上下文、操作日志和验证报告。
- **导入顺序**：外部依赖在前、内部模块在后；类型导入与值导入分离。
- **代码风格**：TypeScript + ES module；路由测试偏向真实 Fastify 注入与临时沙箱夹具，不偏好过度 mock。

## 3. 可复用组件清单

- `apps/server/src/routes/agent-route-helpers.ts`：统一 `agent` 动作路由的请求体验证、agent 加载、404 和 `operationId` 注入。
- `apps/server/src/app/server-utils.ts`：`appendOperationRecord()`、`appendAuditEvent()`、`createRequestId()`、`mapRestartResultMeta()`、`reuseOperationSteps()`。
- `apps/server/src/restart-engine.ts`：`executeRestartByStrategy()`，负责 `manual/systemd/custom_command` 三类策略分流。
- `apps/server/src/restart-settings.ts`：`getRestartStrategy()`，从设置仓储读取当前重启策略。
- `apps/server/test/agent-restart-route.test.ts`：现有 `restart` 路由集成夹具和基础断言，可在原位扩展。

## 4. 测试策略

- **测试框架**：`apps/server` 使用 `node:test` 搭配 `tsx --test`。
- **测试模式**：优先真实请求级回归，必要时通过 fake CLI、临时 `HOME` 和 SQLite 路径模拟运行时环境。
- **参考文件**：
  - `apps/server/test/agent-restart-route.test.ts`
  - `apps/server/test/agent-apply-route.test.ts`
  - `apps/server/test/agent-rollback-route.test.ts`
- **本轮覆盖目标**：
  - `restart` 非 `manual` 策略成功分流
  - `restart` handler 内异常进入 `500` 降级路径
  - 失败/成功两侧的 operation 可观测性

## 5. 依赖和集成点

- **外部依赖**：Fastify、Node.js `node:test`、`tsx`、SQLite（控制面）、shell 命令执行能力。
- **内部依赖**：
  - `agent-routes.ts` 依赖 `restart-settings.ts`、`restart-engine.ts`、`memory-ingest-client.ts`、`server-utils.ts`
  - `registerOperationsRoutes` 为测试读取 operation 结果提供查询接口
- **配置来源**：
  - `HOME/.openclaw/mission-control/settings.json`：legacy 设置快照，可用于测试注入重启策略
  - `MISSION_CONTROL_DB_PATH`：控制面 SQLite
  - `OPENCLAW_CLI_PATH`、`OPENCLAW_TEST_STATE_PATH`：fake CLI 与运行时状态文件

## 6. 技术选型理由

- **为什么本轮先补测试而不继续抽 helper**：
  - `restart` 已接入前置装配 helper，当前最大风险不是重复代码，而是缺少对失败分支和策略分流的请求级保护。
  - `restart-verify` 还耦合 `existingOperation` 复用，贸然继续抽象容易扩大回归面。
- **优势**：
  - 只补测试和留痕，生产代码风险低。
  - 可以为后续是否把 `restart-verify` 接进 helper 提供更可靠的保护网。
- **劣势和风险**：
  - 当前工作区仍是脏的，必须避免覆盖无关改动。
  - 如果测试只能靠源码文本断言，会削弱真实行为保护，因此应优先请求级集成回归。

## 7. 关键风险点

- **边界风险**：`restart-verify` 额外依赖 `existingOperation` / `restartOperationId` 复用，和 `restart` 不是完全同构。
- **错误注入风险**：要命中 `restart` handler 的 `catch`，必须通过设置读取失败等方式制造真实异常，不能靠篡改生产代码。
- **验证风险**：最后必须 fresh 跑 `server` 目标测试、`server typecheck` 和根 `typecheck`，不能沿用上一轮旧结果。
