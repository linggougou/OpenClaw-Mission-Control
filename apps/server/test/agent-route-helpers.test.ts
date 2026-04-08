import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { executeAgentActionRoute } from "../src/routes/agent-route-helpers.js";

function createReplyRecorder() {
  const state: {
    statusCode: number | null;
    payload: unknown;
  } = {
    statusCode: null,
    payload: null
  };

  return {
    reply: {
      code(statusCode: number) {
        state.statusCode = statusCode;
        return {
          send(payload: unknown) {
            state.payload = payload;
            return {
              statusCode,
              payload
            };
          }
        };
      }
    },
    state
  };
}

const LabelSchema = {
  safeParse(input: unknown) {
    const candidate = input as { label?: unknown };

    if (typeof candidate?.label === "string" && candidate.label.trim().length > 0) {
      return {
        success: true as const,
        data: {
          label: candidate.label
        }
      };
    }

    return {
      success: false as const,
      error: {
        issues: [
          {
            message: "label 必填"
          }
        ]
      }
    };
  }
};

function createReadModel() {
  return {
    agents: [
      {
        id: "agent-1",
        name: "Agent One",
        role: "assistant"
      }
    ],
    sessions: []
  };
}

test("executeAgentActionRoute 在请求体非法时返回 400", async () => {
  const { reply, state } = createReplyRecorder();
  let loadCount = 0;

  const result = await executeAgentActionRoute({
    request: {
      body: {}
    },
    reply,
    agentId: "agent-1",
    bodySchema: LabelSchema,
    handler: async () => "should not run",
    deps: {
      loadReadModel: async () => {
        loadCount += 1;
        return createReadModel();
      }
    }
  });

  assert.deepEqual(result, {
    statusCode: 400,
    payload: {
      ok: false,
      message: "label 必填"
    }
  });
  assert.equal(loadCount, 0);
  assert.equal(state.statusCode, 400);
  assert.deepEqual(state.payload, {
    ok: false,
    message: "label 必填"
  });
});

test("executeAgentActionRoute 在 agent 不存在时返回 404", async () => {
  const { reply, state } = createReplyRecorder();

  const result = await executeAgentActionRoute({
    request: {
      body: {
        label: "v1"
      }
    },
    reply,
    agentId: "agent-missing",
    bodySchema: LabelSchema,
    handler: async () => "should not run",
    deps: {
      loadReadModel: async () => createReadModel()
    }
  });

  assert.deepEqual(result, {
    statusCode: 404,
    payload: {
      ok: false,
      message: "Agent agent-missing was not found."
    }
  });
  assert.equal(state.statusCode, 404);
  assert.deepEqual(state.payload, {
    ok: false,
    message: "Agent agent-missing was not found."
  });
});

test("executeAgentActionRoute 在启用 operationId 注入时向 handler 提供 operationId", async () => {
  const { reply, state } = createReplyRecorder();
  const readModel = createReadModel();

  const result = await executeAgentActionRoute({
    request: {
      body: {
        label: "v2"
      }
    },
    reply,
    agentId: "agent-1",
    bodySchema: LabelSchema,
    includeOperationId: true,
    handler: async (context) => ({
      label: context.body.label,
      operationId: context.operationId,
      agentId: context.agent.id,
      agentName: context.agent.name
    }),
    deps: {
      loadReadModel: async () => readModel,
      createOperationId: () => "op_agent_validate"
    }
  });

  assert.deepEqual(result, {
    label: "v2",
    operationId: "op_agent_validate",
    agentId: "agent-1",
    agentName: "Agent One"
  });
  assert.equal(state.statusCode, null);
  assert.equal(state.payload, null);
});

test("executeAgentActionRoute 在未启用 operationId 注入时也能执行", async () => {
  const { reply, state } = createReplyRecorder();

  const result = await executeAgentActionRoute({
    request: {
      body: {
        label: "v3"
      }
    },
    reply,
    agentId: "agent-1",
    bodySchema: LabelSchema,
    handler: async (context) => ({
      label: context.body.label,
      operationId: context.operationId,
      agentId: context.agent.id
    }),
    deps: {
      loadReadModel: async () => createReadModel()
    }
  });

  assert.deepEqual(result, {
    label: "v3",
    operationId: undefined,
    agentId: "agent-1"
  });
  assert.equal(state.statusCode, null);
  assert.equal(state.payload, null);
});

test("agent-routes 的 apply 路由复用 executeAgentActionRoute 前置装配", async () => {
  const content = await readFile(
    new URL("../src/routes/agent-routes.ts", import.meta.url),
    "utf8"
  );

  assert.match(
    content,
    /app\.post\("\/api\/agents\/:agentId\/apply"[\s\S]*?return executeAgentActionRoute\(\{/,
    "apply 路由应通过 executeAgentActionRoute 处理请求体验证、agent 加载、404 和 operationId 注入"
  );
});
