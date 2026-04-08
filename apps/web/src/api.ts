import {
  AgentApplyRequestSchema,
  AgentApplyResponseSchema,
  AgentChangeStateResponseSchema,
  AgentDiffResponseSchema,
  AgentMemoryResponseSchema,
  AgentDraftPatchRequestSchema,
  AgentListResponseSchema,
  AgentRevisionDetailResponseSchema,
  AuditListQuerySchema,
  AgentRestartRequestSchema,
  AgentRestartResponseSchema,
  AgentRestartVerifyRequestSchema,
  AgentRestartVerifyResponseSchema,
  AgentRollbackRequestSchema,
  AgentRollbackResponseSchema,
  AgentValidateResponseSchema,
  ApprovalSettingsResponseSchema,
  ApprovalSettingsUpdateRequestSchema,
  AuditListResponseSchema,
  ChatAbortResponseSchema,
  ChatSendResponseSchema,
  CliPathSettingsResponseSchema,
  CliPathSettingsUpdateRequestSchema,
  DailyDigestArchiveDetailResponseSchema,
  DailyDigestArchiveListResponseSchema,
  MemoryHealthResponseSchema,
  MemoryPromotionDetailResponseSchema,
  MemoryRecallResponseSchema,
  MemoryPromotionDecisionRequestSchema,
  MemoryPromotionListResponseSchema,
  MemoryPromotionReviewResponseSchema,
  OperationDetailResponseSchema,
  OperationListQuerySchema,
  OperationListResponseSchema,
  OperatorProfileResponseSchema,
  OperatorProfileUpdateRequestSchema,
  QueueTaskDetailResponseSchema,
  RestartStrategyResponseSchema,
  RestartStrategyUpdateRequestSchema,
  SessionApprovalRequestSchema,
  SessionApprovalResponseSchema,
  SessionCreateResponseSchema,
  TeamSmokeLatestReportResponseSchema,
  TeamSmokeRecentReportsResponseSchema,
  type ThinkingLevel,
  MemoryOverviewResponseSchema,
  MemorySearchResponseSchema,
  SessionListResponseSchema,
  SettingsConnectivityResponseSchema,
  SystemSummaryResponseSchema
} from "@openclaw-mission-control/shared";
import { z } from "zod";

async function fetchJson<T>(
  url: string,
  schema: z.ZodSchema<T>,
  options?: {
    method?: "GET" | "POST" | "PATCH";
    body?: unknown;
  }
) {
  const response = await fetch(url, {
    method: options?.method ?? "GET",
    headers: {
      Accept: "application/json",
      ...(options?.body ? { "Content-Type": "application/json" } : {})
    },
    ...(options?.body ? { body: JSON.stringify(options.body) } : {})
  });

  if (!response.ok) {
    let message = `请求失败：${response.status}`;

    try {
      const payload = (await response.json()) as { message?: string };
      if (typeof payload.message === "string" && payload.message.trim()) {
        message = payload.message;
      }
    } catch {
      // Ignore invalid error payloads and keep the status-based message.
    }

    throw new Error(message);
  }

  const payload = await response.json();
  return schema.parse(payload);
}

function buildQueryString(input: Record<string, string | number | undefined>) {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(input)) {
    if (value == null || value === "") {
      continue;
    }

    params.set(key, String(value));
  }

  const query = params.toString();
  return query ? `?${query}` : "";
}

const TeamWorkflowStateSchema = z.enum([
  "inbox",
  "doing",
  "blocked",
  "review",
  "done"
]);

const TeamWorkflowRecentHandoffSchema = z.object({
  id: z.string(),
  kind: z.enum(["audit", "operation", "session", "task"]),
  title: z.string(),
  body: z.string(),
  meta: z.string(),
  occurredAt: z.string(),
  agentId: z.string(),
  sessionId: z.string().nullable()
});

const TeamWorkflowBacklogItemSchema = z.object({
  id: z.string(),
  kind: z.enum(["session", "promotion", "task"]),
  state: z.enum(["blocked", "review"]),
  title: z.string(),
  owner: z.string(),
  reason: z.string(),
  updatedAt: z.string(),
  agentId: z.string().nullable(),
  sessionId: z.string().nullable(),
  promotionKey: z.string().optional(),
  refs: z.array(
    z.object({
      kind: z.enum(["agent", "session", "promotion", "task"]),
      id: z.string(),
      label: z.string()
    })
  )
});

