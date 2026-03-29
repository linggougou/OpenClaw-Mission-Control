# Architecture Optimization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stabilize Mission Control so future agent work lands on a real control plane with clear module boundaries, structured workflow state, and enforceable contracts.

**Architecture:** Introduce a formal control-plane persistence layer in `apps/server`, then peel routing and business logic apart, then move workflow semantics onto structured events and backend read models, and finally shrink contract duplication between `packages/shared` and `apps/web`. This sequence intentionally fixes foundations before UX or feature expansion.

**Tech Stack:** TypeScript, Fastify, React, Vite, Zod, SSE, SQLite (`better-sqlite3`), pnpm workspace, Node test runner, Playwright, GitHub Actions

---

## Scope Note

This program spans multiple independent subsystems. Treat each task below as its own execution slice with its own branch, review, and verification. Do not start the next task until the current one is verified and merged, unless the task explicitly says it is safe to run in parallel.

Recommended order:

1. Task 1
2. Task 2
3. Task 3
4. Task 4
5. Task 5 and Task 6 in parallel

## Parallelization Rules

- Task 1, Task 2, Task 3, and Task 4 are sequential.
- Task 5 and Task 6 may run in parallel after Task 4 is merged.
- Do not combine storage migration with route splitting in one branch.
- Do not modularize shared contracts before workflow event contracts are settled in Task 4.

### Task 1: Establish Control-Plane Persistence Foundation

**Files:**
- Create: `apps/server/src/storage/db.ts`
- Create: `apps/server/src/storage/migrations/001_control_plane.sql`
- Create: `apps/server/src/storage/repositories/types.ts`
- Create: `apps/server/test/storage/control-plane-db.test.ts`
- Modify: `apps/server/package.json`
- Modify: `apps/server/tsconfig.json`

- [ ] **Step 1: Write the failing storage bootstrap test**

```ts
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { openControlPlaneDb } from "../../src/storage/db.js";

test("openControlPlaneDb bootstraps the control-plane schema", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "mission-control-db-"));
  const dbPath = path.join(root, "mission-control.sqlite");
  const db = openControlPlaneDb({ filename: dbPath });

  const tables = db
    .prepare("select name from sqlite_master where type = 'table' order by name")
    .all()
    .map((row) => String((row as { name: string }).name));

  assert.ok(tables.includes("settings"));
  assert.ok(tables.includes("audit_events"));
  assert.ok(tables.includes("operations"));
  assert.ok(tables.includes("agent_drafts"));
  db.close();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/storage/control-plane-db.test.ts`

Expected: FAIL with `Cannot find module '../../src/storage/db.js'` or equivalent bootstrap error.

- [ ] **Step 3: Add SQLite bootstrap dependency and minimal database wrapper**

```json
{
  "dependencies": {
    "better-sqlite3": "^11.8.1"
  },
  "devDependencies": {
    "@types/better-sqlite3": "^7.6.12"
  }
}
```

```ts
import Database from "better-sqlite3";
import { readFileSync } from "node:fs";
import path from "node:path";

export function openControlPlaneDb(input?: { filename?: string }) {
  const filename =
    input?.filename ??
    process.env.MISSION_CONTROL_DB_PATH ??
    path.join(process.env.HOME ?? process.cwd(), ".openclaw", "mission-control", "control-plane.sqlite");

  const db = new Database(filename);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  const migrationPath = path.join(
    path.dirname(new URL(import.meta.url).pathname),
    "migrations",
    "001_control_plane.sql"
  );

  db.exec(readFileSync(migrationPath, "utf8"));
  return db;
}
```

```sql
create table if not exists settings (
  key text primary key,
  value_json text not null,
  updated_at text not null
);

create table if not exists audit_events (
  id text primary key,
  occurred_at text not null,
  payload_json text not null
);

create table if not exists operations (
  operation_id text primary key,
  started_at text not null,
  payload_json text not null
);

create table if not exists agent_drafts (
  agent_id text primary key,
  payload_json text not null,
  updated_at text not null
);
```

- [ ] **Step 4: Run the storage bootstrap test again**

Run: `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/storage/control-plane-db.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/server/package.json apps/server/tsconfig.json apps/server/src/storage apps/server/test/storage/control-plane-db.test.ts
git commit -m "refactor: add control plane sqlite bootstrap"
```

### Task 2: Migrate Settings, Audit, Operations, And Agent Change State To Repositories

