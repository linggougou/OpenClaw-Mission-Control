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

export default async function registerSessionRoutes(app: FastifyInstance) {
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
}