const TeamWorkflowTaskSchema = z.object({
  id: z.string(),
  title: z.string(),
  path: z.string(),
  state: TeamWorkflowStateSchema,
  owner: z.string().nullable(),
  blocker: z.string().nullable(),
  nextAction: z.string().nullable(),
  updatedAt: z.string()
});

const TeamWorkflowLaneSchema = z.object({
  agentId: z.string(),
  agentName: z.string(),
  role: z.string(),
  owner: z.string(),
  model: z.string(),
  workspace: z.string(),
  status: z.enum([
    "online-idle",
    "online-running",
    "degraded",
    "disconnected",
    "restarting",
    "pending-apply",
    "config-error"
  ]),
  workflowState: TeamWorkflowStateSchema,
  workflowLabel: z.string(),
  blockedReason: z.string().nullable(),
  nextAction: z.string(),
  recentHandoff: TeamWorkflowRecentHandoffSchema.nullable(),
  activeTask: TeamWorkflowTaskSchema.nullable(),
  queueTasks: z.array(TeamWorkflowTaskSchema).default([]),
  session: z
    .object({
      id: z.string(),
      title: z.string(),
      statusLabel: z.string(),
      summary: z.string(),
      updatedAtMs: z.number(),
      operator: z.string()
    })
    .nullable(),
  reviewBacklogCount: z.number(),
  reviewBacklogRefs: z.array(z.string()),
  priorityScore: z.number()
});

const TeamWorkflowReadModelSchema = z.object({
  generatedAt: z.string(),
  sourceMode: z.enum(["local_projection", "remote_hub"]),
  sourceStatus: z.enum(["connected", "partial"]),
  sourceNote: z.string(),
  summary: z.object({
    totalLanes: z.number(),
    inboxLanes: z.number(),
    doingLanes: z.number(),
    blockedLanes: z.number(),
    reviewLanes: z.number(),
    doneLanes: z.number(),
    reviewBacklogCount: z.number(),
    recentHandoffs: z.number()
  }),
  lanes: z.array(TeamWorkflowLaneSchema),
  reviewBacklog: z.array(TeamWorkflowBacklogItemSchema),
  recentHandoffs: z.array(TeamWorkflowRecentHandoffSchema)
});

const TeamWorkflowLaneDetailSchema = TeamWorkflowLaneSchema.extend({
  reviewBacklog: z.array(TeamWorkflowBacklogItemSchema),
  recentAudits: z.array(
    z.object({
      id: z.string().optional(),
      operationId: z.string().optional(),
      kind: z.string().optional(),
      occurredAt: z.string().optional(),
      time: z.string(),
      title: z.string(),
      actor: z.string(),
      target: z.string(),
      result: z.string(),
      tone: z.enum(["teal", "amber", "rust", "mint", "dark"]),
      detail: z.string(),
      sessionId: z.string().optional(),
      sessionKey: z.string().optional(),
      agentId: z.string().optional(),
      runId: z.string().optional(),
      messagePreview: z.string().optional()
    })
  ),
  recentOperations: z.array(
    z.object({
      operationId: z.string(),
      type: z.string(),
      status: z.string(),
      triggeredBy: z.string(),
      agentId: z.string().nullable(),
      sessionId: z.string().nullable(),
      revisionId: z.string().nullable(),
      startedAt: z.string(),
      finishedAt: z.string().nullable(),
      summary: z.string(),
      nextStep: z.string().optional(),
      error: z.string().optional()
    })
  )
});

const TeamWorkflowResponseSchema = z.object({
  ok: z.literal(true),
  requestId: z.string(),
  data: TeamWorkflowReadModelSchema
});

const TeamWorkflowLaneResponseSchema = z.object({
  ok: z.literal(true),
  requestId: z.string(),
  data: TeamWorkflowLaneDetailSchema
});

export async function getSystemSummary() {
  const payload = await fetchJson("/api/system/summary", SystemSummaryResponseSchema);
  return payload.data;
}

export async function getDailyDigestArchives() {
  const payload = await fetchJson(
    "/api/daily-digests",
    DailyDigestArchiveListResponseSchema
  );
  return payload.data;
}

export async function getDailyDigestArchive(digestId: string) {
  const payload = await fetchJson(
    `/api/daily-digests/${encodeURIComponent(digestId)}`,
    DailyDigestArchiveDetailResponseSchema
  );
  return payload.data;
}

export async function getTeamWorkflow() {
  const payload = await fetchJson("/api/team/workflow", TeamWorkflowResponseSchema);
  return {
    ...payload.data,
    lanes: payload.data.lanes.map((lane) => ({
      ...lane,
      queueTasks: lane.queueTasks ?? []
    }))
  };
}

