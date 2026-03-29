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

export default async function registerAgentRoutes(app: FastifyInstance) {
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
}
