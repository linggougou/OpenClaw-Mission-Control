import { useEffect, useState } from "react";
import {
  abortSessionRun as requestAbortSessionRun,
  resolveSessionApproval as requestResolveSessionApproval,
  sendSessionMessage as requestSendSessionMessage,
  startNewSession as requestStartNewSession
} from "../api";
import { getSessionApprovalState } from "../console-helpers";
import type {
  LiveSessionOutput,
  PendingSessionRun,
  SessionApprovalDecision,
  SessionApprovalDraftOverrides,
  SessionApprovalState,
  SessionApprovalResult,
  SessionRecord
} from "../console-types";
import { useSessionStream } from "./use-session-stream";
import type { SessionStreamEvent } from "@openclaw-mission-control/shared";

type UseSessionWorkflowOptions = {
  selectedSession: SessionRecord | null;
  selectedSessionId: string;
  sessionData: SessionRecord[];
  onRefreshConsole: () => Promise<void>;
  onOperationCreated: (operationId: string) => void;
  onSwitchSession: (sessionId: string) => void;
};

function getApprovalTopicLabel(approvalState: SessionApprovalState | null) {
  if (!approvalState) {
    return "会话确认";
  }

  const haystack = [approvalState.reason, approvalState.recommendation, approvalState.scope]
    .filter(Boolean)
    .join(" ");

  if (/导出|权限|目录|文件|路径/.test(haystack)) {
    return "导出 / 权限";
  }

  if (/重启|恢复|验证|上线|回退/.test(haystack)) {
    return "重启 / 验证";
  }

  if (/配置|发布|应用|草稿|revision/.test(haystack)) {
    return "配置 / 发布";
  }

  if (/审批|放行|驳回|策略|边界/.test(haystack)) {
    return "审批 / 策略";
  }

  return "会话确认";
}

function getApprovalFollowUp(decision: SessionApprovalDecision, topicLabel: string) {
  if (decision === "approved") {
    if (topicLabel === "导出 / 权限") {
      return "下一步：回会话确认导出结果，再决定要不要打开审计。";
    }

    if (topicLabel === "重启 / 验证") {
      return "下一步：盯恢复信号，必要时补一轮验证。";
    }

    return "下一步：继续看会话输出，必要时打开审计。";
  }

  if (topicLabel === "导出 / 权限") {
    return "下一步：补范围或权限说明，再回这里处理。";
  }

  return "下一步：补替代方案，再回这里处理。";
}

