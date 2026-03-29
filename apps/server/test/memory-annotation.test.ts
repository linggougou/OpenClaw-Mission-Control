import assert from "node:assert/strict";
import { chmod, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { clearMemoryClientCache } from "../src/memory-client.js";
import {
  parseMemoryAnnotationRequest,
  toMemoryReference
} from "../src/memory-annotation.js";
import { invalidateReadModelCache } from "../src/openclaw-read-model.js";

const FAKE_OPENCLAW_SOURCE = String.raw`#!/usr/bin/env node
const args = process.argv.slice(2);

function writeJson(payload) {
  process.stdout.write(JSON.stringify(payload));
}

if (args[0] === "agents" && args[1] === "list") {
  writeJson([
    {
      id: "ops",
      name: "Ops",
      identityName: "Ops",
      workspace: "/workspace/ops",
      agentDir: "/workspace/ops/.openclaw-agent",
      model: "gpt-5.4",
      isDefault: true
    }
  ]);
  process.exit(0);
}

if (args[0] === "sessions" && args[1] === "--all-agents") {
  writeJson({
    stores: [],
    count: 0,
    sessions: []
  });
  process.exit(0);
}

if (args[0] === "health") {
  writeJson({
    ok: true,
    ts: Date.now(),
    defaultAgentId: "ops",
    agents: [
      {
        agentId: "ops",
        isDefault: true,
        heartbeat: {
          enabled: false,
          every: "15s",
          everyMs: 15000
        },
        sessions: {
          path: "/tmp/sessions",
          count: 0,
          recent: []
        }
      }
    ]
  });
  process.exit(0);
}

if (args[0] === "gateway" && args[1] === "call" && args[2] === "status") {
  writeJson({
    runtimeVersion: "test-runtime",
    heartbeat: {
      defaultAgentId: "ops"
    },
    sessions: {
      count: 0,
      defaults: {
        model: "gpt-5.4",
        contextTokens: 8192
      }
    }
  });
  process.exit(0);
}

console.error("Unsupported fake openclaw command: " + args.join(" "));
process.exit(1);
`;

async function createFakeCli() {
  const sandboxRoot = await mkdtemp(path.join(tmpdir(), "mission-control-annotation-"));
  const cliPath = path.join(sandboxRoot, "fake-openclaw.mjs");
  await writeFile(cliPath, FAKE_OPENCLAW_SOURCE, "utf8");
  await chmod(cliPath, 0o755);
  return { sandboxRoot, cliPath };
}

async function prepareServer(mode: "local_projection" | "remote_hub") {
  const { sandboxRoot, cliPath } = await createFakeCli();
  const originalHome = process.env.HOME;
  const originalProvider = process.env.MISSION_CONTROL_MEMORY_PROVIDER;
  const originalBaseUrl = process.env.MEMORY_HUB_BASE_URL;
  const originalCliPath = process.env.OPENCLAW_CLI_PATH;
  const originalFetch = globalThis.fetch;

  process.env.HOME = sandboxRoot;
  process.env.OPENCLAW_CLI_PATH = cliPath;
  process.env.MISSION_CONTROL_MEMORY_PROVIDER = mode;

  if (mode === "remote_hub") {
    process.env.MEMORY_HUB_BASE_URL = "https://memory.example.com";
  } else {
    delete process.env.MEMORY_HUB_BASE_URL;
  }

  invalidateReadModelCache();
  clearMemoryClientCache();

  const { buildServer } = await import("../src/index.js");
  const app = buildServer();

  return {
    app,
    sandboxRoot,
    restore: async () => {
      await app.close();
      globalThis.fetch = originalFetch;

      if (typeof originalHome === "string") {
        process.env.HOME = originalHome;
      } else {
        delete process.env.HOME;
      }

      if (typeof originalProvider === "string") {
        process.env.MISSION_CONTROL_MEMORY_PROVIDER = originalProvider;
      } else {
        delete process.env.MISSION_CONTROL_MEMORY_PROVIDER;
      }

      if (typeof originalBaseUrl === "string") {
        process.env.MEMORY_HUB_BASE_URL = originalBaseUrl;
      } else {
        delete process.env.MEMORY_HUB_BASE_URL;
      }

      if (typeof originalCliPath === "string") {
        process.env.OPENCLAW_CLI_PATH = originalCliPath;
      } else {
        delete process.env.OPENCLAW_CLI_PATH;
      }

      clearMemoryClientCache();
      invalidateReadModelCache();
    }
  };
}

test("parseMemoryAnnotationRequest validates annotation payload locally", () => {
  const invalid = parseMemoryAnnotationRequest({
    agentId: "ops",
    targetType: "document",
    targetId: "doc-1",
    targetLabel: "设计文档",
    annotationType: "unknown"
  });

  assert.equal(invalid.ok, false);
  assert.match(invalid.message, /annotationType/);

  const valid = parseMemoryAnnotationRequest({
    agentId: "ops",
    targetType: "document",
    targetId: "doc-1",
    targetLabel: "设计文档",
    annotationType: "pin",
    body: "后续跟进"
  });

  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.agentId, "ops");
    assert.equal(valid.data.annotationType, "pin");
    assert.equal(valid.data.body, "后续跟进");
    assert.deepEqual(toMemoryReference(valid.data), {
      entityType: "document",
      entityId: "doc-1",
      label: "设计文档"
    });
  }
});

