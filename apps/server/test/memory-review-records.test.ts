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
  const sandboxRoot = await mkdtemp(path.join(tmpdir(), "mission-control-review-records-"));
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

test("GET /api/memory/review-records returns partial empty data on local projection", async () => {
  const { app, restore } = await prepareServer("local_projection");

  try {
    const response = await app.inject({
      method: "GET",
      url: "/api/memory/review-records?limit=5"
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

test("GET /api/memory/review-records/:reviewId returns 404 on local projection", async () => {
  const { app, restore } = await prepareServer("local_projection");

  try {
    const response = await app.inject({
      method: "GET",
      url: "/api/memory/review-records/review_001"
    });

    assert.equal(response.statusCode, 404);
    const body = JSON.parse(response.body) as {
      ok: boolean;
      message: string;
    };

    assert.equal(body.ok, false);
    assert.match(body.message, /review_001/);
  } finally {
    await restore();
  }
});

test("POST /api/memory/review-records proxies remote hub save command", async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; init: RequestInit | undefined }> = [];

  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    requests.push({ url: String(url), init });

    return {
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        requestId: "req_review_record_save_1",
        data: {
          reviewId: "review_001",
          taskId: "task_001",
          lane: "builder",
          reviewLevel: "L2",
          rubricId: "rubric_001",
          status: "requested",
          source: "manual",
          request: {
            reviewId: "review_001",
            taskId: "task_001",
            lane: "builder",
            reviewLevel: "L2",
            rubricId: "rubric_001",
            artifactRefs: ["artifact_001"]
          },
          scorecard: null,
          verdict: null,
          verdictMarkdown: null,
          createdAt: "2026-03-21T00:00:00.000Z",
          updatedAt: "2026-03-21T00:00:00.000Z",
          reviewedAt: null
        }
      })
    } as Response;
  }) as typeof fetch;

  const { app, restore } = await prepareServer("remote_hub");

  try {
    const response = await app.inject({
      method: "POST",
      url: "/api/memory/review-records",
      payload: {
        request: {
          reviewId: "review_001",
          taskId: "task_001",
          lane: "builder",
          reviewLevel: "L2",
          rubricId: "rubric_001",
          artifactRefs: ["artifact_001"]
        },
        source: "manual"
      }
    });

    assert.equal(response.statusCode, 200);
    const body = JSON.parse(response.body) as {
      ok: boolean;
      data?: { reviewId: string; status: string };
    };

    assert.equal(body.ok, true);
    assert.equal(body.data?.reviewId, "review_001");
    assert.equal(body.data?.status, "requested");
    assert.equal(requests[0]?.url, "https://memory.example.com/api/memory/review-records");

    const sentBody = JSON.parse(String(requests[0]?.init?.body ?? "{}")) as {
      request: { reviewId: string };
      source: string;
    };

    assert.equal(sentBody.request.reviewId, "review_001");
    assert.equal(sentBody.source, "manual");
  } finally {
    await restore();
    globalThis.fetch = originalFetch;
  }
});

test("GET /api/memory/review-records proxies remote hub list query", async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; init: RequestInit | undefined }> = [];

  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    requests.push({ url: String(url), init });

    return {
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        requestId: "req_review_record_list_1",
        data: {
          providerMode: "remote_hub",
          status: "connected",
          note: "当前有 1 条 review records。",
          items: [
            {
              reviewId: "review_001",
              taskId: "task_001",
              lane: "builder",
              reviewLevel: "L2",
              rubricId: "rubric_001",
              status: "completed",
              verdict: "PASS",
              source: "openclaw",
              createdAt: "2026-03-21T00:00:00.000Z",
              reviewedAt: "2026-03-21T01:00:00.000Z"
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
      url: "/api/memory/review-records?limit=3&taskId=task_001&lane=builder"
    });

    assert.equal(response.statusCode, 200);
    const body = JSON.parse(response.body) as {
      ok: boolean;
      data?: { items: Array<{ reviewId: string; verdict: string | null }> };
    };

    assert.equal(body.ok, true);
    assert.equal(body.data?.items[0]?.reviewId, "review_001");
    assert.equal(body.data?.items[0]?.verdict, "PASS");
    assert.equal(
      requests[0]?.url,
      "https://memory.example.com/api/memory/review-records?limit=3&taskId=task_001&lane=builder"
    );
  } finally {
    await restore();
    globalThis.fetch = originalFetch;
  }
});

test("GET /api/memory/review-records/:reviewId proxies remote hub detail", async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; init: RequestInit | undefined }> = [];

  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    requests.push({ url: String(url), init });

    return {
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        requestId: "req_review_record_detail_1",
        data: {
          reviewId: "review_001",
          taskId: "task_001",
          lane: "builder",
          reviewLevel: "L2",
          rubricId: "rubric_001",
          status: "completed",
          source: "mission_control",
          request: {
            reviewId: "review_001",
            taskId: "task_001",
            lane: "builder",
            reviewLevel: "L2",
            rubricId: "rubric_001",
            artifactRefs: ["artifact_001"],
            verifierEvidenceRefs: [],
            knownRisks: []
          },
          scorecard: {
            reviewId: "review_001",
            taskId: "task_001",
            lane: "builder",
            reviewLevel: "L2",
            rubricId: "rubric_001",
            artifactRefs: ["artifact_001"],
            hardGates: [],
            dimensions: [],
            penalties: [],
            totals: {
              rawScore: 5,
              penaltyTotal: 0,
              finalScore: 5
            },
            verdict: "PASS",
            requiredFixes: [],
            niceToHave: [],
            reviewers: {
              chief_reviewer: {
                status: "pass",
                reason: "ready"
              }
            },
            reviewedAt: "2026-03-21T01:00:00.000Z"
          },
          verdict: {
            reviewId: "review_001",
            taskId: "task_001",
            verdict: "PASS",
            requiredFixes: [],
            niceToHave: [],
            reviewedAt: "2026-03-21T01:00:00.000Z"
          },
          verdictMarkdown: "## 结论\nPASS",
          createdAt: "2026-03-21T00:00:00.000Z",
          updatedAt: "2026-03-21T01:00:00.000Z",
          reviewedAt: "2026-03-21T01:00:00.000Z"
        }
      })
    } as Response;
  }) as typeof fetch;

  const { app, restore } = await prepareServer("remote_hub");

  try {
    const response = await app.inject({
      method: "GET",
      url: "/api/memory/review-records/review_001"
    });

    assert.equal(response.statusCode, 200);
    const body = JSON.parse(response.body) as {
      ok: boolean;
      data?: { reviewId: string; status: string; verdict?: { verdict: string } | null };
    };

    assert.equal(body.ok, true);
    assert.equal(body.data?.reviewId, "review_001");
    assert.equal(body.data?.status, "completed");
    assert.equal(body.data?.verdict?.verdict, "PASS");
    assert.equal(
      requests[0]?.url,
      "https://memory.example.com/api/memory/review-records/review_001"
    );
  } finally {
    await restore();
    globalThis.fetch = originalFetch;
  }
});
