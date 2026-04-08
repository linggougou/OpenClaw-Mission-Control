import assert from "node:assert/strict";
import { chmod, mkdtemp, mkdir, writeFile } from "node:fs/promises";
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

      await writeFile(statePath, JSON.stringify(state, null, 2), "utf8");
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

type SetupFixtureOptions = {
  legacySettingsRaw?: string;
};

async function setupFixture(t: TestContext, options: SetupFixtureOptions = {}) {
  const sandboxRoot = await mkdtemp(path.join(tmpdir(), "agent-restart-route-"));
  const homeDir = path.join(sandboxRoot, "home");
  const logsDir = path.join(sandboxRoot, "logs");
  const sessionsDir = path.join(sandboxRoot, "sessions");
  const workspaceDir = path.join(sandboxRoot, "workspace");
  const settingsDir = path.join(homeDir, ".openclaw", "mission-control");
  const legacySettingsPath = path.join(settingsDir, "settings.json");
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
    mkdir(workspaceDir, { recursive: true })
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
            workspace: workspaceDir,
            agentDir: workspaceDir,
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

  if (typeof options.legacySettingsRaw === "string") {
    await mkdir(settingsDir, { recursive: true });
    await writeFile(legacySettingsPath, options.legacySettingsRaw, "utf8");
  }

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
    app
  };
}

test("restart 路由在非法 body 时返回 400", async (t) => {
  const { app } = await setupFixture(t);
  const result = await injectJson(app, {
    method: "POST",
    url: "/api/agents/ops/restart",
    payload: {
      mode: "invalid"
    }
  });

  assert.equal(result.response.statusCode, 400);
  assert.equal(result.body.ok, false);
  assert.ok(typeof result.body.message === "string" && result.body.message.length > 0);
});

test("restart 路由在 agent 不存在时返回 404", async (t) => {
  const { app } = await setupFixture(t);
  const result = await injectJson(app, {
    method: "POST",
    url: "/api/agents/not-found/restart",
    payload: {}
  });

  assert.equal(result.response.statusCode, 404);
  assert.equal(result.body.ok, false);
  assert.equal(result.body.message, "Agent not-found was not found.");
});

test("restart 路由手动模式成功时返回 operation 并写入可观测结果", async (t) => {
  const { app } = await setupFixture(t);
  const restartResult = await injectJson(app, {
    method: "POST",
    url: "/api/agents/ops/restart",
    payload: {
      mode: "manual",
      reason: "路由级 restart 回归"
    }
  });

  assert.equal(restartResult.response.statusCode, 200);
  assert.equal(restartResult.body.ok, true);
  assert.match(restartResult.body.data.operationId, /^op_/);
  assert.equal(restartResult.body.data.status, "running");
  assert.equal(restartResult.body.data.restartType, "manual");
  assert.equal(restartResult.body.data.nextStep, "manual_restart_verify");

  const operationResult = await injectJson(app, {
    method: "GET",
    url: `/api/operations/${restartResult.body.data.operationId}`
  });
  assert.equal(operationResult.response.statusCode, 200);
  assert.equal(operationResult.body.ok, true);
  assert.equal(operationResult.body.data.type, "restart");
  assert.equal(operationResult.body.data.status, "running");
  assert.equal(operationResult.body.data.nextStep, "manual_restart_verify");
  assert.ok(
    operationResult.body.data.steps.some(
      (step: { key?: string }) => step.key === "manual_instruction"
    )
  );
});

test("restart 路由在策略分流为 custom_command 时返回成功结果", async (t) => {
  const { app } = await setupFixture(t, {
    legacySettingsRaw: JSON.stringify(
      {
        restartStrategy: {
          type: "custom_command",
          command: "printf restart-ok",
          healthCheckTimeoutMs: 45_000,
          updatedAt: "2026-04-08T11:00:00.000Z"
        }
      },
      null,
      2
    )
  });
  const restartResult = await injectJson(app, {
    method: "POST",
    url: "/api/agents/ops/restart",
    payload: {}
  });

  assert.equal(restartResult.response.statusCode, 200);
  assert.equal(restartResult.body.ok, true);
  assert.match(restartResult.body.data.operationId, /^op_/);
  assert.equal(restartResult.body.data.status, "succeeded");
  assert.equal(restartResult.body.data.restartType, "custom_command");
  assert.equal(restartResult.body.data.nextStep, "post_restart_verify");
  assert.match(restartResult.body.data.message, /自定义重启命令执行完成/);

  const operationResult = await injectJson(app, {
    method: "GET",
    url: `/api/operations/${restartResult.body.data.operationId}`
  });
  assert.equal(operationResult.response.statusCode, 200);
  assert.equal(operationResult.body.ok, true);
  assert.equal(operationResult.body.data.type, "restart");
  assert.equal(operationResult.body.data.status, "succeeded");
  assert.equal(operationResult.body.data.nextStep, "post_restart_verify");
  assert.ok(
    operationResult.body.data.steps.some(
      (step: { key?: string; status?: string }) =>
        step.key === "run_command" && step.status === "succeeded"
    )
  );
});

test("restart 路由在读取重启策略失败时返回 500", async (t) => {
  const { app } = await setupFixture(t, {
    legacySettingsRaw: "{ invalid json"
  });
  const restartResult = await injectJson(app, {
    method: "POST",
    url: "/api/agents/ops/restart",
    payload: {}
  });

  assert.equal(restartResult.response.statusCode, 500);
  assert.equal(restartResult.body.ok, false);
  assert.equal(restartResult.body.message, "执行重启流程失败。");
});
