# Agent Route Action Context Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 抽出 `apps/server/src/routes/agent-routes.ts` 的前置装配骨架，并先在 `POST /api/agents/:agentId/validate` 上验证 helper 边界。

**Architecture:** 新增一个只服务 `agent-routes.ts` 的共享辅助层，负责统一执行可选请求体验证、读取 agent、404 返回、可选 `operationId` 注入，然后把准备好的上下文交给具体路由继续执行业务逻辑。首轮不抽操作记录、审计记录、memory ingest 或错误回复模板。

**Tech Stack:** TypeScript、Fastify、Node.js `node:test`、`tsx`、pnpm workspace

---

### Task 1: 锁定 agent 前置装配 helper 行为

**Files:**
- Create: `apps/server/test/agent-route-helpers.test.ts`

- [ ] **Step 1: 写失败测试**

覆盖：

- 请求体非法时返回 `400`
- agent 不存在时返回 `404`
- 开启 `operationId` 注入时把 `agent + operationId` 传给 handler
- 不开启 `operationId` 注入时也可执行

- [ ] **Step 2: 运行测试确认失败**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/agent-route-helpers.test.ts
```

Expected:

```text
ERR_MODULE_NOT_FOUND
```

### Task 2: 实现 agent 前置装配 helper

**Files:**
- Create: `apps/server/src/routes/agent-route-helpers.ts`

- [ ] **Step 3: 实现最小 helper**

职责只包含：

- 可选执行 `safeParse`
- 请求体非法时返回 `400`
- 读取 agent
- agent 不存在时返回 `404`
- 可选生成 `operationId`
- 调用业务 handler

- [ ] **Step 4: 运行测试确认通过**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/agent-route-helpers.test.ts
```

Expected:

```text
pass
fail 0
```

### Task 3: 接入 validate 路由

**Files:**
- Modify: `apps/server/src/routes/agent-routes.ts`

- [ ] **Step 5: 只让 `POST /api/agents/:agentId/validate` 接入 helper**

约束：

- 不改路径、schema、响应字段、审计文案
- 不抽 `appendOperationRecord()`、`appendAuditEvent()`、`emitMemoryIngestEvents()`
- 不顺手修改 `apply/rollback/restart` 等其他路由

- [ ] **Step 6: 运行组合回归**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/agent-route-helpers.test.ts test/session-route-effects.test.ts test/session-route-helpers.test.ts test/settings-route-helpers.test.ts test/route-import-hygiene.test.ts test/index-entry.test.ts test/build-server.test.ts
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

- [ ] **Step 8: 检查目标文件未引入未使用符号**

Run:

```bash
cd apps/server && (npx tsc --noEmit -p tsconfig.json --noUnusedLocals --noUnusedParameters || true) | rg 'src/routes/(agent-routes|agent-route-helpers)'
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
