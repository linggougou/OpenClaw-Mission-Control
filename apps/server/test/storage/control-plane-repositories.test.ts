import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import {
  createAgentChangeRepository
} from "../../src/storage/repositories/agent-change-repository.js";
import { createAuditRepository } from "../../src/storage/repositories/audit-repository.js";
import {
  createOperationsRepository
} from "../../src/storage/repositories/operations-repository.js";
import {
  createSettingsRepository
} from "../../src/storage/repositories/settings-repository.js";

async function createDbPath(prefix: string) {
  const root = await mkdtemp(path.join(tmpdir(), prefix));
  return path.join(root, "control-plane.sqlite");
}

test("settings repository round-trips restart strategy and operator profile", async () => {
  const filename = await createDbPath("mission-control-settings-");
  const repo = createSettingsRepository({ filename });

  await repo.saveAll({
    restartStrategy: {
      type: "manual",
      healthCheckTimeoutMs: 45_000,
      updatedAt: "2026-03-29T00:00:00.000Z"
    },
    operatorProfile: {
      name: "值班控制台",
      updatedAt: "2026-03-29T00:00:00.000Z"
    },
    cliPathSettings: {
      cliPath: null,
      updatedAt: "2026-03-29T00:00:00.000Z"
    },
    approval: {
      updatedAt: "2026-03-29T00:00:00.000Z",
      templates: [],
      history: [],
      rules: [],
      archivedRules: []
    }
  });

  const snapshot = await repo.loadAll();

  assert.equal(snapshot.operatorProfile.name, "值班控制台");
  assert.equal(snapshot.restartStrategy.type, "manual");
  assert.equal(snapshot.cliPathSettings.cliPath, null);
});

test("audit repository appends and lists persisted events", async () => {
  const filename = await createDbPath("mission-control-audit-");
  const repo = createAuditRepository({ filename });

  await repo.append({
    id: "audit_1",
    operationId: "op_1",
    kind: "approval",
    occurredAt: "2026-03-29T00:00:00.000Z",
    time: "03-29 08:00",
    title: "批准执行",
    actor: "ops",
    target: "session:sess_1",
    result: "approved",
    tone: "positive",
    detail: "已批准执行。"
  });
  await repo.append({
    id: "audit_2",
    operationId: "op_2",
    kind: "restart",
    occurredAt: "2026-03-29T00:01:00.000Z",
    time: "03-29 08:01",
    title: "执行重启",
    actor: "ops",
    target: "agent:ops",
    result: "queued",
    tone: "warning",
    detail: "已进入重启队列。"
  });

  const events = await repo.list(10);

  assert.equal(events.length, 2);
  assert.equal(events[0]?.id, "audit_2");
  assert.equal(events[1]?.id, "audit_1");
});

test("operations repository stores latest snapshot per operation id", async () => {
  const filename = await createDbPath("mission-control-operations-");
  const repo = createOperationsRepository({ filename });

  await repo.append({
    operationId: "op_restart_1",
    type: "agent_restart",
    status: "running",
    triggeredBy: "值班控制台",
    agentId: "ops",
    sessionId: "sess_1",
    revisionId: null,
    startedAt: "2026-03-29T00:00:00.000Z",
    finishedAt: null,
    summary: "准备重启",
    steps: [
      {
        stepId: "op_restart_1_prepare",
        key: "prepare",
        label: "准备",
        status: "running",
        startedAt: "2026-03-29T00:00:00.000Z",
        finishedAt: null
      }
    ]
  });
  await repo.append({
    operationId: "op_restart_1",
    type: "agent_restart",
    status: "succeeded",
    triggeredBy: "值班控制台",
    agentId: "ops",
    sessionId: "sess_1",
    revisionId: null,
    startedAt: "2026-03-29T00:00:00.000Z",
    finishedAt: "2026-03-29T00:02:00.000Z",
    summary: "重启完成",
    steps: [
      {
        stepId: "op_restart_1_prepare",
        key: "prepare",
        label: "准备",
        status: "succeeded",
        startedAt: "2026-03-29T00:00:00.000Z",
        finishedAt: "2026-03-29T00:01:00.000Z"
      }
    ]
  });

  const detail = await repo.getById("op_restart_1");
  const operations = await repo.list(10);

  assert.equal(detail?.status, "succeeded");
  assert.equal(operations.length, 1);
  assert.equal(operations[0]?.summary, "重启完成");
});

test("agent change repository persists mutate operations", async () => {
  const filename = await createDbPath("mission-control-agent-change-");
  const repo = createAgentChangeRepository({ filename });

  await repo.mutate((store) => {
    store.drafts.ops = {
      draftId: "draft_ops_1",
      baseRevisionId: "rev_seed_1",
      updatedAt: "2026-03-29T00:00:00.000Z",
      changes: {
        model: "gpt-5.4"
      }
    };
    store.revisions.ops = [
      {
        revisionId: "rev_seed_1",
        label: "初始化快照",
        source: "seed",
        createdAt: "2026-03-29T00:00:00.000Z",
        snapshot: {
          model: "gpt-5.3",
          workspace: "/tmp/ops"
        }
      }
    ];
  });

  const persisted = await createAgentChangeRepository({ filename }).mutate((store) =>
    JSON.parse(JSON.stringify(store))
  );

  assert.equal(persisted.drafts.ops?.draftId, "draft_ops_1");
  assert.equal(persisted.revisions.ops?.[0]?.revisionId, "rev_seed_1");
});