test("POST /api/memory/annotations is a no-op on local projection", async () => {
  const originalFetch = globalThis.fetch;
  let called = false;

  globalThis.fetch = (async () => {
    called = true;
    throw new Error("fetch should not run in local_projection mode");
  }) as typeof fetch;

  const { app, restore } = await prepareServer("local_projection");

  try {
    const response = await app.inject({
      method: "POST",
      url: "/api/memory/annotations",
      payload: {
        agentId: "ops",
        targetType: "document",
        targetId: "doc-1",
        targetLabel: "设计文档",
        annotationType: "pin",
        body: "继续跟进"
      }
    });

    assert.equal(response.statusCode, 200);
    const body = JSON.parse(response.body) as {
      ok: boolean;
      data?: { status: string; annotationType: string };
    };

    assert.equal(body.ok, true);
    assert.equal(body.data?.status, "accepted");
    assert.equal(body.data?.annotationType, "pin");
    assert.equal(called, false);
  } finally {
    await restore();
  }
});

test("POST /api/memory/annotations rejects unknown agents", async () => {
  const { app, restore } = await prepareServer("local_projection");

  try {
    const response = await app.inject({
      method: "POST",
      url: "/api/memory/annotations",
      payload: {
        agentId: "missing-agent",
        targetType: "document",
        targetId: "doc-404",
        targetLabel: "未知文档",
        annotationType: "note"
      }
    });

    assert.equal(response.statusCode, 404);
    const body = JSON.parse(response.body) as { ok: boolean; message?: string };
    assert.equal(body.ok, false);
    assert.match(body.message ?? "", /missing-agent/);
  } finally {
    await restore();
  }
});

test("POST /api/memory/annotations forwards best-effort ingest to remote hub", async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; init: RequestInit | undefined }> = [];

  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    requests.push({
      url: String(url),
      init
    });

    return {
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        requestId: "req_1",
        data: {
          providerId: "hub-1",
          accepted: 1,
          inserted: 1,
          duplicateCount: 0,
          storedAt: "2026-03-21T00:00:00.000Z",
          warnings: []
        }
      })
    } as Response;
  }) as typeof fetch;

  const { app, restore } = await prepareServer("remote_hub");

  try {
    const response = await app.inject({
      method: "POST",
      url: "/api/memory/annotations",
      payload: {
        agentId: "ops",
        targetType: "document",
        targetId: "doc-2",
        targetLabel: "运行文档",
        annotationType: "note",
        body: "已补充"
      }
    });

    assert.equal(response.statusCode, 200);
    const body = JSON.parse(response.body) as {
      ok: boolean;
      data?: { status: string; annotationType: string };
    };

    assert.equal(body.ok, true);
    assert.equal(body.data?.status, "accepted");
    assert.equal(body.data?.annotationType, "note");

    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(requests.length, 1);
    assert.equal(requests[0]?.url, "https://memory.example.com/api/memory/ingest");

    const payload = JSON.parse(String(requests[0]?.init?.body ?? "{}")) as {
      events: Array<{
        eventType: string;
        scope: { entityType: string; entityId: string; label: string };
        payload: { annotationType: string; targetType: string; targetId: string; targetLabel: string };
      }>;
    };

    assert.equal(payload.events[0]?.eventType, "operator_annotation");
    assert.equal(payload.events[0]?.scope.entityType, "document");
    assert.equal(payload.events[0]?.payload.annotationType, "note");
    assert.equal(payload.events[0]?.payload.targetId, "doc-2");
  } finally {
    await restore();
    globalThis.fetch = originalFetch;
  }
});
