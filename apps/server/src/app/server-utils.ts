import Fastify from "fastify";
import { pathToFileURL } from "node:url";
import {
  AgentApplyRequestSchema,
  AgentApplyResponseSchema,
  AgentChangeStateResponseSchema,
  AgentDetailResponseSchema,
  AgentDiffResponseSchema,
  AgentMemoryResponseSchema,
  AgentDraftPatchRequestSchema,
  AgentListResponseSchema,
  AgentRevisionDetailResponseSchema,
  AgentRestartRequestSchema,
  AgentRestartResponseSchema,
  AgentRestartVerifyRequestSchema,
  AgentRestartVerifyResponseSchema,
  AgentRollbackRequestSchema,
  AgentRollbackResponseSchema,
  AgentValidateResponseSchema,
  AppHealthSchema,
  ApprovalSettingsResponseSchema,
  ApprovalSettingsUpdateRequestSchema,
  CliPathSettingsResponseSchema,
  CliPathSettingsUpdateRequestSchema,
  AuditListQuerySchema,
  AuditListResponseSchema,
  ChatAbortRequestSchema,
  ChatAbortResponseSchema,
  ChatSendRequestSchema,
  ChatSendResponseSchema,
  ConsoleStreamEventSchema,
  EntityMemoryResponseSchema,
  MemoryHealthResponseSchema,
  MemoryEpisodeListResponseSchema,
  MemoryOverviewResponseSchema,
  MemoryPromotionDetailResponseSchema,
  MemoryPromotionDecisionRequestSchema,
  MemoryPromotionListResponseSchema,
  MemoryPromotionReviewResponseSchema,
  MemoryRecallResponseSchema,
  MemorySearchResponseSchema,
  OperationDetailResponseSchema,
  OperationListQuerySchema,
  OperationListResponseSchema,
  OperationStreamEventSchema,
  OperatorProfileResponseSchema,
  OperatorProfileUpdateRequestSchema,
  QueueTaskDetailResponseSchema,
  QueueTaskStateSchema,
  RestartStrategyResponseSchema,
  RestartStrategyUpdateRequestSchema,
  SessionApprovalRequestSchema,
  SessionApprovalResponseSchema,
  SessionStreamEventSchema,
  SessionCreateResponseSchema,
  SessionDetailResponseSchema,
  SessionListResponseSchema,
  SettingsConnectivityResponseSchema,
  SystemSummaryResponseSchema,
  TeamSmokeLatestReportResponseSchema,
  TeamSmokeRecentReportsResponseSchema,
  type AuditEvent,
  type OperationDetail,
  appVersion,
  defaultEnvironmentId,
  missionControlName
} from "@openclaw-mission-control/shared";
import {
  appendAuditEvent as appendPersistedAuditEvent,
  createOperationId,
  mergeAuditEvents,
  readPersistedAuditEvents
} from "../audit-log.js";
import {
  appendOperationRecord as appendPersistedOperationRecord,
  readOperationById,
  readPersistedOperations
} from "../operation-log.js";
import {
  buildConsoleStreamSnapshot,
  diffConsoleStreamScopes
} from "../console-stream.js";
import { executeRestartByStrategy } from "../restart-engine.js";
import {
  getApprovalSettings,
  getCliPathSettings,
  getOperatorProfile,
  getRestartStrategy,
  recordApprovalResolution,
  updateCliPathSettings,
  updateApprovalSettings,
  updateOperatorProfile,
  updateRestartStrategy
} from "../restart-settings.js";
import { runRestartVerification } from "../restart-verification.js";
import {
  applyAgentDraft,
  diffAgentDraft,
  getAgentChangeState,
  getAgentRevisionDetail,
  patchAgentDraft,
  rollbackAgent,
  validateAgentDraft
} from "../agent-change-control.js";
import { getMemoryClient, parseMemoryScopeType } from "../memory-client.js";
import {
  buildOperatorApplyMemoryEvent,
  buildOperatorApprovalMemoryEvent,
  buildOperatorAnnotationMemoryEvent,
  buildOperatorRestartMemoryEvent,
  buildOperatorRestartVerificationMemoryEvent,
  buildOperatorRollbackMemoryEvent,
  buildOperatorValidationMemoryEvent,
  emitMemoryIngestEvents
} from "../memory-ingest-client.js";
import {
  parseMemoryAnnotationRequest,
  toMemoryReference
} from "../memory-annotation.js";
import {
  loadTeamWorkflowLane,
  loadTeamWorkflowReadModel
} from "../team-workflow-read-model.js";
import {
  loadLatestTeamSmokeReport,
  loadRecentTeamSmokeReports
} from "../team-smoke-report-read-model.js";
import { loadQueueTaskDetail } from "../queue-task-read-model.js";
import { transitionQueueTaskState } from "../queue-task-write-model.js";
import {
  getGatewayChatBridge,
  stopGatewayChatBridge
} from "../openclaw-gateway-stream.js";
import { abortSessionRun, sendSessionMessage, startNewSession } from "../openclaw-chat.js";
import {
  inspectOpenClawBin,
  resetResolvedOpenClawBin,
  type OpenClawBinSource
} from "../openclaw-bin.js";
import { invalidateReadModelCache, loadReadModel } from "../openclaw-read-model.js";

