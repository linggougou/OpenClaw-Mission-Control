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
} from "./audit-log.js";
import {
  appendOperationRecord as appendPersistedOperationRecord,
  readOperationById,
  readPersistedOperations
} from "./operation-log.js";
import {
  buildConsoleStreamSnapshot,
  diffConsoleStreamScopes
} from "./console-stream.js";
import { executeRestartByStrategy } from "./restart-engine.js";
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
} from "./restart-settings.js";
import { runRestartVerification } from "./restart-verification.js";
import {
  applyAgentDraft,
  diffAgentDraft,
  getAgentChangeState,
  getAgentRevisionDetail,
  patchAgentDraft,
  rollbackAgent,
  validateAgentDraft
} from "./agent-change-control.js";
import { getMemoryClient, parseMemoryScopeType } from "./memory-client.js";
import {
  buildOperatorApplyMemoryEvent,
  buildOperatorApprovalMemoryEvent,
  buildOperatorAnnotationMemoryEvent,
  buildOperatorRestartMemoryEvent,
  buildOperatorRestartVerificationMemoryEvent,
  buildOperatorRollbackMemoryEvent,
  buildOperatorValidationMemoryEvent,
  emitMemoryIngestEvents
} from "./memory-ingest-client.js";
import {
  parseMemoryAnnotationRequest,
  toMemoryReference
} from "./memory-annotation.js";
import {
  loadTeamWorkflowLane,
  loadTeamWorkflowReadModel
} from "./team-workflow-read-model.js";
import {
  loadLatestTeamSmokeReport,
  loadRecentTeamSmokeReports
} from "./team-smoke-report-read-model.js";
import { loadQueueTaskDetail } from "./queue-task-read-model.js";
import { transitionQueueTaskState } from "./queue-task-write-model.js";
import {
  getGatewayChatBridge,
  stopGatewayChatBridge
} from "./openclaw-gateway-stream.js";
import { abortSessionRun, sendSessionMessage, startNewSession } from "./openclaw-chat.js";
import {
  inspectOpenClawBin,
  resetResolvedOpenClawBin,
  type OpenClawBinSource
} from "./openclaw-bin.js";
import { invalidateReadModelCache, loadReadModel } from "./openclaw-read-model.js";

function createRequestId(prefix: string) {
  return `${prefix}_${Date.now()}`;
}

const defaultConsoleActor = "值班控制台";

