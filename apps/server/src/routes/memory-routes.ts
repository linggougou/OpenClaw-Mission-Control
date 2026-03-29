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
  reuseOperationSteps
} from "../app/server-utils.js";

export default async function registerMemoryRoutes(app: FastifyInstance) {
  const memoryClient = getMemoryClient();
  const loadAgentById = async (agentId: string) => {
    const readModel = await loadReadModel();
    return readModel.agents.find((agent) => agent.id === agentId) ?? null;
  };
  const sendMemoryError = (
    reply: { code(statusCode: number): { send(payload: { ok: false; message: string }): unknown } },
    error: unknown,
    fallbackMessage: string
  ) =>
    reply.code(502).send({
      ok: false,
      message: error instanceof Error ? error.message : fallbackMessage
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
}
