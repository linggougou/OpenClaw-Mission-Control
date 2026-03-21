import { useEffect, useState } from "react";
import {
  getApprovalSettings as requestApprovalSettings,
  getCliPathSettings as requestCliPathSettings,
  restartAgent as requestRestartAgent,
  updateApprovalSettings as requestUpdateApprovalSettings,
  updateCliPathSettings as requestUpdateCliPathSettings,
  updateOperatorProfile as requestUpdateOperatorProfile,
  updateRestartStrategy as requestUpdateRestartStrategy,
  verifyAgentRestart as requestVerifyAgentRestart
} from "../api";
import { getRestartStrategyLabel } from "../console-helpers";
import type {
  ApprovalHistoryEntry,
  ApprovalRule,
  ApprovalTemplate,
  CliPathSettings
} from "@openclaw-mission-control/shared";
import type {
  AgentRecord,
  OperatorProfile,
  RestartStrategy,
  RestartStrategyType,
  RestartVerificationResult
} from "../console-types";

type UseSettingsWorkflowOptions = {
  selectedAgent: AgentRecord | null;
  operatorProfile: OperatorProfile | null;
  restartStrategy: RestartStrategy | null;
  setOperatorProfile: (profile: OperatorProfile) => void;
  setRestartStrategy: (strategy: RestartStrategy) => void;
  onRefreshConsole: () => Promise<void>;
  onOperationCreated: (operationId: string) => void;
};