export function createRequestId(prefix: string) {
  return `${prefix}_${Date.now()}`;
}

export const defaultConsoleActor = "值班控制台";

export function getOpenClawBinSourceLabel(source: OpenClawBinSource) {
  switch (source) {
    case "env":
      return "环境变量";
    case "saved_setting":
      return "设置保存";
    case "login_shell":
      return "登录 shell";
    case "nvm_dir":
      return "NVM 目录";
    case "node_bin":
      return "Node 同目录";
    case "path":
      return "当前 PATH";
    case "common_dir":
      return "常见目录";
    default:
      return "自动探测";
  }
}

export async function getCurrentOperatorName() {
  const profile = await getOperatorProfile();
  return profile.name;
}

export async function appendOperationRecord(
  input: Parameters<typeof appendPersistedOperationRecord>[0]
) {
  const triggeredBy =
    !input.triggeredBy || input.triggeredBy === defaultConsoleActor
      ? await getCurrentOperatorName()
      : input.triggeredBy;

  return appendPersistedOperationRecord({
    ...input,
    triggeredBy
  });
}

export async function appendAuditEvent(input: Parameters<typeof appendPersistedAuditEvent>[0]) {
  const actor =
    !input.actor || input.actor === defaultConsoleActor
      ? await getCurrentOperatorName()
      : input.actor;

  return appendPersistedAuditEvent({
    ...input,
    actor
  });
}

export function normalizeMultiValue(input?: string | string[]) {
  if (!input) {
    return [];
  }

  return Array.isArray(input) ? input : input.split(",").map((value) => value.trim());
}

export function classifyAuditKind(kind?: string) {
  if (!kind) {
    return "system" as const;
  }

  if (kind.startsWith("agent.")) {
    return "config" as const;
  }

  if (kind.startsWith("chat.") || kind.startsWith("session.")) {
    return "session" as const;
  }

  return "system" as const;
}

export function classifyAuditResult(event: AuditEvent) {
  const normalizedResult = event.result.toLowerCase();

  if (event.tone === "rust" || normalizedResult.includes("失败")) {
    return "failed" as const;
  }

  if (
    event.tone === "amber" ||
    normalizedResult.includes("未通过") ||
    normalizedResult.includes("待")
  ) {
    return "attention" as const;
  }

  return "succeeded" as const;
}

export function getQueueStateTone(state: ReturnType<typeof QueueTaskStateSchema.parse>) {
  if (state === "blocked") {
    return "amber" as const;
  }

  if (state === "done") {
    return "mint" as const;
  }

  return "teal" as const;
}

export function paginateItems<T>(items: T[], page: number, pageSize: number) {
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * pageSize;

  return {
    items: items.slice(startIndex, startIndex + pageSize),
    pagination: {
      page: currentPage,
      pageSize,
      totalItems,
      totalPages
    }
  };
}

export function filterAuditEvents(
  events: AuditEvent[],
  filters: {
    kind?: "all" | "config" | "session" | "system";
    result?: "all" | "succeeded" | "attention" | "failed";
    query?: string;
    agentId?: string;
  }
) {
  const normalizedQuery = filters.query?.trim().toLowerCase() ?? "";

  return events.filter((event) => {
    const kindMatch =
      !filters.kind || filters.kind === "all" || classifyAuditKind(event.kind) === filters.kind;

    if (!kindMatch) {
      return false;
    }

    const resultMatch =
      !filters.result ||
      filters.result === "all" ||
      classifyAuditResult(event) === filters.result;

    if (!resultMatch) {
      return false;
    }

    if (filters.agentId) {
      const eventAgentId = event.agentId ?? event.target;

      if (eventAgentId !== filters.agentId) {
        return false;
      }
    }

    if (!normalizedQuery) {
      return true;
    }

    const haystack = [
      event.title,
      event.target,
      event.actor,
      event.detail,
      event.operationId ?? "",
      event.kind ?? "",
      event.result
    ]
      .join(" ")
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });
}

