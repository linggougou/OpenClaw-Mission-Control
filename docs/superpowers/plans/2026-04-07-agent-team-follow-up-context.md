# Agent Team Follow-up Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在继续使用 agent team 的前提下，补足 `session/approval` 的路由级成功/失败回归测试，并将 `agent-route-helpers` 的前置装配扩展到 `POST /api/agents/:agentId/apply`。

**Architecture:** 继续沿“小步、低风险、可验证”的节奏推进。`session` 线只补路由级回归，不扩大生产代码改动；`agent` 线只扩前置装配 helper，不触碰 operation / audit / memory ingest 模板。主代理统一审阅子 agent 输出并完成最终验证。

**Tech Stack:** TypeScript、Fastify、Node.js `node:test`、`tsx`、pnpm workspace

---

### Task 1: 补 `approval` 路由级回归

**Files:**
- Create: `apps/server/test/session-approval-route.test.ts`

- [ ] **Step 1: 写失败测试**

覆盖：

- 成功分支返回 `200`，并可观察到 operation / audit / approval history / approval memory
- 失败分支返回 `502`，并可观察到 failed operation / failed audit / failed approval memory

- [ ] **Step 2: 运行测试确认失败**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/session-approval-route.test.ts
```

Expected:

```text
至少 1 个测试失败
```

### Task 2: 扩展 `agent apply` 前置装配 helper

**Files:**
- Modify: `apps/server/src/routes/agent-routes.ts`
- Modify: `apps/server/test/agent-route-helpers.test.ts`

- [ ] **Step 3: 让 `apply` 路由接入 `executeAgentActionRoute()`**

约束：

- 只收口请求体验证、agent 加载、404、operationId 注入
- 不改变 `apply` 路由的 operation / audit / memory ingest / 响应语义

- [ ] **Step 4: 运行 helper 测试确认通过**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/agent-route-helpers.test.ts
```

Expected:

```text
pass
fail 0
```

### Task 3: 组合验证

**Files:**
- Modify: `.codex/operations-log.md`
- Modify: `.codex/verification-report.md`

- [ ] **Step 5: 运行组合回归**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/session-approval-route.test.ts test/agent-route-helpers.test.ts test/session-route-effects.test.ts test/session-route-helpers.test.ts test/settings-route-helpers.test.ts test/route-import-hygiene.test.ts test/index-entry.test.ts test/build-server.test.ts
```

- [ ] **Step 6: 运行类型检查**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server typecheck
corepack pnpm typecheck
```