**Files:**
- Create: `apps/server/src/storage/repositories/settings-repository.ts`
- Create: `apps/server/src/storage/repositories/audit-repository.ts`
- Create: `apps/server/src/storage/repositories/operations-repository.ts`
- Create: `apps/server/src/storage/repositories/agent-change-repository.ts`
- Create: `apps/server/test/storage/control-plane-repositories.test.ts`
- Modify: `apps/server/src/restart-settings.ts`
- Modify: `apps/server/src/audit-log.ts`
- Modify: `apps/server/src/operation-log.ts`
- Modify: `apps/server/src/agent-change-control.ts`
- Modify: `apps/server/test/e2e.test.ts`

- [ ] **Step 1: Write failing repository round-trip tests**

```ts
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { createSettingsRepository } from "../../src/storage/repositories/settings-repository.js";

test("settings repository round-trips restart strategy and operator profile", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "mission-control-repo-"));
  const repo = createSettingsRepository({ filename: path.join(root, "control-plane.sqlite") });

  await repo.saveAll({
    restartStrategy: { type: "manual", healthCheckTimeoutMs: 45000, updatedAt: "2026-03-29T00:00:00.000Z" },
    operatorProfile: { name: "值班控制台", updatedAt: "2026-03-29T00:00:00.000Z" },
    cliPathSettings: { cliPath: null, updatedAt: "2026-03-29T00:00:00.000Z" },
    approval: { updatedAt: "2026-03-29T00:00:00.000Z", templates: [], history: [], rules: [], archivedRules: [] }
  });

  const snapshot = await repo.loadAll();
  assert.equal(snapshot.operatorProfile.name, "值班控制台");
  assert.equal(snapshot.restartStrategy.type, "manual");
});
```

- [ ] **Step 2: Run tests to verify repositories do not exist yet**

Run: `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/storage/control-plane-repositories.test.ts`

Expected: FAIL with missing repository module errors.

- [ ] **Step 3: Implement repository modules and swap legacy file access behind the same public APIs**

```ts
export function createSettingsRepository(input?: { filename?: string }) {
  const db = openControlPlaneDb(input);

  return {
    async loadAll() {
      const rows = db.prepare("select key, value_json from settings").all() as Array<{
        key: string;
        value_json: string;
      }>;

      const byKey = new Map(rows.map((row) => [row.key, JSON.parse(row.value_json)]));
      return {
        restartStrategy: RestartStrategySchema.parse(byKey.get("restartStrategy")),
        operatorProfile: OperatorProfileSchema.parse(byKey.get("operatorProfile")),
        cliPathSettings: CliPathSettingsSchema.parse(byKey.get("cliPathSettings")),
        approval: ApprovalSettingsSchema.parse(byKey.get("approval"))
      };
    },
    async saveAll(snapshot: PersistedSettings) {
      const upsert = db.prepare(`
        insert into settings (key, value_json, updated_at)
        values (@key, @value_json, @updated_at)
        on conflict(key) do update set value_json = excluded.value_json, updated_at = excluded.updated_at
      `);

      for (const [key, value] of Object.entries(snapshot)) {
        upsert.run({
          key,
          value_json: JSON.stringify(value),
          updated_at: new Date().toISOString()
        });
      }
    }
  };
}
```

```ts
export async function getRestartStrategy() {
  return (await getSettingsRepository().loadAll()).restartStrategy;
}
```

```ts
export async function appendAuditEvent(input: AppendAuditInput) {
  return getAuditRepository().append(input);
}
```

```ts
async function mutateStore<T>(handler: (store: AgentChangeStore) => Promise<T> | T): Promise<T> {
  return getAgentChangeRepository().mutate(handler);
}
```

- [ ] **Step 4: Extend the existing server E2E test to use SQLite-backed persistence**

```ts
process.env.MISSION_CONTROL_DB_PATH = path.join(sandboxRoot, "control-plane.sqlite");
delete process.env.MISSION_CONTROL_SETTINGS_PATH;
delete process.env.MISSION_CONTROL_AUDIT_LOG_PATH;
delete process.env.MISSION_CONTROL_OPERATION_LOG_PATH;
```

- [ ] **Step 5: Run repository tests and existing server E2E**

Run: `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/storage/control-plane-repositories.test.ts`

Expected: PASS

