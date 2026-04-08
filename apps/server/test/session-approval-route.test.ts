import assert from "node:assert/strict";
import { createServer } from "node:http";
import { chmod, mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import type { FastifyInstance } from "fastify";

const FAKE_OPENCLAW_SOURCE = String.raw`#!/usr/bin/env node
import { readFile, writeFile, mkdir, access, appendFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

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

function findSessionByKey(state, sessionKey) {
  for (let index = state.sessions.length - 1; index >= 0; index -= 1) {
    const session = state.sessions[index];

    if (session && session.key === sessionKey) {
      return session;
    }
  }

  return null;
}

async function ensureFile(filePath) {
  await mkdir(path.dirname(filePath), { recursive: true });

  try {
    await access(filePath);
  } catch {
    await writeFile(filePath, "", "utf8");
  }
}

async function appendTextMessage(sessionFile, role, text) {
  await ensureFile(sessionFile);
  const line = {
    type: "message",
    timestamp: new Date().toISOString(),
    message: {
      role,
      content: [
        {
          type: "text",
          text
        }
      ]
    }
  };

  await appendFile(sessionFile, JSON.stringify(line) + "\n", "utf8");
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

    if (method === "chat.send") {
      const state = await readState();
      const session = findSessionByKey(state, params.sessionKey);

      if (!session) {
        throw new Error("Unknown session key.");
      }

      const failToken = process.env.OPENCLAW_APPROVAL_FAIL_TOKEN ?? "";
      const message = String(params.message ?? "");
      if (failToken && message.includes(failToken)) {
        throw new Error("Injected chat.send failure for approval route regression.");
      }

      const storeEntry = state.storeEntries[session.sessionId];

      if (!storeEntry?.sessionFile) {
        throw new Error("Missing session file.");
      }

      const now = Date.now();
      session.updatedAt = now;
      storeEntry.updatedAt = now;

      await appendTextMessage(storeEntry.sessionFile, "user", message);
      await appendTextMessage(storeEntry.sessionFile, "assistant", "收到审批结论，继续执行。");
      await writeState(state);

      process.stdout.write(
        JSON.stringify({
          runId: "run_" + randomUUID().slice(0, 8),
          status: "in_flight"
        })
      );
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

type MemoryIngestRequestLike = {
  events?: Array<Record<string, unknown>>;
};

async function injectJson(
  app: FastifyInstance,
  options: {
    method: "GET" | "POST";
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

async function waitFor(
  predicate: () => boolean,
  timeoutMs = 2_000,
  intervalMs = 40
) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    if (predicate()) {
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  throw new Error(`Condition not met within ${timeoutMs}ms.`);
}

async function setupFixture(t: TestContext, input?: { failToken?: string }) {
  const sandboxRoot = await mkdtemp(path.join(tmpdir(), "session-approval-route-"));
  const homeDir = path.join(sandboxRoot, "home");
  const logsDir = path.join(sandboxRoot, "logs");
  const sessionsDir = path.join(sandboxRoot, "sessions");
  const workspaceDir = path.join(sandboxRoot, "workspace");
  const fakeCliPath = path.join(sandboxRoot, "fake-openclaw.mjs");
  const fakeStatePath = path.join(sandboxRoot, "fake-openclaw-state.json");
  const controlPlaneDbPath = path.join(logsDir, "control-plane.sqlite");
  const sessionStorePath = path.join(sessionsDir, "ops-store.json");
  const initialSessionFile = path.join(sessionsDir, "sess_ops_seed.jsonl");
  const now = Date.now();
  const memoryRequests: MemoryIngestRequestLike[] = [];

  await Promise.all([
    mkdir(homeDir, { recursive: true }),
    mkdir(logsDir, { recursive: true }),
    mkdir(sessionsDir, { recursive: true }),
    mkdir(workspaceDir, { recursive: true })
  ]);

  await writeFile(
    initialSessionFile,
    [
      JSON.stringify({
        type: "message",
        timestamp: new Date(now - 10_000).toISOString(),
        message: {
          role: "user",
          content: [{ type: "text", text: "请导出今天的值班日报。" }]
        }
      }),
      JSON.stringify({
        type: "message",
        timestamp: new Date(now - 9_000).toISOString(),
        message: {
          role: "assistant",
          content: [
            {
              type: "text",
              text: "我已准备导出日报，但需要审批结论。"
            }
          ]
        }
      })
    ].join("\n") + "\n",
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
            updatedAt: now - 8_000,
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
            updatedAt: now - 8_000,
            systemSent: false,
            sessionFile: initialSessionFile,
            origin: {
              label: "平台值班"
            }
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

  const memoryServer = createServer(async (req, res) => {
    if (req.method !== "POST" || req.url !== "/api/memory/ingest") {
      res.statusCode = 404;
      res.end("not found");
      return;
    }

    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
    }

    memoryRequests.push(JSON.parse(raw) as MemoryIngestRequestLike);
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify({
        ok: true,
        requestId: "memory_ingest_test",
        data: {
          providerId: "test-memory-hub",
          accepted: 1,
          inserted: 1,
          duplicateCount: 0,
          storedAt: new Date().toISOString(),
          warnings: []
        }
      })
    );
  });

  await new Promise<void>((resolve) => {
    memoryServer.listen(0, "127.0.0.1", () => resolve());
  });

  const address = memoryServer.address();
  const port =
    typeof address === "object" && address && typeof address.port === "number"
      ? address.port
      : 0;
  const memoryHubBaseUrl = `http://127.0.0.1:${port}`;

  const originalEnv = { ...process.env };
  process.env.HOME = homeDir;
  process.env.OPENCLAW_CLI_PATH = fakeCliPath;
  process.env.OPENCLAW_TEST_STATE_PATH = fakeStatePath;
  process.env.OPENCLAW_GATEWAY_URL = "ws://127.0.0.1:18789";
  process.env.MISSION_CONTROL_DB_PATH = controlPlaneDbPath;
  process.env.MISSION_CONTROL_MEMORY_PROVIDER = "remote_hub";
  process.env.MEMORY_HUB_BASE_URL = memoryHubBaseUrl;
  process.env.OPENCLAW_APPROVAL_FAIL_TOKEN = input?.failToken ?? "";
  delete process.env.NVM_DIR;
  delete process.env.MISSION_CONTROL_SETTINGS_PATH;
  delete process.env.MISSION_CONTROL_AUDIT_LOG_PATH;
  delete process.env.MISSION_CONTROL_OPERATION_LOG_PATH;

  t.after(async () => {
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

    await new Promise<void>((resolve) => {
      memoryServer.close(() => resolve());
    });
  });

  const { resetResolvedOpenClawBin } = await import("../src/openclaw-bin.ts");
  resetResolvedOpenClawBin();
  const { buildServer } = await import("../src/index.ts");
  const app = buildServer();
  await app.ready();

  t.after(async () => {
    await app.close();
  });

  return {
    app,
    memoryRequests
  };
}