export async function getTeamWorkflowLane(agentId: string) {
  const payload = await fetchJson(
    `/api/team/workflow/${agentId}`,
    TeamWorkflowLaneResponseSchema
  );
  return {
    ...payload.data,
    queueTasks: payload.data.queueTasks ?? []
  };
}

export async function getLatestTeamSmokeResult() {
  const payload = await fetchJson(
    "/api/team/smoke/latest",
    TeamSmokeLatestReportResponseSchema
  );
  return payload.data;
}

export async function getRecentTeamSmokeReports(limit = 6) {
  const query = buildQueryString({
    limit
  });
  const payload = await fetchJson(
    `/api/team/smoke/recent${query}`,
    TeamSmokeRecentReportsResponseSchema
  );
  return payload.data;
}

export async function getQueueTaskDetail(input: { taskId: string; taskPath?: string | null }) {
  const identifier =
    input.taskId.trim() ||
    input.taskPath?.trim().split("/").pop()?.replace(/\.md$/i, "") ||
    null;

  if (!identifier) {
    throw new Error("读取 queue task 详情失败。");
  }

  const payload = await fetchJson(
    `/api/queue/tasks/${encodeURIComponent(identifier)}`,
    QueueTaskDetailResponseSchema
  );
  return payload.data;
}

export async function updateQueueTaskState(input: {
  taskId: string;
  state: "inbox" | "doing" | "blocked" | "review" | "done";
  note?: string;
  actor?: string;
}) {
  const payload = await fetchJson(
    `/api/queue/tasks/${encodeURIComponent(input.taskId)}/state`,
    QueueTaskDetailResponseSchema,
    {
      method: "PATCH",
      body: {
        state: input.state,
        ...(input.note?.trim() ? { note: input.note.trim() } : {}),
        ...(input.actor?.trim() ? { actor: input.actor.trim() } : {})
      }
    }
  );

  return payload.data;
}

export async function getAgents() {
  const payload = await fetchJson("/api/agents", AgentListResponseSchema);
  return payload.data.items;
}

export async function getSessions() {
  const payload = await fetchJson("/api/sessions", SessionListResponseSchema);
  return payload.data.items;
}

export async function getAuditEvents(input?: {
  page?: number;
  pageSize?: number;
  kind?: "all" | "config" | "session" | "system";
  result?: "all" | "succeeded" | "attention" | "failed";
  query?: string;
  agentId?: string;
}) {
  const parsed = AuditListQuerySchema.parse(input ?? {});
  const payload = await fetchJson(
    `/api/audit${buildQueryString(parsed)}`,
    AuditListResponseSchema
  );
  return payload.data;
}

export async function getOperations(input?: {
  page?: number;
  pageSize?: number;
  type?:
    | "all"
    | "draft.patch"
    | "validate"
    | "apply"
    | "restart"
    | "rollback"
    | "approval.resolve"
    | "chat.send"
    | "chat.abort"
    | "session.new";
  status?: "all" | "queued" | "running" | "succeeded" | "failed" | "cancelled";
  query?: string;
  agentId?: string;
}) {
  const parsed = OperationListQuerySchema.parse(input ?? {});
  const payload = await fetchJson(
    `/api/operations${buildQueryString(parsed)}`,
    OperationListResponseSchema
  );
  return payload.data;
}

export async function getOperationDetail(operationId: string) {
  const payload = await fetchJson(
    `/api/operations/${operationId}`,
    OperationDetailResponseSchema
  );
  return payload.data;
}

export async function getSettingsConnectivity() {
  const payload = await fetchJson(
    "/api/settings/connectivity",
    SettingsConnectivityResponseSchema
  );
  return payload.data.groups;
}

export async function getRestartStrategy() {
  const payload = await fetchJson(
    "/api/settings/restart-strategy",
    RestartStrategyResponseSchema
  );
  return payload.data;
}

export async function getOperatorProfile() {
  const payload = await fetchJson(
    "/api/settings/operator",
    OperatorProfileResponseSchema
  );
  return payload.data;
}

export async function getApprovalSettings() {
  const payload = await fetchJson(
    "/api/settings/approval",
    ApprovalSettingsResponseSchema
  );
  return payload.data;
}

export async function getCliPathSettings() {
  const payload = await fetchJson(
    "/api/settings/cli-path",
    CliPathSettingsResponseSchema
  );
  return payload.data;
}

