import assert from "node:assert/strict";
import test from "node:test";
import { executeSessionActionRoute } from "../src/routes/session-route-helpers.js";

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

function createLoggerRecorder() {
  const errors: unknown[] = [];

  return {
    log: {
      error(error: unknown) {
        errors.push(error);
      }
    },
    errors
  };
}

const MessageSchema = {
  safeParse(input: unknown) {
    const candidate = input as { message?: unknown };

    if (typeof candidate?.message === "string" && candidate.message.trim().length > 0) {
      return {
        success: true as const,
        data: {
          message: candidate.message
        }
      };
    }

    return {
      success: false as const,
      error: {
        issues: [
          {
            message: "message 必填"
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
        name: "Agent One"
      }
    ],
    sessions: [
      {
        id: "session-1",
        agentId: "agent-1",
        sessionKey: "session-key-1",
        title: "Session One"
      }
    ]
  };
}

test("executeSessionActionRoute 在请求体非法时返回 400", async () => {
  const { reply, state } = createReplyRecorder();
  const { log, errors } = createLoggerRecorder();
  let loadCount = 0;

  const result = await executeSessionActionRoute({
    request: {
      body: {},
      log
    },
    reply,
    sessionId: "session-1",
    bodySchema: MessageSchema,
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
      message: "message 必填"
    }
  });
  assert.equal(loadCount, 0);
  assert.equal(state.statusCode, 400);
  assert.deepEqual(state.payload, {
    ok: false,
    message: "message 必填"
  });
  assert.deepEqual(errors, []);
});

test("executeSessionActionRoute 在 session 不存在时返回 404", async () => {
  const { reply, state } = createReplyRecorder();
  const { log, errors } = createLoggerRecorder();

  const result = await executeSessionActionRoute({
    request: {
      body: {
        message: "hello"
      },
      log
    },
    reply,
    sessionId: "session-missing",
    bodySchema: MessageSchema,
    handler: async () => "should not run",
    deps: {
      loadReadModel: async () => createReadModel()
    }
  });

  assert.deepEqual(result, {
    statusCode: 404,
    payload: {
      ok: false,
      message: "Session session-missing was not found."
    }
  });
  assert.equal(state.statusCode, 404);
  assert.deepEqual(state.payload, {
    ok: false,
    message: "Session session-missing was not found."
  });
  assert.deepEqual(errors, []);
});

test("executeSessionActionRoute 在成功时向 handler 提供完整上下文", async () => {
  const { reply, state } = createReplyRecorder();
  const { log, errors } = createLoggerRecorder();
  const readModel = createReadModel();

  const result = await executeSessionActionRoute({
    request: {
      body: {
        message: "hello"
      },
      log
    },
    reply,
    sessionId: "session-1",
    bodySchema: MessageSchema,
    loadAgentRecord: true,
    handler: async (context) => ({
      operationId: context.operationId,
      message: context.body.message,
      sessionId: context.session.id,
      sessionKey: context.session.sessionKey,
      agentId: context.agentRecord?.id ?? null,
      agentName: context.agentRecord?.name ?? null,
      sessionCount: context.readModel.sessions.length
    }),
    deps: {
      loadReadModel: async () => readModel,
      createOperationId: () => "op_session_context"
    }
  });

  assert.deepEqual(result, {
    operationId: "op_session_context",
    message: "hello",
    sessionId: "session-1",
    sessionKey: "session-key-1",
    agentId: "agent-1",
    agentName: "Agent One",
    sessionCount: 1
  });
  assert.equal(state.statusCode, null);
  assert.equal(state.payload, null);
  assert.deepEqual(errors, []);
});

test("executeSessionActionRoute 在无 body schema 时也能执行", async () => {
  const { reply, state } = createReplyRecorder();
  const { log, errors } = createLoggerRecorder();

  const result = await executeSessionActionRoute({
    request: {
      log
    },
    reply,
    sessionId: "session-1",
    handler: async (context) => ({
      operationId: context.operationId,
      sessionId: context.session.id,
      body: context.body
    }),
    deps: {
      loadReadModel: async () => createReadModel(),
      createOperationId: () => "op_session_no_body"
    }
  });

  assert.deepEqual(result, {
    operationId: "op_session_no_body",
    sessionId: "session-1",
    body: undefined
  });
  assert.equal(state.statusCode, null);
  assert.equal(state.payload, null);
  assert.deepEqual(errors, []);
});
