# Session Route Action Context Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 抽出 `apps/server/src/routes/session-routes.ts` 中 POST 动作路由共享的“上下文准备”骨架，减少重复的参数校验、会话存在校验和 `operationId` 初始化代码。

**Architecture:** 新增一个只服务 `session-routes.ts` 的共享辅助层，负责统一执行请求体验证、读取 read model、定位 session、按需附带 agentRecord、生成 `operationId`，然后把准备好的上下文交给各自路由继续处理业务逻辑。首轮不抽象操作记录、审计记录和 Memory ingest，只做低风险的准备阶段收口。

**Tech Stack:** TypeScript、Node.js `node:test`、`tsx`、Fastify、pnpm workspace

---

### Task 1: 锁定 session 上下文辅助层行为

**Files:**
- Create: `apps/server/test/session-route-helpers.test.ts`

- [ ] **Step 1: 写失败测试**

覆盖：

- 请求体非法时返回 `400`
- session 不存在时返回 `404`
- 成功时把 `session`、`readModel`、`operationId` 传给 handler
- 开启 `loadAgentRecord` 时会把关联 agent 一并传给 handler
- 无请求体 schema 时也可执行（用于 `session/new`）

- [ ] **Step 2: 运行测试确认失败**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/session-route-helpers.test.ts
```

Expected:

```text
ERR_MODULE_NOT_FOUND
```

### Task 2: 提取 session 上下文辅助层

**Files:**
- Create: `apps/server/src/routes/session-route-helpers.ts`

- [ ] **Step 3: 实现最小共享辅助层**

实现一个 `executeSessionActionRoute()`，职责只包含：

- 可选执行 `safeParse`
- 请求体非法时返回 `400`
- 读取 read model
- 找到 session，不存在时返回 `404`
- 可选附带 agentRecord
- 生成 `operationId`
- 调用业务 handler

- [ ] **Step 4: 运行测试确认通过**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/session-route-helpers.test.ts
```

Expected:

```text
pass
fail 0
```

### Task 3: 接入 session-routes

**Files:**
- Modify: `apps/server/src/routes/session-routes.ts`
- Modify: `apps/server/test/build-server.test.ts`

- [ ] **Step 5: 让以下路由接入共享上下文辅助层**

- `POST /api/sessions/:sessionId/send`
- `POST /api/sessions/:sessionId/approval`
- `POST /api/sessions/:sessionId/new`
- `POST /api/sessions/:sessionId/abort`

约束：

- 不改变路径、schema、响应体和审计文案
- 不改变 `appendOperationRecord`、`appendAuditEvent`、`recordApprovalResolution`、`emitMemoryIngestEvents` 的实际调用内容
- 只收口准备阶段重复代码

- [ ] **Step 6: 运行组合回归**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/session-route-helpers.test.ts test/settings-route-helpers.test.ts test/route-import-hygiene.test.ts test/index-entry.test.ts test/build-server.test.ts
```

Expected:

```text
pass
fail 0
```

### Task 4: 完整验证与记录

**Files:**
- Modify: `.codex/operations-log.md`
- Modify: `.codex/verification-report.md`

- [ ] **Step 7: 运行 server 类型检查**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server typecheck
```

Expected:

```text
Done
```

- [ ] **Step 8: 检查新文件未引入未使用符号**

Run:

```bash
cd apps/server && (npx tsc --noEmit -p tsconfig.json --noUnusedLocals --noUnusedParameters || true) | rg 'src/routes/(session-routes|session-route-helpers)'
```

Expected:

```text
无输出
```

- [ ] **Step 9: 运行根类型检查**

Run:

```bash
corepack pnpm typecheck
```

Expected:

```text
apps/server typecheck: Done
apps/web typecheck: Done
apps/memory-hub typecheck: Done
```

- [ ] **Step 10: 回填审计材料**

记录：

- 新增 `session-route-helpers.ts` 与对应测试
- `session-routes.ts` 已接入共享上下文辅助层
- 本地验证命令与结果
