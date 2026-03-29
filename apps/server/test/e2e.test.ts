import assert from "node:assert/strict";
import { chmod, mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import type { FastifyInstance } from "fastify";

const FAKE_OPENCLAW_SOURCE = String.raw`#!/usr/bin/env node
import { randomUUID } from "node:crypto";
import { access, appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const statePath = process.env.OPENCLAW_TEST_STATE_PATH;

if (!statePath) {
  throw new Error("OPENCLAW_TEST_STATE_PATH is required.");
}

const args = process.argv.slice(2);

async function readState() {
  const raw = await readFile(statePath, "utf8");
  return JSON.parse(raw);
}

async function ensureFile(filePath) {
  await mkdir(path.dirname(filePath), { recursive: true });

  try {
    await access(filePath);
  } catch {
    await writeFile(filePath, "", "utf8");
  }
}

async function syncStore(state) {
  await mkdir(path.dirname(state.storePath), { recursive: true });
  await writeFile(
    state.storePath,
    JSON.stringify(state.storeEntries ?? {}, null, 2),
    "utf8"
  );
}

async function writeState(state) {
  await syncStore(state);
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

async function handleAgentsList() {
  const state = await readState();
  process.stdout.write(JSON.stringify(state.agents));
}

async function handleSessionsList() {
  const state = await readState();
  await syncStore(state);
  const sessions = buildSessions(state);
  process.stdout.write(
    JSON.stringify({
      stores: state.agents.map((agent) => ({
        agentId: agent.id,
        path: state.storePath
      })),
      count: sessions.length,
      sessions
    })
  );
}

async function handleHealth() {
  const state = await readState();
  const sessions = buildSessions(state);
  process.stdout.write(
    JSON.stringify({
      ok: true,
      ts: Date.now(),
      heartbeatSeconds: 15,
      defaultAgentId: state.defaultAgentId,
      agents: state.agents.map((agent) => {
        const recent = sessions
          .filter((session) => session.agentId === agent.id)
          .slice(0, 3)
          .map((session) => ({
            key: session.key,
            updatedAt: session.updatedAt,
            age: session.ageMs
          }));

        return {
          agentId: agent.id,
          isDefault: agent.id === state.defaultAgentId,
          heartbeat: {
            enabled: true,
            every: "15s",
            everyMs: 15000
          },
          sessions: {
            path: state.storePath,
            count: recent.length,
            recent
          }
        };
      })
    })
  );
}

async function handleGatewayStatus() {
  const state = await readState();
  const defaultAgent =
    state.agents.find((agent) => agent.id === state.defaultAgentId) ?? state.agents[0];
  process.stdout.write(
    JSON.stringify({
      runtimeVersion: "fake-openclaw-runtime",
      heartbeat: {
        defaultAgentId: state.defaultAgentId
      },
      sessions: {
        count: state.sessions.length,
        defaults: {
          model: defaultAgent?.model ?? "unknown",
          contextTokens: 8192
        }
      }
    })
  );
}

async function handleAgentsUpdate(params) {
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
}

async function handleSessionReset(params) {
  const state = await readState();
  const sourceSession = findSessionByKey(state, params.key);
  const agentId = sourceSession?.agentId ?? state.defaultAgentId;
  const nextSessionId = "sess_" + randomUUID().slice(0, 8);
  const sessionFile = path.join(path.dirname(state.storePath), nextSessionId + ".jsonl");
  const now = Date.now();
  const defaultAgent =
    state.agents.find((agent) => agent.id === agentId) ?? state.agents[0];

  state.sessions.push({
    key: params.key,
    sessionId: nextSessionId,
    updatedAt: now,
    agentId,
    model: defaultAgent?.model ?? "gpt-5.4",
    modelProvider: "fake",
    contextTokens: 8192,
    kind: "main"
  });
  state.storeEntries[nextSessionId] = {
    sessionId: nextSessionId,
    updatedAt: now,
    systemSent: false,
    sessionFile,
    origin: {
      label: "平台值班"
    }
  };

  await ensureFile(sessionFile);
  await writeState(state);
  process.stdout.write(
    JSON.stringify({
      ok: true,
      key: params.key,
      entry: {
        sessionId: nextSessionId
      }
    })
  );
}

async function handleChatSend(params) {
  const state = await readState();
  const session = findSessionByKey(state, params.sessionKey);

  if (!session) {
    throw new Error("Unknown session key.");
  }

  const storeEntry = state.storeEntries[session.sessionId];

  if (!storeEntry?.sessionFile) {
    throw new Error("Missing session file.");
  }

  const now = Date.now();
  session.updatedAt = now;
  storeEntry.updatedAt = now;

  const message = String(params.message ?? "");
  const assistantReply = message.includes("VERDICT: PASS") || message.includes("最小可用性验证")
    ? "VERDICT: PASS\n重启后已恢复可用。"
    : "已收到：" + message.slice(0, 48);

  await appendTextMessage(storeEntry.sessionFile, "user", message);
  await appendTextMessage(storeEntry.sessionFile, "assistant", assistantReply);
  await writeState(state);

  process.stdout.write(
    JSON.stringify({
      runId: "run_" + randomUUID().slice(0, 8),
      status: "ok"
    })
  );
}

async function handleChatAbort() {
  process.stdout.write(
    JSON.stringify({
      ok: true,
      aborted: true,
      runIds: []
    })
  );
}

async function main() {
  if (args[0] === "agents" && args[1] === "list") {
    await handleAgentsList();
    return;
  }

  if (args[0] === "sessions" && args[1] === "--all-agents") {
    await handleSessionsList();
    return;
  }

  if (args[0] === "health") {
    await handleHealth();
    return;
  }

  if (args[0] === "gateway" && args[1] === "call") {
    const method = args[2];
    const params = parseParams(args);

    if (method === "status") {
      await handleGatewayStatus();
      return;
    }

    if (method === "agents.update") {
      await handleAgentsUpdate(params);
      return;
    }

    if (method === "sessions.reset") {
      await handleSessionReset(params);
      return;
    }

    if (method === "chat.send") {
      await handleChatSend(params);
      return;
    }

    if (method === "chat.abort") {
      await handleChatAbort();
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

async function waitForSseEvent(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  predicate: (event: any) => boolean,
  timeoutMs = 8_000
) {
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const chunk = await Promise.race([
      reader.read(),
      new Promise<never>((_, reject) => {
        setTimeout(() => {
          reject(new Error("Timed out while waiting for SSE event."));
        }, timeoutMs);
      })
    ]);

    if (chunk.done) {
      throw new Error("SSE stream closed before the expected event arrived.");
    }

    buffer += decoder.decode(chunk.value, { stream: true });
    const segments = buffer.split("\n\n");
    buffer = segments.pop() ?? "";

    for (const segment of segments) {
      const trimmed = segment.trim();

      if (!trimmed || trimmed.startsWith(":")) {
        continue;
      }

      const data = trimmed
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trim())
        .join("\n");

      if (!data) {
        continue;
      }

      const event = JSON.parse(data);

      if (predicate(event)) {
        return event;
      }
    }
  }
}

test("server resolves openclaw from saved setting when PATH is incomplete", async (t) => {
  const sandboxRoot = await mkdtemp(path.join(tmpdir(), "mission-control-openclaw-bin-"));
  const fakeBinDir = path.join(sandboxRoot, "bin");
  const fakeCliPath = path.join(fakeBinDir, "openclaw");
  const settingsPath = path.join(sandboxRoot, "settings.json");

  await mkdir(fakeBinDir, { recursive: true });

  await writeFile(fakeCliPath, "#!/bin/sh\nexit 0\n", "utf8");
  await chmod(fakeCliPath, 0o755);
  await writeFile(
    settingsPath,
    JSON.stringify(
      {
        restartStrategy: {
          type: "manual",
          healthCheckTimeoutMs: 45_000,
          updatedAt: new Date().toISOString()
        },
        operatorProfile: {
          name: "值班控制台",
          updatedAt: new Date().toISOString()
        },
        cliPathSettings: {
          cliPath: fakeCliPath,
          updatedAt: new Date().toISOString()
        },
        approval: {
          updatedAt: new Date().toISOString(),
          templates: [],
          history: [],
          rules: []
        }
      },
      null,
      2
    ),
    "utf8"
  );

  const originalEnv = { ...process.env };
  process.env.PATH = "/usr/bin:/bin";
  delete process.env.OPENCLAW_CLI_PATH;
  delete process.env.NVM_DIR;
  process.env.MISSION_CONTROL_SETTINGS_PATH = settingsPath;

  t.after(() => {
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

  const { resolveOpenClawBin, resetResolvedOpenClawBin } = await import("../src/openclaw-bin.ts");
  resetResolvedOpenClawBin();

  const resolved = await resolveOpenClawBin();
  assert.equal(resolved, fakeCliPath);

  resetResolvedOpenClawBin();
});

test("operation stream returns offline SSE when operation does not exist", async (t) => {
  const sandboxRoot = await mkdtemp(path.join(tmpdir(), "mission-control-missing-op-"));
  const homeDir = path.join(sandboxRoot, "home");
  const logsDir = path.join(sandboxRoot, "logs");
  const settingsPath = path.join(logsDir, "settings.json");
  const operationLogPath = path.join(logsDir, "operations.jsonl");

  await Promise.all([
    mkdir(homeDir, { recursive: true }),
    mkdir(logsDir, { recursive: true })
  ]);

  await writeFile(
    settingsPath,
    JSON.stringify(
      {
        restartStrategy: {
          type: "manual",
          healthCheckTimeoutMs: 45_000,
          updatedAt: new Date().toISOString()
        },
        operatorProfile: {
          name: "值班控制台",
          updatedAt: new Date().toISOString()
        },
        cliPathSettings: {
          cliPath: null,
          updatedAt: new Date().toISOString()
        },
        approval: {
          updatedAt: new Date().toISOString(),
          templates: [],
          history: [],
          rules: []
        }
      },
      null,
      2
    ),
    "utf8"
  );

  const originalEnv = { ...process.env };
  process.env.HOME = homeDir;
  process.env.MISSION_CONTROL_SETTINGS_PATH = settingsPath;
  process.env.MISSION_CONTROL_OPERATION_LOG_PATH = operationLogPath;
  delete process.env.OPENCLAW_CLI_PATH;
  delete process.env.NVM_DIR;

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
  });

  const { resetResolvedOpenClawBin } = await import("../src/openclaw-bin.ts");
  resetResolvedOpenClawBin();
  const { buildServer } = await import("../src/index.ts");
  const app = buildServer();
  await app.ready();
  const baseUrl = await app.listen({ host: "127.0.0.1", port: 0 });

  t.after(async () => {
    await app.close();
  });

  const response = await fetch(`${baseUrl}/api/operations/op_missing/stream`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "text/event-stream; charset=utf-8");

  const reader = response.body?.getReader();
  assert.ok(reader);

  const firstEvent = await waitForSseEvent(reader!, (event) => event?.type === "stream-status");
  assert.equal(firstEvent.state, "offline");
  assert.match(firstEvent.message, /op_missing/);
});

test("mission control keeps config and restart flow traceable end to end", async (t) => {
  const sandboxRoot = await mkdtemp(path.join(tmpdir(), "mission-control-e2e-"));
  const homeDir = path.join(sandboxRoot, "home");
  const logsDir = path.join(sandboxRoot, "logs");
  const sessionsDir = path.join(sandboxRoot, "sessions");
  const workspaceInitial = path.join(sandboxRoot, "workspace-initial");
  const workspaceUpdated = path.join(sandboxRoot, "workspace-updated");
  const fakeCliPath = path.join(sandboxRoot, "fake-openclaw.mjs");
  const fakeStatePath = path.join(sandboxRoot, "fake-openclaw-state.json");
  const settingsPath = path.join(logsDir, "settings.json");
  const auditLogPath = path.join(logsDir, "audit.jsonl");
  const operationLogPath = path.join(logsDir, "operations.jsonl");
  const sessionStorePath = path.join(sessionsDir, "ops-store.json");
  const initialSessionFile = path.join(sessionsDir, "sess_ops_seed.jsonl");
  const queueRoot = path.join(homeDir, ".openclaw", "company", "queues");
  const queueDoingDir = path.join(queueRoot, "doing");
  const queueReviewDir = path.join(queueRoot, "review");
  const queueTaskId = "TASK-2026-03-27-001-ops-console-flow";
  const queueTaskPath = path.join(queueDoingDir, `${queueTaskId}.md`);
  const now = Date.now();

  await Promise.all([
    mkdir(homeDir, { recursive: true }),
    mkdir(logsDir, { recursive: true }),
    mkdir(sessionsDir, { recursive: true }),
    mkdir(workspaceInitial, { recursive: true }),
    mkdir(workspaceUpdated, { recursive: true }),
    mkdir(queueDoingDir, { recursive: true }),
    mkdir(queueReviewDir, { recursive: true })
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
              text: "我已准备导出日报，但当前策略要求人工批准后才能继续。"
            }
          ]
        }
      }),
      JSON.stringify({
        type: "message",
        timestamp: new Date(now - 8_500).toISOString(),
        message: {
          role: "toolResult",
          toolName: "export_csv",
          isError: true,
          details: {
            aggregated: "动作被策略拦截：需要 `data-export` 范围的人工批准。"
          },
          content: []
        }
      })
    ].join("\n") + "\n",
    "utf8"
  );

  await writeFile(
    queueTaskPath,
    [
      "# TASK-2026-03-27-001 Ops console flow",
      "",
      "## Goal",
      "- 修复值班台网关读取链路并补齐回归。",
      "",
      "## Owner",
      "- ops",
      "",
      "## Blocker",
      "- none",
      "",
      "## Handoff",
      "- current_state: doing",
      "- what_is_true_now: 网关读取异常已定位。",
      "- what_changed: 增加状态条和重试入口。",
      "- required_next_action: 提交复核并确认上线口径。",
      "",
      "## State history",
      "- 2026-03-27T10:00:00.000Z · inbox -> doing · 值班控制台",
      "",
      "## Review notes",
      "- 待补 e2e 回归用例。"
    ].join("\n"),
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

  const originalEnv = { ...process.env };
  process.env.HOME = homeDir;
  process.env.OPENCLAW_CLI_PATH = fakeCliPath;
  process.env.OPENCLAW_TEST_STATE_PATH = fakeStatePath;
  process.env.OPENCLAW_GATEWAY_URL = "ws://127.0.0.1:18789";
  process.env.MISSION_CONTROL_SETTINGS_PATH = settingsPath;
  process.env.MISSION_CONTROL_AUDIT_LOG_PATH = auditLogPath;
  process.env.MISSION_CONTROL_OPERATION_LOG_PATH = operationLogPath;
  delete process.env.NVM_DIR;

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
  });

  const { resetResolvedOpenClawBin } = await import("../src/openclaw-bin.ts");
  resetResolvedOpenClawBin();
  const { buildServer } = await import("../src/index.ts");
  const app = buildServer();
  await app.ready();
  const baseUrl = await app.listen({
    host: "127.0.0.1",
    port: 0
  });

  const consoleStreamController = new AbortController();
  const consoleStreamResponse = await fetch(`${baseUrl}/api/console/stream`, {
    signal: consoleStreamController.signal
  });
  assert.equal(consoleStreamResponse.status, 200);
  assert.ok(consoleStreamResponse.body);
  const consoleStreamReader = consoleStreamResponse.body.getReader();

  t.after(async () => {
    consoleStreamController.abort();
    await consoleStreamReader.cancel().catch(() => undefined);
    await app.close();
  });

  const initialConsoleStatus = await waitForSseEvent(
    consoleStreamReader,
    (event) => event?.type === "stream-status"
  );
  assert.equal(initialConsoleStatus.state, "live");

  const agentsResponse = await injectJson(app, {
    method: "GET",
    url: "/api/agents"
  });
  assert.equal(agentsResponse.response.statusCode, 200);
  assert.equal(agentsResponse.body.data.items[0].id, "ops");

  const queueTaskTransitionResponse = await injectJson(app, {
    method: "PATCH",
    url: `/api/queue/tasks/${queueTaskId}/state`,
    payload: {
      state: "review",
      note: "联调结束，转复核。"
    }
  });
  assert.equal(queueTaskTransitionResponse.response.statusCode, 200);
  assert.equal(queueTaskTransitionResponse.body.data.state, "review");
  assert.match(queueTaskTransitionResponse.body.data.path, /\/review\//);
  assert.match(
    queueTaskTransitionResponse.body.data.stateHistory[0].entry,
    /doing -> review/
  );

  const queueTaskDetailResponse = await injectJson(app, {
    method: "GET",
    url: `/api/queue/tasks/${queueTaskId}`
  });
  assert.equal(queueTaskDetailResponse.response.statusCode, 200);
  assert.equal(queueTaskDetailResponse.body.data.state, "review");

  const queueTaskBlockedMissingNoteResponse = await injectJson(app, {
    method: "PATCH",
    url: `/api/queue/tasks/${queueTaskId}/state`,
    payload: {
      state: "blocked"
    }
  });
  assert.equal(queueTaskBlockedMissingNoteResponse.response.statusCode, 400);
  assert.match(queueTaskBlockedMissingNoteResponse.body.message ?? "", /阻塞备注必填/);

  const { transitionQueueTaskState } = await import("../src/queue-task-write-model.ts");
  await assert.rejects(
    () =>
      transitionQueueTaskState({
        taskId: queueTaskId,
        nextState: "blocked",
        actor: "值班控制台"
      }),
    /阻塞备注必填/
  );

  const queueTaskAfterWriteModelGuardResponse = await injectJson(app, {
    method: "GET",
    url: `/api/queue/tasks/${queueTaskId}`
  });
  assert.equal(queueTaskAfterWriteModelGuardResponse.response.statusCode, 200);
  assert.equal(queueTaskAfterWriteModelGuardResponse.body.data.state, "review");

  const queueTaskBlockedResponse = await injectJson(app, {
    method: "PATCH",
    url: `/api/queue/tasks/${queueTaskId}/state`,
    payload: {
      state: "blocked",
      note: "等待 data-export 审批。"
    }
  });
  assert.equal(queueTaskBlockedResponse.response.statusCode, 200);
  assert.equal(queueTaskBlockedResponse.body.data.state, "blocked");
  assert.match(queueTaskBlockedResponse.body.data.blocker ?? "", /data-export/);

  const queueTaskRecoveredResponse = await injectJson(app, {
    method: "PATCH",
    url: `/api/queue/tasks/${queueTaskId}/state`,
    payload: {
      state: "doing"
    }
  });
  assert.equal(queueTaskRecoveredResponse.response.statusCode, 200);
  assert.equal(queueTaskRecoveredResponse.body.data.state, "doing");
  assert.equal(queueTaskRecoveredResponse.body.data.blocker, null);

  const queueTaskDoneResponse = await injectJson(app, {
    method: "PATCH",
    url: `/api/queue/tasks/${queueTaskId}/state`,
    payload: {
      state: "done",
      note: "值班确认通过，执行收口。"
    }
  });
  assert.equal(queueTaskDoneResponse.response.statusCode, 200);
  assert.equal(queueTaskDoneResponse.body.data.state, "done");
  assert.match(queueTaskDoneResponse.body.data.path, /\/done\//);
  assert.equal(queueTaskDoneResponse.body.data.blocker, null);
  assert.match(queueTaskDoneResponse.body.data.stateHistory[0].entry, /doing -> done/);

  const queueTaskDoneDetailResponse = await injectJson(app, {
    method: "GET",
    url: `/api/queue/tasks/${queueTaskId}`
  });
  assert.equal(queueTaskDoneDetailResponse.response.statusCode, 200);
  assert.equal(queueTaskDoneDetailResponse.body.data.state, "done");

  const approvalResponse = await injectJson(app, {
    method: "POST",
    url: "/api/sessions/sess_ops_seed/approval",
    payload: {
      decision: "approved",
      scope: "data-export",
      note: "仅批准本次日报导出。"
    }
  });
  assert.equal(approvalResponse.response.statusCode, 200);
  assert.equal(approvalResponse.body.data.decision, "approved");
  const approvalOperationId = approvalResponse.body.data.operationId;

  const approvalOperationResponse = await injectJson(app, {
    method: "GET",
    url: `/api/operations/${approvalOperationId}`
  });
  assert.equal(approvalOperationResponse.response.statusCode, 200);
  assert.equal(approvalOperationResponse.body.data.type, "approval.resolve");
  assert.equal(approvalOperationResponse.body.data.sessionId, "sess_ops_seed");

  const approvalAuditResponse = await injectJson(app, {
    method: "GET",
    url: `/api/audit?page=1&pageSize=20&agentId=ops&query=${encodeURIComponent(
      approvalOperationId
    )}`
  });
  assert.equal(approvalAuditResponse.response.statusCode, 200);
  assert.ok(
    approvalAuditResponse.body.data.items.some(
      (item: { kind?: string; result: string }) =>
        item.kind === "session.approval" && item.result === "已批准"
    )
  );

  const approvalSettingsResponse = await injectJson(app, {
    method: "GET",
    url: "/api/settings/approval"
  });
  assert.equal(approvalSettingsResponse.response.statusCode, 200);
  assert.ok(approvalSettingsResponse.body.data.templates.length >= 1);
  assert.ok(approvalSettingsResponse.body.data.history.length >= 1);
  assert.ok(approvalSettingsResponse.body.data.rules.length >= 1);
  assert.equal(
    approvalSettingsResponse.body.data.history[0]?.sessionId,
    "sess_ops_seed"
  );
  assert.equal(
    approvalSettingsResponse.body.data.history[0]?.decision,
    "approved"
  );
  assert.equal(
    approvalSettingsResponse.body.data.templates[0]?.scope,
    "data-export"
  );
  assert.equal(
    approvalSettingsResponse.body.data.rules[0]?.topic,
    "export_permission"
  );
  assert.equal(
    approvalSettingsResponse.body.data.rules[0]?.usageCount,
    1
  );
  assert.ok(approvalSettingsResponse.body.data.rules[0]?.lastMatchedAt);

  const approvalLog = await readFile(initialSessionFile, "utf8");
  assert.match(approvalLog, /【值班审批】本次受阻动作已批准继续执行。/);
  assert.match(approvalLog, /仅批准本次日报导出。/);

  const updatedApprovalSettingsResponse = await injectJson(app, {
    method: "PATCH",
    url: "/api/settings/approval",
    payload: {
      templates: [
        {
          id: approvalSettingsResponse.body.data.templates[0]?.id,
          label: "日报导出放行",
          scope: "日报导出",
          note: "已确认导出范围，允许继续执行。"
        },
        {
          label: "重启验证驳回",
          scope: "恢复验证",
          note: "请先补齐验证前提，再继续执行。"
        }
      ],
      rules: [
        {
          id: approvalSettingsResponse.body.data.rules[0]?.id,
          label: "导出确认后放行",
          topic: "export_permission",
          decision: "approved",
          scope: "日报导出",
          note: "已确认导出范围，允许继续执行。"
        },
        {
          label: "发布条件不足先驳回",
          topic: "config_release",
          decision: "rejected",
          scope: "发布窗口",
          note: "请先补齐回退方案，再继续执行。"
        }
      ],
      archivedRules: [
        {
          label: "通用阻塞兜底归档",
          topic: "general",
          decision: "rejected",
          scope: "通用阻塞",
          note: "默认先补充上下文，再决定是否继续。"
        }
      ]
    }
  });
  assert.equal(updatedApprovalSettingsResponse.response.statusCode, 200);
  assert.equal(updatedApprovalSettingsResponse.body.data.templates.length, 2);
  assert.equal(updatedApprovalSettingsResponse.body.data.rules.length, 2);
  assert.equal(updatedApprovalSettingsResponse.body.data.archivedRules.length, 1);
  assert.equal(updatedApprovalSettingsResponse.body.data.history.length, 1);
  assert.equal(updatedApprovalSettingsResponse.body.data.templates[0].label, "日报导出放行");
  assert.equal(updatedApprovalSettingsResponse.body.data.rules[1].topic, "config_release");
  assert.equal(updatedApprovalSettingsResponse.body.data.rules[0].usageCount, 1);
  assert.equal(updatedApprovalSettingsResponse.body.data.archivedRules[0].topic, "general");

  const reloadedApprovalSettingsResponse = await injectJson(app, {
    method: "GET",
    url: "/api/settings/approval"
  });
  assert.equal(reloadedApprovalSettingsResponse.response.statusCode, 200);
  assert.equal(reloadedApprovalSettingsResponse.body.data.archivedRules.length, 1);
  assert.equal(
    reloadedApprovalSettingsResponse.body.data.archivedRules[0].scope,
    "通用阻塞"
  );

  const changeStateResponse = await injectJson(app, {
    method: "GET",
    url: "/api/agents/ops/change-state"
  });
  assert.equal(changeStateResponse.response.statusCode, 200);
  const baseRevisionId =
    changeStateResponse.body.data.revisions[
      changeStateResponse.body.data.revisions.length - 1
    ].revisionId;

  const draftResponse = await injectJson(app, {
    method: "PATCH",
    url: "/api/agents/ops/draft",
    payload: {
      baseRevisionId,
      changes: {
        workspace: workspaceUpdated
      }
    }
  });
  assert.equal(draftResponse.response.statusCode, 200);
  assert.equal(draftResponse.body.data.draft.changes.workspace, workspaceUpdated);

  const validateResponse = await injectJson(app, {
    method: "POST",
    url: "/api/agents/ops/validate"
  });
  assert.equal(validateResponse.response.statusCode, 200);
  assert.equal(validateResponse.body.data.valid, true);
  assert.match(validateResponse.body.data.operationId, /^op_/);

  const validateOperationResponse = await injectJson(app, {
    method: "GET",
    url: `/api/operations/${validateResponse.body.data.operationId}`
  });
  assert.equal(validateOperationResponse.response.statusCode, 200);
  assert.equal(validateOperationResponse.body.data.type, "validate");
  assert.equal(validateOperationResponse.body.data.status, "succeeded");

  const diffResponse = await injectJson(app, {
    method: "GET",
    url: "/api/agents/ops/diff"
  });
  assert.equal(diffResponse.response.statusCode, 200);
  assert.equal(diffResponse.body.data.summary.changed, 1);
  assert.equal(diffResponse.body.data.changes[0].path, "workspace");

  const applyResponse = await injectJson(app, {
    method: "POST",
    url: "/api/agents/ops/apply",
    payload: {
      draftId: draftResponse.body.data.draft.draftId,
      label: "E2E 应用"
    }
  });
  assert.equal(applyResponse.response.statusCode, 200);
  assert.equal(applyResponse.body.data.status, "succeeded");
  assert.equal(applyResponse.body.data.restartRequired, true);
  const applyRevisionId = applyResponse.body.data.revisionId;

  const revisionDetailResponse = await injectJson(app, {
    method: "GET",
    url: `/api/agents/ops/revisions/${applyRevisionId}`
  });
  assert.equal(revisionDetailResponse.response.statusCode, 200);
  assert.equal(
    revisionDetailResponse.body.data.revision.snapshot.workspace,
    workspaceUpdated
  );
  assert.equal(revisionDetailResponse.body.data.summary.changed, 1);

  const restartStrategyResponse = await injectJson(app, {
    method: "PATCH",
    url: "/api/settings/restart-strategy",
    payload: {
      type: "manual",
      healthCheckTimeoutMs: 5000
    }
  });
  assert.equal(restartStrategyResponse.response.statusCode, 200);
  assert.equal(restartStrategyResponse.body.data.type, "manual");

  const cliPathResponse = await injectJson(app, {
    method: "GET",
    url: "/api/settings/cli-path"
  });
  assert.equal(cliPathResponse.response.statusCode, 200);
  assert.equal(cliPathResponse.body.data.cliPath, null);

  const cliPathUpdateResponse = await injectJson(app, {
    method: "PATCH",
    url: "/api/settings/cli-path",
    payload: {
      cliPath: fakeCliPath
    }
  });
  assert.equal(cliPathUpdateResponse.response.statusCode, 200);
  assert.equal(cliPathUpdateResponse.body.data.cliPath, fakeCliPath);

  const settingsConnectivityResponse = await injectJson(app, {
    method: "GET",
    url: "/api/settings/connectivity"
  });
  assert.equal(settingsConnectivityResponse.response.statusCode, 200);
  const cliGroup = settingsConnectivityResponse.body.data.groups.find(
    (group: { title: string }) => group.title === "CLI 接线"
  );
  assert.ok(cliGroup);
  assert.equal(cliGroup.items[0].value, "已找到");
  assert.equal(cliGroup.items[1].value, "环境变量");
  assert.equal(cliGroup.items[2].value, fakeCliPath);
  assert.match(cliGroup.items[0].detail, /fake-openclaw\.mjs/);

  const consoleRefreshEvent = await waitForSseEvent(
    consoleStreamReader,
    (event) =>
      event?.type === "refresh" &&
      Array.isArray(event.scopes) &&
      event.scopes.includes("audit")
  );
  assert.match(consoleRefreshEvent.happenedAt, /^\d{4}-\d{2}-\d{2}T/);

  const restartResponse = await injectJson(app, {
    method: "POST",
    url: "/api/agents/ops/restart",
    payload: {
      mode: "manual",
      reason: "E2E 重启"
    }
  });
  assert.equal(restartResponse.response.statusCode, 200);
  assert.equal(restartResponse.body.data.status, "running");
  const restartOperationId = restartResponse.body.data.operationId;

  const verifyResponse = await injectJson(app, {
    method: "POST",
    url: "/api/agents/ops/restart-verify",
    payload: {
      restartOperationId
    }
  });
  assert.equal(verifyResponse.response.statusCode, 200);
  assert.equal(verifyResponse.body.data.operationId, restartOperationId);
  assert.equal(verifyResponse.body.data.status, "succeeded");
  assert.equal(verifyResponse.body.data.verdict, "pass");
  assert.match(verifyResponse.body.data.responsePreview, /^VERDICT: PASS/);

  const restartOperationResponse = await injectJson(app, {
    method: "GET",
    url: `/api/operations/${restartOperationId}`
  });
  assert.equal(restartOperationResponse.response.statusCode, 200);
  assert.equal(restartOperationResponse.body.data.status, "succeeded");
  assert.ok(
    restartOperationResponse.body.data.steps.some(
      (step: { key: string }) => step.key === "manual_instruction"
    )
  );
  assert.ok(
    restartOperationResponse.body.data.steps.some(
      (step: { key: string }) => step.key === "post_restart_verify"
    )
  );

  const operationListResponse = await injectJson(app, {
    method: "GET",
    url: `/api/operations?page=1&pageSize=10&agentId=ops&query=${encodeURIComponent(
      applyRevisionId
    )}`
  });
  assert.equal(operationListResponse.response.statusCode, 200);
  assert.ok(
    operationListResponse.body.data.items.some(
      (item: { type: string; revisionId: string }) =>
        item.type === "apply" && item.revisionId === applyRevisionId
    )
  );

  const auditResponse = await injectJson(app, {
    method: "GET",
    url: `/api/audit?page=1&pageSize=20&agentId=ops&query=${encodeURIComponent(
      restartOperationId
    )}`
  });
  assert.equal(auditResponse.response.statusCode, 200);
  assert.ok(
    auditResponse.body.data.items.some(
      (item: { kind?: string; detail: string }) =>
        item.kind === "agent.restart.verify" && item.detail.includes("验证通过")
    )
  );

  const rollbackResponse = await injectJson(app, {
    method: "POST",
    url: "/api/agents/ops/rollback",
    payload: {
      targetRevisionId: baseRevisionId,
      reason: "E2E 回滚"
    }
  });
  assert.equal(rollbackResponse.response.statusCode, 200);
  assert.equal(rollbackResponse.body.data.targetRevisionId, baseRevisionId);

  const fakeState = JSON.parse(await readFile(fakeStatePath, "utf8")) as {
    agents: Array<{ workspace: string }>;
  };
  assert.equal(fakeState.agents[0]?.workspace, workspaceInitial);
});