Run: `corepack pnpm --filter @openclaw-mission-control/server test:e2e`

Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add apps/server/src/restart-settings.ts apps/server/src/audit-log.ts apps/server/src/operation-log.ts apps/server/src/agent-change-control.ts apps/server/src/storage apps/server/test/storage/control-plane-repositories.test.ts apps/server/test/e2e.test.ts
git commit -m "refactor: move control plane state into sqlite repositories"
```

### Task 3: Split Server Entry Into Route Plugins And Thin Bootstrap

**Files:**
- Create: `apps/server/src/app/build-server.ts`
- Create: `apps/server/src/routes/system-routes.ts`
- Create: `apps/server/src/routes/agent-routes.ts`
- Create: `apps/server/src/routes/session-routes.ts`
- Create: `apps/server/src/routes/memory-routes.ts`
- Create: `apps/server/src/routes/operations-routes.ts`
- Create: `apps/server/src/routes/settings-routes.ts`
- Create: `apps/server/src/routes/team-routes.ts`
- Create: `apps/server/test/build-server.test.ts`
- Modify: `apps/server/src/index.ts`

- [ ] **Step 1: Write a failing route bootstrap test**

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { buildServer } from "../src/app/build-server.js";

test("buildServer registers health and system summary routes", async () => {
  const app = buildServer();
  const health = await app.inject({ method: "GET", url: "/healthz" });
  const summary = await app.inject({ method: "GET", url: "/api/system/summary" });

  assert.equal(health.statusCode, 200);
  assert.equal(summary.statusCode, 200);
  await app.close();
});
```

- [ ] **Step 2: Run the new server bootstrap test**

Run: `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/build-server.test.ts`

Expected: FAIL because `build-server.ts` does not exist yet.

- [ ] **Step 3: Extract route registration into plugins and keep `src/index.ts` as process bootstrap only**

```ts
export function buildServer() {
  const app = Fastify({ logger: true });
  registerSystemRoutes(app);
  registerAgentRoutes(app);
  registerSessionRoutes(app);
  registerMemoryRoutes(app);
  registerOperationsRoutes(app);
  registerSettingsRoutes(app);
  registerTeamRoutes(app);
  return app;
}
```

```ts
const app = buildServer();
app.listen({ port, host }).catch((error) => {
  app.log.error(error);
  process.exit(1);
});
```

- [ ] **Step 4: Run the bootstrap test and full server test suite**

Run: `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/build-server.test.ts`

Expected: PASS

Run: `corepack pnpm --filter @openclaw-mission-control/server test:e2e`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/server/src/app apps/server/src/routes apps/server/src/index.ts apps/server/test/build-server.test.ts
git commit -m "refactor: split server routes from process bootstrap"
```

### Task 4: Introduce Structured Workflow Events And Unify Read Models

**Files:**
- Create: `packages/shared/src/contracts/workflow-events.ts`
- Create: `apps/server/src/workflow-events/workflow-event-store.ts`
- Create: `apps/server/src/workflow-events/workflow-event-emitter.ts`
- Create: `apps/server/test/team-workflow-events.test.ts`
- Modify: `packages/shared/src/index.ts`
- Modify: `apps/server/src/team-workflow-read-model.ts`
- Modify: `apps/server/src/queue-task-write-model.ts`
- Modify: `apps/server/src/index.ts`
- Modify: `apps/web/src/console-helpers.ts`
- Modify: `apps/web/src/views/team-console-view.tsx`

- [ ] **Step 1: Write a failing read-model test that prefers explicit events over text inference**

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { buildTeamWorkflowFromFixtures } from "../src/team-workflow-read-model.js";

test("team workflow uses explicit approval events before scanning message text", async () => {
  const workflow = await buildTeamWorkflowFromFixtures({
    sessions: [
      {
        id: "sess_1",
        agentId: "ops",
        title: "ops session",
        statusLabel: "进行中",
        summary: "普通运行中",
        messages: [],
        toolEvents: [],
        guidance: []
      }
    ],
    workflowEvents: [
      {
        eventId: "evt_1",
        eventType: "approval.blocked",
        scope: { agentId: "ops", sessionId: "sess_1" },
        occurredAt: "2026-03-29T00:00:00.000Z",
        payload: { reason: "等待人工审批", recommendation: "先处理审批" }
      }
    ]
  });

  assert.equal(workflow.lanes[0]?.workflowState, "blocked");
});
```

- [ ] **Step 2: Run the test to verify the event path is missing**

Run: `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/team-workflow-events.test.ts`

Expected: FAIL because workflow event contracts and store do not exist.

- [ ] **Step 3: Define workflow event contracts in `shared` and server-side event emission**

