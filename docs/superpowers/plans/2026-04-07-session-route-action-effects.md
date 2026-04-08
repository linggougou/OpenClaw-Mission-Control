# Session Route Action Effects Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 抽出 `apps/server/src/routes/session-routes.ts` 中 `send/new/abort` 路由共享的“操作记录 + 审计记录 + 失败回复 + 成功后缓存失效”骨架，继续压缩重复代码而不改变接口行为。

**Architecture:** 在 `session` 路由旁边新增一个轻量 effect helper，统一执行操作记录和审计记录的降级写入、成功后的 read-model 缓存失效，以及失败时的 `502` 回复。`approval` 因额外耦合审批落盘和 memory ingest，本轮暂不接入，避免抽象层过早变胖。

**Tech Stack:** TypeScript、Fastify、Node.js `node:test`、`tsx`、pnpm workspace

---

### Task 1: 锁定 session effect helper 的行为

**Files:**
- Create: `apps/server/test/session-route-effects.test.ts`

- [ ] **Step 1: 写失败测试**

覆盖：

- 成功路径会写入 operation / audit，并刷新 read-model 缓存
- operation / audit 写入失败时只记录日志，不中断成功路径
- 失败路径会先记录原始错误，再执行降级写入，并返回 `502`

- [ ] **Step 2: 运行测试确认失败**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/session-route-effects.test.ts
```

Expected:

```text
ERR_MODULE_NOT_FOUND
```

### Task 2: 实现 effect helper

**Files:**
- Create: `apps/server/src/routes/session-route-effects.ts`

- [ ] **Step 3: 实现最小 effect helper**

实现两个共享函数：

- 成功路径：吞掉 operation / audit 写入异常并记录日志，可选刷新 read-model 缓存
- 失败路径：记录原始错误，吞掉 operation / audit 写入异常并记录日志，返回统一 `502`

- [ ] **Step 4: 运行测试确认通过**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/session-route-effects.test.ts
```

Expected:

```text
pass
fail 0
```

### Task 3: 接入 send / new / abort

**Files:**
- Modify: `apps/server/src/routes/session-routes.ts`

- [ ] **Step 5: 将以下路由接入 effect helper**

- `POST /api/sessions/:sessionId/send`
- `POST /api/sessions/:sessionId/new`
- `POST /api/sessions/:sessionId/abort`

约束：

- 不改变任何 API 路径、请求/响应 schema 和审计文案
- 不调整业务调用顺序以外的可观察行为
- `approval` 暂不接入本 helper

- [ ] **Step 6: 运行组合回归**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/session-route-effects.test.ts test/session-route-helpers.test.ts test/settings-route-helpers.test.ts test/route-import-hygiene.test.ts test/index-entry.test.ts test/build-server.test.ts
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
cd apps/server && (npx tsc --noEmit -p tsconfig.json --noUnusedLocals --noUnusedParameters || true) | rg 'src/routes/(session-routes|session-route-helpers|session-route-effects)'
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

- 新增 `session-route-effects.ts` 与对应测试
- `session-routes.ts` 已接入 `send/new/abort` 的第二层共享骨架
- 本地验证命令与结果
