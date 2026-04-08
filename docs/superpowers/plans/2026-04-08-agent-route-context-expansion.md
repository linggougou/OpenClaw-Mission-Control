# Agent Route Context Expansion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在不扩大 `agent-route-helpers.ts` 边界的前提下，继续完善 `apps/server/src/routes/agent-routes.ts` 的 `restart` 路由回归保护，并为下一轮是否让 `restart-verify` 接入 helper 准备清晰边界。

**Architecture:** 保持当前 `agent-route-helpers.ts` 只负责前置装配：请求体验证、agent 加载、404 和可选 `operationId` 注入。`restart` 路由本轮只补真实请求级回归，不改生产代码；`restart-verify` 只做边界评估，不在本轮强行抽象，以避免把 `existingOperation` 复用和 verification 特有逻辑揉进通用 helper。

**Tech Stack:** TypeScript、Fastify、Node.js `node:test`、`tsx`、pnpm workspace

---

### Task 1: 补齐 `restart` 路由级缺口回归

**Files:**
- Modify: `apps/server/test/agent-restart-route.test.ts`

- [ ] **Step 1: 在现有 `restart` 夹具上补两类新断言**

覆盖：

- 非 `manual` 策略分流：通过 legacy settings 注入 `custom_command` 策略，请求体为空时返回 `200`
- handler 内失败分支：通过损坏的 legacy settings 触发 `getRestartStrategy()` 抛错，路由返回 `500`

- [ ] **Step 2: 锁定非 `manual` 成功路径的可观测结果**

断言：

- `status === "succeeded"`
- `restartType === "custom_command"`
- `nextStep === "post_restart_verify"`
- `GET /api/operations/:operationId` 可查询到 `type === "restart"` 且 `steps` 中存在 `run_command`

- [ ] **Step 3: 锁定 handler 失败路径的路由语义**

断言：

- 返回 `500`
- `ok === false`
- `message === "执行重启流程失败。"`

- [ ] **Step 4: 运行最小回归**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/agent-restart-route.test.ts
```

Expected:

```text
tests 5
pass 5
fail 0
```

### Task 2: 做本轮 fresh 验证并回填留痕

**Files:**
- Modify: `.codex/operations-log.md`
- Modify: `.codex/verification-report.md`

- [ ] **Step 5: 运行 `server` 目标组合回归**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/agent-restart-route.test.ts test/agent-rollback-route.test.ts test/agent-apply-route.test.ts test/session-approval-route.test.ts test/agent-route-helpers.test.ts test/session-route-effects.test.ts test/session-route-helpers.test.ts test/settings-route-helpers.test.ts test/route-import-hygiene.test.ts test/index-entry.test.ts test/build-server.test.ts
```

Expected:

```text
pass
fail 0
```

- [ ] **Step 6: 运行 fresh 类型检查**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server typecheck
corepack pnpm typecheck
```

Expected:

```text
apps/server typecheck: Done
apps/web typecheck: Done
apps/memory-hub typecheck: Done
```

- [ ] **Step 7: 回填本轮结论**

记录：

- `restart` 新增了“非 manual 策略分流”与“handler 内失败分支”两条真实路由级回归
- 本轮没有修改 `agent-routes.ts` 生产逻辑，只增强测试保护
- fresh 组合回归与类型检查结果

### Task 3: 评估 `restart-verify` 接入 helper 的边界

**Files:**
- Read/Assess: `apps/server/src/routes/agent-routes.ts`
- Read/Assess: `apps/server/src/routes/agent-route-helpers.ts`

- [ ] **Step 8: 列出 `restart-verify` 与通用 helper 的公共部分**

公共部分：

- 请求体验证
- agent 加载
- 404 返回
- 可选 `operationId` 注入

- [ ] **Step 9: 列出 `restart-verify` 仍需留在 handler 内的特有逻辑**

特有逻辑：

- `restartOperationId` / `existingOperation` 复用
- `reuseOperationSteps(existingOperation)` 合并历史步骤
- `runRestartVerification()` 的 session / runId / responsePreview 输出
- restart verify 专属 memory ingest payload

- [ ] **Step 10: 形成下一轮执行准入标准**

准入标准：

- 只有在 helper 不需要理解 `existingOperation` 语义时，才允许把 `restart-verify` 接进 `executeAgentActionRoute()`
- 下一轮必须先补 `restart-verify` 路由级成功 / 失败回归，再动生产代码