export function useSessionWorkflow({
  selectedSession,
  selectedSessionId,
  sessionData,
  onRefreshConsole,
  onOperationCreated,
  onSwitchSession
}: UseSessionWorkflowOptions) {
  const [composerMessage, setComposerMessage] = useState("");
  const [composerError, setComposerError] = useState<string | null>(null);
  const [composerNotice, setComposerNotice] = useState<string | null>(null);
  const [approvalScopeDraft, setApprovalScopeDraft] = useState("");
  const [approvalNoteDraft, setApprovalNoteDraft] = useState("");
  const [approvalActionError, setApprovalActionError] = useState<string | null>(null);
  const [approvalActionNotice, setApprovalActionNotice] = useState<string | null>(
    null
  );
  const [approvalBusySessionId, setApprovalBusySessionId] = useState<string | null>(
    null
  );
  const [approvalBusyDecision, setApprovalBusyDecision] =
    useState<SessionApprovalDecision | null>(null);
  const [isSubmittingMessage, setIsSubmittingMessage] = useState(false);
  const [isAbortingRun, setIsAbortingRun] = useState(false);
  const [isCreatingSession, setIsCreatingSession] = useState(false);
  const [pendingSessionRuns, setPendingSessionRuns] = useState<
    Record<string, PendingSessionRun>
  >({});
  const [liveSessionOutputs, setLiveSessionOutputs] = useState<
    Record<string, LiveSessionOutput>
  >({});

  const selectedSessionApproval = selectedSession
    ? getSessionApprovalState(selectedSession)
    : null;
  const currentPendingRun = selectedSession
    ? pendingSessionRuns[selectedSession.id] ?? null
    : null;
  const activeLiveOutput = selectedSession
    ? liveSessionOutputs[selectedSession.id] ?? null
    : null;

  const handleSessionStreamEvent = (payload: SessionStreamEvent) => {
    if (!selectedSession) {
      return;
    }

    if (payload.type === "chat" && payload.sessionId === selectedSession.id) {
      setLiveSessionOutputs((current) => ({
        ...current,
        [payload.sessionId]: {
          runId: payload.runId,
          state: payload.state,
          text:
            payload.text ??
            current[payload.sessionId]?.text ??
            (payload.state === "error"
              ? payload.errorMessage ?? ""
              : payload.state === "aborted"
                ? "当前回合已中止。"
                : ""),
          ...(payload.errorMessage ? { errorMessage: payload.errorMessage } : {}),
          ...(payload.stopReason ? { stopReason: payload.stopReason } : {})
        }
      }));

      if (payload.state === "error") {
        setComposerError(payload.errorMessage ?? "当前回合执行失败。");
      } else if (payload.state === "aborted") {
        setComposerNotice("当前回合已经停止，正在同步正式记录。");
      } else if (payload.state === "final") {
        setComposerNotice("当前回合已完成，正在同步正式记录。");
      }

      return;
    }

    if (payload.type === "session" && payload.sessionId === selectedSession.id) {
      void onRefreshConsole().finally(() => {
        setLiveSessionOutputs((current) => {
          if (!current[payload.sessionId]) {
            return current;
          }

          const nextOutputs = { ...current };
          delete nextOutputs[payload.sessionId];
          return nextOutputs;
        });
      });
      return;
    }

    if (payload.type === "removed") {
      setLiveSessionOutputs((current) => {
        if (!current[payload.sessionId]) {
          return current;
        }

        const nextOutputs = { ...current };
        delete nextOutputs[payload.sessionId];
        return nextOutputs;
      });
      return;
    }

    if (payload.type === "error") {
      setComposerError(payload.message);
    }
  };

  const { streamState: sessionStreamState } = useSessionStream({
    sessionId: selectedSession?.id ?? null,
    onEvent: handleSessionStreamEvent
  });

  const handleSendMessage = async () => {
    if (!selectedSession) {
      return;
    }

    const message = composerMessage.trim();

    if (!message) {
      setComposerError("请输入要发送到当前会话的内容。");
      return;
    }

    setIsSubmittingMessage(true);
    setComposerError(null);
    setComposerNotice(null);

    try {
      const result = await requestSendSessionMessage(selectedSession.id, {
        message
      });

      setPendingSessionRuns((current) => ({
        ...current,
        [selectedSession.id]: {
          runId: result.runId,
          sessionId: selectedSession.id,
          sessionKey: result.sessionKey,
          sentMessage: message,
          baselineUpdatedAtMs: selectedSession.updatedAtMs,
          startedAtMs: Date.now()
        }
      }));
      setComposerMessage("");
      setComposerNotice(
        result.operationId
          ? `消息已提交，已写入审计：${result.operationId}`
          : "消息已提交，控制台会继续刷新当前会话。"
      );
      await onRefreshConsole();
    } catch (error) {
      setComposerError(error instanceof Error ? error.message : "发送会话消息失败。");
    } finally {
      setIsSubmittingMessage(false);
    }
  };

  const handleAbortRun = async () => {
    if (!selectedSession || !currentPendingRun) {
      setComposerError("当前没有可中止的运行。");
      return;
    }

    setIsAbortingRun(true);
    setComposerError(null);
    setComposerNotice(null);

    try {
      const result = await requestAbortSessionRun(
        selectedSession.id,
        currentPendingRun.runId
      );

      setPendingSessionRuns((current) => {
        const nextRuns = { ...current };
        delete nextRuns[selectedSession.id];
        return nextRuns;
      });
      setComposerNotice(
        result.operationId
          ? `已记录中止操作：${result.operationId}`
          : result.aborted
            ? "已向 Gateway 发出中止请求。"
            : "当前回合已经结束，无需中止。"
      );
      await onRefreshConsole();
    } catch (error) {
      setComposerError(error instanceof Error ? error.message : "中止会话失败。");
    } finally {
      setIsAbortingRun(false);
    }
  };

  const handleStartNewSession = async () => {
    if (!selectedSession) {
      return;
    }

    setIsCreatingSession(true);
    setComposerError(null);
    setComposerNotice(null);

    try {
      const result = await requestStartNewSession(selectedSession.id);
      setPendingSessionRuns((current) => {
        const nextRuns = { ...current };
        delete nextRuns[selectedSession.id];
        return nextRuns;
      });
      await onRefreshConsole();
      onSwitchSession(result.sessionId);
      setComposerMessage("");
      setComposerNotice(
        result.operationId
          ? `已经开始新会话，已写入审计：${result.operationId}`
          : "已经开始新会话，当前上下文已切到新的 session。"
      );
    } catch (error) {
      setComposerError(error instanceof Error ? error.message : "开始新会话失败。");
    } finally {
      setIsCreatingSession(false);
    }
  };

  const handleResolveSessionApproval = async (
    session: SessionRecord,
    decision: SessionApprovalDecision,
    overrides?: SessionApprovalDraftOverrides
  ) => {
    const approvalState = getSessionApprovalState(session);
    const isSelectedSession = selectedSession?.id === session.id;
    const overrideScope = overrides?.scope?.trim();
    const overrideNote = overrides?.note?.trim();
    const scope = isSelectedSession
      ? overrideScope || approvalScopeDraft.trim() || approvalState?.scope || undefined
      : overrideScope || approvalState?.scope || undefined;
    const note = isSelectedSession
      ? overrideNote || approvalNoteDraft.trim() || undefined
      : overrideNote || undefined;

    setApprovalBusySessionId(session.id);
    setApprovalBusyDecision(decision);
    setApprovalActionError(null);
    setApprovalActionNotice(null);

    try {
      const result: SessionApprovalResult = await requestResolveSessionApproval(
        session.id,
        {
          decision,
          ...(scope ? { scope } : {}),
          ...(note ? { note } : {})
        }
      );

      onOperationCreated(result.operationId);
      const approvalTopicLabel = getApprovalTopicLabel(approvalState);
      setApprovalActionNotice(
        result.operationId
          ? `${result.message} 操作号：${result.operationId}。归类：${approvalTopicLabel}。${getApprovalFollowUp(
              decision,
              approvalTopicLabel
            )}`
          : `${result.message}。归类：${approvalTopicLabel}。${getApprovalFollowUp(
              decision,
              approvalTopicLabel
            )}`
      );

      if (isSelectedSession) {
        setApprovalScopeDraft(scope ?? approvalState?.scope ?? "");
        setApprovalNoteDraft("");
      }

      await onRefreshConsole();
    } catch (error) {
      setApprovalActionError(
        error instanceof Error ? error.message : "回写审批结论失败。"
      );
    } finally {
      setApprovalBusySessionId(null);
      setApprovalBusyDecision(null);
    }
  };

  useEffect(() => {
    setComposerMessage("");
    setComposerError(null);
    setComposerNotice(null);
  }, [selectedSessionId]);

  useEffect(() => {
    setApprovalActionError(null);
    setApprovalActionNotice(null);
    setApprovalNoteDraft("");
    setApprovalScopeDraft(selectedSessionApproval?.scope ?? "");
  }, [selectedSessionId]);

  useEffect(() => {
    const nextPendingRuns = { ...pendingSessionRuns };
    let hasChanges = false;
    let nextNotice: string | null = null;

    for (const [sessionId, pendingRun] of Object.entries(pendingSessionRuns)) {
      const session = sessionData.find((item) => item.id === sessionId);

      if (!session) {
        delete nextPendingRuns[sessionId];
        hasChanges = true;
        continue;
      }

      const lastMessage = session.messages[session.messages.length - 1];
      const hasFreshOutput =
        session.updatedAtMs > pendingRun.baselineUpdatedAtMs &&
        (lastMessage
          ? lastMessage.speaker !== "operator" ||
            lastMessage.body.trim() !== pendingRun.sentMessage.trim()
          : false);

      if (hasFreshOutput || session.statusLabel === "已中断") {
        delete nextPendingRuns[sessionId];
        hasChanges = true;

        if (sessionId === selectedSessionId) {
          nextNotice = hasFreshOutput
            ? "当前会话已收到新的智能体输出。"
            : "当前回合已经停止。";
        }
      }
    }

    if (hasChanges) {
      setPendingSessionRuns(nextPendingRuns);
    }

    if (nextNotice) {
      setComposerNotice(nextNotice);
    }
  }, [pendingSessionRuns, selectedSessionId, sessionData]);

  return {
    currentPendingRun,
    activeLiveOutput,
    sessionStreamState,
    isCreatingSession,
    isSubmittingMessage,
    isAbortingRun,
    composerError,
    composerNotice,
    composerMessage,
    approvalScopeDraft,
    approvalNoteDraft,
    approvalActionError,
    approvalActionNotice,
    approvalBusySessionId,
    approvalBusyDecision,
    setComposerMessage,
    setApprovalScopeDraft,
    setApprovalNoteDraft,
    handleSendMessage,
    handleAbortRun,
    handleStartNewSession,
    handleResolveSessionApproval
  };
}