export async function updateApprovalSettings(input: {
  templates: Array<{
    id?: string;
    label: string;
    scope: string;
    note: string;
  }>;
  rules?: Array<{
    id?: string;
    label: string;
    topic:
      | "export_permission"
      | "restart_verify"
      | "config_release"
      | "approval_policy"
      | "general";
    decision: "approved" | "rejected";
    scope: string;
    note: string;
    usageCount?: number;
    lastMatchedAt?: string | null;
  }>;
  archivedRules?: Array<{
    id?: string;
    label: string;
    topic:
      | "export_permission"
      | "restart_verify"
      | "config_release"
      | "approval_policy"
      | "general";
    decision: "approved" | "rejected";
    scope: string;
    note: string;
    usageCount?: number;
    lastMatchedAt?: string | null;
  }>;
}) {
  const parsed = ApprovalSettingsUpdateRequestSchema.parse(input);
  const payload = await fetchJson(
    "/api/settings/approval",
    ApprovalSettingsResponseSchema,
    {
      method: "PATCH",
      body: parsed
    }
  );
  return payload.data;
}

export async function updateCliPathSettings(input: { cliPath: string | null }) {
  const parsed = CliPathSettingsUpdateRequestSchema.parse(input);
  const payload = await fetchJson(
    "/api/settings/cli-path",
    CliPathSettingsResponseSchema,
    {
      method: "PATCH",
      body: parsed
    }
  );
  return payload.data;
}

export async function updateOperatorProfile(input: { name: string }) {
  const parsed = OperatorProfileUpdateRequestSchema.parse(input);
  const payload = await fetchJson(
    "/api/settings/operator",
    OperatorProfileResponseSchema,
    {
      method: "PATCH",
      body: parsed
    }
  );
  return payload.data;
}

export async function updateRestartStrategy(input: {
  type: "manual" | "systemd" | "custom_command";
  serviceName?: string;
  command?: string;
  healthCheckTimeoutMs?: number;
}) {
  const parsed = RestartStrategyUpdateRequestSchema.parse(input);
  const payload = await fetchJson(
    "/api/settings/restart-strategy",
    RestartStrategyResponseSchema,
    {
      method: "PATCH",
      body: parsed
    }
  );
  return payload.data;
}

export async function sendSessionMessage(
  sessionId: string,
  input: { message: string; thinking?: ThinkingLevel }
) {
  const payload = await fetchJson(
    `/api/sessions/${sessionId}/send`,
    ChatSendResponseSchema,
    {
      method: "POST",
      body: input
    }
  );

  return payload.data;
}

export async function abortSessionRun(sessionId: string, runId?: string) {
  const payload = await fetchJson(
    `/api/sessions/${sessionId}/abort`,
    ChatAbortResponseSchema,
    {
      method: "POST",
      body: runId ? { runId } : {}
    }
  );

  return payload.data;
}

export async function resolveSessionApproval(
  sessionId: string,
  input: {
    decision: "approved" | "rejected";
    scope?: string;
    note?: string;
  }
) {
  const parsed = SessionApprovalRequestSchema.parse(input);
  const payload = await fetchJson(
    `/api/sessions/${sessionId}/approval`,
    SessionApprovalResponseSchema,
    {
      method: "POST",
      body: parsed
    }
  );

  return payload.data;
}

export async function startNewSession(sessionId: string) {
  const payload = await fetchJson(
    `/api/sessions/${sessionId}/new`,
    SessionCreateResponseSchema,
    {
      method: "POST"
    }
  );

  return payload.data;
}

export async function getAgentChangeState(agentId: string) {
  const payload = await fetchJson(
    `/api/agents/${agentId}/change-state`,
    AgentChangeStateResponseSchema
  );
  return payload.data;
}

export async function getAgentRevisionDetail(agentId: string, revisionId: string) {
  const payload = await fetchJson(
    `/api/agents/${agentId}/revisions/${revisionId}`,
    AgentRevisionDetailResponseSchema
  );
  return payload.data;
}

export async function getAgentMemory(agentId: string) {
  const payload = await fetchJson(
    `/api/agents/${agentId}/memory`,
    AgentMemoryResponseSchema
  );
  return payload.data;
}

export async function getMemoryOverview() {
  const payload = await fetchJson("/api/memory/overview", MemoryOverviewResponseSchema);
  return payload.data;
}

export async function getMemoryHealth() {
  const payload = await fetchJson("/api/memory/health", MemoryHealthResponseSchema);
  return payload.data;
}

