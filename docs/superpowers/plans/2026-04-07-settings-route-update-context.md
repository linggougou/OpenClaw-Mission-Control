# Settings Route Update Context Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 抽出 `apps/server/src/routes/settings-routes.ts` 中重复的 PATCH 设置更新执行流程，建立可复用的共享辅助层。

**Architecture:** 保持现有路由路径、请求体 schema、响应结构和审计行为不变，只把“参数校验、调用更新函数、生成 operationId、记录审计、执行附加副作用、构造成功/失败响应”的重复骨架提炼到一个独立辅助模块。首轮只服务 `settings-routes.ts`，等验证稳定后再推广到 `session` 和 `agent` 路由。

**Tech Stack:** TypeScript、Node.js `node:test`、`tsx`、Fastify、pnpm workspace

---

### Task 1: 锁定共享辅助层行为

**Files:**
- Create: `apps/server/test/settings-route-helpers.test.ts`

- [ ] **Step 1: 写失败测试**

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { executeSettingsPatchRoute } from "../src/routes/settings-route-helpers.js";
```

测试覆盖：

- 非法请求体返回 `400`
- 更新成功时调用 `update`、`afterSuccess`、`appendAuditEvent`
- 审计写入失败时只记录日志，不影响成功响应
- 更新函数抛错时返回 `500`

- [ ] **Step 2: 运行测试确认失败**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/settings-route-helpers.test.ts
```

Expected:

```text
ERR_MODULE_NOT_FOUND
```

### Task 2: 提取 settings 共享执行器

**Files:**
- Create: `apps/server/src/routes/settings-route-helpers.ts`

- [ ] **Step 3: 实现最小共享辅助层**

实现一个 `executeSettingsPatchRoute()`，职责只包含：

- 执行 `safeParse`
- 在非法参数时返回 `400`
- 在成功路径中生成 `operationId`
- 调用 `update`
- 可选执行审计记录和额外副作用
- 在异常时返回 `500`

- [ ] **Step 4: 运行测试确认通过**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/settings-route-helpers.test.ts
```

Expected:

```text
pass
fail 0
```

### Task 3: 接入 settings-routes

**Files:**
- Modify: `apps/server/src/routes/settings-routes.ts`
- Modify: `apps/server/test/build-server.test.ts`

- [ ] **Step 5: 让四个 PATCH 路由接入共享辅助层**

目标：

- `PATCH /api/settings/operator`
- `PATCH /api/settings/cli-path`
- `PATCH /api/settings/approval`
- `PATCH /api/settings/restart-strategy`

约束：

- 不改变路径、schema、响应体字段
- 不改变审计文案
- 保留 `resetResolvedOpenClawBin()` 与 `invalidateReadModelCache()` 等副作用

- [ ] **Step 6: 补一个装配级回归**

在 `apps/server/test/build-server.test.ts` 中确认核心设置路由仍然注册，例如：

```ts
assert.match(routes, /settings\/operator/);
assert.match(routes, /settings\/restart-strategy/);
```

- [ ] **Step 7: 运行局部测试**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/settings-route-helpers.test.ts test/build-server.test.ts test/route-import-hygiene.test.ts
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

- [ ] **Step 8: 运行 server 类型检查**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server typecheck
```

Expected:

```text
Done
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

- 新增 `settings-route-helpers.ts` 与对应测试
- `settings-routes.ts` 已接入共享执行器
- 本地验证命令与结果
