import assert from "node:assert/strict";
import test from "node:test";
import {
  executeSessionActionWithEffects,
  finalizeSessionActionFailure,
  finalizeSessionActionSuccess
} from "../src/routes/session-route-effects.js";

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

function createOperationRecord() {
  return {
    operationId: "op_session_effect",
    type: "chat.send" as const,
    status: "succeeded" as const,
    summary: "会话消息已提交。",
    agentId: "agent-1",
    sessionId: "session-1",
    steps: [
      {
        key: "dispatch_message",
        label: "发送消息到 Gateway",
        status: "succeeded" as const
      }
    ]
  };
}

function createAuditEvent() {
  return {
    operationId: "op_session_effect",
    kind: "chat.send",
    title: "发送会话消息",
    actor: "值班控制台",
    target: "agent-1",
    result: "已提交",
    tone: "mint" as const,
    detail: "向 Session One 提交了一条新消息。",
    sessionId: "session-1",
    sessionKey: "session-key-1",
    agentId: "agent-1"
  };
}

test("finalizeSessionActionSuccess 在成功时写入 operation、audit 并刷新缓存", async () => {
  const { log, errors } = createLoggerRecorder();
  const operations: unknown[] = [];
  const audits: unknown[] = [];
  let invalidateCount = 0;

  await finalizeSessionActionSuccess({
    request: {
      log
    },
    operationRecord: createOperationRecord(),
    auditEvent: createAuditEvent(),
    deps: {
      appendOperationRecord: async (input) => {
        operations.push(input);
      },
      appendAuditEvent: async (input) => {
        audits.push(input);
      },
      invalidateReadModelCache: () => {
        invalidateCount += 1;
      }
    }
  });

  assert.deepEqual(operations, [createOperationRecord()]);
  assert.deepEqual(audits, [createAuditEvent()]);
  assert.equal(invalidateCount, 1);
  assert.deepEqual(errors, []);
});

test("finalizeSessionActionSuccess 在双写失败时只记录日志并继续执行", async () => {
  const { log, errors } = createLoggerRecorder();
  const operationError = new Error("operation failed");
  const auditError = new Error("audit failed");
  let invalidateCount = 0;

  await finalizeSessionActionSuccess({
    request: {
      log
    },
    operationRecord: createOperationRecord(),
    auditEvent: createAuditEvent(),
    deps: {
      appendOperationRecord: async () => {
        throw operationError;
      },
      appendAuditEvent: async () => {
        throw auditError;
      },
      invalidateReadModelCache: () => {
        invalidateCount += 1;
      }
    }
  });

  assert.equal(invalidateCount, 1);
  assert.deepEqual(errors, [operationError, auditError]);
});

test("finalizeSessionActionFailure 在失败时记录原始错误并返回 502", async () => {
  const { reply, state } = createReplyRecorder();
  const { log, errors } = createLoggerRecorder();
  const rootError = new Error("gateway failed");
  const operationError = new Error("operation failed");
  const auditError = new Error("audit failed");
  const operations: unknown[] = [];
  const audits: unknown[] = [];

  const result = await finalizeSessionActionFailure({
    request: {
      log
    },
    reply,
    error: rootError,
    failureMessage: "向 OpenClaw 发送消息失败。",
    operationRecord: createOperationRecord(),
    auditEvent: createAuditEvent(),
    deps: {
      appendOperationRecord: async (input) => {
        operations.push(input);
        throw operationError;
      },
      appendAuditEvent: async (input) => {
        audits.push(input);
        throw auditError;
      }
    }
  });

  assert.deepEqual(result, {
    statusCode: 502,
    payload: {
      ok: false,
      message: "向 OpenClaw 发送消息失败。"
    }
  });
  assert.equal(state.statusCode, 502);
  assert.deepEqual(state.payload, {
    ok: false,
    message: "向 OpenClaw 发送消息失败。"
  });
  assert.deepEqual(operations, [createOperationRecord()]);
  assert.deepEqual(audits, [createAuditEvent()]);
  assert.deepEqual(errors, [rootError, operationError, auditError]);
});

