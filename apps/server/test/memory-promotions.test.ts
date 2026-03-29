import assert from "node:assert/strict";
import { chmod, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { clearMemoryClientCache } from "../src/memory-client.js";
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
  const sandboxRoot = await mkdtemp(path.join(tmpdir(), "mission-control-promotions-"));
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

test("GET /api/memory/promotions/pending returns partial empty data on local projection", async () => {
  const { app, restore } = await prepareServer("local_projection");

  try {
    const response = await app.inject({
      method: "GET",
      url: "/api/memory/promotions/pending"
    });

    assert.equal(response.statusCode, 200);
    const body = JSON.parse(response.body) as {
      ok: boolean;
      data?: { providerMode: string; status: string; items: unknown[] };
    };

    assert.equal(body.ok, true);
    assert.equal(body.data?.providerMode, "local_projection");
    assert.equal(body.data?.status, "partial");
    assert.deepEqual(body.data?.items, []);
  } finally {
    await restore();
  }
});

test("GET /api/memory/promotions/pending proxies remote hub results", async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; init: RequestInit | undefined }> = [];

  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    requests.push({ url: String(url), init });

    return {
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        requestId: "req_promotions_1",
        data: {
          providerMode: "remote_hub",
          status: "connected",
          note: "当前有 1 条 pending promotions。",
          items: [
            {
              promotionKey: "promotion_fact_alpha",
              targetType: "fact",
              targetId: "fact_alpha",
              decision: "pending",
              createdAt: "2026-03-21T00:00:00.000Z",
              originalEventType: "decision",
              originalSource: "openclaw",
              canonicalTarget: "fact",
              canonicalId: "fact_alpha",
              decidedBy: null,
              decidedAt: null,
              comment: null,
              reviewSource: null
            }
          ]
        }
      })
    } as Response;
  }) as typeof fetch;

  const { app, restore } = await prepareServer("remote_hub");

  try {
    const response = await app.inject({
      method: "GET",
      url: "/api/memory/promotions/pending?limit=5"
    });

    assert.equal(response.statusCode, 200);
    const body = JSON.parse(response.body) as {
      ok: boolean;
      data?: { items: Array<{ promotionKey: string }> };
    };

    assert.equal(body.ok, true);
    assert.equal(body.data?.items[0]?.promotionKey, "promotion_fact_alpha");
    assert.equal(
      requests[0]?.url,
      "https://memory.example.com/api/memory/promotions/pending?limit=5"
    );
  } finally {
    await restore();
    globalThis.fetch = originalFetch;
  }
});

test("GET /api/memory/promotions/reviewed returns partial empty data on local projection", async () => {
  const { app, restore } = await prepareServer("local_projection");

  try {
    const response = await app.inject({
      method: "GET",
      url: "/api/memory/promotions/reviewed"
    });

    assert.equal(response.statusCode, 200);
    const body = JSON.parse(response.body) as {
      ok: boolean;
      data?: { providerMode: string; status: string; items: unknown[] };
    };

    assert.equal(body.ok, true);
    assert.equal(body.data?.providerMode, "local_projection");
    assert.equal(body.data?.status, "partial");
    assert.deepEqual(body.data?.items, []);
  } finally {
    await restore();
  }
});

test("GET /api/memory/promotions/reviewed proxies remote hub results", async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; init: RequestInit | undefined }> = [];

  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    requests.push({ url: String(url), init });

    return {
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        requestId: "req_promotions_3",
        data: {
          providerMode: "remote_hub",
          status: "connected",
          note: "当前有 1 条 reviewed promotions。",
          items: [
            {
              promotionKey: "promotion_fact_reviewed",
              targetType: "fact",
              targetId: "fact_reviewed",
              decision: "approved",
              createdAt: "2026-03-21T00:00:00.000Z",
              originalEventType: "decision",
              originalSource: "openclaw",
              canonicalTarget: "fact",
              canonicalId: "fact_reviewed",
              decidedBy: "值班控制台",
              decidedAt: "2026-03-21T10:00:00.000Z",
              comment: "可以晋升",
              reviewSource: "mission-control-ui"
            }
          ]
        }
      })
    } as Response;
  }) as typeof fetch;

  const { app, restore } = await prepareServer("remote_hub");

  try {
    const response = await app.inject({
      method: "GET",
      url: "/api/memory/promotions/reviewed?limit=5&decision=approved"
    });

    assert.equal(response.statusCode, 200);
    const body = JSON.parse(response.body) as {
      ok: boolean;
      data?: { items: Array<{ promotionKey: string; decision: string }> };
    };

    assert.equal(body.ok, true);
    assert.equal(body.data?.items[0]?.promotionKey, "promotion_fact_reviewed");
    assert.equal(body.data?.items[0]?.decision, "approved");
    assert.equal(
      requests[0]?.url,
      "https://memory.example.com/api/memory/promotions/reviewed?limit=5&decision=approved"
    );
  } finally {
    await restore();
    globalThis.fetch = originalFetch;
  }
});

