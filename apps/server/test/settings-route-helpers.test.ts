import assert from "node:assert/strict";
import test from "node:test";
import { executeSettingsPatchRoute } from "../src/routes/settings-route-helpers.js";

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

const NameSchema = {
  safeParse(input: unknown) {
    const candidate = input as { name?: unknown };

    if (typeof candidate?.name === "string" && candidate.name.trim().length > 0) {
      return {
        success: true as const,
        data: {
          name: candidate.name
        }
      };
    }

    return {
      success: false as const,
      error: {
        issues: [
          {
            message: "name 必填"
          }
        ]
      }
    };
  }
};

test("executeSettingsPatchRoute 在请求体非法时返回 400", async () => {
  const { reply, state } = createReplyRecorder();
  const { log, errors } = createLoggerRecorder();

  const result = await executeSettingsPatchRoute({
    request: {
      body: {},
      log
    },
    reply,
    bodySchema: NameSchema,
    update: async () => ({
      name: "不会执行"
    }),
    buildAuditEvent: ({ data, operationId }) => ({
      operationId,
      kind: "settings.operator_updated",
      title: "更新值班人名称",
      actor: "值班控制台",
      target: "settings.operator",
      result: "已更新",
      tone: "teal",
      detail: `当前值班人已更新为 ${data.name}。`
    }),
    createSuccessResponse: ({ data }) => ({
      ok: true,
      data
    }),
    failureMessage: "更新值班人名称失败。"
  });

  assert.deepEqual(result, {
    statusCode: 400,
    payload: {
      ok: false,
      message: "name 必填"
    }
  });
  assert.equal(state.statusCode, 400);
  assert.deepEqual(state.payload, {
    ok: false,
    message: "name 必填"
  });
  assert.deepEqual(errors, []);
});

test("executeSettingsPatchRoute 在成功时执行副作用与审计", async () => {
  const { reply, state } = createReplyRecorder();
  const { log, errors } = createLoggerRecorder();
  const calls: string[] = [];
  const auditEvents: unknown[] = [];

  const result = await executeSettingsPatchRoute({
    request: {
      body: {
        name: "小李"
      },
      log
    },
    reply,
    bodySchema: NameSchema,
    update: async (body) => {
      calls.push(`update:${body.name}`);
      return {
        name: body.name,
        updatedAt: "2026-04-07T11:11:00.000Z"
      };
    },
    afterUpdate: async ({ data, operationId }) => {
      calls.push(`afterUpdate:${data.name}:${operationId}`);
    },
    afterAudit: async ({ data, operationId }) => {
      calls.push(`afterAudit:${data.name}:${operationId}`);
    },
    buildAuditEvent: ({ data, operationId }) => ({
      operationId,
      kind: "settings.operator_updated",
      title: "更新值班人名称",
      actor: "值班控制台",
      target: "settings.operator",
      result: "已更新",
      tone: "teal",
      detail: `当前值班人已更新为 ${data.name}。`
    }),
    createSuccessResponse: ({ data, operationId }) => ({
      ok: true,
      requestId: `operator_profile_update_${operationId}`,
      data
    }),
    failureMessage: "更新值班人名称失败。",
    deps: {
      createOperationId: () => "op_settings_success",
      appendAuditEvent: async (event) => {
        auditEvents.push(event);
      }
    }
  });

  assert.deepEqual(result, {
    ok: true,
    requestId: "operator_profile_update_op_settings_success",
    data: {
      name: "小李",
      updatedAt: "2026-04-07T11:11:00.000Z"
    }
  });
  assert.deepEqual(calls, [
    "update:小李",
    "afterUpdate:小李:op_settings_success",
    "afterAudit:小李:op_settings_success"
  ]);
  assert.deepEqual(auditEvents, [
    {
      operationId: "op_settings_success",
      kind: "settings.operator_updated",
      title: "更新值班人名称",
      actor: "值班控制台",
      target: "settings.operator",
      result: "已更新",
      tone: "teal",
      detail: "当前值班人已更新为 小李。"
    }
  ]);
  assert.equal(state.statusCode, null);
  assert.equal(state.payload, null);
  assert.deepEqual(errors, []);
});

test("executeSettingsPatchRoute 在审计写入失败时记录日志但仍返回成功", async () => {
  const { reply, state } = createReplyRecorder();
  const { log, errors } = createLoggerRecorder();

  const result = await executeSettingsPatchRoute({
    request: {
      body: {
        name: "小王"
      },
      log
    },
    reply,
    bodySchema: NameSchema,
    update: async (body) => ({
      name: body.name,
      updatedAt: "2026-04-07T11:12:00.000Z"
    }),
    buildAuditEvent: ({ data, operationId }) => ({
      operationId,
      kind: "settings.operator_updated",
      title: "更新值班人名称",
      actor: "值班控制台",
      target: "settings.operator",
      result: "已更新",
      tone: "teal",
      detail: `当前值班人已更新为 ${data.name}。`
    }),
    createSuccessResponse: ({ data, operationId }) => ({
      ok: true,
      requestId: `operator_profile_update_${operationId}`,
      data
    }),
    failureMessage: "更新值班人名称失败。",
    deps: {
      createOperationId: () => "op_settings_audit_failure",
      appendAuditEvent: async () => {
        throw new Error("audit write failed");
      }
    }
  });

  assert.deepEqual(result, {
    ok: true,
    requestId: "operator_profile_update_op_settings_audit_failure",
    data: {
      name: "小王",
      updatedAt: "2026-04-07T11:12:00.000Z"
    }
  });
  assert.equal(state.statusCode, null);
  assert.equal(state.payload, null);
  assert.equal(errors.length, 1);
  assert.match(String(errors[0]), /audit write failed/);
});

test("executeSettingsPatchRoute 在更新抛错时返回 500", async () => {
  const { reply, state } = createReplyRecorder();
  const { log, errors } = createLoggerRecorder();

  const result = await executeSettingsPatchRoute({
    request: {
      body: {
        name: "小周"
      },
      log
    },
    reply,
    bodySchema: NameSchema,
    update: async () => {
      throw new Error("update failed");
    },
    buildAuditEvent: ({ data, operationId }) => ({
      operationId,
      kind: "settings.operator_updated",
      title: "更新值班人名称",
      actor: "值班控制台",
      target: "settings.operator",
      result: "已更新",
      tone: "teal",
      detail: `当前值班人已更新为 ${data.name}。`
    }),
    createSuccessResponse: ({ data }) => ({
      ok: true,
      data
    }),
    failureMessage: "更新值班人名称失败。"
  });

  assert.deepEqual(result, {
    statusCode: 500,
    payload: {
      ok: false,
      message: "update failed"
    }
  });
  assert.equal(state.statusCode, 500);
  assert.deepEqual(state.payload, {
    ok: false,
    message: "update failed"
  });
  assert.equal(errors.length, 1);
  assert.match(String(errors[0]), /update failed/);
});