export function filterOperations(
  operations: OperationDetail[],
  filters: {
    type?: "all" | OperationDetail["type"];
    status?: "all" | OperationDetail["status"];
    query?: string;
    agentId?: string;
  }
) {
  const normalizedQuery = filters.query?.trim().toLowerCase() ?? "";

  return operations.filter((operation) => {
    const typeMatch =
      !filters.type || filters.type === "all" || operation.type === filters.type;

    if (!typeMatch) {
      return false;
    }

    const statusMatch =
      !filters.status ||
      filters.status === "all" ||
      operation.status === filters.status;

    if (!statusMatch) {
      return false;
    }

    if (filters.agentId && operation.agentId !== filters.agentId) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const haystack = [
      operation.operationId,
      operation.type,
      operation.summary,
      operation.nextStep ?? "",
      operation.error ?? "",
      operation.agentId ?? "",
      operation.sessionId ?? "",
      operation.revisionId ?? "",
      ...operation.steps.flatMap((step) => [step.label, step.detail ?? ""])
    ]
      .join(" ")
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });
}

export function mapSendStatusResult(status: "started" | "in_flight" | "ok" | "error") {
  switch (status) {
    case "ok":
      return {
        result: "已完成",
        tone: "mint" as const
      };
    case "error":
      return {
        result: "失败",
        tone: "rust" as const
      };
    case "in_flight":
      return {
        result: "运行中",
        tone: "teal" as const
      };
    default:
      return {
        result: "已启动",
        tone: "teal" as const
      };
  }
}

export function buildApprovalReasonText(input: {
  statusLabel: string;
  summary: string;
  guidance: string[];
  toolEvents: Array<{ result: string; detail: string }>;
  messages: Array<{ body: string }>;
  scope?: string;
  note?: string;
}) {
  return [
    input.statusLabel,
    input.summary,
    ...input.guidance,
    ...input.toolEvents.flatMap((event) => [event.result, event.detail]),
    ...input.messages.slice(-6).map((message) => message.body),
    input.scope ?? "",
    input.note ?? ""
  ]
    .filter(Boolean)
    .join(" ");
}

export function buildApprovalDecisionMessage(input: {
  decision: "approved" | "rejected";
  scope?: string | undefined;
  note?: string | undefined;
}) {
  if (input.decision === "approved") {
    return [
      "【值班审批】本次受阻动作已批准继续执行。",
      input.scope ? `批准范围：${input.scope}。` : "批准范围：沿用当前会话中的受阻动作。",
      input.note ? `补充说明：${input.note}。` : null,
      "请继续当前任务，并在完成后明确回写执行结果、产物位置和剩余风险。"
    ]
      .filter(Boolean)
      .join("\n");
  }

  return [
    "【值班审批】本次受阻动作未获批准，请不要继续执行被阻止的动作。",
    input.scope ? `驳回范围：${input.scope}。` : null,
    input.note ? `驳回原因：${input.note}。` : "驳回原因：当前值班未批准本次动作。",
    "请向请求方说明阻塞原因，并给出替代方案或继续推进前需要补齐的条件。"
  ]
    .filter(Boolean)
    .join("\n");
}

export function getApprovalDecisionMeta(decision: "approved" | "rejected") {
  if (decision === "approved") {
    return {
      title: "批准阻塞动作",
      result: "已批准",
      tone: "mint" as const,
      summary: "审批已通过，已回写会话继续执行。",
      stepLabel: "记录批准决定"
    };
  }

  return {
    title: "驳回阻塞动作",
    result: "已驳回",
    tone: "amber" as const,
    summary: "审批已驳回，已要求会话改走替代方案。",
    stepLabel: "记录驳回决定"
  };
}

export function mapRestartResultMeta(status: "running" | "succeeded" | "failed") {
  switch (status) {
    case "succeeded":
      return {
        result: "已重启",
        tone: "mint" as const
      };
    case "running":
      return {
        result: "待人工执行",
        tone: "amber" as const
      };
    default:
      return {
        result: "失败",
        tone: "rust" as const
      };
  }
}

export function mapStrategyTone(type: "manual" | "systemd" | "custom_command") {
  if (type === "systemd") {
    return "mint" as const;
  }

  if (type === "manual") {
    return "amber" as const;
  }

  return "teal" as const;
}

export function reuseOperationSteps(
  operation:
    | {
        steps: Array<{
          key: string;
          label: string;
        status: "queued" | "running" | "succeeded" | "failed" | "cancelled";
        startedAt: string;
        finishedAt: string | null;
        detail?: string | undefined;
      }>;
    }
    | null
) {
  if (!operation) {
    return [];
  }

  return operation.steps.map((step) => ({
    key: step.key,
    label: step.label,
    status: step.status === "running" ? "succeeded" : step.status,
    startedAt: step.startedAt,
    ...(step.finishedAt ? { finishedAt: step.finishedAt } : {}),
    ...(step.detail ? { detail: step.detail } : {})
  }));
}