```ts
export const WorkflowEventSchema = z.object({
  eventId: z.string(),
  eventType: z.enum([
    "approval.blocked",
    "approval.resolved",
    "queue.state_changed",
    "restart.started",
    "restart.verified",
    "agent.apply_started",
    "agent.apply_finished"
  ]),
  occurredAt: z.string(),
  scope: z.object({
    agentId: z.string().optional(),
    sessionId: z.string().optional(),
    taskId: z.string().optional()
  }),
  payload: z.record(z.string(), z.unknown())
});
```

```ts
await emitWorkflowEvent({
  eventType: "approval.resolved",
  scope: { agentId, sessionId },
  payload: { decision, reason, recommendation }
});
```

- [ ] **Step 4: Update `team-workflow-read-model.ts` to prefer explicit events and keep text parsing only as fallback**

```ts
const explicitApproval = findLatestApprovalEvent(workflowEvents, session?.id, agent.id);
if (explicitApproval) {
  return {
    status: explicitApproval.eventType === "approval.blocked" ? "blocked" : "resolved",
    decision: parseDecision(explicitApproval),
    scope: parseScope(explicitApproval),
    reason: String(explicitApproval.payload.reason ?? "等待审批"),
    recommendation: String(explicitApproval.payload.recommendation ?? "先处理审批")
  };
}

return inferApprovalStateFromText(session);
```

- [ ] **Step 5: Remove duplicated lane-state derivation from the team console view**

```tsx
function buildLaneState(lane: TeamWorkflowLane): TeamLaneState {
  return {
    tone: lane.workflowState === "blocked" ? "amber" : statusMeta[lane.status].tone,
    label: lane.workflowLabel,
    blockedReason: lane.blockedReason ?? "无",
    nextAction: lane.nextAction,
    recentHandoffTitle: lane.recentHandoff?.title ?? lane.agentName,
    recentHandoffBody: lane.recentHandoff?.body ?? lane.role,
    recentHandoffMeta: lane.recentHandoff?.meta ?? lane.workspace,
    score: lane.priorityScore,
    isBlocked: lane.workflowState === "blocked" || lane.workflowState === "review"
  };
}
```

- [ ] **Step 6: Run server tests and web typecheck**

Run: `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/team-workflow-events.test.ts`

Expected: PASS

Run: `corepack pnpm typecheck`

Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add packages/shared/src/index.ts packages/shared/src/contracts/workflow-events.ts apps/server/src/workflow-events apps/server/src/team-workflow-read-model.ts apps/server/src/queue-task-write-model.ts apps/server/src/index.ts apps/server/test/team-workflow-events.test.ts apps/web/src/console-helpers.ts apps/web/src/views/team-console-view.tsx
git commit -m "refactor: add structured workflow events"
```

### Task 5: Modularize Shared Contracts And Trim Frontend Type Duplication

**Files:**
- Create: `packages/shared/src/contracts/agent.ts`
- Create: `packages/shared/src/contracts/session.ts`
- Create: `packages/shared/src/contracts/audit.ts`
- Create: `packages/shared/src/contracts/settings.ts`
- Create: `packages/shared/src/contracts/memory.ts`
- Create: `packages/shared/src/contracts/operations.ts`
- Create: `packages/shared/test/contracts-exports.test.ts`
- Modify: `packages/shared/src/index.ts`
- Modify: `apps/web/src/console-types.ts`
- Modify: `apps/web/src/api.ts`

- [ ] **Step 1: Write a failing contract export test**

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { AgentRecordSchema, SessionRecordSchema, AuditEventSchema } from "../src/index.js";

test("shared contract barrel exports core schemas from domain modules", () => {
  assert.ok(AgentRecordSchema);
  assert.ok(SessionRecordSchema);
  assert.ok(AuditEventSchema);
});
```

- [ ] **Step 2: Run the shared export test**

Run: `corepack pnpm --filter @openclaw-mission-control/shared exec tsx --test test/contracts-exports.test.ts`

Expected: FAIL because the test file and modular exports do not exist yet.

- [ ] **Step 3: Split the contract barrel by domain and keep `src/index.ts` as re-export only**

```ts
export * from "./contracts/agent.js";
export * from "./contracts/session.js";
export * from "./contracts/audit.js";
export * from "./contracts/settings.js";
export * from "./contracts/operations.js";
export * from "./contracts/memory.js";
export * from "./contracts/workflow-events.js";
```

