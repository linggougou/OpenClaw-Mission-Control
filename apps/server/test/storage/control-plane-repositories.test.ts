import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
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

async function withEnvironment(
  entries: Record<string, string | undefined>,
  fn: () => Promise<void>
) {
  const original = { ...process.env };

  for (const [key, value] of Object.entries(entries)) {
    if (typeof value === "string") {
      process.env[key] = value;
    } else {
      delete process.env[key];
    }
  }

  try {
    await fn();
  } finally {
    for (const key of Object.keys(process.env)) {
      if (!(key in original)) {
        delete process.env[key];
      }
    }

    for (const [key, value] of Object.entries(original)) {
      if (typeof value === "string") {
        process.env[key] = value;
      }
    }
  }
}

test("settings repository round-trips restart strategy and operator profile", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "mission-control-settings-"));
  const filename = path.join(root, "control-plane.sqlite");

  await withEnvironment(
    {
      HOME: root,
      MISSION_CONTROL_SETTINGS_PATH: path.join(root, "missing-settings.json"),
      MISSION_CONTROL_AUDIT_LOG_PATH: path.join(root, "missing-audit.jsonl"),
      MISSION_CONTROL_OPERATION_LOG_PATH: path.join(root, "missing-operations.jsonl")
    },
    async () => {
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
    }
  );
});

test("audit repository appends and lists persisted events", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "mission-control-audit-"));
  const filename = path.join(root, "control-plane.sqlite");

  await withEnvironment(
    {
      HOME: root,
      MISSION_CONTROL_SETTINGS_PATH: path.join(root, "missing-settings.json"),
      MISSION_CONTROL_AUDIT_LOG_PATH: path.join(root, "missing-audit.jsonl"),
      MISSION_CONTROL_OPERATION_LOG_PATH: path.join(root, "missing-operations.jsonl")
    },
    async () => {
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
        tone: "teal",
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
        tone: "amber",
        detail: "已进入重启队列。"
      });

      const events = await repo.list(10);

      assert.equal(events.length, 2);
      assert.equal(events[0]?.id, "audit_2");
      assert.equal(events[1]?.id, "audit_1");
    }
  );
});

test("operations repository stores latest snapshot per operation id", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "mission-control-operations-"));
  const filename = path.join(root, "control-plane.sqlite");

  await withEnvironment(
    {
      HOME: root,
      MISSION_CONTROL_SETTINGS_PATH: path.join(root, "missing-settings.json"),
      MISSION_CONTROL_AUDIT_LOG_PATH: path.join(root, "missing-audit.jsonl"),
      MISSION_CONTROL_OPERATION_LOG_PATH: path.join(root, "missing-operations.jsonl")
    },
    async () => {
      const repo = createOperationsRepository({ filename });

      await repo.append({
        operationId: "op_restart_1",
        type: "restart",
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
        type: "restart",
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
    }
  );
});

test("agent change repository persists mutate operations", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "mission-control-agent-change-"));
  const filename = path.join(root, "control-plane.sqlite");

  await withEnvironment(
    {
      HOME: root,
      MISSION_CONTROL_SETTINGS_PATH: path.join(root, "missing-settings.json"),
      MISSION_CONTROL_AUDIT_LOG_PATH: path.join(root, "missing-audit.jsonl"),
      MISSION_CONTROL_OPERATION_LOG_PATH: path.join(root, "missing-operations.jsonl")
    },
    async () => {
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
    }
  );
});

test("settings repository imports legacy settings json into sqlite", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "mission-control-settings-legacy-"));
  const filename = path.join(root, "control-plane.sqlite");
  const legacySettingsPath = path.join(root, "settings.json");

  await writeFile(
    legacySettingsPath,
    JSON.stringify(
      {
        restartStrategy: {
          type: "manual",
          healthCheckTimeoutMs: 60_000,
          updatedAt: "2026-03-29T00:00:00.000Z"
        },
        operatorProfile: {
          name: "旧值班台",
          updatedAt: "2026-03-29T00:00:00.000Z"
        },
        cliPathSettings: {
          cliPath: "/tmp/openclaw",
          updatedAt: "2026-03-29T00:00:00.000Z"
        },
        approval: {
          updatedAt: "2026-03-29T00:00:00.000Z",
          templates: [],
          history: [],
          rules: [],
          archivedRules: []
        }
      },
      null,
      2
    ),
    "utf8"
  );

  await withEnvironment(
    {
      MISSION_CONTROL_SETTINGS_PATH: legacySettingsPath
    },
    async () => {
      const snapshot = await createSettingsRepository({ filename }).loadAll();
      assert.equal(snapshot.operatorProfile.name, "旧值班台");
      assert.equal(snapshot.cliPathSettings.cliPath, "/tmp/openclaw");
    }
  );

  const imported = await createSettingsRepository({ filename }).loadAll();
  assert.equal(imported.operatorProfile.name, "旧值班台");
});

