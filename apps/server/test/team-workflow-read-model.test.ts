import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { QueueTaskDetailResponseSchema } from "@openclaw-mission-control/shared";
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
      id: "builder",
      name: "Builder",
      identityName: "产品",
      workspace: "/workspace/builder",
      agentDir: "/workspace/builder/.openclaw-agent",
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
    defaultAgentId: "builder",
    agents: [
      {
        agentId: "builder",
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
      defaultAgentId: "builder"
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
  const sandboxRoot = await mkdtemp(path.join(tmpdir(), "mission-control-team-workflow-"));
  const cliPath = path.join(sandboxRoot, "fake-openclaw.mjs");
  await writeFile(cliPath, FAKE_OPENCLAW_SOURCE, "utf8");
  await chmod(cliPath, 0o755);
  return { sandboxRoot, cliPath };
}

async function writeQueueTask(
  homeDir: string,
  options: {
    state?: "doing" | "done";
    taskId?: string;
    title?: string;
  } = {}
) {
  const state = options.state ?? "doing";
  const taskId = options.taskId ?? "TASK-2026-03-27-900-builder-real-task";
  const title =
    options.title ?? "把队列真相源接进 Mission Control 的 team workflow";
  const queueRoot = path.join(homeDir, ".openclaw", "company", "queues", state);
  await mkdir(queueRoot, { recursive: true });
  await writeFile(
    path.join(queueRoot, `${taskId}.md`),
    `# Task Brief

## Goal

- ${title}

## Owner

- \`builder\`

## Current state

- \`${state}\`

## Blocker

- none

## State history

- 2026-03-25: inbox -> doing
- 2026-03-26: doing -> blocked
- 2026-03-27: blocked -> review

## Handoff

- current_state: ${state}
- what_is_true_now: server 正在接入 queue truth
- what_changed: 当前 lane 已经有一条真实 doing 任务
- open_questions: none
- required_next_action: 完成 read model 和 UI 接线
- refs:
  - /Users/ling/.openclaw/company/queues/${state}/${taskId}.md

## Review notes

- 已经把 team workflow 的 lane activeTask 绑回 queue truth。
- 还需要给 Mission Control 增加可直接 drill down 的 task detail route。

## Closeout summary

### Summary

- 队列任务已经可以从 server read path 被稳定读取。

### Next step

- 让 web 端从 lane 视图跳到 task detail。

### Notes

- closeout 仍然保留在 task file truth 里。
`,
    "utf8"
  );
}

async function prepareServer(options: { taskState?: "doing" | "done" } = {}) {
  const { sandboxRoot, cliPath } = await createFakeCli();
  await writeQueueTask(sandboxRoot, { state: options.taskState });

  const originalHome = process.env.HOME;
  const originalProvider = process.env.MISSION_CONTROL_MEMORY_PROVIDER;
  const originalCliPath = process.env.OPENCLAW_CLI_PATH;

  process.env.HOME = sandboxRoot;
  process.env.OPENCLAW_CLI_PATH = cliPath;
  process.env.MISSION_CONTROL_MEMORY_PROVIDER = "local_projection";

  invalidateReadModelCache();
  clearMemoryClientCache();

  const { buildServer } = await import("../src/index.js");
  const app = buildServer();

  return {
    app,
    restore: async () => {
      await app.close();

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

async function prepareServerWithStaleTemplateSession() {
  const sandboxRoot = await mkdtemp(path.join(tmpdir(), "mission-control-team-workflow-"));
  const sessionId = "stale-template-session";
  const storeDir = path.join(sandboxRoot, ".openclaw", "agents", "builder", "sessions");
  const storePath = path.join(storeDir, "store.json");
  const sessionFile = path.join(storeDir, `${sessionId}.jsonl`);
  const updatedAt = Date.parse("2026-03-16T12:36:41.279Z");
  const ageMs = 11 * 24 * 60 * 60 * 1000;

  await mkdir(storeDir, { recursive: true });
  await writeFile(
    sessionFile,
    `${JSON.stringify({
      type: "message",
      timestamp: "2026-03-16T12:36:41.279Z",
      message: {
        role: "assistant",
        content: [
          {
            type: "text",
            text: "# 任务 Brief 模板\n\n**Goal**：  \n（一句话说明任务要解决什么问题、达成什么业务结果）\n\n**Owner**：  \n（说明任务的执行负责人和最终验收人）\n\n**Inputs**：  \n（列出任务所需的已有文档、代码、设计稿或参考资料）\n\n**Definition of Done**：  \n（描述可验证的完成标准，明确做到什么程度算交付）\n\n**Deadline**：  \n（填写期望交付截止时间，无强制要求填「无明确截止」）\n\n**Approval Needed**：  \n（列出需要上线前审批的环节，无需额外审批填「仅最终验收」）\n\n请补充完整以上信息，我会立即按交付流程推进。"
          }
        ]
      }
    })}\n`,
    "utf8"
  );
  await writeFile(
    storePath,
    JSON.stringify({
      [sessionId]: {
        sessionId,
        updatedAt,
        sessionFile,
        origin: {
          label: "本地会话"
        }
      }
    }),
    "utf8"
  );

  const cliPath = path.join(sandboxRoot, "fake-openclaw.mjs");
  await writeFile(
    cliPath,
    String.raw`#!/usr/bin/env node
const args = process.argv.slice(2);

function writeJson(payload) {
  process.stdout.write(JSON.stringify(payload));
}

if (args[0] === "agents" && args[1] === "list") {
  writeJson([
    {
      id: "builder",
      name: "Builder",
      identityName: "产品",
      workspace: "/workspace/builder",
      agentDir: "/workspace/builder/.openclaw-agent",
      model: "gpt-5.4",
      isDefault: true
    }
  ]);
  process.exit(0);
}

if (args[0] === "sessions" && args[1] === "--all-agents") {
  writeJson({
    stores: [
      {
        agentId: "builder",
        path: ${JSON.stringify(storePath)}
      }
    ],
    count: 1,
    sessions: [
      {
        key: "builder:${sessionId}",
        sessionId: ${JSON.stringify(sessionId)},
        updatedAt: ${updatedAt},
        ageMs: ${ageMs},
        agentId: "builder"
      }
    ]
  });
  process.exit(0);
}

if (args[0] === "health") {
  writeJson({
    ok: true,
    ts: Date.now(),
    defaultAgentId: "builder",
    agents: [
      {
        agentId: "builder",
        isDefault: true,
        heartbeat: {
          enabled: false,
          every: "15s",
          everyMs: 15000
        },
        sessions: {
          path: "/tmp/sessions",
          count: 1,
          recent: [
            {
              key: ${JSON.stringify(sessionId)},
              updatedAt: ${updatedAt},
              age: ${ageMs}
            }
          ]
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
      defaultAgentId: "builder"
    },
    sessions: {
      count: 1,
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
`,
    "utf8"
  );
  await chmod(cliPath, 0o755);

  const originalHome = process.env.HOME;
  const originalProvider = process.env.MISSION_CONTROL_MEMORY_PROVIDER;
  const originalCliPath = process.env.OPENCLAW_CLI_PATH;

  process.env.HOME = sandboxRoot;
  process.env.OPENCLAW_CLI_PATH = cliPath;
  process.env.MISSION_CONTROL_MEMORY_PROVIDER = "local_projection";

  invalidateReadModelCache();
  clearMemoryClientCache();

  const { buildServer } = await import("../src/index.js");
  const app = buildServer();

  return {
    app,
    restore: async () => {
      await app.close();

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

test("GET /api/team/workflow reflects queue truth as lane activeTask", async () => {
  const { app, restore } = await prepareServer();

  try {
    const response = await app.inject({
      method: "GET",
      url: "/api/team/workflow"
    });

    assert.equal(response.statusCode, 200);
    const body = JSON.parse(response.body) as {
      ok: boolean;
      data?: {
        lanes: Array<{
          agentId: string;
          workflowState: string;
          recentHandoff: {
            kind: string;
            title: string;
          } | null;
        activeTask: {
            title: string;
            state: string;
            path: string;
            detailPath: string;
          } | null;
        }>;
      };
    };

    assert.equal(body.ok, true);
    const builderLane = body.data?.lanes.find((lane) => lane.agentId === "builder");
    assert.ok(builderLane);
    assert.equal(builderLane?.workflowState, "doing");
    assert.equal(builderLane?.recentHandoff?.kind, "task");
    assert.match(builderLane?.recentHandoff?.title ?? "", /^Task handoff · /);
    assert.equal(
      builderLane?.activeTask?.title,
      "把队列真相源接进 Mission Control 的 team workflow"
    );
    assert.equal(builderLane?.activeTask?.state, "doing");
    assert.equal(
      builderLane?.activeTask?.detailPath,
      "/api/queue/tasks/TASK-2026-03-27-900-builder-real-task"
    );
    assert.match(
      builderLane?.activeTask?.path ?? "",
      /company\/queues\/doing\/TASK-2026-03-27-900-builder-real-task\.md$/
    );
  } finally {
    await restore();
  }
});

test("GET /api/queue/tasks/:taskId returns task-file truth", async () => {
  const { app, restore } = await prepareServer();

  try {
    const response = await app.inject({
      method: "GET",
      url: "/api/queue/tasks/TASK-2026-03-27-900-builder-real-task"
    });

    assert.equal(response.statusCode, 200);
    const body = QueueTaskDetailResponseSchema.parse(JSON.parse(response.body));

    assert.equal(body.ok, true);
    assert.equal(body.data.id, "TASK-2026-03-27-900-builder-real-task");
    assert.equal(body.data.title, "把队列真相源接进 Mission Control 的 team workflow");
    assert.equal(
      body.data.detailPath,
      "/api/queue/tasks/TASK-2026-03-27-900-builder-real-task"
    );
    assert.deepEqual(body.data.stateHistory.map((entry) => entry.entry), [
      "2026-03-25: inbox -> doing",
      "2026-03-26: doing -> blocked",
      "2026-03-27: blocked -> review"
    ]);
    assert.equal(body.data.blocker, null);
    assert.equal(body.data.handoff?.title, "Task handoff · 把队列真相源接进 Mission Control 的 team workflow");
    assert.match(body.data.handoff?.body ?? "", /server 正在接入 queue truth/);
    assert.deepEqual(body.data.reviewNotes.map((entry) => entry.entry), [
      "已经把 team workflow 的 lane activeTask 绑回 queue truth。",
      "还需要给 Mission Control 增加可直接 drill down 的 task detail route。"
    ]);
    assert.equal(
      body.data.closeoutSummary?.summary,
      "队列任务已经可以从 server read path 被稳定读取。"
    );
    assert.equal(body.data.closeoutSummary?.nextStep, "让 web 端从 lane 视图跳到 task detail。");
    assert.deepEqual(body.data.closeoutSummary?.notes, [
      "closeout 仍然保留在 task file truth 里。"
    ]);
  } finally {
    await restore();
  }
});

test("GET /api/team/workflow ignores done queue tasks when selecting active work", async () => {
  const { app, restore } = await prepareServer({ taskState: "done" });

  try {
    const response = await app.inject({
      method: "GET",
      url: "/api/team/workflow"
    });

    assert.equal(response.statusCode, 200);
    const body = JSON.parse(response.body) as {
      ok: boolean;
      data?: {
        lanes: Array<{
          agentId: string;
          workflowState: string;
          activeTask: {
            id: string;
          } | null;
        }>;
      };
    };

    assert.equal(body.ok, true);
    const builderLane = body.data?.lanes.find((lane) => lane.agentId === "builder");
    assert.ok(builderLane);
    assert.equal(builderLane?.workflowState, "inbox");
    assert.equal(builderLane?.activeTask, null);
  } finally {
    await restore();
  }
});

test("GET /api/team/workflow ignores stale task-template sessions as workflow blockers", async () => {
  const { app, restore } = await prepareServerWithStaleTemplateSession();

  try {
    const response = await app.inject({
      method: "GET",
      url: "/api/team/workflow/builder"
    });

    assert.equal(response.statusCode, 200);
    const body = JSON.parse(response.body) as {
      ok: boolean;
      data?: {
        workflowState: string;
        blockedReason: string | null;
        activeTask: unknown;
        reviewBacklog: unknown[];
        session: {
          summary: string;
        } | null;
      };
    };

    assert.equal(body.ok, true);
    assert.equal(body.data?.workflowState, "inbox");
    assert.equal(body.data?.blockedReason, null);
    assert.equal(body.data?.activeTask, null);
    assert.deepEqual(body.data?.reviewBacklog, []);
  } finally {
    await restore();
  }
});
