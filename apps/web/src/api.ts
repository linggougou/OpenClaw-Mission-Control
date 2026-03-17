import {
  AgentApplyRequestSchema,
  AgentApplyResponseSchema,
  AgentChangeStateResponseSchema,
  AgentDiffResponseSchema,
  AgentDraftPatchRequestSchema,
  AgentListResponseSchema,
  AgentRestartRequestSchema,
  AgentRestartResponseSchema,
  AgentRollbackRequestSchema,
  AgentRollbackResponseSchema,
  AgentValidateResponseSchema,
  AuditListResponseSchema,
  ChatAbortResponseSchema,
  ChatSendResponseSchema,
  OperationDetailResponseSchema,
  RestartStrategyResponseSchema,
  RestartStrategyUpdateRequestSchema,
  SessionCreateResponseSchema,
  type ThinkingLevel,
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

export async function getAuditEvents() {
  const payload = await fetchJson("/api/audit", AuditListResponseSchema);
  return payload.data.items;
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