export function useSettingsWorkflow({
  selectedAgent,
  operatorProfile,
  restartStrategy,
  setOperatorProfile,
  setRestartStrategy,
  onRefreshConsole,
  onOperationCreated
}: UseSettingsWorkflowOptions) {
  const [operatorNameInput, setOperatorNameInput] = useState("");
  const [isSavingOperatorProfile, setIsSavingOperatorProfile] = useState(false);
  const [operatorProfileError, setOperatorProfileError] = useState<string | null>(
    null
  );
  const [operatorProfileNotice, setOperatorProfileNotice] = useState<string | null>(
    null
  );
  const [restartTypeInput, setRestartTypeInput] =
    useState<RestartStrategyType>("manual");
  const [restartServiceInput, setRestartServiceInput] = useState("");
  const [restartCommandInput, setRestartCommandInput] = useState("");
  const [restartTimeoutInput, setRestartTimeoutInput] = useState("45");
  const [isSavingRestartStrategy, setIsSavingRestartStrategy] = useState(false);
  const [restartStrategyError, setRestartStrategyError] = useState<string | null>(
    null
  );
  const [restartStrategyNotice, setRestartStrategyNotice] = useState<string | null>(
    null
  );
  const [approvalTemplates, setApprovalTemplates] = useState<ApprovalTemplate[]>([]);
  const [approvalHistory, setApprovalHistory] = useState<ApprovalHistoryEntry[]>([]);
  const [approvalRules, setApprovalRules] = useState<ApprovalRule[]>([]);
  const [isSavingApprovalSettings, setIsSavingApprovalSettings] = useState(false);
  const [approvalSettingsError, setApprovalSettingsError] = useState<string | null>(
    null
  );
  const [approvalSettingsNotice, setApprovalSettingsNotice] = useState<string | null>(
    null
  );
  const [cliPathSettings, setCliPathSettings] = useState<CliPathSettings | null>(null);
  const [cliPathInput, setCliPathInput] = useState("");
  const [isSavingCliPathSettings, setIsSavingCliPathSettings] = useState(false);
  const [cliPathSettingsError, setCliPathSettingsError] = useState<string | null>(
    null
  );
  const [cliPathSettingsNotice, setCliPathSettingsNotice] = useState<string | null>(
    null
  );
  const [isRestartingAgent, setIsRestartingAgent] = useState(false);
  const [isVerifyingRestart, setIsVerifyingRestart] = useState(false);
  const [latestRestartOperationId, setLatestRestartOperationId] =
    useState<string | null>(null);
  const [latestRestartVerification, setLatestRestartVerification] =
    useState<RestartVerificationResult | null>(null);
  const [restartActionError, setRestartActionError] = useState<string | null>(null);
  const [restartActionNotice, setRestartActionNotice] = useState<string | null>(
    null
  );

  useEffect(() => {
    if (!restartStrategy) {
      return;
    }

    setRestartTypeInput(restartStrategy.type);
    setRestartServiceInput(restartStrategy.serviceName ?? "");
    setRestartCommandInput(restartStrategy.command ?? "");
    setRestartTimeoutInput(
      `${Math.max(5, Math.floor(restartStrategy.healthCheckTimeoutMs / 1000))}`
    );
  }, [restartStrategy?.updatedAt]);

  useEffect(() => {
    if (!operatorProfile) {
      return;
    }

    setOperatorNameInput(operatorProfile.name);
  }, [operatorProfile?.updatedAt]);

  useEffect(() => {
    let active = true;

    void Promise.all([requestApprovalSettings(), requestCliPathSettings()])
      .then(([settings, cliPath]) => {
        if (!active) {
          return;
        }

        setApprovalTemplates(settings.templates);
        setApprovalHistory(settings.history);
        setApprovalRules(settings.rules ?? []);
        setCliPathSettings(cliPath);
        setCliPathInput(cliPath.cliPath ?? "");
      })
      .catch((error) => {
        if (!active) {
          return;
        }

        const message = error instanceof Error ? error.message : "读取设置失败。";
        setApprovalSettingsError(message);
        setCliPathSettingsError(message);
      });

    return () => {
      active = false;
    };
  }, []);

  const resetRestartFeedback = () => {
    setLatestRestartOperationId(null);
    setLatestRestartVerification(null);
    setRestartActionError(null);
    setRestartActionNotice(null);
  };

  const handleAddApprovalTemplate = () => {
    setApprovalSettingsError(null);
    setApprovalSettingsNotice(null);
    setApprovalTemplates((current) => [
      ...current,
      {
        id: `approval_tpl_draft_${Date.now()}`,
        label: "",
        scope: "",
        note: "",
        usageCount: 0,
        updatedAt: new Date().toISOString()
      }
    ]);
  };

  const handleChangeApprovalTemplate = (
    templateId: string,
    field: "label" | "scope" | "note",
    value: string
  ) => {
    setApprovalSettingsError(null);
    setApprovalSettingsNotice(null);
    setApprovalTemplates((current) =>
      current.map((template) =>
        template.id === templateId ? { ...template, [field]: value } : template
      )
    );
  };

  const handleRemoveApprovalTemplate = (templateId: string) => {
    setApprovalSettingsError(null);
    setApprovalSettingsNotice(null);
    setApprovalTemplates((current) =>
      current.filter((template) => template.id !== templateId)
    );
  };

  const handleSaveApprovalSettings = async () => {
    const normalizedTemplates = approvalTemplates.map((template) => ({
      ...(template.id.startsWith("approval_tpl_draft_") ? {} : { id: template.id }),
      label: template.label.trim(),
      scope: template.scope.trim(),
      note: template.note.trim()
    }));
    const normalizedRules = approvalRules.map((rule) => ({
      ...(rule.id.startsWith("approval_rule_draft_") ? {} : { id: rule.id }),
      label: rule.label.trim(),
      topic: rule.topic,
      decision: rule.decision,
      scope: rule.scope.trim(),
      note: rule.note.trim()
    }));

    if (normalizedTemplates.some((template) => !template.label || !template.scope || !template.note)) {
      setApprovalSettingsError("模板名称、审批范围和说明都要填写。");
      return;
    }

    if (
      normalizedRules.some(
        (rule) => !rule.label || !rule.scope || !rule.note
      )
    ) {
      setApprovalSettingsError("规则名称、推荐范围和推荐说明都要填写。");
      return;
    }

    setIsSavingApprovalSettings(true);
    setApprovalSettingsError(null);
    setApprovalSettingsNotice(null);

    try {
      const updated = await requestUpdateApprovalSettings({
        templates: normalizedTemplates,
        rules: normalizedRules
      });

      setApprovalTemplates(updated.templates);
      setApprovalHistory(updated.history);
      setApprovalRules(updated.rules ?? []);
      setApprovalSettingsNotice(
        `审批模板与规则已更新，共 ${updated.templates.length} 条模板、${(updated.rules ?? []).length} 条规则。`
      );
      await onRefreshConsole();
    } catch (error) {
      setApprovalSettingsError(
        error instanceof Error ? error.message : "更新审批模板失败。"
      );
    } finally {
      setIsSavingApprovalSettings(false);
    }
  };

  const handleSaveCliPathSettings = async () => {
    const trimmedPath = cliPathInput.trim();

    setIsSavingCliPathSettings(true);
    setCliPathSettingsError(null);
    setCliPathSettingsNotice(null);

    try {
      const updated = await requestUpdateCliPathSettings({
        cliPath: trimmedPath ? trimmedPath : null
      });

      setCliPathSettings(updated);
      setCliPathInput(updated.cliPath ?? "");
      setCliPathSettingsNotice(
        updated.cliPath
          ? "已保存 CLI 路径，后续优先使用这条路径。"
          : "已清空保存的 CLI 路径，后续回到自动探测。"
      );
      await onRefreshConsole();
    } catch (error) {
      setCliPathSettingsError(
        error instanceof Error ? error.message : "更新 CLI 路径失败。"
      );
    } finally {
      setIsSavingCliPathSettings(false);
    }
  };

  const handleAddApprovalRule = () => {
    setApprovalSettingsError(null);
    setApprovalSettingsNotice(null);
    setApprovalRules((current) => [
      ...current,
      {
        id: `approval_rule_draft_${Date.now()}`,
        label: "",
        topic: "general",
        decision: "approved",
        scope: "",
        note: "",
        updatedAt: new Date().toISOString()
      }
    ]);
  };

  const handleChangeApprovalRule = (
    ruleId: string,
    field: "label" | "topic" | "decision" | "scope" | "note",
    value: string
  ) => {
    setApprovalSettingsError(null);
    setApprovalSettingsNotice(null);
    setApprovalRules((current) =>
      current.map((rule) => {
        if (rule.id !== ruleId) {
          return rule;
        }

        if (field === "topic") {
          return { ...rule, topic: value as ApprovalRule["topic"] };
        }

        if (field === "decision") {
          return { ...rule, decision: value as ApprovalRule["decision"] };
        }

        return { ...rule, [field]: value };
      })
    );
  };

  const handleRemoveApprovalRule = (ruleId: string) => {
    setApprovalSettingsError(null);
    setApprovalSettingsNotice(null);
    setApprovalRules((current) => current.filter((rule) => rule.id !== ruleId));
  };

  const handleSaveRestartStrategy = async () => {
    const timeoutSeconds = Number.parseInt(restartTimeoutInput.trim(), 10);

    if (!Number.isFinite(timeoutSeconds) || timeoutSeconds < 5) {
      setRestartStrategyError("健康检查超时至少为 5 秒。");
      return;
    }

    if (restartTypeInput === "systemd" && !restartServiceInput.trim()) {
      setRestartStrategyError("systemd 策略必须填写服务名。");
      return;
    }

    if (restartTypeInput === "custom_command" && !restartCommandInput.trim()) {
      setRestartStrategyError("自定义策略必须填写命令。");
      return;
    }

    setIsSavingRestartStrategy(true);
    setRestartStrategyError(null);
    setRestartStrategyNotice(null);

    try {
      const updated = await requestUpdateRestartStrategy({
        type: restartTypeInput,
        ...(restartServiceInput.trim()
          ? { serviceName: restartServiceInput.trim() }
          : {}),
        ...(restartCommandInput.trim() ? { command: restartCommandInput.trim() } : {}),
        healthCheckTimeoutMs: timeoutSeconds * 1000
      });

      setRestartStrategy(updated);
      setRestartStrategyNotice(`重启策略已更新为 ${getRestartStrategyLabel(updated.type)}。`);
      await onRefreshConsole();
    } catch (error) {
      setRestartStrategyError(error instanceof Error ? error.message : "更新重启策略失败。");
    } finally {
      setIsSavingRestartStrategy(false);
    }
  };

  const handleSaveOperatorProfile = async () => {
    const name = operatorNameInput.trim();

    if (!name) {
      setOperatorProfileError("请输入值班人名称。");
      return;
    }

    setIsSavingOperatorProfile(true);
    setOperatorProfileError(null);
    setOperatorProfileNotice(null);

    try {
      const updated = await requestUpdateOperatorProfile({
        name
      });

      setOperatorProfile(updated);
      setOperatorProfileNotice(`当前默认操作人已更新为 ${updated.name}。`);
      await onRefreshConsole();
    } catch (error) {
      setOperatorProfileError(
        error instanceof Error ? error.message : "更新值班人名称失败。"
      );
    } finally {
      setIsSavingOperatorProfile(false);
    }
  };

  const handleRestartAgent = async (mode: "auto" | "manual") => {
    if (!selectedAgent) {
      return;
    }

    setIsRestartingAgent(true);
    setRestartActionError(null);
    setRestartActionNotice(null);
    setLatestRestartVerification(null);

    try {
      const result = await requestRestartAgent(selectedAgent.id, {
        mode,
        reason: "值班台执行重启"
      });
      onOperationCreated(result.operationId);
      setLatestRestartOperationId(result.operationId);

      if (result.status === "failed") {
        setRestartActionError(`${result.message}（${result.operationId}）`);
      } else {
        setRestartActionNotice(`${result.message}（${result.operationId}）`);
      }

      await onRefreshConsole();
    } catch (error) {
      setRestartActionError(error instanceof Error ? error.message : "执行重启失败。");
    } finally {
      setIsRestartingAgent(false);
    }
  };

  const handleVerifyRestart = async () => {
    if (!selectedAgent) {
      return;
    }

    setIsVerifyingRestart(true);
    setRestartActionError(null);
    setRestartActionNotice(null);

    try {
      const result = await requestVerifyAgentRestart(selectedAgent.id, {
        ...(latestRestartOperationId
          ? { restartOperationId: latestRestartOperationId }
          : {})
      });

      onOperationCreated(result.operationId);
      setLatestRestartOperationId(result.operationId);
      setLatestRestartVerification(result);

      if (result.status === "failed") {
        setRestartActionError(`${result.message}（${result.operationId}）`);
      } else {
        setRestartActionNotice(`${result.message}（${result.operationId}）`);
      }

      await onRefreshConsole();
    } catch (error) {
      setRestartActionError(
        error instanceof Error ? error.message : "执行重启后验证失败。"
      );
    } finally {
      setIsVerifyingRestart(false);
    }
  };

  return {
    operatorNameInput,
    setOperatorNameInput,
    isSavingOperatorProfile,
    operatorProfileError,
    operatorProfileNotice,
    restartTypeInput,
    setRestartTypeInput,
    restartServiceInput,
    setRestartServiceInput,
    restartCommandInput,
    setRestartCommandInput,
    restartTimeoutInput,
    setRestartTimeoutInput,
    isSavingRestartStrategy,
    restartStrategyError,
    restartStrategyNotice,
    approvalTemplates,
    approvalHistory,
    approvalRules,
    isSavingApprovalSettings,
    approvalSettingsError,
    approvalSettingsNotice,
    cliPathSettings,
    cliPathInput,
    setCliPathInput,
    isSavingCliPathSettings,
    cliPathSettingsError,
    cliPathSettingsNotice,
    isRestartingAgent,
    isVerifyingRestart,
    latestRestartVerification,
    restartActionError,
    restartActionNotice,
    resetRestartFeedback,
    handleAddApprovalTemplate,
    handleChangeApprovalTemplate,
    handleRemoveApprovalTemplate,
    handleAddApprovalRule,
    handleChangeApprovalRule,
    handleRemoveApprovalRule,
    handleSaveApprovalSettings,
    handleSaveCliPathSettings,
    handleSaveRestartStrategy,
    handleSaveOperatorProfile,
    handleRestartAgent,
    handleVerifyRestart
  };
}