test("audit repository imports legacy jsonl into sqlite", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "mission-control-audit-legacy-"));
  const filename = path.join(root, "control-plane.sqlite");
  const legacyAuditPath = path.join(root, "audit.jsonl");

  await writeFile(
    legacyAuditPath,
    [
      JSON.stringify({
        id: "audit_legacy_1",
        operationId: "op_legacy_1",
        kind: "approval",
        occurredAt: "2026-03-29T00:00:00.000Z",
        time: "03-29 08:00",
        title: "批准执行",
        actor: "ops",
        target: "session:sess_1",
        result: "approved",
        tone: "teal",
        detail: "已批准执行。"
      }),
      "{not-json}",
      JSON.stringify({
        id: "audit_legacy_2",
        operationId: "op_legacy_2",
        kind: "restart",
        occurredAt: "2026-03-29T00:01:00.000Z",
        time: "03-29 08:01",
        title: "执行重启",
        actor: "ops",
        target: "agent:ops",
        result: "queued",
        tone: "amber",
        detail: "已进入重启队列。"
      })
    ].join("\n") + "\n",
    "utf8"
  );

  await withEnvironment(
    {
      MISSION_CONTROL_AUDIT_LOG_PATH: legacyAuditPath
    },
    async () => {
      const events = await createAuditRepository({ filename }).list(10);
      assert.equal(events.length, 2);
      assert.equal(events[0]?.id, "audit_legacy_2");
    }
  );

  const imported = await createAuditRepository({ filename }).list(10);
  assert.equal(imported[1]?.id, "audit_legacy_1");
});

test("operations repository imports latest legacy snapshots into sqlite", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "mission-control-operations-legacy-"));
  const filename = path.join(root, "control-plane.sqlite");
  const legacyOperationsPath = path.join(root, "operations.jsonl");

  await writeFile(
    legacyOperationsPath,
    [
      JSON.stringify({
        operationId: "op_restart_legacy",
        type: "restart",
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
            stepId: "op_restart_legacy_prepare",
            key: "prepare",
            label: "准备",
            status: "running",
            startedAt: "2026-03-29T00:00:00.000Z",
            finishedAt: null
          }
        ]
      }),
      JSON.stringify({
        operationId: "op_restart_legacy",
        type: "restart",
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
            stepId: "op_restart_legacy_prepare",
            key: "prepare",
            label: "准备",
            status: "succeeded",
            startedAt: "2026-03-29T00:00:00.000Z",
            finishedAt: "2026-03-29T00:01:00.000Z"
          }
        ]
      })
    ].join("\n") + "\n",
    "utf8"
  );

  await withEnvironment(
    {
      MISSION_CONTROL_OPERATION_LOG_PATH: legacyOperationsPath
    },
    async () => {
      const detail = await createOperationsRepository({ filename }).getById("op_restart_legacy");
      assert.equal(detail?.status, "succeeded");
    }
  );

  const imported = await createOperationsRepository({ filename }).list(10);
  assert.equal(imported.length, 1);
  assert.equal(imported[0]?.summary, "重启完成");
});

test("agent change repository imports legacy store into sqlite", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "mission-control-agent-change-legacy-"));
  const filename = path.join(root, "control-plane.sqlite");
  const homeDir = path.join(root, "home");
  const legacyStorePath = path.join(
    homeDir,
    ".openclaw",
    "mission-control",
    "agent-change-store.json"
  );

  await mkdir(path.dirname(legacyStorePath), { recursive: true });
  await writeFile(
    legacyStorePath,
    JSON.stringify(
      {
        drafts: {
          ops: {
            draftId: "draft_ops_legacy",
            baseRevisionId: "rev_seed_legacy",
            updatedAt: "2026-03-29T00:00:00.000Z",
            changes: {
              workspace: "/tmp/ops"
            }
          }
        },
        revisions: {
          ops: [
            {
              revisionId: "rev_seed_legacy",
              label: "初始化快照",
              source: "seed",
              createdAt: "2026-03-29T00:00:00.000Z",
              snapshot: {
                model: "gpt-5.4",
                workspace: "/tmp/ops"
              }
            }
          ]
        }
      },
      null,
      2
    ),
    "utf8"
  );

  await withEnvironment(
    {
      HOME: homeDir
    },
    async () => {
      const imported = await createAgentChangeRepository({ filename }).mutate((store) =>
        JSON.parse(JSON.stringify(store))
      );
      assert.equal(imported.drafts.ops?.draftId, "draft_ops_legacy");
      assert.equal(imported.revisions.ops?.[0]?.revisionId, "rev_seed_legacy");
    }
  );

  const persisted = await createAgentChangeRepository({ filename }).mutate((store) =>
    JSON.parse(JSON.stringify(store))
  );
  assert.equal(persisted.drafts.ops?.draftId, "draft_ops_legacy");
});
