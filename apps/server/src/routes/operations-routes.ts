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
import type { FastifyInstance } from "fastify";
import {
  appendAuditEvent,
  appendOperationRecord,
  buildApprovalDecisionMessage,
  buildApprovalReasonText,
  createRequestId,
  filterAuditEvents,
  filterOperations,
  getCurrentOperatorName,
  getOpenClawBinSourceLabel,
  getQueueStateTone,
  getApprovalDecisionMeta,
  mapRestartResultMeta,
  mapSendStatusResult,
  mapStrategyTone,
  normalizeMultiValue,
  paginateItems,
  reuseOperationSteps,
  defaultConsoleActor
} from "../app/server-utils.js";

export default async function registerOperationsRoutes(app: FastifyInstance) {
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
}
