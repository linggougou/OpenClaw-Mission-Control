import type { FastifyBaseLogger } from "fastify";
import {
  MemoryIngestEventSchema,
  MemoryIngestRequestSchema,
  MemoryIngestResponseSchema,
  type MemoryIngestEvent,
  type MemoryReference
} from "@openclaw-mission-control/shared";

type MemoryIngestLogger = Pick<FastifyBaseLogger, "warn">;

type OperatorMemoryActor = {
  id: string;
  name: string;
};

function normalizeBaseUrl(input: string) {
  return input.replace(/\/+$/, "");
}

function resolveMemoryHubBaseUrl() {
  return process.env.MEMORY_HUB_BASE_URL?.trim() ?? null;
}

function resolveMemoryProviderMode() {
  return process.env.MISSION_CONTROL_MEMORY_PROVIDER?.trim() ?? "local_projection";
}

function createMissionControlScope(agent: OperatorMemoryActor): MemoryReference {
  return {
    entityType: "agent",
    entityId: agent.id,
    label: agent.name
  };
}

function createCommonRelatedEntities(agent: OperatorMemoryActor) {
  return [
    {
      entityType: "system",
      entityId: "mission_control",
      label: "Mission Control"
    } satisfies MemoryReference,
    createMissionControlScope(agent)
  ];
}

function createOperatorEventId(
  eventType: string,
  operationId: string,
  suffix?: string
) {
  return suffix
    ? `mission_control:${eventType}:${operationId}:${suffix}`
    : `mission_control:${eventType}:${operationId}`;
}

function buildOperatorEvent(input: {
  eventType:
    | "operator_apply"
    | "operator_restart"
    | "operator_rollback"
    | "operator_validation"
    | "operator_approval"
    | "operator_annotation";
  operationId: string;
  agent: OperatorMemoryActor;
  scope?: MemoryReference;
  title: string;
  summary: string;
  tags: string[];
  payload: Record<string, unknown>;
  relatedEntities?: MemoryReference[];
  occurredAt?: string;
  eventSuffix?: string;
}) {
  const occurredAt = input.occurredAt ?? new Date().toISOString();
  const eventId = createOperatorEventId(
    input.eventType,
    input.operationId,
    input.eventSuffix
  );

  return MemoryIngestEventSchema.parse({
    eventId,
    idempotencyKey: eventId,
    eventType: input.eventType,
    source: "mission_control",
    scope: input.scope ?? createMissionControlScope(input.agent),
    title: input.title,
    summary: input.summary,
    occurredAt,
    relatedEntities: [
      ...createCommonRelatedEntities(input.agent),
      ...(input.relatedEntities ?? [])
    ],
    tags: input.tags,
    payload: {
      operationId: input.operationId,
      agentId: input.agent.id,
      agentName: input.agent.name,
      ...input.payload
    }
  });
}

export function buildOperatorApplyMemoryEvent(input: {
  operationId: string;
  agent: OperatorMemoryActor;
  status: "succeeded" | "failed";
  revisionId?: string;
  restartRequired?: boolean;
  nextStep?: string;
  error?: string;
  occurredAt?: string;
}) {
  const summary =
    input.status === "succeeded"
      ? `草稿应用成功，已为 ${input.agent.name} 生成新修订。`
      : `草稿应用失败，${input.agent.name} 未能完成本次变更。`;

  const tags = [
    "operator_action",
    "apply",
    input.status,
    ...(input.restartRequired ? ["restart_required"] : [])
  ];

  return buildOperatorEvent({
    eventType: "operator_apply",
    operationId: input.operationId,
    agent: input.agent,
    title: "应用智能体草稿",
    summary: input.error ? `${summary} 错误：${input.error}` : summary,
    tags,
    payload: {
      status: input.status,
      revisionId: input.revisionId ?? null,
      restartRequired: input.restartRequired ?? null,
      nextStep: input.nextStep ?? null,
      ...(input.error ? { error: input.error } : {})
    },
    relatedEntities: input.revisionId
      ? [
          {
            entityType: "document",
            entityId: input.revisionId,
            label: `Revision ${input.revisionId}`
          }
        ]
      : [],
    ...(input.occurredAt ? { occurredAt: input.occurredAt } : {})
  });
}

export function buildOperatorRestartMemoryEvent(input: {
  operationId: string;
  agent: OperatorMemoryActor;
  status: "running" | "succeeded" | "failed";
  restartType?: string;
  nextStep?: string;
  message?: string;
  error?: string;
  occurredAt?: string;
}) {
  const summary =
    input.status === "succeeded"
      ? `智能体 ${input.agent.name} 已完成重启。`
      : input.status === "running"
        ? `智能体 ${input.agent.name} 的重启已启动，等待后续验证。`
        : `智能体 ${input.agent.name} 的重启失败。`;

  const tags = [
    "operator_action",
    "restart",
    input.status,
    ...(input.restartType ? [input.restartType] : [])
  ];

  return buildOperatorEvent({
    eventType: "operator_restart",
    operationId: input.operationId,
    agent: input.agent,
    title: "执行智能体重启",
    summary: input.message
      ? `${summary} ${input.message}`
      : input.error
        ? `${summary} 错误：${input.error}`
        : summary,
    tags,
    payload: {
      status: input.status,
      restartType: input.restartType ?? null,
      nextStep: input.nextStep ?? null,
      message: input.message ?? null,
      ...(input.error ? { error: input.error } : {})
    },
    ...(input.occurredAt ? { occurredAt: input.occurredAt } : {})
  });
}

