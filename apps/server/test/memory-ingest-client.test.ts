import assert from "node:assert/strict";
import test from "node:test";
import {
  buildOperatorApplyMemoryEvent,
  buildOperatorAnnotationMemoryEvent,
  buildOperatorApprovalMemoryEvent,
  buildOperatorRestartMemoryEvent,
  buildOperatorRestartVerificationMemoryEvent,
  buildOperatorRollbackMemoryEvent,
  buildOperatorValidationMemoryEvent,
  emitMemoryIngestEvents
} from "../src/memory-ingest-client.js";

test("buildOperatorApplyMemoryEvent keeps operator provenance and revision metadata", () => {
  const event = buildOperatorApplyMemoryEvent({
    operationId: "op_apply_001",
    agent: {
      id: "agent_alpha",
      name: "Alpha"
    },
    status: "succeeded",
    revisionId: "rev_123",
    restartRequired: true,
    nextStep: "restart_verify"
  });

  assert.equal(event.eventId, "mission_control:operator_apply:op_apply_001");
  assert.equal(event.idempotencyKey, "mission_control:operator_apply:op_apply_001");
  assert.equal(event.eventType, "operator_apply");
  assert.equal(event.source, "mission_control");
  assert.equal(event.scope.entityType, "agent");
  assert.equal(event.scope.entityId, "agent_alpha");
  assert.equal(event.scope.label, "Alpha");
  assert.match(event.summary, /Alpha/);
  assert.ok(event.tags.includes("operator_action"));
  assert.ok(event.tags.includes("apply"));
  assert.ok(event.tags.includes("succeeded"));
  assert.ok(event.tags.includes("restart_required"));
  assert.equal(event.payload.operationId, "op_apply_001");
  assert.equal(event.payload.agentId, "agent_alpha");
  assert.equal(event.payload.revisionId, "rev_123");
  assert.equal(event.payload.restartRequired, true);
  assert.equal(event.payload.nextStep, "restart_verify");
});

test("buildOperatorRestartMemoryEvent keeps restart provenance", () => {
  const event = buildOperatorRestartMemoryEvent({
    operationId: "op_restart_001",
    agent: {
      id: "agent_beta",
      name: "Beta"
    },
    status: "failed",
    restartType: "soft",
    nextStep: "manual_restart",
    error: "Gateway returned error"
  });

  assert.equal(event.eventId, "mission_control:operator_restart:op_restart_001");
  assert.equal(event.eventType, "operator_restart");
  assert.equal(event.source, "mission_control");
  assert.equal(event.scope.entityId, "agent_beta");
  assert.ok(event.tags.includes("restart"));
  assert.ok(event.tags.includes("failed"));
  assert.ok(event.tags.includes("soft"));
  assert.equal(event.payload.operationId, "op_restart_001");
  assert.equal(event.payload.agentId, "agent_beta");
  assert.equal(event.payload.restartType, "soft");
  assert.equal(event.payload.nextStep, "manual_restart");
  assert.equal(event.payload.error, "Gateway returned error");
});

test("buildOperatorRollbackMemoryEvent keeps rollback provenance", () => {
  const event = buildOperatorRollbackMemoryEvent({
    operationId: "op_rollback_001",
    agent: {
      id: "agent_gamma",
      name: "Gamma"
    },
    status: "succeeded",
    targetRevisionId: "rev_old",
    revisionId: "rev_new",
    reason: "回退到稳定版本"
  });

  assert.equal(event.eventType, "operator_rollback");
  assert.equal(event.scope.entityId, "agent_gamma");
  assert.ok(event.tags.includes("rollback"));
  assert.ok(event.tags.includes("reasoned"));
  assert.equal(event.payload.operationId, "op_rollback_001");
  assert.equal(event.payload.targetRevisionId, "rev_old");
  assert.equal(event.payload.revisionId, "rev_new");
  assert.equal(event.payload.reason, "回退到稳定版本");
});

test("buildOperatorValidationMemoryEvent keeps validation provenance", () => {
  const event = buildOperatorValidationMemoryEvent({
    operationId: "op_validate_001",
    agent: {
      id: "agent_delta",
      name: "Delta"
    },
    status: "succeeded",
    valid: false,
    issueCount: 3,
    warningCount: 1,
    nextStep: "fix_draft"
  });

  assert.equal(event.eventType, "operator_validation");
  assert.equal(event.scope.entityId, "agent_delta");
  assert.ok(event.tags.includes("validation"));
  assert.ok(event.tags.includes("failed"));
  assert.equal(event.payload.operationId, "op_validate_001");
  assert.equal(event.payload.valid, false);
  assert.equal(event.payload.validationStatus, "failed");
  assert.equal(event.payload.issueCount, 3);
  assert.equal(event.payload.warningCount, 1);
  assert.equal(event.payload.nextStep, "fix_draft");
});

test("buildOperatorApprovalMemoryEvent keeps session provenance", () => {
  const event = buildOperatorApprovalMemoryEvent({
    operationId: "op_approval_001",
    agent: {
      id: "agent_epsilon",
      name: "Epsilon"
    },
    session: {
      id: "session_001",
      key: "sess_key_001",
      title: "审批会话"
    },
    decision: "approved",
    scope: "release",
    note: "可以继续执行",
    status: "succeeded",
    dispatchStatus: "ok",
    runId: "run_001"
  });

  assert.equal(event.eventType, "operator_approval");
  assert.equal(event.scope.entityType, "session");
  assert.equal(event.scope.entityId, "session_001");
  assert.ok(event.tags.includes("approval"));
  assert.ok(event.tags.includes("approved"));
  assert.equal(event.payload.operationId, "op_approval_001");
  assert.equal(event.payload.decision, "approved");
  assert.equal(event.payload.scope, "release");
  assert.equal(event.payload.note, "可以继续执行");
  assert.equal(event.payload.dispatchStatus, "ok");
  assert.equal(event.payload.sessionId, "session_001");
  assert.equal(event.payload.sessionKey, "sess_key_001");
  assert.equal(event.payload.runId, "run_001");
});