function getOpenClawBinSourceLabel(source: OpenClawBinSource) {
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

async function getCurrentOperatorName() {
  const profile = await getOperatorProfile();
  return profile.name;
}

async function appendOperationRecord(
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

async function appendAuditEvent(input: Parameters<typeof appendPersistedAuditEvent>[0]) {
  const actor =
    !input.actor || input.actor === defaultConsoleActor
      ? await getCurrentOperatorName()
      : input.actor;

  return appendPersistedAuditEvent({
    ...input,
    actor
  });
}

function normalizeMultiValue(input?: string | string[]) {
  if (!input) {
    return [];
  }

  return Array.isArray(input) ? input : input.split(",").map((value) => value.trim());
}

function classifyAuditKind(kind?: string) {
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

function classifyAuditResult(event: AuditEvent) {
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

function getQueueStateTone(state: ReturnType<typeof QueueTaskStateSchema.parse>) {
  if (state === "blocked") {
    return "amber" as const;
  }

  if (state === "done") {
    return "mint" as const;
  }

  return "teal" as const;
}

function paginateItems<T>(items: T[], page: number, pageSize: number) {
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

function filterAuditEvents(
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

function filterOperations(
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

function mapSendStatusResult(status: "started" | "in_flight" | "ok" | "error") {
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

function buildApprovalReasonText(input: {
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

function buildApprovalDecisionMessage(input: {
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

function getApprovalDecisionMeta(decision: "approved" | "rejected") {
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

function mapRestartResultMeta(status: "running" | "succeeded" | "failed") {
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

function mapStrategyTone(type: "manual" | "systemd" | "custom_command") {
  if (type === "systemd") {
    return "mint" as const;
  }

  if (type === "manual") {
    return "amber" as const;
  }

  return "teal" as const;
}

function reuseOperationSteps(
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

export function buildServer() {
  const app = Fastify({
    logger: true
  });
  const memoryClient = getMemoryClient();

  const loadAgentById = async (agentId: string) => {
    const readModel = await loadReadModel();
    return readModel.agents.find((agent) => agent.id === agentId) ?? null;
  };

  const sendMemoryError = (
    reply: {
      code(statusCode: number): {
        send(payload: { ok: false; message: string }): unknown;
      };
    },
    error: unknown,
    fallbackMessage: string
  ) =>
    reply.code(502).send({
      ok: false,
      message: error instanceof Error ? error.message : fallbackMessage
    });

  app.get("/", async () => {
    return {
      ok: true,
      service: missionControlName,
      version: appVersion,
      message: "Mission Control read-side API is running."
    };
  });

  app.get("/healthz", async () => {
    const readModel = await loadReadModel();

    return AppHealthSchema.parse({
      service: missionControlName,
      version: appVersion,
      status: readModel.summary.gateway.status === "connected" ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      environmentId: defaultEnvironmentId,
      gateway: {
        status: readModel.summary.gateway.status,
        url: readModel.summary.gateway.url
      }
    });
  });

  app.get("/api/system/summary", async () => {
    const readModel = await loadReadModel();
    const restartStrategy = await getRestartStrategy();

    return SystemSummaryResponseSchema.parse({
      ok: true,
      requestId: createRequestId("summary"),
      data: {
        ...readModel.summary,
        openclawService: {
          ...readModel.summary.openclawService,
          restartStrategy: restartStrategy.type
        }
      }
    });
  });

  app.get("/api/console/stream", async (request, reply) => {
    const loadFreshSnapshot = async () => {
      invalidateReadModelCache();
      const [readModel, restartStrategy, auditEvents, operations] = await Promise.all([
        loadReadModel(),
        getRestartStrategy(),
        readPersistedAuditEvents(8),
        readPersistedOperations(8)
      ]);

      return buildConsoleStreamSnapshot({
        summary: {
          ...readModel.summary,
          openclawService: {
            ...readModel.summary.openclawService,
            restartStrategy: restartStrategy.type
          }
        },
        agents: readModel.agents,
        sessions: readModel.sessions,
        auditEvents,
        operations
      });
    };

    const initialSnapshot = await loadFreshSnapshot();

    reply.hijack();
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    });

    let isClosed = false;
    let lastSnapshot = initialSnapshot;
    let lastHeartbeatAt = Date.now();

    const writeEvent = (payload: Record<string, unknown>) => {
      if (isClosed) {
        return;
      }

      const safePayload = ConsoleStreamEventSchema.parse(payload);
      reply.raw.write(`data: ${JSON.stringify(safePayload)}\n\n`);
    };

    const cleanup = () => {
      if (isClosed) {
        return;
      }

      isClosed = true;
      clearInterval(pollTimer);
      request.raw.off("close", cleanup);
    };

    writeEvent({
      type: "stream-status",
      state: "live"
    });

    const pollTimer = setInterval(async () => {
      if (isClosed) {
        return;
      }

      try {
        const nextSnapshot = await loadFreshSnapshot();
        const changedScopes = diffConsoleStreamScopes(lastSnapshot, nextSnapshot);

        if (changedScopes.length > 0) {
          lastSnapshot = nextSnapshot;
          writeEvent({
            type: "refresh",
            scopes: changedScopes,
            happenedAt: new Date().toISOString()
          });
        }

        if (Date.now() - lastHeartbeatAt >= 15_000) {
          lastHeartbeatAt = Date.now();
          reply.raw.write(": keepalive\n\n");
        }
      } catch (error) {
        request.log.error(error);
        writeEvent({
          type: "error",
          message: "控制台总线同步失败。"
        });
      }
    }, 1_500);

    request.raw.on("close", cleanup);
  });

  app.get("/api/memory/overview", async (_request, reply) => {
    try {
      const overview = await memoryClient.getOverview();

      return MemoryOverviewResponseSchema.parse({
        ok: true,
        requestId: createRequestId("memory_overview"),
        data: overview
      });
    } catch (error) {
      return sendMemoryError(reply, error, "读取记忆总览失败。");
    }
  });

  app.get("/api/memory/health", async (_request, reply) => {
    try {
      const health = await memoryClient.getHealth();

      return MemoryHealthResponseSchema.parse({
        ok: true,
        requestId: createRequestId("memory_health"),
        data: health
      });
    } catch (error) {
      return sendMemoryError(reply, error, "读取记忆健康探针失败。");
    }
  });

  app.get("/api/team/workflow", async (request, reply) => {
    try {
      const data = await loadTeamWorkflowReadModel();

      return {
        ok: true,
        requestId: createRequestId("team_workflow"),
        data
      };
    } catch (error) {
      request.log.error(error);
      return reply.code(500).send({
        ok: false,
        message: "读取团队工作流视图失败。"
      });
    }
  });

  app.get("/api/team/workflow/:agentId", async (request, reply) => {
    const params = request.params as { agentId: string };

    try {
      const data = await loadTeamWorkflowLane(params.agentId);

      if (!data) {
        return reply.code(404).send({
          ok: false,
          message: `Agent ${params.agentId} was not found.`
        });
      }

      return {
        ok: true,
        requestId: createRequestId("team_workflow_lane"),
        data
      };
    } catch (error) {
      request.log.error(error);
      return reply.code(500).send({
        ok: false,
        message: "读取团队工作流详情失败。"
      });
    }
  });

  app.get("/api/team/smoke/latest", async (request, reply) => {
    try {
      const data = await loadLatestTeamSmokeReport();

      return TeamSmokeLatestReportResponseSchema.parse({
        ok: true,
        requestId: createRequestId("team_smoke_latest"),
        data
      });
    } catch (error) {
      request.log.error(error);
      return reply.code(500).send({
        ok: false,
        message: "读取最新 smoke 报告失败。"
      });
    }
  });

  app.get("/api/team/smoke/recent", async (request, reply) => {
    const query = (request.query ?? {}) as { limit?: string | number };
    const parsedLimit = Number(query.limit ?? 6);
    const limit = Number.isFinite(parsedLimit) ? parsedLimit : 6;

    try {
      const data = await loadRecentTeamSmokeReports({ limit });

      return TeamSmokeRecentReportsResponseSchema.parse({
        ok: true,
        requestId: createRequestId("team_smoke_recent"),
        data
      });
    } catch (error) {
      request.log.error(error);
      return reply.code(500).send({
        ok: false,
        message: "读取近期 smoke 报告失败。"
      });
    }
  });

  app.get("/api/queue/tasks/:taskId", async (request, reply) => {
    const params = request.params as { taskId: string };

    try {
      const data = await loadQueueTaskDetail(params.taskId);

      if (!data) {
        return reply.code(404).send({
          ok: false,
          message: `Task ${params.taskId} was not found.`
        });
      }

      return QueueTaskDetailResponseSchema.parse({
        ok: true,
        requestId: createRequestId("queue_task_detail"),
        data
      });
    } catch (error) {
      request.log.error(error);
      return reply.code(500).send({
        ok: false,
        message: "读取队列任务详情失败。"
      });
    }
  });

  app.patch("/api/queue/tasks/:taskId/state", async (request, reply) => {
    const params = request.params as { taskId: string };
    const body = (request.body ?? {}) as {
      state?: unknown;
      note?: unknown;
      actor?: unknown;
    };

    let nextState: ReturnType<typeof QueueTaskStateSchema.parse>;

    try {
      nextState = QueueTaskStateSchema.parse(body.state);
    } catch {
      return reply.code(400).send({
        ok: false,
        message: "队列任务状态参数不合法。"
      });
    }

    const note = typeof body.note === "string" ? body.note.trim() : "";
    const actor =
      typeof body.actor === "string" && body.actor.trim()
        ? body.actor.trim()
        : defaultConsoleActor;

    if (nextState === "blocked" && !note) {
      return reply.code(400).send({
        ok: false,
        message: "state=blocked 时阻塞备注必填。"
      });
    }

    try {
      const before = await loadQueueTaskDetail(params.taskId);

      if (!before) {
        return reply.code(404).send({
          ok: false,
          message: `Task ${params.taskId} was not found.`
        });
      }

      const data = await transitionQueueTaskState({
        taskId: params.taskId,
        nextState,
        actor,
        ...(note ? { note } : {})
      });

      if (!data) {
        return reply.code(404).send({
          ok: false,
          message: `Task ${params.taskId} was not found.`
        });
      }

      await appendAuditEvent({
        kind: "task.state",
        title: "队列任务状态更新",
        actor,
        target: data.id,
        result: `${before.state} -> ${data.state}`,
        tone: getQueueStateTone(data.state),
        detail: `已将任务「${data.title}」从 ${before.state} 更新到 ${data.state}。${
          note ? `备注：${note}` : ""
        }`
      });

      invalidateReadModelCache();

      return QueueTaskDetailResponseSchema.parse({
        ok: true,
        requestId: createRequestId("queue_task_state"),
        data
      });
    } catch (error) {
      request.log.error(error);
      return reply.code(500).send({
        ok: false,
        message: "更新队列任务状态失败。"
      });
    }
  });

  app.get("/api/memory/promotions/pending", async (request, reply) => {
    const query = request.query as { limit?: string; targetType?: string };
    const limit = query.limit ? Number.parseInt(query.limit, 10) : undefined;

    if (query.limit && (!Number.isFinite(limit) || (limit ?? 0) <= 0)) {
      return reply.code(400).send({
        ok: false,
        message: "待审核 promotion 查询参数不合法。"
      });
    }

    try {
      const data = await memoryClient.listPendingPromotions({
        ...(limit ? { limit } : {}),
        ...(query.targetType?.trim() ? { targetType: query.targetType.trim() } : {})
      });

      return MemoryPromotionListResponseSchema.parse({
        ok: true,
        requestId: createRequestId("memory_promotions_pending"),
        data
      });
    } catch (error) {
      return sendMemoryError(reply, error, "读取待审核 promotion 列表失败。");
    }
  });

  app.get("/api/memory/promotions/reviewed", async (request, reply) => {
    const query = request.query as {
      limit?: string;
      targetType?: string;
      decision?: string;
    };
    const limit = query.limit ? Number.parseInt(query.limit, 10) : undefined;

    if (query.limit && (!Number.isFinite(limit) || (limit ?? 0) <= 0)) {
      return reply.code(400).send({
        ok: false,
        message: "已审核 promotion 查询参数不合法。"
      });
    }

    if (
      query.decision &&
      query.decision !== "approved" &&
      query.decision !== "rejected"
    ) {
      return reply.code(400).send({
        ok: false,
        message: "已审核 promotion 的 decision 参数不合法。"
      });
    }

    const decision =
      query.decision === "approved" || query.decision === "rejected"
        ? query.decision
        : undefined;

    try {
      const data = await memoryClient.listReviewedPromotions({
        ...(limit ? { limit } : {}),
        ...(query.targetType?.trim() ? { targetType: query.targetType.trim() } : {}),
        ...(decision ? { decision } : {})
      });

      return MemoryPromotionListResponseSchema.parse({
        ok: true,
        requestId: createRequestId("memory_promotions_reviewed"),
        data
      });
    } catch (error) {
      return sendMemoryError(reply, error, "读取已审核 promotion 列表失败。");
    }
  });

  app.get("/api/memory/promotions/:promotionKey", async (request, reply) => {
    const params = request.params as { promotionKey: string };

    try {
      const data = await memoryClient.getPromotionDetail(params.promotionKey);

      if (!data) {
        return reply.code(404).send({
          ok: false,
          message: `Promotion ${params.promotionKey} was not found.`
        });
      }

      return MemoryPromotionDetailResponseSchema.parse({
        ok: true,
        requestId: createRequestId("memory_promotion_detail"),
        data
      });
    } catch (error) {
      return sendMemoryError(reply, error, "读取 promotion 详情失败。");
    }
  });

  app.post("/api/memory/promotions/:promotionKey/review", async (request, reply) => {
    const params = request.params as { promotionKey: string };
    const bodyResult = MemoryPromotionDecisionRequestSchema.safeParse(request.body ?? {});

    if (!bodyResult.success) {
      return reply.code(400).send({
        ok: false,
        message: bodyResult.error.issues[0]?.message ?? "promotion review 参数不合法。"
      });
    }

    try {
      const actor = await getCurrentOperatorName();
      const data = await memoryClient.reviewPromotion({
        promotionKey: params.promotionKey,
        decision: bodyResult.data.decision,
        actor,
        ...(bodyResult.data.comment ? { comment: bodyResult.data.comment } : {}),
        reviewSource: "mission-control-ui"
      });

      return MemoryPromotionReviewResponseSchema.parse({
        ok: true,
        requestId: createRequestId("memory_promotion_review"),
        data
      });
    } catch (error) {
      return sendMemoryError(reply, error, "写入 promotion 审核结果失败。");
    }
  });

  app.get("/api/agents", async (request) => {
    const query = request.query as {
      q?: string;
      status?: string | string[];
      model?: string;
      workspace?: string;
      withPendingDrafts?: string;
    };

    const search = query.q?.trim().toLowerCase();
    const statuses = new Set(normalizeMultiValue(query.status));

    const readModel = await loadReadModel();
    const filtered = readModel.agents.filter((agent) => {
      if (statuses.size > 0 && !statuses.has(agent.status)) {
        return false;
      }

      if (query.model && agent.model !== query.model) {
        return false;
      }

      if (query.workspace && agent.workspace !== query.workspace) {
        return false;
      }

      if (query.withPendingDrafts === "true" && agent.draftState === "无草稿") {
        return false;
      }

      if (!search) {
        return true;
      }

      const haystack = [agent.id, agent.name, agent.role, agent.owner, agent.summary].join(" ");
      return haystack.toLowerCase().includes(search);
    });

    return AgentListResponseSchema.parse({
      ok: true,
      requestId: createRequestId("agents"),
      data: {
        items: filtered
      }
    });
  });

  app.get("/api/agents/:agentId", async (request, reply) => {
    const params = request.params as { agentId: string };
    const agent = await loadAgentById(params.agentId);

    if (!agent) {
      return reply.code(404).send({
        ok: false,
        message: `Agent ${params.agentId} was not found.`
      });
    }

    return AgentDetailResponseSchema.parse({
      ok: true,
      requestId: createRequestId("agent"),
      data: agent
    });
  });

  app.get("/api/agents/:agentId/memory", async (request, reply) => {
    const params = request.params as { agentId: string };

    try {
      const memoryView = await memoryClient.getAgentMemory(params.agentId);

      if (!memoryView) {
        return reply.code(404).send({
          ok: false,
          message: `Agent ${params.agentId} was not found.`
        });
      }

      return AgentMemoryResponseSchema.parse({
        ok: true,
        requestId: createRequestId("agent_memory"),
        data: memoryView
      });
    } catch (error) {
      return sendMemoryError(reply, error, "读取智能体记忆视图失败。");
    }
  });

  app.get("/api/agents/:agentId/memory/episodes", async (request, reply) => {
    const params = request.params as { agentId: string };

    try {
      const episodes = await memoryClient.getAgentEpisodes(params.agentId);

      if (!episodes) {
        return reply.code(404).send({
          ok: false,
          message: `Agent ${params.agentId} was not found.`
        });
      }

      return MemoryEpisodeListResponseSchema.parse({
        ok: true,
        requestId: createRequestId("agent_memory_episodes"),
        data: episodes
      });
    } catch (error) {
      return sendMemoryError(reply, error, "读取智能体 episodic memory 失败。");
    }
  });

  app.get("/api/entities/:entityType/:entityId/memory", async (request, reply) => {
    const params = request.params as { entityType: string; entityId: string };
    const entityType = parseMemoryScopeType(params.entityType);

    if (!entityType.success) {
      return reply.code(400).send({
        ok: false,
        message: "Unsupported memory entity type."
      });
    }

    try {
      const entityMemory = await memoryClient.getEntityMemory(
        entityType.data,
        params.entityId
      );

      if (!entityMemory) {
        return reply.code(404).send({
          ok: false,
          message: `${params.entityType}:${params.entityId} was not found.`
        });
      }

      return EntityMemoryResponseSchema.parse({
        ok: true,
        requestId: createRequestId("entity_memory"),
        data: entityMemory
      });
    } catch (error) {
      return sendMemoryError(reply, error, "读取实体记忆视图失败。");
    }
  });

  app.get("/api/memory/search", async (request, reply) => {
    const query = request.query as {
      q?: string;
    };

    try {
      const result = await memoryClient.search(query.q?.trim() ?? "");

      return MemorySearchResponseSchema.parse({
        ok: true,
        requestId: createRequestId("memory_search"),
        data: result
      });
    } catch (error) {
      return sendMemoryError(reply, error, "执行记忆搜索失败。");
    }
  });

  app.get("/api/memory/recalls/:recallId", async (request, reply) => {
    const params = request.params as { recallId: string };

    try {
      const recall = await memoryClient.getRecall(params.recallId);

      if (!recall) {
        return reply.code(404).send({
          ok: false,
          message: `Recall ${params.recallId} was not found.`
        });
      }

      return MemoryRecallResponseSchema.parse({
        ok: true,
        requestId: createRequestId("memory_recall"),
        data: recall
      });
    } catch (error) {
      return sendMemoryError(reply, error, "读取召回解释失败。");
    }
  });

  app.post("/api/memory/annotations", async (request, reply) => {
    const bodyResult = parseMemoryAnnotationRequest(request.body);

    if (!bodyResult.ok) {
      return reply.code(400).send({
        ok: false,
        message: bodyResult.message
      });
    }

    const resolvedAgent = await loadAgentById(bodyResult.data.agentId);

    if (!resolvedAgent) {
      return reply.code(404).send({
        ok: false,
        message: `Agent ${bodyResult.data.agentId} was not found.`
      });
    }

    const operationId = createOperationId();
    const target = toMemoryReference(bodyResult.data);
    const agent = {
      id: resolvedAgent.id,
      name: resolvedAgent.name
    };

    try {
      void appendAuditEvent({
        operationId,
        kind: "memory.annotation",
        title: "记录记忆标注",
        actor: "值班控制台",
        target: `${target.entityType}:${target.entityId}`,
        result: "已记录",
        tone: "teal",
        detail: `已为 ${target.label} 记录 ${bodyResult.data.annotationType} 标注。`,
        agentId: agent.id
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      void emitMemoryIngestEvents({
        logger: request.log,
        events: [
          buildOperatorAnnotationMemoryEvent({
            operationId,
            agent: {
              id: agent.id,
              name: agent.name
            },
            target,
            annotationType: bodyResult.data.annotationType,
            ...(bodyResult.data.body ? { body: bodyResult.data.body } : {})
          })
        ]
      });

      return {
        ok: true,
        requestId: createRequestId("memory_annotation"),
        data: {
          operationId,
          status: "accepted",
          agentId: agent.id,
          targetType: bodyResult.data.targetType,
          targetId: bodyResult.data.targetId,
          annotationType: bodyResult.data.annotationType
        }
      };
    } catch (error) {
      request.log.error(error);

      void appendAuditEvent({
        operationId,
        kind: "memory.annotation",
        title: "记录记忆标注失败",
        actor: "值班控制台",
        target: `${target.entityType}:${target.entityId}`,
        result: "失败",
        tone: "rust",
        detail: error instanceof Error ? error.message : "记忆标注发生未知错误。",
        agentId: agent.id
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      void emitMemoryIngestEvents({
        logger: request.log,
        events: [
          buildOperatorAnnotationMemoryEvent({
            operationId,
            agent: {
              id: agent.id,
              name: agent.name
            },
            target,
            annotationType: bodyResult.data.annotationType,
            ...(bodyResult.data.body ? { body: bodyResult.data.body } : {})
          })
        ]
      });

      return reply.code(500).send({
        ok: false,
        message: "记录记忆标注失败。"
      });
    }
  });

  app.get("/api/agents/:agentId/change-state", async (request, reply) => {
    const params = request.params as { agentId: string };
    const agent = await loadAgentById(params.agentId);

    if (!agent) {
      return reply.code(404).send({
        ok: false,
        message: `Agent ${params.agentId} was not found.`
      });
    }

    try {
      const state = await getAgentChangeState(agent);
      return AgentChangeStateResponseSchema.parse({
        ok: true,
        requestId: createRequestId("agent_change_state"),
        data: state
      });
    } catch (error) {
      request.log.error(error);
      return reply.code(500).send({
        ok: false,
        message: "读取智能体草稿状态失败。"
      });
    }
  });

  app.get("/api/agents/:agentId/revisions/:revisionId", async (request, reply) => {
    const params = request.params as { agentId: string; revisionId: string };
    const agent = await loadAgentById(params.agentId);

    if (!agent) {
      return reply.code(404).send({
        ok: false,
        message: `Agent ${params.agentId} was not found.`
      });
    }

    try {
      const detail = await getAgentRevisionDetail(agent, params.revisionId);
      return AgentRevisionDetailResponseSchema.parse({
        ok: true,
        requestId: createRequestId("agent_revision_detail"),
        data: detail
      });
    } catch (error) {
      request.log.error(error);

      if (error instanceof Error && error.message === "目标修订不存在。") {
        return reply.code(404).send({
          ok: false,
          message: error.message
        });
      }

      return reply.code(500).send({
        ok: false,
        message: "读取修订详情失败。"
      });
    }
  });

  app.patch("/api/agents/:agentId/draft", async (request, reply) => {
    const params = request.params as { agentId: string };
    const bodyResult = AgentDraftPatchRequestSchema.safeParse(request.body ?? {});

    if (!bodyResult.success) {
      return reply.code(400).send({
        ok: false,
        message: bodyResult.error.issues[0]?.message ?? "请求参数不合法。"
      });
    }

    const agent = await loadAgentById(params.agentId);

    if (!agent) {
      return reply.code(404).send({
        ok: false,
        message: `Agent ${params.agentId} was not found.`
      });
    }

    const operationId = createOperationId();

    try {
      const result = await patchAgentDraft({
        agent,
        ...(bodyResult.data.baseRevisionId
          ? { baseRevisionId: bodyResult.data.baseRevisionId }
          : {}),
        changes: {
          ...(bodyResult.data.changes.model
            ? { model: bodyResult.data.changes.model }
            : {}),
          ...(bodyResult.data.changes.workspace
            ? { workspace: bodyResult.data.changes.workspace }
            : {})
        }
      });

      const latestState = await getAgentChangeState(agent);

      await appendOperationRecord({
        operationId,
        type: "draft.patch",
        status: "succeeded",
        summary: result.draft ? "草稿已保存并等待校验。" : "草稿与基线一致，已清空。",
        agentId: agent.id,
        nextStep: result.draft ? "validate" : "observe",
        steps: [
          {
            key: "load_base",
            label: "读取基线修订",
            status: "succeeded"
          },
          {
            key: "merge_changes",
            label: "合并草稿变更",
            status: "succeeded"
          },
          {
            key: "persist_draft",
            label: "持久化草稿",
            status: "succeeded"
          }
        ]
      }).catch((operationError) => {
        request.log.error(operationError);
      });

      await appendAuditEvent({
        operationId,
        kind: "agent.draft.patch",
        title: "更新智能体草稿",
        actor: "值班控制台",
        target: agent.id,
        result: result.draft ? "草稿已更新" : "草稿已清空",
        tone: result.draft ? "teal" : "dark",
        detail: result.draft
          ? `草稿 ${result.draft.draftId} 已更新，基线为 ${result.baseRevisionId}。`
          : "当前草稿与基线一致，已自动清空草稿。",
        agentId: agent.id
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      return AgentChangeStateResponseSchema.parse({
        ok: true,
        requestId: createRequestId("agent_draft"),
        data: latestState
      });
    } catch (error) {
      request.log.error(error);

      await appendOperationRecord({
        operationId,
        type: "draft.patch",
        status: "failed",
        summary: "草稿更新失败。",
        agentId: agent.id,
        error: error instanceof Error ? error.message : "未知错误",
        steps: [
          {
            key: "load_base",
            label: "读取基线修订",
            status: "succeeded"
          },
          {
            key: "merge_changes",
            label: "合并草稿变更",
            status: "failed",
            detail: error instanceof Error ? error.message : "未知错误"
          }
        ]
      }).catch((operationError) => {
        request.log.error(operationError);
      });

      return reply.code(400).send({
        ok: false,
        message: error instanceof Error ? error.message : "更新草稿失败。"
      });
    }
  });

  app.post("/api/agents/:agentId/validate", async (request, reply) => {
    const params = request.params as { agentId: string };
    const agent = await loadAgentById(params.agentId);

    if (!agent) {
      return reply.code(404).send({
        ok: false,
        message: `Agent ${params.agentId} was not found.`
      });
    }

    const operationId = createOperationId();

    try {
      const result = await validateAgentDraft(agent);

      await appendOperationRecord({
        operationId,
        type: "validate",
        status: "succeeded",
        summary: result.valid ? "草稿校验通过。" : "草稿校验未通过。",
        agentId: agent.id,
        nextStep: result.valid ? "diff" : "fix_draft",
        steps: [
          {
            key: "load_draft",
            label: "读取草稿",
            status: "succeeded"
          },
          {
            key: "run_rules",
            label: "执行校验规则",
            status: "succeeded",
            detail: `错误 ${result.issues.length} 条，警告 ${result.warnings.length} 条。`
          }
        ]
      }).catch((operationError) => {
        request.log.error(operationError);
      });

      await appendAuditEvent({
        operationId,
        kind: "agent.validate",
        title: "执行草稿校验",
        actor: "值班控制台",
        target: agent.id,
        result: result.valid ? "通过" : "未通过",
        tone: result.valid ? "mint" : "amber",
        detail: result.valid
          ? "草稿已通过校验，可继续预览差异并应用。"
          : `发现 ${result.issues.length} 条错误、${result.warnings.length} 条警告。`,
        agentId: agent.id
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      void emitMemoryIngestEvents({
        logger: request.log,
        events: [
          buildOperatorValidationMemoryEvent({
            operationId,
            agent: {
              id: agent.id,
              name: agent.name
            },
            status: "succeeded",
            valid: result.valid,
            issueCount: result.issues.length,
            warningCount: result.warnings.length,
            nextStep: result.valid ? "diff" : "fix_draft"
          })
        ]
      });

      return AgentValidateResponseSchema.parse({
        ok: true,
        requestId: createRequestId("agent_validate"),
        data: {
          ...result,
          operationId
        }
      });
    } catch (error) {
      request.log.error(error);

      await appendOperationRecord({
        operationId,
        type: "validate",
        status: "failed",
        summary: "草稿校验执行失败。",
        agentId: agent.id,
        error: error instanceof Error ? error.message : "未知错误",
        steps: [
          {
            key: "load_draft",
            label: "读取草稿",
            status: "succeeded"
          },
          {
            key: "run_rules",
            label: "执行校验规则",
            status: "failed",
            detail: error instanceof Error ? error.message : "未知错误"
          }
        ]
      }).catch((operationError) => {
        request.log.error(operationError);
      });

      await appendAuditEvent({
        operationId,
        kind: "agent.validate",
        title: "执行草稿校验失败",
        actor: "值班控制台",
        target: agent.id,
        result: "失败",
        tone: "rust",
        detail: error instanceof Error ? error.message : "草稿校验发生未知错误。",
        agentId: agent.id
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      void emitMemoryIngestEvents({
        logger: request.log,
        events: [
          buildOperatorValidationMemoryEvent({
            operationId,
            agent: {
              id: agent.id,
              name: agent.name
            },
            status: "failed",
            valid: false,
            issueCount: 0,
            warningCount: 0,
            nextStep: "fix_draft",
            error: error instanceof Error ? error.message : "未知错误"
          })
        ]
      });

      return reply.code(500).send({
        ok: false,
        message: "草稿校验失败。"
      });
    }
  });

  app.get("/api/agents/:agentId/diff", async (request, reply) => {
    const params = request.params as { agentId: string };
    const agent = await loadAgentById(params.agentId);

    if (!agent) {
      return reply.code(404).send({
        ok: false,
        message: `Agent ${params.agentId} was not found.`
      });
    }

    try {
      const result = await diffAgentDraft(agent);
      return AgentDiffResponseSchema.parse({
        ok: true,
        requestId: createRequestId("agent_diff"),
        data: result
      });
    } catch (error) {
      request.log.error(error);
      return reply.code(400).send({
        ok: false,
        message: error instanceof Error ? error.message : "草稿差异预览失败。"
      });
    }
  });

  app.post("/api/agents/:agentId/apply", async (request, reply) => {
    const params = request.params as { agentId: string };
    const bodyResult = AgentApplyRequestSchema.safeParse(request.body ?? {});

    if (!bodyResult.success) {
      return reply.code(400).send({
        ok: false,
        message: bodyResult.error.issues[0]?.message ?? "请求参数不合法。"
      });
    }

    const agent = await loadAgentById(params.agentId);

    if (!agent) {
      return reply.code(404).send({
        ok: false,
        message: `Agent ${params.agentId} was not found.`
      });
    }

    const operationId = createOperationId();

    try {
      const result = await applyAgentDraft({
        agent,
        ...(bodyResult.data.draftId ? { draftId: bodyResult.data.draftId } : {}),
        ...(bodyResult.data.label ? { label: bodyResult.data.label } : {})
      });

      invalidateReadModelCache();

      await appendOperationRecord({
        operationId,
        type: "apply",
        status: "succeeded",
        summary: `草稿已应用，生成修订 ${result.revisionId}。`,
        agentId: agent.id,
        revisionId: result.revisionId,
        nextStep: result.restartRequired ? "restart_verify" : "observe",
        steps: [
          {
            key: "preflight",
            label: "应用前检查",
            status: "succeeded"
          },
          {
            key: "gateway_update",
            label: "写入 Gateway 配置",
            status: "succeeded"
          },
          {
            key: "commit_revision",
            label: "写入修订记录",
            status: "succeeded"
          },
          {
            key: "post_apply_verify",
            label: "应用后校验",
            status: "succeeded",
            detail: result.restartRequired
              ? "检测到运行字段变更，建议执行重启验证。"
              : "未检测到必须重启的字段。"
          }
        ]
      }).catch((operationError) => {
        request.log.error(operationError);
      });

      await appendAuditEvent({
        operationId,
        kind: "agent.apply",
        title: "应用智能体草稿",
        actor: "值班控制台",
        target: agent.id,
        result: "已应用",
        tone: "mint",
        detail: `已应用草稿并生成新修订 ${result.revisionId}。`,
        agentId: agent.id
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      void emitMemoryIngestEvents({
        logger: request.log,
        events: [
          buildOperatorApplyMemoryEvent({
            operationId,
            agent: {
              id: agent.id,
              name: agent.name
            },
            status: "succeeded",
            revisionId: result.revisionId,
            restartRequired: result.restartRequired,
            nextStep: result.restartRequired ? "restart_verify" : "observe"
          })
        ]
      });

      return AgentApplyResponseSchema.parse({
        ok: true,
        requestId: createRequestId("agent_apply"),
        data: {
          operationId,
          status: "succeeded",
          nextStep: result.restartRequired ? "restart_verify" : "observe",
          revisionId: result.revisionId,
          restartRequired: result.restartRequired
        }
      });
    } catch (error) {
      request.log.error(error);

      await appendOperationRecord({
        operationId,
        type: "apply",
        status: "failed",
        summary: "草稿应用失败。",
        agentId: agent.id,
        error: error instanceof Error ? error.message : "未知错误",
        steps: [
          {
            key: "preflight",
            label: "应用前检查",
            status: "succeeded"
          },
          {
            key: "gateway_update",
            label: "写入 Gateway 配置",
            status: "failed",
            detail: error instanceof Error ? error.message : "未知错误"
          }
        ]
      }).catch((operationError) => {
        request.log.error(operationError);
      });

      await appendAuditEvent({
        operationId,
        kind: "agent.apply",
        title: "应用智能体草稿失败",
        actor: "值班控制台",
        target: agent.id,
        result: "失败",
        tone: "rust",
        detail:
          error instanceof Error ? error.message : "应用草稿时发生未知错误。",
        agentId: agent.id
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      void emitMemoryIngestEvents({
        logger: request.log,
        events: [
          buildOperatorApplyMemoryEvent({
            operationId,
            agent: {
              id: agent.id,
              name: agent.name
            },
            status: "failed",
            error: error instanceof Error ? error.message : "未知错误",
            nextStep: "fix_draft"
          })
        ]
      });

      return reply.code(400).send({
        ok: false,
        message: error instanceof Error ? error.message : "应用草稿失败。"
      });
    }
  });

  app.post("/api/agents/:agentId/rollback", async (request, reply) => {
    const params = request.params as { agentId: string };
    const bodyResult = AgentRollbackRequestSchema.safeParse(request.body ?? {});

    if (!bodyResult.success) {
      return reply.code(400).send({
        ok: false,
        message: bodyResult.error.issues[0]?.message ?? "请求参数不合法。"
      });
    }

    const agent = await loadAgentById(params.agentId);

    if (!agent) {
      return reply.code(404).send({
        ok: false,
        message: `Agent ${params.agentId} was not found.`
      });
    }

    const operationId = createOperationId();

    try {
      const rollback = await rollbackAgent({
        agent,
        targetRevisionId: bodyResult.data.targetRevisionId,
        ...(bodyResult.data.reason ? { reason: bodyResult.data.reason } : {})
      });

      invalidateReadModelCache();

      await appendOperationRecord({
        operationId,
        type: "rollback",
        status: "succeeded",
        summary: `已回滚到 ${bodyResult.data.targetRevisionId}。`,
        agentId: agent.id,
        revisionId: rollback.revisionId,
        nextStep: "observe",
        steps: [
          {
            key: "load_target",
            label: "读取目标修订",
            status: "succeeded"
          },
          {
            key: "gateway_update",
            label: "回放目标配置",
            status: "succeeded"
          },
          {
            key: "record_revision",
            label: "生成回滚修订",
            status: "succeeded"
          }
        ]
      }).catch((operationError) => {
        request.log.error(operationError);
      });

      await appendAuditEvent({
        operationId,
        kind: "agent.rollback",
        title: "执行修订回滚",
        actor: "值班控制台",
        target: agent.id,
        result: "已回滚",
        tone: "amber",
        detail: `已回滚到 ${bodyResult.data.targetRevisionId}，生成修订 ${rollback.revisionId}。`,
        agentId: agent.id
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      void emitMemoryIngestEvents({
        logger: request.log,
        events: [
          buildOperatorRollbackMemoryEvent({
            operationId,
            agent: {
              id: agent.id,
              name: agent.name
            },
            status: "succeeded",
            targetRevisionId: bodyResult.data.targetRevisionId,
            revisionId: rollback.revisionId,
            ...(bodyResult.data.reason ? { reason: bodyResult.data.reason } : {})
          })
        ]
      });

      return AgentRollbackResponseSchema.parse({
        ok: true,
        requestId: createRequestId("agent_rollback"),
        data: {
          operationId,
          status: "succeeded",
          revisionId: rollback.revisionId,
          targetRevisionId: bodyResult.data.targetRevisionId
        }
      });
    } catch (error) {
      request.log.error(error);

      await appendOperationRecord({
        operationId,
        type: "rollback",
        status: "failed",
        summary: "修订回滚失败。",
        agentId: agent.id,
        error: error instanceof Error ? error.message : "未知错误",
        steps: [
          {
            key: "load_target",
            label: "读取目标修订",
            status: "succeeded"
          },
          {
            key: "gateway_update",
            label: "回放目标配置",
            status: "failed",
            detail: error instanceof Error ? error.message : "未知错误"
          }
        ]
      }).catch((operationError) => {
        request.log.error(operationError);
      });

      await appendAuditEvent({
        operationId,
        kind: "agent.rollback",
        title: "执行修订回滚失败",
        actor: "值班控制台",
        target: agent.id,
        result: "失败",
        tone: "rust",
        detail:
          error instanceof Error ? error.message : "回滚修订时发生未知错误。",
        agentId: agent.id
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      void emitMemoryIngestEvents({
        logger: request.log,
        events: [
          buildOperatorRollbackMemoryEvent({
            operationId,
            agent: {
              id: agent.id,
              name: agent.name
            },
            status: "failed",
            targetRevisionId: bodyResult.data.targetRevisionId,
            ...(bodyResult.data.reason ? { reason: bodyResult.data.reason } : {}),
            error: error instanceof Error ? error.message : "未知错误"
          })
        ]
      });

      return reply.code(400).send({
        ok: false,
        message: error instanceof Error ? error.message : "执行回滚失败。"
      });
    }
  });

  app.post("/api/agents/:agentId/restart", async (request, reply) => {
    const params = request.params as { agentId: string };
    const bodyResult = AgentRestartRequestSchema.safeParse(request.body ?? {});

    if (!bodyResult.success) {
      return reply.code(400).send({
        ok: false,
        message: bodyResult.error.issues[0]?.message ?? "请求参数不合法。"
      });
    }

    const agent = await loadAgentById(params.agentId);

    if (!agent) {
      return reply.code(404).send({
        ok: false,
        message: `Agent ${params.agentId} was not found.`
      });
    }

    const operationId = createOperationId();

    try {
      const strategy = await getRestartStrategy();
      const restartResult = await executeRestartByStrategy({
        strategy,
        forceManual: bodyResult.data.mode === "manual"
      });
      const resultMeta = mapRestartResultMeta(restartResult.status);

      await appendOperationRecord({
        operationId,
        type: "restart",
        status: restartResult.status,
        summary: restartResult.message,
        agentId: agent.id,
        nextStep: restartResult.nextStep,
        steps: restartResult.steps
      }).catch((operationError) => {
        request.log.error(operationError);
      });

      await appendAuditEvent({
        operationId,
        kind: "agent.restart",
        title: "执行智能体重启",
        actor: "值班控制台",
        target: agent.id,
        result: resultMeta.result,
        tone: resultMeta.tone,
        detail: restartResult.message,
        agentId: agent.id
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      void emitMemoryIngestEvents({
        logger: request.log,
        events: [
          buildOperatorRestartMemoryEvent({
            operationId,
            agent: {
              id: agent.id,
              name: agent.name
            },
            status: restartResult.status,
            restartType: restartResult.restartType,
            nextStep: restartResult.nextStep,
            message: restartResult.message,
          })
        ]
      });

      invalidateReadModelCache();

      return AgentRestartResponseSchema.parse({
        ok: true,
        requestId: createRequestId("agent_restart"),
        data: {
          operationId,
          status: restartResult.status,
          restartType: restartResult.restartType,
          nextStep: restartResult.nextStep,
          message: restartResult.message
        }
      });
    } catch (error) {
      request.log.error(error);

      await appendOperationRecord({
        operationId,
        type: "restart",
        status: "failed",
        summary: "重启流程执行失败。",
        agentId: agent.id,
        nextStep: "manual_restart",
        error: error instanceof Error ? error.message : "未知错误",
        steps: [
          {
            key: "dispatch_restart",
            label: "发起重启流程",
            status: "failed",
            detail: error instanceof Error ? error.message : "未知错误"
          }
        ]
      }).catch((operationError) => {
        request.log.error(operationError);
      });

      await appendAuditEvent({
        operationId,
        kind: "agent.restart",
        title: "执行智能体重启失败",
        actor: "值班控制台",
        target: agent.id,
        result: "失败",
        tone: "rust",
        detail: error instanceof Error ? error.message : "重启流程发生未知错误。",
        agentId: agent.id
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      void emitMemoryIngestEvents({
        logger: request.log,
        events: [
          buildOperatorRestartMemoryEvent({
            operationId,
            agent: {
              id: agent.id,
              name: agent.name
            },
            status: "failed",
            error: error instanceof Error ? error.message : "未知错误",
            nextStep: "manual_restart"
          })
        ]
      });

      return reply.code(500).send({
        ok: false,
        message: "执行重启流程失败。"
      });
    }
  });

  app.post("/api/agents/:agentId/restart-verify", async (request, reply) => {
    const params = request.params as { agentId: string };
    const bodyResult = AgentRestartVerifyRequestSchema.safeParse(request.body ?? {});

    if (!bodyResult.success) {
      return reply.code(400).send({
        ok: false,
        message: bodyResult.error.issues[0]?.message ?? "请求参数不合法。"
      });
    }

    const agent = await loadAgentById(params.agentId);

    if (!agent) {
      return reply.code(404).send({
        ok: false,
        message: `Agent ${params.agentId} was not found.`
      });
    }

    const existingOperation = bodyResult.data.restartOperationId
      ? await readOperationById(bodyResult.data.restartOperationId)
      : null;
    const operationId = existingOperation?.operationId ?? createOperationId();
    const restartStrategy = await getRestartStrategy();
    const restartOperationId =
      bodyResult.data.restartOperationId ?? existingOperation?.operationId ?? null;

    try {
      const verification = await runRestartVerification({
        agentId: agent.id,
        timeoutMs: restartStrategy.healthCheckTimeoutMs
      });
      const previousSteps = reuseOperationSteps(existingOperation);

      await appendOperationRecord({
        operationId,
        type: "restart",
        status: verification.status,
        summary: verification.message,
        agentId: agent.id,
        sessionId: verification.sessionId,
        nextStep: verification.nextStep,
        ...(existingOperation?.startedAt ? { startedAt: existingOperation.startedAt } : {}),
        steps: [
          ...previousSteps,
          {
            key: "post_restart_verify",
            label: "执行重启后验证",
            status: verification.status === "succeeded" ? "succeeded" : "failed",
            detail: verification.responsePreview ?? verification.message
          }
        ]
      }).catch((operationError) => {
        request.log.error(operationError);
      });

      await appendAuditEvent({
        operationId,
        kind: "agent.restart.verify",
        title: "执行重启后验证",
        actor: "值班控制台",
        target: agent.id,
        result:
          verification.verdict === "pass"
            ? "验证通过"
            : verification.verdict === "timeout"
              ? "验证超时"
              : "验证失败",
        tone: verification.status === "succeeded" ? "mint" : "rust",
        detail: verification.message,
        agentId: agent.id,
        sessionId: verification.sessionId,
        sessionKey: verification.sessionKey,
        ...(verification.runId ? { runId: verification.runId } : {})
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      void emitMemoryIngestEvents({
        logger: request.log,
        events: [
          buildOperatorRestartVerificationMemoryEvent({
            operationId,
            ...(restartOperationId ? { restartOperationId } : {}),
            agent: {
              id: agent.id,
              name: agent.name
            },
            session: {
              id: verification.sessionId,
              key: verification.sessionKey
            },
            status: verification.status,
            verificationStatus: verification.verdict,
            nextStep: verification.nextStep,
            message: verification.message,
            ...(verification.responsePreview
              ? { responsePreview: verification.responsePreview }
              : {}),
            ...(verification.runId ? { runId: verification.runId } : {})
          })
        ]
      });

      invalidateReadModelCache();

      return AgentRestartVerifyResponseSchema.parse({
        ok: true,
        requestId: createRequestId("agent_restart_verify"),
        data: {
          operationId,
          status: verification.status,
          verdict: verification.verdict,
          sessionId: verification.sessionId,
          sessionKey: verification.sessionKey,
          runId: verification.runId,
          ...(verification.responsePreview
            ? { responsePreview: verification.responsePreview }
            : {}),
          nextStep: verification.nextStep,
          message: verification.message
        }
      });
    } catch (error) {
      request.log.error(error);

      await appendOperationRecord({
        operationId,
        type: "restart",
        status: "failed",
        summary: "执行重启后验证失败。",
        agentId: agent.id,
        nextStep: "manual_inspect",
        ...(existingOperation?.startedAt ? { startedAt: existingOperation.startedAt } : {}),
        error: error instanceof Error ? error.message : "未知错误",
        steps: [
          ...reuseOperationSteps(existingOperation),
          {
            key: "post_restart_verify",
            label: "执行重启后验证",
            status: "failed",
            detail: error instanceof Error ? error.message : "未知错误"
          }
        ]
      }).catch((operationError) => {
        request.log.error(operationError);
      });

      await appendAuditEvent({
        operationId,
        kind: "agent.restart.verify",
        title: "执行重启后验证失败",
        actor: "值班控制台",
        target: agent.id,
        result: "失败",
        tone: "rust",
        detail: error instanceof Error ? error.message : "重启后验证发生未知错误。",
        agentId: agent.id
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      void emitMemoryIngestEvents({
        logger: request.log,
        events: [
          buildOperatorRestartVerificationMemoryEvent({
            operationId,
            ...(restartOperationId ? { restartOperationId } : {}),
            agent: {
              id: agent.id,
              name: agent.name
            },
            session: {
              id: existingOperation?.sessionId ?? operationId,
              key: bodyResult.data.restartOperationId ?? agent.id
            },
            status: "failed",
            verificationStatus: "unknown",
            nextStep: "manual_inspect",
            message: error instanceof Error ? error.message : "未知错误",
            error: error instanceof Error ? error.message : "未知错误"
          })
        ]
      });

      return reply.code(500).send({
        ok: false,
        message: error instanceof Error ? error.message : "执行重启后验证失败。"
      });
    }
  });

  app.get("/api/sessions", async (request) => {
    const query = request.query as {
      agentId?: string;
      state?: string;
      q?: string;
    };

    const search = query.q?.trim().toLowerCase();

    const readModel = await loadReadModel();
    const filtered = readModel.sessions.filter((session) => {
      if (query.agentId && session.agentId !== query.agentId) {
        return false;
      }

      if (query.state && session.statusLabel !== query.state) {
        return false;
      }

      if (!search) {
        return true;
      }

      const haystack = [
        session.id,
        session.agentId,
        session.title,
        session.operator,
        session.summary
      ].join(" ");

      return haystack.toLowerCase().includes(search);
    });

    return SessionListResponseSchema.parse({
      ok: true,
      requestId: createRequestId("sessions"),
      data: {
        items: filtered
      }
    });
  });

  app.get("/api/sessions/:sessionId", async (request, reply) => {
    const params = request.params as { sessionId: string };
    const readModel = await loadReadModel();
    const session = readModel.sessions.find((item) => item.id === params.sessionId);

    if (!session) {
      return reply.code(404).send({
        ok: false,
        message: `Session ${params.sessionId} was not found.`
      });
    }

    return SessionDetailResponseSchema.parse({
      ok: true,
      requestId: createRequestId("session"),
      data: session
    });
  });

  app.get("/api/sessions/:sessionId/stream", async (request, reply) => {
    const params = request.params as { sessionId: string };
    const gatewayBridge = getGatewayChatBridge();

    const loadFreshSession = async () => {
      invalidateReadModelCache();
      const readModel = await loadReadModel();
      return readModel.sessions.find((item) => item.id === params.sessionId) ?? null;
    };

    const initialSession = await loadFreshSession();

    if (!initialSession) {
      return reply.code(404).send({
        ok: false,
        message: `Session ${params.sessionId} was not found.`
      });
    }

    reply.hijack();
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    });

    let isClosed = false;
    let lastUpdatedAtMs = initialSession.updatedAtMs;
    let lastGatewayChatAt = 0;
    let suppressPollingSync = false;

    const writeEvent = (payload: Record<string, unknown>) => {
      if (isClosed) {
        return;
      }

      const safePayload = SessionStreamEventSchema.parse(payload);
      reply.raw.write(`data: ${JSON.stringify(safePayload)}\n\n`);
    };

    writeEvent({
      type: "session",
      sessionId: initialSession.id,
      updatedAtMs: initialSession.updatedAtMs
    });

    const unsubscribeStatus = gatewayBridge.subscribeStatus((status) => {
      if (isClosed) {
        return;
      }

      writeEvent({
        type: "stream-status",
        state: status.state,
        ...(status.message ? { message: status.message } : {})
      });
    });

    const unsubscribeChat = gatewayBridge.subscribe(initialSession.sessionKey, (event) => {
      if (isClosed) {
        return;
      }

      lastGatewayChatAt = Date.now();
      suppressPollingSync = event.state === "delta";

      writeEvent({
        type: "chat",
        sessionId: params.sessionId,
        sessionKey: event.sessionKey,
        runId: event.runId,
        seq: event.seq,
        state: event.state,
        ...(event.text ? { text: event.text } : {}),
        ...(event.errorMessage ? { errorMessage: event.errorMessage } : {}),
        ...(event.stopReason ? { stopReason: event.stopReason } : {})
      });

      if (event.state === "delta") {
        return;
      }

      suppressPollingSync = false;

      setTimeout(() => {
        if (isClosed) {
          return;
        }

        void loadFreshSession()
          .then((nextSession) => {
            if (!nextSession || isClosed) {
              return;
            }

            lastUpdatedAtMs = nextSession.updatedAtMs;
            writeEvent({
              type: "session",
              sessionId: nextSession.id,
              updatedAtMs: nextSession.updatedAtMs
            });
          })
          .catch((error) => {
            request.log.error(error);
          });
      }, 350);
    });

    const intervalId = setInterval(() => {
      void loadFreshSession()
        .then((nextSession) => {
          if (isClosed) {
            return;
          }

          if (!nextSession) {
            writeEvent({
              type: "removed",
              sessionId: params.sessionId
            });
            isClosed = true;
            clearInterval(intervalId);
            reply.raw.end();
            return;
          }

          if (suppressPollingSync || Date.now() - lastGatewayChatAt < 1_500) {
            reply.raw.write(`: heartbeat ${Date.now()}\n\n`);
            return;
          }

          if (nextSession.updatedAtMs !== lastUpdatedAtMs) {
            lastUpdatedAtMs = nextSession.updatedAtMs;
            writeEvent({
              type: "session",
              sessionId: nextSession.id,
              updatedAtMs: nextSession.updatedAtMs
            });
            return;
          }

          reply.raw.write(`: heartbeat ${Date.now()}\n\n`);
        })
        .catch((error) => {
          request.log.error(error);
          if (!isClosed) {
            writeEvent({
              type: "error",
              message: "会话流同步失败。"
            });
          }
        });
    }, 1500);

    request.raw.on("close", () => {
      isClosed = true;
      clearInterval(intervalId);
      unsubscribeStatus();
      unsubscribeChat();
    });
  });

  app.post("/api/sessions/:sessionId/send", async (request, reply) => {
    const params = request.params as { sessionId: string };
    const bodyResult = ChatSendRequestSchema.safeParse(request.body ?? {});

    if (!bodyResult.success) {
      return reply.code(400).send({
        ok: false,
        message: bodyResult.error.issues[0]?.message ?? "请求参数不合法。"
      });
    }

    const readModel = await loadReadModel();
    const session = readModel.sessions.find((item) => item.id === params.sessionId);

    if (!session) {
      return reply.code(404).send({
        ok: false,
        message: `Session ${params.sessionId} was not found.`
      });
    }

    const operationId = createOperationId();

    try {
      const result = await sendSessionMessage({
        sessionKey: session.sessionKey,
        message: bodyResult.data.message,
        ...(bodyResult.data.thinking ? { thinking: bodyResult.data.thinking } : {})
      });
      const sendStatus = mapSendStatusResult(result.status);

      await appendOperationRecord({
        operationId,
        type: "chat.send",
        status: result.status === "error" ? "failed" : "succeeded",
        summary:
          result.status === "error"
            ? "会话消息发送失败。"
            : "会话消息已提交。",
        agentId: session.agentId,
        sessionId: session.id,
        nextStep: result.status === "in_flight" ? "observe_stream" : "observe",
        steps: [
          {
            key: "dispatch_message",
            label: "发送消息到 Gateway",
            status: result.status === "error" ? "failed" : "succeeded",
            detail: `runId: ${result.runId}`
          }
        ],
        ...(result.status === "error" ? { error: "Gateway 返回错误状态。" } : {})
      }).catch((operationError) => {
        request.log.error(operationError);
      });

      await appendAuditEvent({
        operationId,
        kind: "chat.send",
        title: "发送会话消息",
        actor: "值班控制台",
        target: session.agentId,
        result: sendStatus.result,
        tone: sendStatus.tone,
        detail: `向 ${session.title} 提交了一条新消息。`,
        sessionId: session.id,
        sessionKey: session.sessionKey,
        agentId: session.agentId,
        runId: result.runId,
        messagePreview: bodyResult.data.message
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      invalidateReadModelCache();

      return ChatSendResponseSchema.parse({
        ok: true,
        requestId: createRequestId("chat_send"),
        data: {
          sessionId: session.id,
          sessionKey: session.sessionKey,
          runId: result.runId,
          status: result.status,
          operationId
        }
      });
    } catch (error) {
      request.log.error(error);

      await appendOperationRecord({
        operationId,
        type: "chat.send",
        status: "failed",
        summary: "会话消息发送失败。",
        agentId: session.agentId,
        sessionId: session.id,
        error: error instanceof Error ? error.message : "未知错误",
        steps: [
          {
            key: "dispatch_message",
            label: "发送消息到 Gateway",
            status: "failed",
            detail: error instanceof Error ? error.message : "未知错误"
          }
        ]
      }).catch((operationError) => {
        request.log.error(operationError);
      });

      await appendAuditEvent({
        operationId,
        kind: "chat.send",
        title: "发送会话消息失败",
        actor: "值班控制台",
        target: session.agentId,
        result: "失败",
        tone: "rust",
        detail: `向 ${session.title} 发送消息时，Gateway 返回错误。`,
        sessionId: session.id,
        sessionKey: session.sessionKey,
        agentId: session.agentId,
        messagePreview: bodyResult.data.message
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      return reply.code(502).send({
        ok: false,
        message: "向 OpenClaw 发送消息失败。"
      });
    }
  });

  app.post("/api/sessions/:sessionId/approval", async (request, reply) => {
    const params = request.params as { sessionId: string };
    const bodyResult = SessionApprovalRequestSchema.safeParse(request.body ?? {});

    if (!bodyResult.success) {
      return reply.code(400).send({
        ok: false,
        message: bodyResult.error.issues[0]?.message ?? "请求参数不合法。"
      });
    }

    const readModel = await loadReadModel();
    const session = readModel.sessions.find((item) => item.id === params.sessionId);

    if (!session) {
      return reply.code(404).send({
        ok: false,
        message: `Session ${params.sessionId} was not found.`
      });
    }

    const agentRecord = readModel.agents.find((item) => item.id === session.agentId);

    const operationId = createOperationId();
    const approvalMeta = getApprovalDecisionMeta(bodyResult.data.decision);
    const approvalMessage = buildApprovalDecisionMessage(bodyResult.data);

    try {
      const result = await sendSessionMessage({
        sessionKey: session.sessionKey,
        message: approvalMessage
      });

      await appendOperationRecord({
        operationId,
        type: "approval.resolve",
        status: result.status === "error" ? "failed" : "succeeded",
        summary: approvalMeta.summary,
        agentId: session.agentId,
        sessionId: session.id,
        nextStep: result.status === "in_flight" ? "observe_stream" : "observe",
        steps: [
          {
            key: "record_decision",
            label: approvalMeta.stepLabel,
            status: "succeeded",
            detail: [
              bodyResult.data.scope ? `范围：${bodyResult.data.scope}` : null,
              bodyResult.data.note ? `说明：${bodyResult.data.note}` : null
            ]
              .filter(Boolean)
              .join("；")
          },
          {
            key: "dispatch_approval",
            label: "回写审批结论到会话",
            status: result.status === "error" ? "failed" : "succeeded",
            detail: `runId: ${result.runId}`
          }
        ],
        ...(result.status === "error" ? { error: "Gateway 返回错误状态。" } : {})
      }).catch((operationError) => {
        request.log.error(operationError);
      });

      await appendAuditEvent({
        operationId,
        kind: "session.approval",
        title: approvalMeta.title,
        actor: "值班控制台",
        target: session.agentId,
        result: approvalMeta.result,
        tone: approvalMeta.tone,
        detail: [
          `${session.title} 已收到审批结论。`,
          bodyResult.data.scope ? `范围：${bodyResult.data.scope}。` : null,
          bodyResult.data.note ? `说明：${bodyResult.data.note}。` : null
        ]
          .filter(Boolean)
          .join(" "),
        sessionId: session.id,
        sessionKey: session.sessionKey,
        agentId: session.agentId,
        runId: result.runId,
        messagePreview: approvalMessage
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      await recordApprovalResolution({
        operationId,
        sessionId: session.id,
        sessionKey: session.sessionKey,
        sessionTitle: session.title,
        agentId: session.agentId,
        agentName: agentRecord?.name ?? session.agentId,
        actor: await getCurrentOperatorName(),
        decision: bodyResult.data.decision,
        reasonText: buildApprovalReasonText({
          statusLabel: session.statusLabel,
          summary: session.summary,
          guidance: session.guidance,
          toolEvents: session.toolEvents,
          messages: session.messages,
          ...(bodyResult.data.scope ? { scope: bodyResult.data.scope } : {}),
          ...(bodyResult.data.note ? { note: bodyResult.data.note } : {})
        }),
        ...(bodyResult.data.scope ? { scope: bodyResult.data.scope } : {}),
        ...(bodyResult.data.note ? { note: bodyResult.data.note } : {})
      }).catch((settingsError) => {
        request.log.error(settingsError);
      });

      void emitMemoryIngestEvents({
        logger: request.log,
        events: [
          buildOperatorApprovalMemoryEvent({
            operationId,
            agent: {
              id: session.agentId,
              name: agentRecord?.name ?? session.agentId
            },
            session: {
              id: session.id,
              key: session.sessionKey,
              title: session.title
            },
            decision: bodyResult.data.decision,
            ...(bodyResult.data.scope ? { scope: bodyResult.data.scope } : {}),
            ...(bodyResult.data.note ? { note: bodyResult.data.note } : {}),
            status: "succeeded",
            dispatchStatus: result.status,
            runId: result.runId
          })
        ]
      });

      invalidateReadModelCache();

      return SessionApprovalResponseSchema.parse({
        ok: true,
        requestId: createRequestId("session_approval"),
        data: {
          sessionId: session.id,
          sessionKey: session.sessionKey,
          runId: result.runId,
          status: result.status,
          decision: bodyResult.data.decision,
          operationId,
          message:
            bodyResult.data.decision === "approved"
              ? "已批准并回写会话，等待智能体继续执行。"
              : "已驳回并回写会话，等待智能体给出替代方案。"
        }
      });
    } catch (error) {
      request.log.error(error);

      await appendOperationRecord({
        operationId,
        type: "approval.resolve",
        status: "failed",
        summary: `${approvalMeta.title}失败。`,
        agentId: session.agentId,
        sessionId: session.id,
        error: error instanceof Error ? error.message : "未知错误",
        steps: [
          {
            key: "dispatch_approval",
            label: "回写审批结论到会话",
            status: "failed",
            detail: error instanceof Error ? error.message : "未知错误"
          }
        ]
      }).catch((operationError) => {
        request.log.error(operationError);
      });

      await appendAuditEvent({
        operationId,
        kind: "session.approval",
        title: `${approvalMeta.title}失败`,
        actor: "值班控制台",
        target: session.agentId,
        result: "失败",
        tone: "rust",
        detail: `${session.title} 的审批结论未能成功回写到会话。`,
        sessionId: session.id,
        sessionKey: session.sessionKey,
        agentId: session.agentId,
        messagePreview: approvalMessage
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      void emitMemoryIngestEvents({
        logger: request.log,
        events: [
          buildOperatorApprovalMemoryEvent({
            operationId,
            agent: {
              id: session.agentId,
              name: agentRecord?.name ?? session.agentId
            },
            session: {
              id: session.id,
              key: session.sessionKey,
              title: session.title
            },
            decision: bodyResult.data.decision,
            ...(bodyResult.data.scope ? { scope: bodyResult.data.scope } : {}),
            ...(bodyResult.data.note ? { note: bodyResult.data.note } : {}),
            status: "failed",
            dispatchStatus: "error",
            error: error instanceof Error ? error.message : "未知错误"
          })
        ]
      });

      return reply.code(502).send({
        ok: false,
        message: "向 OpenClaw 回写审批结论失败。"
      });
    }
  });

  app.post("/api/sessions/:sessionId/new", async (request, reply) => {
    const params = request.params as { sessionId: string };
    const readModel = await loadReadModel();
    const session = readModel.sessions.find((item) => item.id === params.sessionId);

    if (!session) {
      return reply.code(404).send({
        ok: false,
        message: `Session ${params.sessionId} was not found.`
      });
    }

    const operationId = createOperationId();

    try {
      const result = await startNewSession({
        sessionKey: session.sessionKey
      });

      await appendOperationRecord({
        operationId,
        type: "session.new",
        status: "succeeded",
        summary: `已从 ${session.id} 创建新会话 ${result.entry.sessionId}。`,
        agentId: session.agentId,
        sessionId: result.entry.sessionId,
        nextStep: "send_message",
        steps: [
          {
            key: "create_session",
            label: "创建新会话",
            status: "succeeded"
          }
        ]
      }).catch((operationError) => {
        request.log.error(operationError);
      });

      await appendAuditEvent({
        operationId,
        kind: "session.new",
        title: "创建新会话",
        actor: "值班控制台",
        target: session.agentId,
        result: "已创建",
        tone: "mint",
        detail: `已从 ${session.id} 切出新的会话上下文。`,
        sessionId: result.entry.sessionId,
        sessionKey: result.key,
        agentId: session.agentId
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      invalidateReadModelCache();

      return SessionCreateResponseSchema.parse({
        ok: true,
        requestId: createRequestId("session_new"),
        data: {
          previousSessionId: session.id,
          sessionId: result.entry.sessionId,
          sessionKey: result.key,
          operationId
        }
      });
    } catch (error) {
      request.log.error(error);

      await appendOperationRecord({
        operationId,
        type: "session.new",
        status: "failed",
        summary: "创建新会话失败。",
        agentId: session.agentId,
        sessionId: session.id,
        error: error instanceof Error ? error.message : "未知错误",
        steps: [
          {
            key: "create_session",
            label: "创建新会话",
            status: "failed",
            detail: error instanceof Error ? error.message : "未知错误"
          }
        ]
      }).catch((operationError) => {
        request.log.error(operationError);
      });

      await appendAuditEvent({
        operationId,
        kind: "session.new",
        title: "创建新会话失败",
        actor: "值班控制台",
        target: session.agentId,
        result: "失败",
        tone: "rust",
        detail: `从 ${session.id} 创建新会话时，Gateway 返回错误。`,
        sessionId: session.id,
        sessionKey: session.sessionKey,
        agentId: session.agentId
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      return reply.code(502).send({
        ok: false,
        message: "创建新会话失败。"
      });
    }
  });

  app.post("/api/sessions/:sessionId/abort", async (request, reply) => {
    const params = request.params as { sessionId: string };
    const bodyResult = ChatAbortRequestSchema.safeParse(request.body ?? {});

    if (!bodyResult.success) {
      return reply.code(400).send({
        ok: false,
        message: bodyResult.error.issues[0]?.message ?? "请求参数不合法。"
      });
    }

    const readModel = await loadReadModel();
    const session = readModel.sessions.find((item) => item.id === params.sessionId);

    if (!session) {
      return reply.code(404).send({
        ok: false,
        message: `Session ${params.sessionId} was not found.`
      });
    }

    const operationId = createOperationId();

    try {
      const result = await abortSessionRun({
        sessionKey: session.sessionKey,
        ...(bodyResult.data.runId ? { runId: bodyResult.data.runId } : {})
      });

      await appendOperationRecord({
        operationId,
        type: "chat.abort",
        status: "succeeded",
        summary: result.aborted ? "已中止当前回合。" : "当前没有可中止回合。",
        agentId: session.agentId,
        sessionId: session.id,
        nextStep: "observe",
        steps: [
          {
            key: "dispatch_abort",
            label: "发送中止请求",
            status: "succeeded",
            detail: result.runIds[0]
              ? `runId: ${result.runIds[0]}`
              : "未返回 runId"
          }
        ]
      }).catch((operationError) => {
        request.log.error(operationError);
      });

      await appendAuditEvent({
        operationId,
        kind: "chat.abort",
        title: "中止会话运行",
        actor: "值班控制台",
        target: session.agentId,
        result: result.aborted ? "已中止" : "无需中止",
        tone: result.aborted ? "amber" : "dark",
        detail: result.aborted
          ? `已向 ${session.title} 发出中止请求。`
          : `${session.title} 当前没有仍在运行的回合。`,
        sessionId: session.id,
        sessionKey: session.sessionKey,
        agentId: session.agentId,
        ...(result.runIds[0] ? { runId: result.runIds[0] } : {})
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      invalidateReadModelCache();

      return ChatAbortResponseSchema.parse({
        ok: true,
        requestId: createRequestId("chat_abort"),
        data: {
          sessionId: session.id,
          sessionKey: session.sessionKey,
          aborted: result.aborted,
          runIds: result.runIds,
          operationId
        }
      });
    } catch (error) {
      request.log.error(error);

      await appendOperationRecord({
        operationId,
        type: "chat.abort",
        status: "failed",
        summary: "中止会话运行失败。",
        agentId: session.agentId,
        sessionId: session.id,
        error: error instanceof Error ? error.message : "未知错误",
        steps: [
          {
            key: "dispatch_abort",
            label: "发送中止请求",
            status: "failed",
            detail: error instanceof Error ? error.message : "未知错误"
          }
        ]
      }).catch((operationError) => {
        request.log.error(operationError);
      });

      await appendAuditEvent({
        operationId,
        kind: "chat.abort",
        title: "中止会话运行失败",
        actor: "值班控制台",
        target: session.agentId,
        result: "失败",
        tone: "rust",
        detail: `向 ${session.title} 发出中止请求时，Gateway 返回错误。`,
        sessionId: session.id,
        sessionKey: session.sessionKey,
        agentId: session.agentId,
        ...(bodyResult.data.runId ? { runId: bodyResult.data.runId } : {})
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      return reply.code(502).send({
        ok: false,
        message: "中止 OpenClaw 会话失败。"
      });
    }
  });

  app.get("/api/operations", async (request, reply) => {
    const queryResult = OperationListQuerySchema.safeParse(request.query ?? {});

    if (!queryResult.success) {
      return reply.code(400).send({
        ok: false,
        message: queryResult.error.issues[0]?.message ?? "查询参数不合法。"
      });
    }

    try {
      const operations = await readPersistedOperations(1200);
      const filtered = filterOperations(operations, {
        ...(queryResult.data.type ? { type: queryResult.data.type } : {}),
        ...(queryResult.data.status ? { status: queryResult.data.status } : {}),
        ...(queryResult.data.query ? { query: queryResult.data.query } : {}),
        ...(queryResult.data.agentId ? { agentId: queryResult.data.agentId } : {})
      });
      const paged = paginateItems(
        filtered,
        queryResult.data.page,
        queryResult.data.pageSize
      );

      return OperationListResponseSchema.parse({
        ok: true,
        requestId: createRequestId("operations"),
        data: paged
      });
    } catch (error) {
      request.log.error(error);
      return reply.code(500).send({
        ok: false,
        message: "读取操作列表失败。"
      });
    }
  });

  app.get("/api/operations/:operationId", async (request, reply) => {
    const params = request.params as { operationId: string };

    try {
      const operation = await readOperationById(params.operationId);

      if (!operation) {
        return reply.code(404).send({
          ok: false,
          message: `Operation ${params.operationId} was not found.`
        });
      }

      return OperationDetailResponseSchema.parse({
        ok: true,
        requestId: createRequestId("operation"),
        data: operation
      });
    } catch (error) {
      request.log.error(error);
      return reply.code(500).send({
        ok: false,
        message: "读取操作详情失败。"
      });
    }
  });

  app.get("/api/operations/:operationId/stream", async (request, reply) => {
    const params = request.params as { operationId: string };

    const loadFreshOperation = async () => {
      return readOperationById(params.operationId);
    };

    const initialOperation = await loadFreshOperation();

    if (!initialOperation) {
      reply.hijack();
      reply.raw.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no"
      });
      reply.raw.write(
        `data: ${JSON.stringify(
          OperationStreamEventSchema.parse({
            type: "stream-status",
            state: "offline",
            message: `Operation ${params.operationId} was not found.`
          })
        )}\n\n`
      );
      reply.raw.end();
      return;
    }

    reply.hijack();
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    });

    let isClosed = false;
    let lastSnapshot = JSON.stringify(initialOperation);
    let lastHeartbeatAt = Date.now();

    const writeEvent = (payload: Record<string, unknown>) => {
      if (isClosed) {
        return;
      }

      const safePayload = OperationStreamEventSchema.parse(payload);
      reply.raw.write(`data: ${JSON.stringify(safePayload)}\n\n`);
    };

    const cleanup = () => {
      if (isClosed) {
        return;
      }

      isClosed = true;
      clearInterval(pollTimer);
      request.raw.off("close", cleanup);
    };

    writeEvent({
      type: "stream-status",
      state: "live"
    });
    writeEvent({
      type: "operation",
      operation: initialOperation
    });

    const pollTimer = setInterval(async () => {
      if (isClosed) {
        return;
      }

      try {
        const operation = await loadFreshOperation();

        if (!operation) {
          writeEvent({
            type: "error",
            message: "当前操作流水已不可用。"
          });
          return;
        }

        const nextSnapshot = JSON.stringify(operation);

        if (nextSnapshot !== lastSnapshot) {
          lastSnapshot = nextSnapshot;
          writeEvent({
            type: "operation",
            operation
          });
        }

        if (Date.now() - lastHeartbeatAt >= 15_000) {
          lastHeartbeatAt = Date.now();
          reply.raw.write(": keepalive\n\n");
        }
      } catch (error) {
        request.log.error(error);
        writeEvent({
          type: "error",
          message: "读取操作流水失败。"
        });
      }
    }, 1200);

    request.raw.on("close", cleanup);
  });

  app.get("/api/audit", async (request, reply) => {
    const queryResult = AuditListQuerySchema.safeParse(request.query ?? {});

    if (!queryResult.success) {
      return reply.code(400).send({
        ok: false,
        message: queryResult.error.issues[0]?.message ?? "查询参数不合法。"
      });
    }

    const readModel = await loadReadModel();
    const persistedAudit = await readPersistedAuditEvents(1200);
    const mergedAudit = mergeAuditEvents({
      persisted: persistedAudit,
      derived: readModel.auditEvents,
      limit: 1200
    });
    const filtered = filterAuditEvents(mergedAudit, {
      ...(queryResult.data.kind ? { kind: queryResult.data.kind } : {}),
      ...(queryResult.data.result ? { result: queryResult.data.result } : {}),
      ...(queryResult.data.query ? { query: queryResult.data.query } : {}),
      ...(queryResult.data.agentId ? { agentId: queryResult.data.agentId } : {})
    });
    const paged = paginateItems(
      filtered,
      queryResult.data.page,
      queryResult.data.pageSize
    );

    return AuditListResponseSchema.parse({
      ok: true,
      requestId: createRequestId("audit"),
      data: paged
    });
  });

  app.get("/api/settings/operator", async () => {
    const profile = await getOperatorProfile();

    return OperatorProfileResponseSchema.parse({
      ok: true,
      requestId: createRequestId("operator_profile"),
      data: profile
    });
  });

  app.patch("/api/settings/operator", async (request, reply) => {
    const bodyResult = OperatorProfileUpdateRequestSchema.safeParse(request.body ?? {});

    if (!bodyResult.success) {
      return reply.code(400).send({
        ok: false,
        message: bodyResult.error.issues[0]?.message ?? "请求参数不合法。"
      });
    }

    try {
      const profile = await updateOperatorProfile(bodyResult.data);
      const operationId = createOperationId();

      await appendAuditEvent({
        operationId,
        kind: "settings.operator_updated",
        title: "更新值班人名称",
        actor: "值班控制台",
        target: "settings.operator",
        result: "已更新",
        tone: "teal",
        detail: `当前值班人已更新为 ${profile.name}。`
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      return OperatorProfileResponseSchema.parse({
        ok: true,
        requestId: createRequestId("operator_profile_update"),
        data: profile
      });
    } catch (error) {
      request.log.error(error);
      return reply.code(500).send({
        ok: false,
        message: error instanceof Error ? error.message : "更新值班人名称失败。"
      });
    }
  });

  app.get("/api/settings/cli-path", async () => {
    const cliPathSettings = await getCliPathSettings();

    return CliPathSettingsResponseSchema.parse({
      ok: true,
      requestId: createRequestId("cli_path_settings"),
      data: cliPathSettings
    });
  });

  app.patch("/api/settings/cli-path", async (request, reply) => {
    const bodyResult = CliPathSettingsUpdateRequestSchema.safeParse(request.body ?? {});

    if (!bodyResult.success) {
      return reply.code(400).send({
        ok: false,
        message: bodyResult.error.issues[0]?.message ?? "请求参数不合法。"
      });
    }

    try {
      const cliPathSettings = await updateCliPathSettings(bodyResult.data);
      resetResolvedOpenClawBin();
      const operationId = createOperationId();

      await appendAuditEvent({
        operationId,
        kind: "settings.cli_path_updated",
        title: "更新 OpenClaw CLI 路径",
        actor: await getCurrentOperatorName(),
        target: "settings.cli_path",
        result: cliPathSettings.cliPath ? "已保存" : "已清空",
        tone: cliPathSettings.cliPath ? "teal" : "amber",
        detail: cliPathSettings.cliPath
          ? `控制台已保存 openclaw CLI 路径：${cliPathSettings.cliPath}。`
          : "控制台已清空保存的 CLI 路径，后续将回退到自动探测。"
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      invalidateReadModelCache();

      return CliPathSettingsResponseSchema.parse({
        ok: true,
        requestId: createRequestId("cli_path_settings_update"),
        data: cliPathSettings
      });
    } catch (error) {
      request.log.error(error);
      return reply.code(500).send({
        ok: false,
        message: error instanceof Error ? error.message : "更新 CLI 路径失败。"
      });
    }
  });

  app.get("/api/settings/approval", async () => {
    const approval = await getApprovalSettings();

    return ApprovalSettingsResponseSchema.parse({
      ok: true,
      requestId: createRequestId("approval_settings"),
      data: approval
    });
  });

  app.patch("/api/settings/approval", async (request, reply) => {
    const bodyResult = ApprovalSettingsUpdateRequestSchema.safeParse(request.body ?? {});

    if (!bodyResult.success) {
      return reply.code(400).send({
        ok: false,
        message: bodyResult.error.issues[0]?.message ?? "请求参数不合法。"
      });
    }

    try {
      const approval = await updateApprovalSettings(bodyResult.data);
      const operationId = createOperationId();

      await appendAuditEvent({
        operationId,
        kind: "settings.approval_updated",
        title: "更新审批模板",
        actor: await getCurrentOperatorName(),
        target: "settings.approval",
        result: "已更新",
        tone: "teal",
        detail: `当前审批模板已更新为 ${approval.templates.length} 条。`
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      return ApprovalSettingsResponseSchema.parse({
        ok: true,
        requestId: createRequestId("approval_settings_update"),
        data: approval
      });
    } catch (error) {
      request.log.error(error);
      return reply.code(500).send({
        ok: false,
        message: error instanceof Error ? error.message : "更新审批模板失败。"
      });
    }
  });

  app.get("/api/settings/restart-strategy", async () => {
    const strategy = await getRestartStrategy();

    return RestartStrategyResponseSchema.parse({
      ok: true,
      requestId: createRequestId("restart_strategy"),
      data: strategy
    });
  });

  app.patch("/api/settings/restart-strategy", async (request, reply) => {
    const bodyResult = RestartStrategyUpdateRequestSchema.safeParse(request.body ?? {});

    if (!bodyResult.success) {
      return reply.code(400).send({
        ok: false,
        message: bodyResult.error.issues[0]?.message ?? "请求参数不合法。"
      });
    }

    try {
      const strategy = await updateRestartStrategy(bodyResult.data);
      const operationId = createOperationId();

      await appendAuditEvent({
        operationId,
        kind: "settings.restart_strategy_updated",
        title: "更新重启策略",
        actor: "值班控制台",
        target: "settings.restart_strategy",
        result: "已更新",
        tone: mapStrategyTone(strategy.type),
        detail:
          strategy.type === "systemd"
            ? `重启策略已更新为 systemd，service=${strategy.serviceName}。`
            : strategy.type === "custom_command"
              ? "重启策略已更新为 custom_command。"
              : "重启策略已更新为 manual。"
      }).catch((auditError) => {
        request.log.error(auditError);
      });

      return RestartStrategyResponseSchema.parse({
        ok: true,
        requestId: createRequestId("restart_strategy_update"),
        data: strategy
      });
    } catch (error) {
      request.log.error(error);
      return reply.code(500).send({
        ok: false,
        message: error instanceof Error ? error.message : "更新重启策略失败。"
      });
    }
  });

  app.get("/api/settings/connectivity", async () => {
    const readModel = await loadReadModel();
    const strategy = await getRestartStrategy();
    const operatorProfile = await getOperatorProfile();
    const cliPathSettings = await getCliPathSettings();
    const cliStatus = await inspectOpenClawBin();
    const cliGroup = {
      title: "CLI 接线",
      copy: "这里直接看 Mission Control 当前进程能不能找到 openclaw。",
      items: cliStatus.ok
        ? [
            {
              label: "CLI 可执行",
              value: "已找到",
              tone: "mint" as const,
              detail: `当前可直接调用 ${cliStatus.path}。`
            },
            {
              label: "探测来源",
              value: getOpenClawBinSourceLabel(cliStatus.source),
              tone: "dark" as const,
              detail:
                cliStatus.source === "env"
                  ? "当前优先使用 OPENCLAW_CLI_PATH。"
                  : cliStatus.source === "saved_setting"
                    ? "当前优先使用设置页保存的 CLI 路径。"
                  : "当前由 Mission Control 自动探测得到。"
            },
            {
              label: "已保存路径",
              value: cliPathSettings.cliPath ?? "自动探测",
              tone: cliPathSettings.cliPath ? ("teal" as const) : ("amber" as const),
              detail: cliPathSettings.cliPath
                ? "如果外部环境变量没有覆盖，控制台会优先使用这条路径。"
                : "当前没有保存固定 CLI 路径，将继续自动探测。"
            }
          ]
        : [
            {
              label: "CLI 可执行",
              value: "未找到",
              tone: "rust" as const,
              detail: cliStatus.error
            },
            {
              label: "下一步",
              value: "补 CLI 路径",
              tone: "amber" as const,
              detail:
                "如果桌面应用启动时拿不到 nvm PATH，请显式设置 OPENCLAW_CLI_PATH。"
            },
            {
              label: "已保存路径",
              value: cliPathSettings.cliPath ?? "自动探测",
              tone: cliPathSettings.cliPath ? ("amber" as const) : ("dark" as const),
              detail: cliPathSettings.cliPath
                ? "当前已保存路径，但这条路径还不可执行，请在设置页修正。"
                : "当前没有保存固定 CLI 路径。"
            }
          ]
    };
    const strategyGroup = {
      title: "重启策略",
      copy: "这组配置决定控制台如何执行重启，以及失败时如何兜底。",
      items: [
        {
          label: "当前策略",
          value: strategy.type,
          tone: mapStrategyTone(strategy.type),
          detail:
            strategy.type === "systemd"
              ? `systemd 服务：${strategy.serviceName}`
              : strategy.type === "custom_command"
                ? "已配置自定义命令。"
                : "仅生成人工重启指令。"
        },
        {
          label: "健康检查超时",
          value: `${Math.floor(strategy.healthCheckTimeoutMs / 1000)} 秒`,
          tone: "dark" as const,
          detail: "自动重启完成后，系统会在超时前尝试确认服务状态。"
        },
        {
          label: "最近更新",
          value: strategy.updatedAt,
          tone: "dark" as const,
          detail: "策略更新会写入审计时间线。"
        }
      ]
    };
    const operatorGroup = {
      title: "值班身份",
      copy: "单人值班模式下，这里定义审计和操作流里的默认操作人名称。",
      items: [
        {
          label: "当前值班人",
          value: operatorProfile.name,
          tone: "teal" as const,
          detail: "新的操作和审计记录会默认使用这个名字。"
        },
        {
          label: "最近更新",
          value: operatorProfile.updatedAt,
          tone: "dark" as const,
          detail: "名称修改后，历史记录不会被追改。"
        }
      ]
    };

    return SettingsConnectivityResponseSchema.parse({
      ok: true,
      requestId: createRequestId("settings"),
      data: {
        groups: [operatorGroup, strategyGroup, cliGroup, ...readModel.settingGroups]
      }
    });
  });

  app.addHook("onClose", async () => {
    stopGatewayChatBridge();
  });

  return app;
}

async function start() {
  const app = buildServer();
  const port = Number(process.env.PORT ?? 4311);
  const host = process.env.HOST ?? "127.0.0.1";

  try {
    await app.listen({ port, host });
  } catch (error) {
    app.log.error(error);
    process.exit(1);
  }
}

const entryHref = process.argv[1] ? pathToFileURL(process.argv[1]).href : null;

if (entryHref && import.meta.url === entryHref) {
  void start();
}