export function buildOperatorRollbackMemoryEvent(input: {
  operationId: string;
  agent: OperatorMemoryActor;
  status: "succeeded" | "failed";
  targetRevisionId: string;
  revisionId?: string;
  reason?: string;
  error?: string;
  occurredAt?: string;
}) {
  const summary =
    input.status === "succeeded"
      ? `智能体 ${input.agent.name} 已回滚到 ${input.targetRevisionId}。`
      : `智能体 ${input.agent.name} 的回滚失败，目标 ${input.targetRevisionId} 未生效。`;

  const tags = [
    "operator_action",
    "rollback",
    input.status,
    ...(input.reason ? ["reasoned"] : [])
  ];

  return buildOperatorEvent({
    eventType: "operator_rollback",
    operationId: input.operationId,
    agent: input.agent,
    title: "执行修订回滚",
    summary: input.error
      ? `${summary} 错误：${input.error}`
      : input.reason
        ? `${summary} 原因：${input.reason}`
        : summary,
    tags,
    payload: {
      status: input.status,
      targetRevisionId: input.targetRevisionId,
      revisionId: input.revisionId ?? null,
      reason: input.reason ?? null,
      ...(input.error ? { error: input.error } : {})
    },
    relatedEntities: [
      {
        entityType: "document",
        entityId: input.targetRevisionId,
        label: `Target revision ${input.targetRevisionId}`
      },
      ...(input.revisionId
        ? [
            {
              entityType: "document",
              entityId: input.revisionId,
              label: `Revision ${input.revisionId}`
            } satisfies MemoryReference
          ]
        : [])
    ],
    ...(input.occurredAt ? { occurredAt: input.occurredAt } : {})
  });
}

export function buildOperatorValidationMemoryEvent(input: {
  operationId: string;
  agent: OperatorMemoryActor;
  status: "succeeded" | "failed";
  valid: boolean;
  issueCount: number;
  warningCount: number;
  nextStep?: string;
  error?: string;
  occurredAt?: string;
}) {
  const summary =
    input.valid
      ? `智能体 ${input.agent.name} 的草稿校验通过。`
      : `智能体 ${input.agent.name} 的草稿校验未通过。`;

  const tags = [
    "operator_action",
    "validation",
    input.status,
    input.valid ? "passed" : "failed"
  ];

  return buildOperatorEvent({
    eventType: "operator_validation",
    operationId: input.operationId,
    agent: input.agent,
    title: "执行草稿校验",
    summary: input.error
      ? `${summary} 错误：${input.error}`
      : `${summary} 错误 ${input.issueCount} 条，警告 ${input.warningCount} 条。`,
    tags,
    payload: {
      status: input.status,
      valid: input.valid,
      validationStatus: input.valid ? "passed" : "failed",
      issueCount: input.issueCount,
      warningCount: input.warningCount,
      nextStep: input.nextStep ?? null,
      ...(input.error ? { error: input.error } : {})
    },
    ...(input.occurredAt ? { occurredAt: input.occurredAt } : {})
  });
}

export function buildOperatorApprovalMemoryEvent(input: {
  operationId: string;
  agent: OperatorMemoryActor;
  session: {
    id: string;
    key: string;
    title: string;
  };
  decision: string;
  scope?: string;
  note?: string;
  status: "succeeded" | "failed";
  dispatchStatus: "started" | "ok" | "in_flight" | "error";
  runId?: string;
  error?: string;
  occurredAt?: string;
}) {
  const scopeRef: MemoryReference = {
    entityType: "session",
    entityId: input.session.id,
    label: input.session.title
  };

  const summary =
    input.status === "succeeded"
      ? `会话 ${input.session.title} 已接收审批结论 ${input.decision}。`
      : `会话 ${input.session.title} 的审批结论未能成功回写。`;

  const tags = [
    "operator_action",
    "approval",
    input.status,
    input.decision,
    input.dispatchStatus
  ];

  return buildOperatorEvent({
    eventType: "operator_approval",
    operationId: input.operationId,
    agent: input.agent,
    scope: scopeRef,
    title: "回写审批结论到会话",
    summary: input.error
      ? `${summary} 错误：${input.error}`
      : input.note
        ? `${summary} 说明：${input.note}`
        : summary,
    tags,
    payload: {
      status: input.status,
      decision: input.decision,
      scope: input.scope ?? null,
      note: input.note ?? null,
      dispatchStatus: input.dispatchStatus,
      sessionId: input.session.id,
      sessionKey: input.session.key,
      runId: input.runId ?? null,
      ...(input.error ? { error: input.error } : {})
    },
    relatedEntities: [
      {
        entityType: "session",
        entityId: input.session.id,
        label: input.session.title
      }
    ],
    ...(input.occurredAt ? { occurredAt: input.occurredAt } : {})
  });
}