```ts
import type {
  AgentRecord,
  AuditEvent,
  OperationDetail,
  OperatorProfile,
  RestartStrategy,
  SessionRecord,
  TeamWorkflowLane,
  TeamWorkflowReadModel
} from "@openclaw-mission-control/shared";
```

- [ ] **Step 4: Shrink `apps/web/src/console-types.ts` to local-only view state**

```ts
export type ViewKey =
  | "command-deck"
  | "queue"
  | "agents"
  | "team"
  | "agent-detail"
  | "docs-memory"
  | "sessions"
  | "audit"
  | "settings";

export type TeamTaskSelection = {
  taskId: string;
  taskPath: string | null;
  taskTitle: string;
  agentId: string;
  source: "lane" | "backlog" | "handoff";
};
```

- [ ] **Step 5: Run shared tests and full workspace typecheck**

Run: `corepack pnpm --filter @openclaw-mission-control/shared exec tsx --test test/contracts-exports.test.ts`

Expected: PASS

Run: `corepack pnpm typecheck`

Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add packages/shared/src packages/shared/test/contracts-exports.test.ts apps/web/src/console-types.ts apps/web/src/api.ts
git commit -m "refactor: modularize shared contracts"
```

### Task 6: Add Lint And CI Guardrails

**Files:**
- Create: `.github/workflows/ci.yml`
- Create: `eslint.config.js`
- Modify: `package.json`
- Modify: `apps/server/package.json`
- Modify: `apps/web/package.json`
- Modify: `apps/memory-hub/package.json`
- Modify: `README.md`

- [ ] **Step 1: Add a failing lint command to the root workspace**

```json
{
  "scripts": {
    "lint": "corepack pnpm -r lint"
  }
}
```

```json
{
  "scripts": {
    "lint": "eslint src --ext .ts,.tsx"
  }
}
```

- [ ] **Step 2: Run lint to confirm the workspace is not wired yet**

Run: `corepack pnpm lint`

Expected: FAIL because ESLint config and per-package lint scripts are incomplete.

- [ ] **Step 3: Add a flat ESLint config and GitHub Actions workflow**

```js
import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default [
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["apps/web/src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-globals": "off"
    }
  }
];
```

```yaml
name: ci

on:
  push:
  pull_request:

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with:
          version: 10.32.1
      - uses: actions/setup-node@v4
        with:
          node-version: 20.19.0
          cache: pnpm
      - run: corepack pnpm install --frozen-lockfile
      - run: corepack pnpm lint
      - run: corepack pnpm typecheck
      - run: corepack pnpm --filter @openclaw-mission-control/server test:e2e
```

- [ ] **Step 4: Add documentation links for the architecture review and this plan**

```md
- [Architecture Review And Optimization](docs/ARCHITECTURE_REVIEW_AND_OPTIMIZATION.md)
- [Architecture Optimization Implementation Plan](docs/superpowers/plans/2026-03-29-architecture-optimization.md)
```

- [ ] **Step 5: Run lint, typecheck, and server E2E**

Run: `corepack pnpm lint`

Expected: PASS

Run: `corepack pnpm typecheck`

Expected: PASS

Run: `corepack pnpm --filter @openclaw-mission-control/server test:e2e`

Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add .github/workflows/ci.yml eslint.config.js package.json apps/server/package.json apps/web/package.json apps/memory-hub/package.json README.md
git commit -m "chore: add workspace lint and ci guardrails"
```

## Verification Checklist

Before declaring this program complete, the final agent must run all of the following from the workspace root:

- `corepack pnpm lint`
- `corepack pnpm typecheck`
- `corepack pnpm --filter @openclaw-mission-control/server test:e2e`
- `corepack pnpm test:e2e:web`

Expected final state:

- Mission Control control-plane state persists in SQLite rather than ad hoc JSON files.
- `apps/server/src/index.ts` is a thin bootstrap, not a monolith.
- Team workflow state prefers structured workflow events, with text inference only as fallback.
- `packages/shared` exports contracts by domain, and `apps/web/src/console-types.ts` contains only local UI state.
- CI enforces lint, typecheck, and server verification on every push and PR.

## Handoff Notes For Agentic Workers

- Keep each task on its own branch and PR.
- Do not mix storage migration with UI cleanup.
- If Task 4 changes contract shape, re-run Task 5’s shared cleanup before merging.
- Preserve existing route behavior while splitting modules; routing refactors should be behavior-preserving.
- If a task reveals unexpected data migration risk, stop and write a short migration note in the PR before proceeding.