test("GET /api/memory/promotions/:promotionKey proxies remote hub detail", async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; init: RequestInit | undefined }> = [];

  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    requests.push({ url: String(url), init });

    return {
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        requestId: "req_promotions_4",
        data: {
          promotionKey: "promotion_fact_reviewed",
          targetType: "fact",
          targetId: "fact_reviewed",
          decision: "approved",
          createdAt: "2026-03-21T00:00:00.000Z",
          originalEventType: "decision",
          originalSource: "openclaw",
          canonicalTarget: "fact",
          canonicalId: "fact_reviewed",
          decidedBy: "值班控制台",
          decidedAt: "2026-03-21T10:00:00.000Z",
          comment: "可以晋升",
          reviewSource: "mission-control-ui",
          provenance: {
            moderationSource: "mission-control-ui",
            originalEventType: "decision"
          }
        }
      })
    } as Response;
  }) as typeof fetch;

  const { app, restore } = await prepareServer("remote_hub");

  try {
    const response = await app.inject({
      method: "GET",
      url: "/api/memory/promotions/promotion_fact_reviewed"
    });

    assert.equal(response.statusCode, 200);
    const body = JSON.parse(response.body) as {
      ok: boolean;
      data?: { promotionKey: string; provenance?: { moderationSource?: string } };
    };

    assert.equal(body.ok, true);
    assert.equal(body.data?.promotionKey, "promotion_fact_reviewed");
    assert.equal(body.data?.provenance?.moderationSource, "mission-control-ui");
    assert.equal(
      requests[0]?.url,
      "https://memory.example.com/api/memory/promotions/promotion_fact_reviewed"
    );
  } finally {
    await restore();
    globalThis.fetch = originalFetch;
  }
});

test("POST /api/memory/promotions/:promotionKey/review forwards operator actor to remote hub", async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; init: RequestInit | undefined }> = [];

  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    requests.push({ url: String(url), init });

    return {
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        requestId: "req_promotions_2",
        data: {
          promotionKey: "promotion_fact_alpha",
          targetType: "fact",
          targetId: "fact_alpha",
          previousDecision: "pending",
          decision: "approved",
          outcome: "updated",
          decidedBy: "值班控制台",
          decidedAt: "2026-03-21T10:00:00.000Z",
          comment: "可以晋升"
        }
      })
    } as Response;
  }) as typeof fetch;

  const { app, restore } = await prepareServer("remote_hub");

  try {
    const response = await app.inject({
      method: "POST",
      url: "/api/memory/promotions/promotion_fact_alpha/review",
      payload: {
        decision: "approved",
        comment: "可以晋升"
      }
    });

    assert.equal(response.statusCode, 200);

    const body = JSON.parse(String(requests[0]?.init?.body ?? "{}")) as {
      decision: string;
      actor: string;
      comment?: string;
      reviewSource?: string;
    };

    assert.equal(requests[0]?.url, "https://memory.example.com/api/memory/promotions/promotion_fact_alpha/review");
    assert.equal(body.decision, "approved");
    assert.equal(body.actor, "值班控制台");
    assert.equal(body.comment, "可以晋升");
    assert.equal(body.reviewSource, "mission-control-ui");
  } finally {
    await restore();
    globalThis.fetch = originalFetch;
  }
});