test("POST /api/sessions/:sessionId/approval 成功时写入 operation/audit/history 并上报 memory", async (t) => {
  const { app, memoryRequests } = await setupFixture(t);

  const approvalResponse = await injectJson(app, {
    method: "POST",
    url: "/api/sessions/sess_ops_seed/approval",
    payload: {
      decision: "approved",
      scope: "data-export",
      note: "批准执行本次导出。"
    }
  });

  assert.equal(approvalResponse.response.statusCode, 200);
  assert.equal(approvalResponse.body.data.decision, "approved");
  assert.equal(approvalResponse.body.data.sessionId, "sess_ops_seed");
  assert.equal(approvalResponse.body.data.sessionKey, "agent:ops:main");
  assert.match(String(approvalResponse.body.data.runId ?? ""), /^run_/);
  assert.equal(approvalResponse.body.data.status, "in_flight");
  assert.equal(
    approvalResponse.body.data.message,
    "已批准并回写会话，等待智能体继续执行。"
  );
  const operationId = String(approvalResponse.body.data.operationId);
  assert.ok(operationId.startsWith("op_"));

  const operationResponse = await injectJson(app, {
    method: "GET",
    url: `/api/operations/${operationId}`
  });
  assert.equal(operationResponse.response.statusCode, 200);
  assert.equal(operationResponse.body.data.type, "approval.resolve");
  assert.equal(operationResponse.body.data.status, "succeeded");
  assert.equal(operationResponse.body.data.sessionId, "sess_ops_seed");
  assert.equal(operationResponse.body.data.nextStep, "observe_stream");
  assert.match(
    String(operationResponse.body.data.steps?.[1]?.detail ?? ""),
    /runId:\s*run_/
  );

  const auditResponse = await injectJson(app, {
    method: "GET",
    url: `/api/audit?page=1&pageSize=20&agentId=ops&query=${encodeURIComponent(operationId)}`
  });
  assert.equal(auditResponse.response.statusCode, 200);
  assert.ok(
    auditResponse.body.data.items.some(
      (item: { kind?: string; result?: string; operationId?: string }) =>
        item.kind === "session.approval" &&
        item.result === "已批准" &&
        item.operationId === operationId
    )
  );

  const settingsResponse = await injectJson(app, {
    method: "GET",
    url: "/api/settings/approval"
  });
  assert.equal(settingsResponse.response.statusCode, 200);
  assert.equal(settingsResponse.body.data.history[0]?.operationId, operationId);
  assert.equal(settingsResponse.body.data.history[0]?.decision, "approved");
  assert.equal(settingsResponse.body.data.history[0]?.sessionId, "sess_ops_seed");

  await waitFor(() => memoryRequests.length >= 1);
  const successEvent = memoryRequests
    .flatMap((request) => request.events ?? [])
    .find(
      (event) =>
        event?.eventType === "operator_approval" &&
        event?.payload &&
        (event.payload as { operationId?: string }).operationId === operationId
    ) as { payload?: Record<string, unknown> } | undefined;

  assert.ok(successEvent);
  assert.equal(successEvent?.payload?.status, "succeeded");
  assert.equal(successEvent?.payload?.decision, "approved");
});