test("buildOperatorRestartVerificationMemoryEvent keeps restart verification provenance", () => {
  const event = buildOperatorRestartVerificationMemoryEvent({
    operationId: "op_restart_verify_001",
    restartOperationId: "op_restart_000",
    agent: {
      id: "agent_zeta",
      name: "Zeta"
    },
    session: {
      id: "session_verify_001",
      key: "sess_verify_001"
    },
    status: "succeeded",
    verificationStatus: "pass",
    nextStep: "observe",
    message: "重启后验证通过。",
    responsePreview: "VERDICT: PASS"
  });

  assert.equal(event.eventId, "mission_control:operator_restart:op_restart_verify_001:verify");
  assert.equal(event.eventType, "operator_restart");
  assert.equal(event.scope.entityId, "agent_zeta");
  assert.ok(event.tags.includes("restart_verify"));
  assert.ok(event.tags.includes("pass"));
  assert.equal(event.payload.operationId, "op_restart_verify_001");
  assert.equal(event.payload.restartOperationId, "op_restart_000");
  assert.equal(event.payload.verificationStatus, "pass");
  assert.equal(event.payload.nextStep, "observe");
  assert.equal(event.payload.sessionId, "session_verify_001");
  assert.equal(event.payload.sessionKey, "sess_verify_001");
  assert.equal(event.payload.responsePreview, "VERDICT: PASS");
});

test("buildOperatorAnnotationMemoryEvent keeps annotation helper shape", () => {
  const event = buildOperatorAnnotationMemoryEvent({
    operationId: "op_annotation_001",
    agent: {
      id: "agent_eta",
      name: "Eta"
    },
    target: {
      entityType: "document",
      entityId: "doc_001",
      label: "设计文档"
    },
    annotationType: "pin",
    body: "后续继续关注"
  });

  assert.equal(event.eventType, "operator_annotation");
  assert.equal(event.eventId, "mission_control:operator_annotation:op_annotation_001:annotation");
  assert.equal(event.scope.entityType, "document");
  assert.equal(event.scope.entityId, "doc_001");
  assert.ok(event.tags.includes("annotation"));
  assert.ok(event.tags.includes("pin"));
  assert.equal(event.payload.annotationType, "pin");
  assert.equal(event.payload.targetType, "document");
  assert.equal(event.payload.targetId, "doc_001");
  assert.equal(event.payload.targetLabel, "设计文档");
  assert.equal(event.payload.body, "后续继续关注");
});

test("emitMemoryIngestEvents skips when remote hub is disabled", async () => {
  const originalProvider = process.env.MISSION_CONTROL_MEMORY_PROVIDER;
  const originalBaseUrl = process.env.MEMORY_HUB_BASE_URL;
  const originalFetch = globalThis.fetch;
  let called = false;

  process.env.MISSION_CONTROL_MEMORY_PROVIDER = "local_projection";
  delete process.env.MEMORY_HUB_BASE_URL;
  globalThis.fetch = (async () => {
    called = true;
    throw new Error("fetch should not be called");
  }) as typeof fetch;

  await emitMemoryIngestEvents({
    logger: {
      warn: () => {}
    },
    events: [
      buildOperatorApplyMemoryEvent({
        operationId: "op_skip_001",
        agent: {
          id: "agent_skip",
          name: "Skip"
        },
        status: "succeeded",
        revisionId: "rev_skip"
      })
    ]
  });

  assert.equal(called, false);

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

  globalThis.fetch = originalFetch;
});

test("emitMemoryIngestEvents posts to remote hub when configured", async () => {
  const originalProvider = process.env.MISSION_CONTROL_MEMORY_PROVIDER;
  const originalBaseUrl = process.env.MEMORY_HUB_BASE_URL;
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; init: RequestInit | undefined }> = [];

  process.env.MISSION_CONTROL_MEMORY_PROVIDER = "remote_hub";
  process.env.MEMORY_HUB_BASE_URL = "https://memory.example.com/";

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
          storedAt: "2026-03-20T00:00:00.000Z",
          warnings: []
        }
      })
    } as Response;
  }) as typeof fetch;

  await emitMemoryIngestEvents({
    logger: {
      warn: () => {}
    },
    events: [
      buildOperatorRestartMemoryEvent({
        operationId: "op_remote_001",
        agent: {
          id: "agent_remote",
          name: "Remote"
        },
        status: "succeeded",
        restartType: "soft",
        nextStep: "observe"
      })
    ]
  });

  assert.equal(requests.length, 1);
  assert.equal(requests[0]?.url, "https://memory.example.com/api/memory/ingest");
  assert.equal(requests[0]?.init?.method, "POST");

  const body = JSON.parse(String(requests[0]?.init?.body ?? "{}")) as {
    events: Array<{ eventId: string; payload: { operationId: string } }>;
  };
  assert.equal(body.events[0]?.eventId, "mission_control:operator_restart:op_remote_001");
  assert.equal(body.events[0]?.payload.operationId, "op_remote_001");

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

  globalThis.fetch = originalFetch;
});