export async function getPendingMemoryPromotions(input?: {
  limit?: number;
  targetType?: string;
}) {
  const payload = await fetchJson(
    `/api/memory/promotions/pending${buildQueryString({
      limit: input?.limit,
      targetType: input?.targetType
    })}`,
    MemoryPromotionListResponseSchema
  );
  return payload.data;
}

export async function getReviewedMemoryPromotions(input?: {
  limit?: number;
  targetType?: string;
  decision?: "approved" | "rejected";
}) {
  const payload = await fetchJson(
    `/api/memory/promotions/reviewed${buildQueryString({
      limit: input?.limit,
      targetType: input?.targetType,
      decision: input?.decision
    })}`,
    MemoryPromotionListResponseSchema
  );
  return payload.data;
}

export async function getMemoryPromotionDetail(promotionKey: string) {
  const payload = await fetchJson(
    `/api/memory/promotions/${encodeURIComponent(promotionKey)}`,
    MemoryPromotionDetailResponseSchema
  );
  return payload.data;
}

export async function reviewMemoryPromotion(
  promotionKey: string,
  input: {
    decision: "approved" | "rejected";
    comment?: string;
  }
) {
  const parsed = MemoryPromotionDecisionRequestSchema.parse(input);
  const payload = await fetchJson(
    `/api/memory/promotions/${encodeURIComponent(promotionKey)}/review`,
    MemoryPromotionReviewResponseSchema,
    {
      method: "POST",
      body: parsed
    }
  );
  return payload.data;
}

export async function searchMemory(query: string) {
  const payload = await fetchJson(
    `/api/memory/search${buildQueryString({ q: query })}`,
    MemorySearchResponseSchema
  );
  return payload.data;
}

export async function getMemoryRecall(recallId: string) {
  const payload = await fetchJson(
    `/api/memory/recalls/${recallId}`,
    MemoryRecallResponseSchema
  );
  return payload.data;
}

export async function patchAgentDraft(
  agentId: string,
  input: {
    baseRevisionId?: string;
    changes: {
      model?: string;
      workspace?: string;
    };
  }
) {
  const parsed = AgentDraftPatchRequestSchema.parse(input);
  const payload = await fetchJson(
    `/api/agents/${agentId}/draft`,
    AgentChangeStateResponseSchema,
    {
      method: "PATCH",
      body: parsed
    }
  );
  return payload.data;
}

export async function validateAgentDraft(agentId: string) {
  const payload = await fetchJson(
    `/api/agents/${agentId}/validate`,
    AgentValidateResponseSchema,
    { method: "POST" }
  );
  return payload.data;
}

export async function getAgentDraftDiff(agentId: string) {
  const payload = await fetchJson(`/api/agents/${agentId}/diff`, AgentDiffResponseSchema);
  return payload.data;
}

export async function applyAgentDraft(
  agentId: string,
  input?: {
    draftId?: string;
    label?: string;
    restartMode?: "auto" | "manual";
  }
) {
  const parsed = AgentApplyRequestSchema.parse(input ?? {});
  const payload = await fetchJson(
    `/api/agents/${agentId}/apply`,
    AgentApplyResponseSchema,
    {
      method: "POST",
      body: parsed
    }
  );
  return payload.data;
}

export async function rollbackAgentRevision(
  agentId: string,
  input: {
    targetRevisionId: string;
    reason?: string;
  }
) {
  const parsed = AgentRollbackRequestSchema.parse(input);
  const payload = await fetchJson(
    `/api/agents/${agentId}/rollback`,
    AgentRollbackResponseSchema,
    {
      method: "POST",
      body: parsed
    }
  );
  return payload.data;
}

export async function restartAgent(
  agentId: string,
  input?: {
    mode?: "auto" | "manual";
    reason?: string;
  }
) {
  const parsed = AgentRestartRequestSchema.parse(input ?? {});
  const payload = await fetchJson(
    `/api/agents/${agentId}/restart`,
    AgentRestartResponseSchema,
    {
      method: "POST",
      body: parsed
    }
  );
  return payload.data;
}

export async function verifyAgentRestart(
  agentId: string,
  input?: {
    restartOperationId?: string;
  }
) {
  const parsed = AgentRestartVerifyRequestSchema.parse(input ?? {});
  const payload = await fetchJson(
    `/api/agents/${agentId}/restart-verify`,
    AgentRestartVerifyResponseSchema,
    {
      method: "POST",
      body: parsed
    }
  );
  return payload.data;
}