test("executeSessionActionWithEffects 在成功时写入双记录、刷新缓存并返回业务响应", async () => {
  const { log, errors } = createLoggerRecorder();
  const { reply } = createReplyRecorder();
  const operations: unknown[] = [];
  const audits: unknown[] = [];
  let invalidateCount = 0;
  const responsePayload = {
    ok: true,
    requestId: "session_approval_xxx"
  };

  const result = await executeSessionActionWithEffects({
    request: {
      log
    },
    reply,
    failureMessage: "向 OpenClaw 回写审批结论失败。",
    action: async () => ({
      runId: "run-1",
      status: "in_flight" as const
    }),
    onSuccess: async (actionResult) => ({
      response: responsePayload,
      operationRecord: {
        ...createOperationRecord(),
        steps: [
          ...createOperationRecord().steps,
          {
            key: "dispatch_approval",
            label: "回写审批结论到会话",
            status: "succeeded",
            detail: `runId: ${actionResult.runId}`
          }
        ]
      },
      auditEvent: createAuditEvent()
    }),
    onFailure: async () => ({
      operationRecord: createOperationRecord(),
      auditEvent: createAuditEvent()
    }),
    deps: {
      appendOperationRecord: async (input) => {
        operations.push(input);
      },
      appendAuditEvent: async (input) => {
        audits.push(input);
      },
      invalidateReadModelCache: () => {
        invalidateCount += 1;
      }
    }
  });

  assert.deepEqual(result, responsePayload);
  assert.equal(operations.length, 1);
  assert.deepEqual(audits, [createAuditEvent()]);
  assert.equal(invalidateCount, 1);
  assert.deepEqual(errors, []);
});

test("executeSessionActionWithEffects 在成功时先持久化再执行 afterPersist", async () => {
  const { log } = createLoggerRecorder();
  const { reply } = createReplyRecorder();
  const order: string[] = [];

  const result = await executeSessionActionWithEffects({
    request: {
      log: {
        error(error: unknown) {
          log.error(error);
          order.push("log");
        }
      }
    },
    reply,
    failureMessage: "向 OpenClaw 回写审批结论失败。",
    action: async () => {
      order.push("action");
      return {
        runId: "run-2",
        status: "in_flight" as const
      };
    },
    onSuccess: async () => ({
      response: {
        ok: true
      },
      operationRecord: createOperationRecord(),
      auditEvent: createAuditEvent(),
      afterPersist: async () => {
        order.push("afterPersist");
      }
    }),
    onFailure: async () => ({
      operationRecord: createOperationRecord(),
      auditEvent: createAuditEvent()
    }),
    deps: {
      appendOperationRecord: async () => {
        order.push("operation");
      },
      appendAuditEvent: async () => {
        order.push("audit");
      },
      invalidateReadModelCache: () => {
        order.push("invalidate");
      }
    }
  });

  assert.deepEqual(result, {
    ok: true
  });
  assert.deepEqual(order, ["action", "operation", "audit", "afterPersist", "invalidate"]);
});

test("executeSessionActionWithEffects 在失败时先持久化再执行 afterPersist 再回复 502", async () => {
  const { log } = createLoggerRecorder();
  const order: string[] = [];
  const state: {
    statusCode: number | null;
    payload: unknown;
  } = {
    statusCode: null,
    payload: null
  };
  const rootError = new Error("approval failed");

  const result = await executeSessionActionWithEffects({
    request: {
      log: {
        error(error: unknown) {
          log.error(error);
          if (error === rootError) {
            order.push("log");
          }
        }
      }
    },
    reply: {
      code(statusCode: number) {
        state.statusCode = statusCode;
        return {
          send(payload: unknown) {
            order.push("reply");
            state.payload = payload;
            return {
              statusCode,
              payload
            };
          }
        };
      }
    },
    failureMessage: "向 OpenClaw 回写审批结论失败。",
    action: async () => {
      order.push("action");
      throw rootError;
    },
    onSuccess: async () => ({
      response: {
        ok: true
      }
    }),
    onFailure: async () => ({
      operationRecord: createOperationRecord(),
      auditEvent: createAuditEvent(),
      afterPersist: async () => {
        order.push("afterPersist");
      }
    }),
    deps: {
      appendOperationRecord: async () => {
        order.push("operation");
      },
      appendAuditEvent: async () => {
        order.push("audit");
      }
    }
  });

  assert.deepEqual(result, {
    statusCode: 502,
    payload: {
      ok: false,
      message: "向 OpenClaw 回写审批结论失败。"
    }
  });
  assert.equal(state.statusCode, 502);
  assert.deepEqual(state.payload, {
    ok: false,
    message: "向 OpenClaw 回写审批结论失败。"
  });
  assert.deepEqual(order, ["action", "log", "operation", "audit", "afterPersist", "reply"]);
});
