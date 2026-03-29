import { useEffect, useState } from "react";
import {
  applyAgentDraft as requestApplyAgentDraft,
  getAgentChangeState as requestGetAgentChangeState,
  getAgentDraftDiff as requestGetAgentDraftDiff,
  getAgentRevisionDetail as requestGetAgentRevisionDetail,
  patchAgentDraft as requestPatchAgentDraft,
  rollbackAgentRevision as requestRollbackAgentRevision,
  validateAgentDraft as requestValidateAgentDraft
} from "../api";
import type {
  AgentChangeState,
  AgentDiffResult,
  AgentDraftChanges,
  AgentRecord,
  AgentRevisionCompareMode,
  AgentRevisionDetail,
  AgentValidateResult
} from "../console-types";

type UseAgentChangeWorkflowOptions = {
  selectedAgent: AgentRecord | null;
  selectedAgentId: string;
  onRefreshConsole: () => Promise<void>;
  onOperationCreated: (operationId: string) => void;
};

export function useAgentChangeWorkflow({
  selectedAgent,
  selectedAgentId,
  onRefreshConsole,
  onOperationCreated
}: UseAgentChangeWorkflowOptions) {
  const [agentChangeState, setAgentChangeState] = useState<AgentChangeState | null>(
    null
  );
  const [agentDraftModel, setAgentDraftModel] = useState("");
  const [agentDraftWorkspace, setAgentDraftWorkspace] = useState("");
  const [agentDraftNotice, setAgentDraftNotice] = useState<string | null>(null);
  const [agentDraftError, setAgentDraftError] = useState<string | null>(null);
  const [agentValidateResult, setAgentValidateResult] =
    useState<AgentValidateResult | null>(null);
  const [agentDiffResult, setAgentDiffResult] = useState<AgentDiffResult | null>(null);
  const [isLoadingAgentChangeState, setIsLoadingAgentChangeState] = useState(false);
  const [isSavingAgentDraft, setIsSavingAgentDraft] = useState(false);
  const [isValidatingAgentDraft, setIsValidatingAgentDraft] = useState(false);
  const [isDiffingAgentDraft, setIsDiffingAgentDraft] = useState(false);
  const [isApplyingAgentDraft, setIsApplyingAgentDraft] = useState(false);
  const [isRollingBackAgentDraft, setIsRollingBackAgentDraft] = useState(false);
  const [selectedAgentRevisionId, setSelectedAgentRevisionId] =
    useState<string | null>(null);
  const [selectedAgentRevisionCompareMode, setSelectedAgentRevisionCompareMode] =
    useState<AgentRevisionCompareMode>("current");
  const [selectedAgentRevisionDetail, setSelectedAgentRevisionDetail] =
    useState<AgentRevisionDetail | null>(null);
  const [selectedAgentLiveRevisionDetail, setSelectedAgentLiveRevisionDetail] =
    useState<AgentRevisionDetail | null>(null);
  const [isLoadingAgentRevisionDetail, setIsLoadingAgentRevisionDetail] =
    useState(false);
  const [agentRevisionError, setAgentRevisionError] = useState<string | null>(null);

  const selectedAgentChangeState =
    selectedAgent && agentChangeState?.agentId === selectedAgent.id
      ? agentChangeState
      : null;

  async function loadAgentChangeWorkflow(
    agentId: string,
    options?: { silent?: boolean }
  ) {
    if (!options?.silent) {
      setIsLoadingAgentChangeState(true);
    }

    try {
      const state = await requestGetAgentChangeState(agentId);
      setAgentChangeState(state);
      return state;
    } finally {
      if (!options?.silent) {
        setIsLoadingAgentChangeState(false);
      }
    }
  }

  const buildDraftChangesFromForm = () => {
    if (!selectedAgent) {
      return null;
    }

    const normalizedModel = agentDraftModel.trim();
    const normalizedWorkspace = agentDraftWorkspace.trim();

    return {
      ...(normalizedModel !== selectedAgent.model ? { model: normalizedModel } : {}),
      ...(normalizedWorkspace !== selectedAgent.workspace
        ? { workspace: normalizedWorkspace }
        : {})
    } satisfies AgentDraftChanges;
  };

  const persistDraftFromForm = async () => {
    if (!selectedAgent) {
      return null;
    }

    const changes = buildDraftChangesFromForm();

    if (!changes || Object.keys(changes).length === 0) {
      setAgentDraftNotice("当前草稿与运行态一致，无需保存。");
      setAgentDraftError(null);
      return selectedAgentChangeState;
    }

    const baseRevisionId =
      selectedAgentChangeState?.draft?.baseRevisionId ??
      selectedAgentChangeState?.revisions[selectedAgentChangeState.revisions.length - 1]
        ?.revisionId;

    const updatedState = await requestPatchAgentDraft(selectedAgent.id, {
      ...(baseRevisionId ? { baseRevisionId } : {}),
      changes
    });

    setAgentChangeState(updatedState);
    setAgentDraftNotice(
      updatedState.draft
        ? `草稿已保存：${updatedState.draft.draftId}`
        : "草稿已清空，当前状态已与基线一致。"
    );
    setAgentDraftError(null);
    return updatedState;
  };

  const handleSaveAgentDraft = async () => {
    if (!selectedAgent) {
      return;
    }

    setIsSavingAgentDraft(true);
    setAgentDraftError(null);

    try {
      await persistDraftFromForm();
    } catch (error) {
      setAgentDraftError(error instanceof Error ? error.message : "保存草稿失败。");
    } finally {
      setIsSavingAgentDraft(false);
    }
  };

  const handleValidateAgentDraft = async () => {
    if (!selectedAgent) {
      return;
    }

    setIsValidatingAgentDraft(true);
    setAgentDraftError(null);

    try {
      const result = await requestValidateAgentDraft(selectedAgent.id);
      setAgentValidateResult(result);
      onOperationCreated(result.operationId);
      setAgentDraftNotice(
        result.valid
          ? `草稿校验通过：${result.operationId}，可以继续预览差异或执行应用。`
          : `草稿校验未通过：${result.operationId}，请先处理错误项。`
      );
    } catch (error) {
      setAgentDraftError(error instanceof Error ? error.message : "草稿校验失败。");
    } finally {
      setIsValidatingAgentDraft(false);
    }
  };

  const handleDiffAgentDraft = async () => {
    if (!selectedAgent) {
      return;
    }

    setIsDiffingAgentDraft(true);
    setAgentDraftError(null);

    try {
      const result = await requestGetAgentDraftDiff(selectedAgent.id);
      setAgentDiffResult(result);
      setAgentDraftNotice(
        result.changes.length > 0
          ? `已生成差异预览，变更字段 ${result.summary.changed} 项。`
          : "当前没有待应用差异。"
      );
    } catch (error) {
      setAgentDraftError(error instanceof Error ? error.message : "差异预览失败。");
    } finally {
      setIsDiffingAgentDraft(false);
    }
  };

  const handleApplyAgentDraft = async () => {
    if (!selectedAgent) {
      return;
    }

    setIsApplyingAgentDraft(true);
    setAgentDraftError(null);

    try {
      const latestState = await persistDraftFromForm();
      const draftId = latestState?.draft?.draftId;

      if (!draftId) {
        throw new Error("当前没有可应用的草稿。");
      }

      const result = await requestApplyAgentDraft(selectedAgent.id, {
        draftId,
        label: `值班台应用 ${selectedAgent.name}`,
        restartMode: "auto"
      });

      await onRefreshConsole();
      await loadAgentChangeWorkflow(selectedAgent.id, { silent: true });

      setAgentValidateResult(null);
      setAgentDiffResult(null);
      onOperationCreated(result.operationId);
      setSelectedAgentRevisionCompareMode("current");
      setSelectedAgentRevisionId(result.revisionId ?? null);
      setAgentDraftNotice(
        `应用成功：${result.operationId}${
          result.restartRequired ? "（建议立即做重启后验证）" : ""
        }`
      );
    } catch (error) {
      setAgentDraftError(error instanceof Error ? error.message : "应用草稿失败。");
    } finally {
      setIsApplyingAgentDraft(false);
    }
  };

  const handleRollbackAgent = async (targetRevisionId?: string) => {
    if (!selectedAgent || !selectedAgentChangeState) {
      return;
    }

    const revisions = selectedAgentChangeState.revisions;

    if (revisions.length < 2) {
      setAgentDraftError("当前没有可回滚的历史修订。");
      return;
    }

    const targetRevision = targetRevisionId
      ? revisions.find((revision) => revision.revisionId === targetRevisionId) ?? null
      : revisions[revisions.length - 2] ?? null;

    if (!targetRevision) {
      setAgentDraftError("当前没有可回滚的历史修订。");
      return;
    }

    setIsRollingBackAgentDraft(true);
    setAgentDraftError(null);

    try {
      const result = await requestRollbackAgentRevision(selectedAgent.id, {
        targetRevisionId: targetRevision.revisionId,
        reason: targetRevisionId
          ? `值班台回滚到 ${targetRevision.label}`
          : "值班台一键回滚"
      });

      await onRefreshConsole();
      await loadAgentChangeWorkflow(selectedAgent.id, { silent: true });

      setAgentValidateResult(null);
      setAgentDiffResult(null);
      onOperationCreated(result.operationId);
      setSelectedAgentRevisionCompareMode("current");
      setSelectedAgentRevisionId(result.revisionId);
      setAgentDraftNotice(
        `已回滚到 ${targetRevision.revisionId}，生成新修订 ${result.revisionId}。`
      );
    } catch (error) {
      setAgentDraftError(error instanceof Error ? error.message : "执行回滚失败。");
    } finally {
      setIsRollingBackAgentDraft(false);
    }
  };

  useEffect(() => {
    if (!selectedAgentId) {
      return;
    }

    setAgentDraftError(null);
    setAgentDraftNotice(null);
    setAgentValidateResult(null);
    setAgentDiffResult(null);
    setSelectedAgentRevisionId(null);
    setSelectedAgentRevisionCompareMode("current");
    setSelectedAgentRevisionDetail(null);
    setSelectedAgentLiveRevisionDetail(null);
    setAgentRevisionError(null);

    void loadAgentChangeWorkflow(selectedAgentId).catch((error) => {
      setAgentDraftError(
        error instanceof Error ? error.message : "读取智能体草稿状态失败。"
      );
    });
  }, [selectedAgentId]);

  useEffect(() => {
    if (!selectedAgent) {
      return;
    }

    const draftChanges = selectedAgentChangeState?.draft?.changes;
    setAgentDraftModel(draftChanges?.model ?? selectedAgent.model);
    setAgentDraftWorkspace(draftChanges?.workspace ?? selectedAgent.workspace);
  }, [
    selectedAgent?.id,
    selectedAgent?.model,
    selectedAgent?.workspace,
    selectedAgentChangeState?.draft?.draftId,
    selectedAgentChangeState?.draft?.updatedAt
  ]);

  useEffect(() => {
    const revisions = selectedAgentChangeState?.revisions ?? [];

    if (revisions.length === 0) {
      setSelectedAgentRevisionId(null);
      return;
    }

    const hasSelected =
      !!selectedAgentRevisionId &&
      revisions.some((revision) => revision.revisionId === selectedAgentRevisionId);

    if (!hasSelected) {
      setSelectedAgentRevisionId(revisions[revisions.length - 1]!.revisionId);
    }
  }, [
    selectedAgentChangeState?.agentId,
    selectedAgentChangeState?.revisions,
    selectedAgentRevisionId
  ]);

  useEffect(() => {
    if (!selectedAgent || !selectedAgentRevisionId) {
      setSelectedAgentRevisionDetail(null);
      setSelectedAgentLiveRevisionDetail(null);
      setAgentRevisionError(null);
      setIsLoadingAgentRevisionDetail(false);
      return;
    }

    let isCancelled = false;
    setAgentRevisionError(null);
    setIsLoadingAgentRevisionDetail(true);

    const loadRevisionContext = async () => {
      const detail = await requestGetAgentRevisionDetail(
        selectedAgent.id,
        selectedAgentRevisionId
      );

      if (isCancelled) {
        return;
      }

      setSelectedAgentRevisionDetail(detail);

      if (selectedAgentRevisionCompareMode === "current") {
        if (detail.currentRevisionId === detail.revision.revisionId) {
          setSelectedAgentLiveRevisionDetail(detail);
          return;
        }

        const liveDetail = await requestGetAgentRevisionDetail(
          selectedAgent.id,
          detail.currentRevisionId
        );

        if (!isCancelled) {
          setSelectedAgentLiveRevisionDetail(liveDetail);
        }

        return;
      }

      setSelectedAgentLiveRevisionDetail(null);
    };

    void loadRevisionContext()
      .catch((error) => {
        if (!isCancelled) {
          setAgentRevisionError(
            error instanceof Error ? error.message : "读取修订详情失败。"
          );
          setSelectedAgentRevisionDetail(null);
          setSelectedAgentLiveRevisionDetail(null);
        }
      })
      .finally(() => {
        if (!isCancelled) {
          setIsLoadingAgentRevisionDetail(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [selectedAgent?.id, selectedAgentRevisionId, selectedAgentRevisionCompareMode]);

  return {
    selectedAgentChangeState,
    isLoadingAgentChangeState,
    agentDraftModel,
    agentDraftWorkspace,
    agentDraftNotice,
    agentDraftError,
    agentValidateResult,
    agentDiffResult,
    isSavingAgentDraft,
    isValidatingAgentDraft,
    isDiffingAgentDraft,
    isApplyingAgentDraft,
    isRollingBackAgentDraft,
    selectedAgentRevisionId,
    selectedAgentRevisionCompareMode,
    selectedAgentRevisionDetail,
    selectedAgentLiveRevisionDetail,
    isLoadingAgentRevisionDetail,
    agentRevisionError,
    setSelectedAgentRevisionId,
    setSelectedAgentRevisionCompareMode,
    setAgentDraftModel,
    setAgentDraftWorkspace,
    handleSaveAgentDraft,
    handleValidateAgentDraft,
    handleDiffAgentDraft,
    handleApplyAgentDraft,
    handleRollbackAgent
  };
}
