import assert from "node:assert/strict";
import { chmod, mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import Fastify, { type FastifyInstance } from "fastify";
import registerAgentRoutes from "../src/routes/agent-routes.js";
import registerOperationsRoutes from "../src/routes/operations-routes.js";

const FAKE_OPENCLAW_SOURCE = String.raw`#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";

const statePath = process.env.OPENCLAW_TEST_STATE_PATH;

if (!statePath) {
  throw new Error("OPENCLAW_TEST_STATE_PATH is required.");
}

const args = process.argv.slice(2);

async function readState() {
  const raw = await readFile(statePath, "utf8");
  return JSON.parse(raw);
}

async function writeState(state) {
  await writeFile(statePath, JSON.stringify(state, null, 2), "utf8");
}

function parseParams(inputArgs) {
  const paramsIndex = inputArgs.indexOf("--params");

  if (paramsIndex < 0 || !inputArgs[paramsIndex + 1]) {
    return {};
  }

  return JSON.parse(inputArgs[paramsIndex + 1]);
}

function buildSessions(state) {
  return state.sessions.map((session) => ({
    ...session,
    ageMs: Math.max(0, Date.now() - session.updatedAt)
  }));
}

async function main() {
  if (args[0] === "agents" && args[1] === "list") {
    const state = await readState();
    process.stdout.write(JSON.stringify(state.agents));
    return;
  }

  if (args[0] === "sessions" && args[1] === "--all-agents") {
    const state = await readState();
    process.stdout.write(
      JSON.stringify({
        stores: state.agents.map((agent) => ({
          agentId: agent.id,
          path: state.storePath
        })),
        count: state.sessions.length,
        sessions: buildSessions(state)
      })
    );
    return;
  }

  if (args[0] === "health") {
    const state = await readState();
    process.stdout.write(
      JSON.stringify({
        ok: true,
        ts: Date.now(),
        heartbeatSeconds: 15,
        defaultAgentId: state.defaultAgentId,
        agents: state.agents.map((agent) => ({
          agentId: agent.id,
          isDefault: agent.id === state.defaultAgentId,
          heartbeat: {
            enabled: true,
            every: "15s",
            everyMs: 15000
          },
          sessions: {
            path: state.storePath,
            count: state.sessions.filter((session) => session.agentId === agent.id).length,
            recent: []
          }
        }))
      })
    );
    return;
  }

  if (args[0] === "gateway" && args[1] === "call") {
    const method = args[2];
    const params = parseParams(args);

    if (method === "status") {
      const state = await readState();
      process.stdout.write(
        JSON.stringify({
          runtimeVersion: "fake-openclaw-runtime",
          heartbeat: {
            defaultAgentId: state.defaultAgentId
          },
          sessions: {
            count: state.sessions.length,
            defaults: {
              model: "gpt-5.4",
              contextTokens: 8192
            }
          }
        })
      );
      return;
    }

    if (method === "agents.update") {
      const state = await readState();
      const agent = state.agents.find((item) => item.id === params.agentId);

      if (!agent) {
        throw new Error("Unknown agent.");
      }

      if (typeof params.model === "string") {
        agent.model = params.model;
      }

      if (typeof params.workspace === "string") {
        agent.workspace = params.workspace;
      }

      await writeState(state);
      process.stdout.write(JSON.stringify({ ok: true, agentId: agent.id }));
      return;
    }
  }

  throw new Error("Unsupported fake openclaw command: " + args.join(" "));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
`;

async function injectJson(
  app: FastifyInstance,
  options: {
    method: "GET" | "POST" | "PATCH";
    url: string;
    payload?: unknown;
  }
) {
  const response = await app.inject({
    method: options.method,
    url: options.url,
    ...(options.payload ? { payload: options.payload } : {})
  });

  return {
    response,
    body: JSON.parse(response.body) as {
      ok: boolean;
      message?: string;
      data?: any;
    }
  };
}

async function setupFixture(t: TestContext) {
  const sandboxRoot = await mkdtemp(path.join(tmpdir(), "agent-rollback-route-"));
  const homeDir = path.join(sandboxRoot, "home");
  const logsDir = path.join(sandboxRoot, "logs");
  const sessionsDir = path.join(sandboxRoot, "sessions");
  const workspaceInitial = path.join(sandboxRoot, "workspace-initial");
  const workspaceUpdated = path.join(sandboxRoot, "workspace-updated");
  const fakeCliPath = path.join(sandboxRoot, "fake-openclaw.mjs");
  const fakeStatePath = path.join(sandboxRoot, "fake-openclaw-state.json");
  const controlPlaneDbPath = path.join(logsDir, "control-plane.sqlite");
  const sessionStorePath = path.join(sessionsDir, "ops-store.json");
  const sessionFilePath = path.join(sessionsDir, "sess_ops_seed.jsonl");
  const now = Date.now();

  await Promise.all([
    mkdir(homeDir, { recursive: true }),
    mkdir(logsDir, { recursive: true }),
    mkdir(sessionsDir, { recursive: true }),
    mkdir(workspaceInitial, { recursive: true }),
    mkdir(workspaceUpdated, { recursive: true })
  ]);

  await writeFile(sessionFilePath, "", "utf8");
  await writeFile(
    sessionStorePath,
    JSON.stringify(
      {
        sess_ops_seed: {
          sessionId: "sess_ops_seed",
          updatedAt: now,
          systemSent: false,
          sessionFile: sessionFilePath
        }
      },
      null,
      2
    ),
    "utf8"
  );

  await writeFile(
    fakeStatePath,
    JSON.stringify(
      {
        defaultAgentId: "ops",
        storePath: sessionStorePath,
        agents: [
          {
            id: "ops",
            name: "Ops Watch",
            identityName: "运维观察员",
            workspace: workspaceInitial,
            agentDir: workspaceInitial,
            model: "gpt-5.4",
            isDefault: true
          }
        ],
        sessions: [
          {
            key: "agent:ops:main",
            sessionId: "sess_ops_seed",
            updatedAt: now - 10_000,
            ageMs: 10_000,
            agentId: "ops",
            model: "gpt-5.4",
            modelProvider: "fake",
            contextTokens: 8192,
            kind: "main"
          }
        ],
        storeEntries: {
          sess_ops_seed: {
            sessionId: "sess_ops_seed",
            updatedAt: now - 10_000,
            systemSent: false,
            sessionFile: sessionFilePath
          }
        }
      },
      null,
      2
    ),
    "utf8"
  );

  await writeFile(fakeCliPath, FAKE_OPENCLAW_SOURCE, "utf8");
  await chmod(fakeCliPath, 0o755);

  const originalEnv = { ...process.env };
  process.env.HOME = homeDir;
  process.env.OPENCLAW_CLI_PATH = fakeCliPath;
  process.env.OPENCLAW_TEST_STATE_PATH = fakeStatePath;
  process.env.OPENCLAW_GATEWAY_URL = "ws://127.0.0.1:18789";
  process.env.MISSION_CONTROL_DB_PATH = controlPlaneDbPath;
  delete process.env.NVM_DIR;
  delete process.env.MISSION_CONTROL_SETTINGS_PATH;
  delete process.env.MISSION_CONTROL_AUDIT_LOG_PATH;
  delete process.env.MISSION_CONTROL_OPERATION_LOG_PATH;

  const { resetResolvedOpenClawBin } = await import("../src/openclaw-bin.ts");
  const { invalidateReadModelCache } = await import("../src/openclaw-read-model.ts");
  resetResolvedOpenClawBin();
  invalidateReadModelCache();

  const app = Fastify({ logger: false });
  await app.register(registerAgentRoutes);
  await app.register(registerOperationsRoutes);
  await app.ready();

  t.after(async () => {
    await app.close();
    for (const key of Object.keys(process.env)) {
      if (!(key in originalEnv)) {
        delete process.env[key];
      }
    }

    for (const [key, value] of Object.entries(originalEnv)) {
      if (typeof value === "string") {
        process.env[key] = value;
      }
    }
  });

  return {
    app,
    fakeStatePath,
    workspaceInitial,
    workspaceUpdated
  };
}

test("rollback 路由在非法 body 时返回 400", async (t) => {
  const { app } = await setupFixture(t);
  const result = await injectJson(app, {
    method: "POST",
    url: "/api/agents/ops/rollback",
    payload: {}
  });

  assert.equal(result.response.statusCode, 400);
  assert.equal(result.body.ok, false);
  assert.ok(typeof result.body.message === "string" && result.body.message.length > 0);
});

test("rollback 路由在 agent 不存在时返回 404", async (t) => {
  const { app } = await setupFixture(t);
  const result = await injectJson(app, {
    method: "POST",
    url: "/api/agents/not-found/rollback",
    payload: {
      targetRevisionId: "rev_missing"
    }
  });

  assert.equal(result.response.statusCode, 404);
  assert.equal(result.body.ok, false);
  assert.equal(result.body.message, "Agent not-found was not found.");
});

test("rollback 路由成功时返回 operationId 并回滚到目标修订", async (t) => {
  const { app, fakeStatePath, workspaceInitial, workspaceUpdated } = await setupFixture(t);

  const changeStateResult = await injectJson(app, {
    method: "GET",
    url: "/api/agents/ops/change-state"
  });
  assert.equal(changeStateResult.response.statusCode, 200);

  const baseRevisionId =
    changeStateResult.body.data.revisions[
      changeStateResult.body.data.revisions.length - 1
    ].revisionId;

  const draftResult = await injectJson(app, {
    method: "PATCH",
    url: "/api/agents/ops/draft",
    payload: {
      baseRevisionId,
      changes: {
        workspace: workspaceUpdated
      }
    }
  });
  assert.equal(draftResult.response.statusCode, 200);
  const draftId = draftResult.body.data.draft?.draftId;
  assert.ok(typeof draftId === "string" && draftId.length > 0);

  const applyResult = await injectJson(app, {
    method: "POST",
    url: "/api/agents/ops/apply",
    payload: {
      draftId,
      label: "rollback 路由级回归"
    }
  });
  assert.equal(applyResult.response.statusCode, 200);

  const afterApplyState = JSON.parse(await readFile(fakeStatePath, "utf8")) as {
    agents: Array<{ workspace: string }>;
  };
  assert.equal(afterApplyState.agents[0]?.workspace, workspaceUpdated);

  const rollbackResult = await injectJson(app, {
    method: "POST",
    url: "/api/agents/ops/rollback",
    payload: {
      targetRevisionId: baseRevisionId,
      reason: "回退到初始修订"
    }
  });

  assert.equal(rollbackResult.response.statusCode, 200);
  assert.equal(rollbackResult.body.ok, true);
  assert.match(rollbackResult.body.data.operationId, /^op_/);
  assert.match(rollbackResult.body.data.revisionId, /^rev_/);
  assert.equal(rollbackResult.body.data.targetRevisionId, baseRevisionId);
  const operationId = rollbackResult.body.data.operationId;

  const operationResult = await injectJson(app, {
    method: "GET",
    url: `/api/operations/${operationId}`
  });
  assert.equal(operationResult.response.statusCode, 200);
  assert.equal(operationResult.body.ok, true);
  assert.equal(operationResult.body.data.type, "rollback");
  assert.equal(operationResult.body.data.status, "succeeded");
  assert.equal(operationResult.body.data.revisionId, rollbackResult.body.data.revisionId);
  assert.equal(operationResult.body.data.nextStep, "observe");

  const revisionDetailResult = await injectJson(app, {
    method: "GET",
    url: `/api/agents/ops/revisions/${rollbackResult.body.data.revisionId}`
  });
  assert.equal(revisionDetailResult.response.statusCode, 200);
  assert.equal(
    revisionDetailResult.body.data.revision.snapshot.workspace,
    workspaceInitial
  );

  const finalState = JSON.parse(await readFile(fakeStatePath, "utf8")) as {
    agents: Array<{ workspace: string }>;
  };
  assert.equal(finalState.agents[0]?.workspace, workspaceInitial);
});

test("rollback 路由在目标修订不存在时返回 400，并写入 failed operation", async (t) => {
  const { app } = await setupFixture(t);

  const rollbackResult = await injectJson(app, {
    method: "POST",
    url: "/api/agents/ops/rollback",
    payload: {
      targetRevisionId: "rev_missing",
      reason: "验证失败分支"
    }
  });

  assert.equal(rollbackResult.response.statusCode, 400);
  assert.equal(rollbackResult.body.ok, false);
  assert.equal(rollbackResult.body.message, "目标修订不存在。");

  const operationsResult = await injectJson(app, {
    method: "GET",
    url: "/api/operations?page=1&pageSize=20&type=rollback&status=failed"
  });
  assert.equal(operationsResult.response.statusCode, 200);
  assert.ok(
    operationsResult.body.data.items.some(
      (item: {
        type?: string;
        status?: string;
        error?: string;
        summary?: string;
      }) =>
        item.type === "rollback" &&
        item.status === "failed" &&
        item.error === "目标修订不存在。" &&
        item.summary === "修订回滚失败。"
    )
  );
});