export function buildOperatorRestartVerificationMemoryEvent(input: {
  operationId: string;
  restartOperationId?: string;
  agent: OperatorMemoryActor;
  session: {
    id: string;
    key: string;
  };
  status: "succeeded" | "failed";
  verificationStatus: "pass" | "fail" | "timeout" | "unknown";
  nextStep: string;
  message: string;
  responsePreview?: string;
  runId?: string;
  error?: string;
  occurredAt?: string;
}) {
  const summary =
    input.status === "succeeded"
      ? `智能体 ${input.agent.name} 的重启后验证通过。`
      : input.verificationStatus === "timeout"
        ? `智能体 ${input.agent.name} 的重启后验证超时。`
        : input.verificationStatus === "unknown"
          ? `智能体 ${input.agent.name} 的重启后验证未能识别明确 verdict。`
          : `智能体 ${input.agent.name} 的重启后验证未通过。`;

  const tags = [
    "operator_action",
    "restart_verify",
    input.status,
    input.verificationStatus
  ];

  return buildOperatorEvent({
    eventType: "operator_restart",
    operationId: input.operationId,
    eventSuffix: "verify",
    agent: input.agent,
    title: "执行重启后验证",
    summary: input.error
      ? `${summary} 错误：${input.error}`
      : input.responsePreview
        ? `${summary} 响应：${input.responsePreview}`
        : summary,
    tags,
    payload: {
      status: input.status,
      verificationStatus: input.verificationStatus,
      restartOperationId: input.restartOperationId ?? null,
      nextStep: input.nextStep,
      message: input.message,
      responsePreview: input.responsePreview ?? null,
      sessionId: input.session.id,
      sessionKey: input.session.key,
      runId: input.runId ?? null,
      ...(input.error ? { error: input.error } : {})
    },
    relatedEntities: [
      {
        entityType: "session",
        entityId: input.session.id,
        label: `Session ${input.session.id}`
      }
    ],
    ...(input.occurredAt ? { occurredAt: input.occurredAt } : {})
  });
}

export function buildOperatorAnnotationMemoryEvent(input: {
  operationId: string;
  agent: OperatorMemoryActor;
  target: MemoryReference;
  annotationType: "note" | "pin" | "hide" | "risk_flag" | "merge_hint";
  body?: string;
  occurredAt?: string;
}) {
  const body = input.body?.trim();
  const title = `标注 ${input.annotationType}`;
  const summary = body
    ? `已为 ${input.target.label} 记录 ${input.annotationType} 标注：${body}`
    : `已为 ${input.target.label} 记录 ${input.annotationType} 标注。`;

  return buildOperatorEvent({
    eventType: "operator_annotation",
    operationId: input.operationId,
    eventSuffix: "annotation",
    agent: input.agent,
    scope: input.target,
    title,
    summary,
    tags: ["operator_action", "annotation", input.annotationType],
    payload: {
      annotationType: input.annotationType,
      targetType: input.target.entityType,
      targetId: input.target.entityId,
      targetLabel: input.target.label,
      ...(body ? { body } : {})
    },
    relatedEntities: [input.target],
    ...(input.occurredAt ? { occurredAt: input.occurredAt } : {})
  });
}

export async function emitMemoryIngestEvents(input: {
  logger: MemoryIngestLogger;
  events: MemoryIngestEvent[];
}) {
  const providerMode = resolveMemoryProviderMode();

  if (providerMode !== "remote_hub") {
    return;
  }

  const baseUrl = resolveMemoryHubBaseUrl();

  if (!baseUrl) {
    input.logger.warn(
      {
        providerMode,
        reason: "missing_memory_hub_base_url",
        eventCount: input.events.length
      },
      "Memory Hub operator ingest skipped because MEMORY_HUB_BASE_URL is missing."
    );
    return;
  }

  const root = normalizeBaseUrl(baseUrl);

  try {
    const requestBody = MemoryIngestRequestSchema.parse({
      events: input.events
    });

    const response = await fetch(`${root}/api/memory/ingest`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      let message = `Memory Hub ingest failed: ${response.status}`;

      try {
        const payload = (await response.json()) as { message?: string };

        if (typeof payload.message === "string" && payload.message.trim()) {
          message = payload.message;
        }
      } catch {
        // Ignore response parsing errors and keep the status-based message.
      }

      throw new Error(message);
    }

    MemoryIngestResponseSchema.parse(await response.json());
  } catch (error) {
    input.logger.warn(
      {
        providerMode,
        baseUrl: root,
        eventCount: input.events.length,
        err: error instanceof Error ? error.message : "未知错误"
      },
      "Memory Hub operator ingest failed; continuing without blocking the main operation."
    );
  }
}
