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

export default async function registerSettingsRoutes(app: FastifyInstance) {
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
}