test("POST /api/sessions/:sessionId/approval 失败时返回 502，仍写入 operation/audit 并上报失败 memory", async (t) => {
  const failToken = "触发失败回归";
  const { app, memoryRequests } = await setupFixture(t, { failToken });
  const beforeSettingsResponse = await injectJson(app, {
    method: "GET",
    url: "/api/settings/approval"
  });
  assert.equal(beforeSettingsResponse.response.statusCode, 200);

  const beforeTemplates = structuredClone(
    beforeSettingsResponse.body.data.templates.map(
      (item: { id?: string; label?: string; scope?: string; note?: string }) => ({
        id: item.id,
        label: item.label,
        scope: item.scope,
        note: item.note
      })
    )
  );
  const beforeRules = structuredClone(
    beforeSettingsResponse.body.data.rules.map(
      (item: {
        id?: string;
        label?: string;
        topic?: string;
        decision?: string;
        scope?: string;
        note?: string;
        usageCount?: number;
        lastMatchedAt?: string | null;
      }) => ({
        id: item.id,
        label: item.label,
        topic: item.topic,
        decision: item.decision,
        scope: item.scope,
        note: item.note,
        usageCount: item.usageCount,
        lastMatchedAt: item.lastMatchedAt ?? null
      })
    )
  );
  const beforeHistory = structuredClone(beforeSettingsResponse.body.data.history);

  const approvalResponse = await injectJson(app, {
    method: "POST",
    url: "/api/sessions/sess_ops_seed/approval",
    payload: {
      decision: "rejected",
      scope: "data-export",
      note: `${failToken}：网关回写失败`
    }
  });

  assert.equal(approvalResponse.response.statusCode, 502);
  assert.equal(approvalResponse.body.ok, false);
  assert.match(approvalResponse.body.message ?? "", /回写审批结论失败/);

  const operationListResponse = await injectJson(app, {
    method: "GET",
    url: "/api/operations?page=1&pageSize=20&type=approval.resolve&status=failed"
  });
  assert.equal(operationListResponse.response.statusCode, 200);
  assert.ok(operationListResponse.body.data.items.length >= 1);
  const failedOperation = operationListResponse.body.data.items.find(
    (item: { sessionId?: string; type?: string; status?: string }) =>
      item.sessionId === "sess_ops_seed" &&
      item.type === "approval.resolve" &&
      item.status === "failed"
  );
  assert.ok(failedOperation);
  const failedOperationId = String(failedOperation.operationId);

  const auditResponse = await injectJson(app, {
    method: "GET",
    url: `/api/audit?page=1&pageSize=20&agentId=ops&query=${encodeURIComponent(failedOperationId)}`
  });
  assert.equal(auditResponse.response.statusCode, 200);
  assert.ok(
    auditResponse.body.data.items.some(
      (item: { kind?: string; result?: string; operationId?: string }) =>
        item.kind === "session.approval" &&
        item.result === "失败" &&
        item.operationId === failedOperationId
    )
  );

  await waitFor(
    () =>
      memoryRequests.some((request) =>
        (request.events ?? []).some((event) => {
          const payload = event.payload as { status?: string; operationId?: string } | undefined;
          return (
            event?.eventType === "operator_approval" &&
            payload?.status === "failed" &&
            payload.operationId === failedOperationId
          );
        })
      ),
    4_000
  );

  const failureEvent = memoryRequests
    .flatMap((request) => request.events ?? [])
    .find((event) => {
      const payload = event.payload as { operationId?: string; status?: string } | undefined;
      return (
        event?.eventType === "operator_approval" &&
        payload?.operationId === failedOperationId &&
        payload.status === "failed"
      );
    }) as { payload?: Record<string, unknown> } | undefined;

  assert.ok(failureEvent);
  assert.equal(failureEvent?.payload?.dispatchStatus, "error");
  assert.match(String(failureEvent?.payload?.error ?? ""), /Injected chat.send failure/);

  const afterSettingsResponse = await injectJson(app, {
    method: "GET",
    url: "/api/settings/approval"
  });
  assert.equal(afterSettingsResponse.response.statusCode, 200);
  assert.deepEqual(afterSettingsResponse.body.data.history, beforeHistory);
  assert.deepEqual(
    afterSettingsResponse.body.data.templates.map(
      (item: { id?: string; label?: string; scope?: string; note?: string }) => ({
        id: item.id,
        label: item.label,
        scope: item.scope,
        note: item.note
      })
    ),
    beforeTemplates
  );
  assert.deepEqual(
    afterSettingsResponse.body.data.rules.map(
      (item: {
        id?: string;
        label?: string;
        topic?: string;
        decision?: string;
        scope?: string;
        note?: string;
        usageCount?: number;
        lastMatchedAt?: string | null;
      }) => ({
        id: item.id,
        label: item.label,
        topic: item.topic,
        decision: item.decision,
        scope: item.scope,
        note: item.note,
        usageCount: item.usageCount,
        lastMatchedAt: item.lastMatchedAt ?? null
      })
    ),
    beforeRules
  );
});
