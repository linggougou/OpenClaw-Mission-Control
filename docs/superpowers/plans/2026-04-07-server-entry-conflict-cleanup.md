# Server Entry Conflict Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复 `apps/server/src/index.ts` 的合并冲突并恢复 `server` 主线类型检查。

**Architecture:** 保持 `apps/server/src/app/build-server.ts` 作为唯一的 Fastify 装配入口，将 `apps/server/src/index.ts` 收敛为只负责导出 `buildServer` 和在直接运行时启动 HTTP 服务的薄启动文件。新增一个轻量回归测试，确保入口文件不再出现冲突标记且持续保留薄入口形态。

**Tech Stack:** TypeScript、Node.js `node:test`、`tsx`、Fastify、pnpm workspace

---

### Task 1: 锁定入口文件回归

**Files:**
- Create: `apps/server/test/index-entry.test.ts`

- [ ] **Step 1: 写回归测试**

```ts
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const testDir = path.dirname(fileURLToPath(import.meta.url));
const serverEntryPath = path.resolve(testDir, "../src/index.ts");

test("server 入口保持为干净的薄启动文件", async () => {
  const source = await readFile(serverEntryPath, "utf8");

  assert.doesNotMatch(source, /^(<<<<<<<|=======|>>>>>>>)/m);
  assert.match(source, /export\s+\{\s*buildServer\s*\}\s+from\s+"\.\/app\/build-server\.js";/);
  assert.match(source, /const app = buildServer\(\);/);
});
```

- [ ] **Step 2: 跑测试确认失败**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/index-entry.test.ts
```

Expected:

```text
FAIL
AssertionError: The input was expected not to match the regular expression
```

### Task 2: 收敛 server 入口

**Files:**
- Modify: `apps/server/src/index.ts`

- [ ] **Step 3: 将入口改为薄启动文件**

```ts
import { pathToFileURL } from "node:url";
export { buildServer } from "./app/build-server.js";
import { buildServer } from "./app/build-server.js";

async function start() {
  const app = buildServer();
  const port = Number(process.env.PORT ?? 4311);
  const host = process.env.HOST ?? "127.0.0.1";

  try {
    await app.listen({ port, host });
  } catch (error) {
    app.log.error(error);
    process.exit(1);
  }
}

const entryHref = process.argv[1] ? pathToFileURL(process.argv[1]).href : null;

if (entryHref && import.meta.url === entryHref) {
  void start();
}
```

- [ ] **Step 4: 再跑回归测试确认通过**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/index-entry.test.ts
```

Expected:

```text
pass 1
fail 0
```

### Task 3: 验证主线恢复

**Files:**
- Modify: `.codex/operations-log.md`
- Modify: `.codex/verification-report.md`

- [ ] **Step 5: 跑 server 类型检查**

Run:

```bash
corepack pnpm --filter @openclaw-mission-control/server typecheck
```

Expected:

```text
Done
```

- [ ] **Step 6: 跑根级类型检查**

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

- [ ] **Step 7: 回填审计材料**

```md
- 记录新增回归测试文件
- 记录 `server` 入口冲突已清理
- 记录验证命令与结果
```
