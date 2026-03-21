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
  RestartStrategyResponseSchema,
  RestartStrategyUpdateRequestSchema,
  SessionApprovalRequestSchema,
  SessionApprovalResponseSchema,
  SessionCreateResponseSchema,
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

export async function getSystemSummary() {
  const payload = await fetchJson("/api/system/summary", SystemSummaryResponseSchema);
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
