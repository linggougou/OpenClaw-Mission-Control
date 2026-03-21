import { useEffect, useRef, useState } from "react";
import {
  healthyStatuses,
  viewMeta
} from "./console-constants";
import { getSessionApprovalState } from "./console-helpers";
import { useAgentChangeWorkflow } from "./hooks/use-agent-change-workflow";
import { useAuditSelection } from "./hooks/use-audit-selection";
import { useAuditFeed } from "./hooks/use-audit-feed";
import { useConsoleBootstrap } from "./hooks/use-console-bootstrap";
import { useConsoleFilters } from "./hooks/use-console-filters";
import { useConsoleNavigation } from "./hooks/use-console-navigation";
import { useConsoleStream } from "./hooks/use-console-stream";
import { useMemoryConsole } from "./hooks/use-memory-console";
import { useOperationStream } from "./hooks/use-operation-stream";
import { useOperationFeed } from "./hooks/use-operation-feed";
import { useSessionWorkflow } from "./hooks/use-session-workflow";
import { useSettingsWorkflow } from "./hooks/use-settings-workflow";
import type { ViewKey } from "./console-types";
import { ConsoleShell } from "./console-shell";
import { ConsoleTopbarActions } from "./console-topbar-actions";
import { ConsoleStageView } from "./views/console-stage-view";

export default function App() {
  const [activeView, setActiveView] = useState<ViewKey>("command-deck");
  const [selectedAgentId, setSelectedAgentId] = useState<string>("");
  const [selectedSessionId, setSelectedSessionId] = useState<string>("");
  const [latestOperationId, setLatestOperationId] = useState<string | null>(null);
  const refreshConsoleFromStreamRef = useRef<(() => void) | null>(null);
  const consoleRealtimeEnabled =
    activeView === "command-deck" || activeView === "queue" || activeView === "agents";
  const {
    statusFilter,
    setStatusFilter,
    auditKindFilter,
    setAuditKindFilter,
    auditResultFilter,
    setAuditResultFilter,
    auditTargetQuery,
    setAuditTargetQuery,
    logAgentFilter,
    setLogAgentFilter,
    auditPage,
    setAuditPage,
    operationTypeFilter,
    setOperationTypeFilter,
    operationStatusFilter,
    setOperationStatusFilter,
    operationQuery,
    setOperationQuery,
    operationPage,
    setOperationPage,
    goPrevAuditPage,
    goNextAuditPage,
    goPrevOperationPage,
    goNextOperationPage
  } = useConsoleFilters();

  const {
    auditEvents,
    auditPagination,
    isLoadingAuditPage,
    loadAuditTimeline
  } = useAuditFeed({
    page: auditPage,
    kind: auditKindFilter,
    result: auditResultFilter,
    query: auditTargetQuery,
    agentId: logAgentFilter,
    syncPage: setAuditPage
  });

  const {
    operationEvents,
    operationPagination,
    isLoadingOperationPage,
    loadOperationFeed
  } = useOperationFeed({
    page: operationPage,
    type: operationTypeFilter,
    status: operationStatusFilter,
    query: operationQuery,
    agentId: logAgentFilter,
    syncPage: setOperationPage
  });

  const {
    agentMemory,
    isLoadingAgentMemory,
    agentMemoryError,
    setAgentMemoryError,
    selectedRecallId,
    setSelectedRecallId,
    agentRecallDetail,
    isLoadingAgentRecall,
    agentRecallError,
    memoryOverview,
    isLoadingMemoryOverview,
    memoryOverviewError,
    memoryHealth,
    isLoadingMemoryHealth,
    memoryHealthError,
    memorySearchQuery,
    setMemorySearchQuery,
    memorySearchData,
    isSearchingMemory,
    memorySearchError,
    pendingPromotions,
    isLoadingPendingPromotions,
    pendingPromotionsError,
    reviewedPromotions,
    isLoadingReviewedPromotions,
    reviewedPromotionsError,
    selectedPromotionKey,
    setSelectedPromotionKey,
    selectedPromotionDetail,
    isLoadingPromotionDetail,
    promotionDetailError,
    promotionReviewError,
    promotionReviewNotice,
    promotionReviewBusyKey,
    loadAgentMemoryView,
    loadMemoryOverview,
    loadMemoryHealth,
    handleMemorySearch,
    reviewPromotion,
    refreshDocsMemory,
    resetAgentMemoryContext
  } = useMemoryConsole({
    activeView
  });

  const { streamState: consoleStreamState } = useConsoleStream({
    enabled: consoleRealtimeEnabled,
    onRefreshSignal: () => {
      refreshConsoleFromStreamRef.current?.();
    }
  });

  const refreshConsoleSidecars = async (memoryAgentId?: string) => {
    await Promise.all([
      loadAuditTimeline({ silent: true }),
      loadOperationFeed({ silent: true }),
      loadMemoryOverview({ silent: true }).catch(() => {
        // Memory remains optional while the Hub is still partial.
      }),
      loadMemoryHealth({ silent: true }).catch(() => {
        // Memory health remains optional while the Hub is still partial.
      }),
      ...(memoryAgentId
        ? [
            loadAgentMemoryView(memoryAgentId, { silent: true }).catch(() => {
              // Keep the rest of the console refresh healthy even if memory is partial.
            })
          ]
        : [])
    ]);
  };

  const {
    summaryData,
    agentData,
    sessionData,
    auditPreviewData,
    settingData,
    operatorProfile,
    setOperatorProfile,
    restartStrategy,
    setRestartStrategy,
    isLoading,
    isRefreshing,
    isAutoRefreshing,
    loadError,
    lastUpdatedAt,
    autoRefreshPauseReason,
    isOnline,
    loadConsoleData
  } = useConsoleBootstrap({
    selectedAgentId,
    onRefreshSidecars: refreshConsoleSidecars,
    autoRefreshEnabled:
      (activeView === "command-deck" ||
        activeView === "queue" ||
        activeView === "agents") &&
      consoleStreamState !== "live",
    autoRefreshIntervalMs:
      activeView === "command-deck" || activeView === "queue" ? 10_000 : 20_000
  });

  useEffect(() => {
    refreshConsoleFromStreamRef.current = () => {
      void loadConsoleData({ refresh: true, background: true });
    };
  }, [loadConsoleData]);

  useEffect(() => {
    void loadConsoleData();
  }, []);

  useEffect(() => {
    if (agentData.length === 0) {
      return;
    }

    if (!agentData.some((agent) => agent.id === selectedAgentId)) {
      setSelectedAgentId(agentData[0]!.id);
    }
  }, [agentData, selectedAgentId]);

  useEffect(() => {
    if (sessionData.length === 0) {
      return;
    }

    if (!sessionData.some((session) => session.id === selectedSessionId)) {
      const firstSession = sessionData[0]!;
      setSelectedSessionId(firstSession.id);
      setSelectedAgentId(firstSession.agentId);
    }
  }, [sessionData, selectedSessionId]);

  useEffect(() => {
    if (!selectedAgentId) {
      return;
    }

    resetAgentMemoryContext();
    setLatestOperationId(null);
    resetRestartFeedback();

    void loadAgentMemoryView(selectedAgentId).catch((error) => {
      setAgentMemoryError(
        error instanceof Error ? error.message : "读取智能体记忆视图失败。"
      );
    });
  }, [selectedAgentId]);

  const agents = agentData;
  const sessions = sessionData;
  const previewAuditEvents = auditPreviewData;
  const settingGroups = settingData;
  const systemSignals = summaryData?.systemSignals ?? [];
  const incidentQueue = summaryData?.incidentQueue ?? [];
  const watchList = summaryData?.watchList ?? [];
  const releaseQueue = summaryData?.releaseQueue ?? [];
  const isBootstrapping = isLoading && !summaryData;

  const defaultAgent = agents[0] ?? null;
  const defaultSession = sessions[0] ?? null;
  const selectedAgent =
    agents.find((agent) => agent.id === selectedAgentId) ?? defaultAgent;
  const selectedSession =
    sessions.find((session) => session.id === selectedSessionId) ?? defaultSession;
  const {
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
  } = useSettingsWorkflow({
    selectedAgent,
    operatorProfile,
    restartStrategy,
    setOperatorProfile,
    setRestartStrategy,
    onRefreshConsole: () => loadConsoleData({ refresh: true }),
    onOperationCreated: setLatestOperationId
  });
  const {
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
  } = useSessionWorkflow({
    selectedSession,
    selectedSessionId,
    sessionData,
    onRefreshConsole: () => loadConsoleData({ refresh: true }),
    onOperationCreated: setLatestOperationId,
    onSwitchSession: setSelectedSessionId
  });
  const {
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
  } = useAgentChangeWorkflow({
    selectedAgent,
    selectedAgentId,
    onRefreshConsole: () => loadConsoleData({ refresh: true }),
    onOperationCreated: setLatestOperationId
  });
  const {
    selectedAuditEventKey,
    selectedOperationId,
    selectedRevisionDetail,
    isLoadingSelectedRevision,
    selectedRevisionError,
    setSelectedAuditEventKey,
    loadSelectedRevisionDetail,
    openAuditView,
    handleClearAuditFilters,
    handleSelectAuditEvent,
    handleSelectOperation
  } = useAuditSelection({
    auditEvents,
    operationEvents,
    setLogAgentFilter,
    setSelectedAgentId,
    setAuditKindFilter,
    setAuditResultFilter,
    setOperationTypeFilter,
    setOperationStatusFilter,
    setAuditPage,
    setOperationPage,
    setOperationQuery,
    setAuditTargetQuery,
    setActiveView
  });
  const {
    openTarget,
    openAgentDetail,
    openMemoryActionTarget,
    openAgentSession
  } = useConsoleNavigation({
    agents,
    sessions,
    setSelectedAgentId,
    setSelectedSessionId,
    setActiveView
  });

  const healthyCount = agents.filter((agent) =>
    healthyStatuses.includes(agent.status)
  ).length;
  const attentionCount = agents.length - healthyCount;
  const firstSession = sessions[0] ?? null;
  const firstAttentionAgent =
    agents.find((agent) => !healthyStatuses.includes(agent.status)) ?? agents[0] ?? null;
  const firstIncident = incidentQueue[0] ?? null;
  const approvalBlockedSessions = sessions.filter(
    (session) => getSessionApprovalState(session)?.status === "blocked"
  );
  const approvalBlockedAgents = agents.filter(
    (agent) =>
      agent.releaseStage.includes("审批") ||
      agent.summary.includes("审批") ||
      agent.riskNote.includes("审批")
  );
  const releaseCandidates = agents.filter((agent) =>
    ["pending-apply", "restarting", "config-error"].includes(agent.status)
  );
  const queuePendingCount =
    incidentQueue.length +
    approvalBlockedSessions.length +
    approvalBlockedAgents.length +
    releaseCandidates.length;
  const selectedAgentMemory =
    selectedAgent && agentMemory?.agentId === selectedAgent.id ? agentMemory : null;
  const selectedAgentRecall =
    selectedRecallId && agentRecallDetail?.recallId === selectedRecallId
      ? agentRecallDetail
      : null;

  const topbarMeta = viewMeta[activeView];
  const topbarEyebrow = topbarMeta.eyebrow;
  const topbarTitle =
    activeView === "agent-detail" && selectedAgent
      ? `${selectedAgent.name} · ${topbarMeta.title}`
      : topbarMeta.title;
  const topbarDescription =
    activeView === "agent-detail" && selectedAgent
      ? `当前选中 ${selectedAgent.id}，优先核对期望态、观察态和待处理动作。`
      : topbarMeta.description;
  const topbarSyncLabel = loadError
    ? "同步异常"
    : !isOnline
      ? "已离线，等待恢复"
      : consoleRealtimeEnabled && consoleStreamState === "live"
        ? "实时订阅中"
        : consoleRealtimeEnabled && consoleStreamState === "connecting"
          ? "连接实时总线中"
          : consoleRealtimeEnabled && consoleStreamState === "fallback"
            ? "实时总线异常，已回退轮询"
      : autoRefreshPauseReason === "hidden"
        ? "窗口隐藏，暂停后台同步"
      : isRefreshing
      ? "手动同步中"
      : isAutoRefreshing
        ? "后台刷新中"
        : "数据已同步";
  const topbarSyncTime = lastUpdatedAt
    ? new Intl.DateTimeFormat("zh-CN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
      }).format(new Date(lastUpdatedAt))
    : "等待首轮同步";
  const topbarSyncTone = loadError
    ? "error"
    : !isOnline
      ? "amber"
      : consoleRealtimeEnabled && consoleStreamState === "fallback"
        ? "amber"
        : consoleRealtimeEnabled && consoleStreamState === "live"
          ? "teal"
      : autoRefreshPauseReason === "hidden"
        ? "amber"
      : isRefreshing || isAutoRefreshing
      ? "busy"
      : "ready";

  const {
    detail: selectedOperationDetail,
    streamState: selectedOperationStreamState,
    error: operationDetailError,
    isLoading: isLoadingOperationDetail
  } = useOperationStream({
    operationId: selectedOperationId,
    invalidPayloadMessage: "操作流水事件格式不合法。",
    parseErrorMessage: "解析操作流水失败。",
    disconnectedMessage: "操作流水连接中断，正在重试。"
  });

  const {
    detail: latestOperationDetail,
    streamState: latestOperationStreamState,
    error: latestOperationError
  } = useOperationStream({
    operationId: latestOperationId,
    invalidPayloadMessage: "最近操作事件格式不合法。",
    parseErrorMessage: "解析最近操作失败。",
    disconnectedMessage: "最近操作连接中断，正在重试。",
    onTerminalOperation: () => {
      void loadConsoleData({ refresh: true });
    }
  });

  useEffect(() => {
    return loadSelectedRevisionDetail(
      selectedOperationDetail?.agentId,
      selectedOperationDetail?.revisionId
    );
  }, [selectedOperationDetail?.agentId, selectedOperationDetail?.revisionId]);

  const errorBanner = loadError ? (
    <section className="panel-card notice-card error">
      <div className="panel-header">
        <div>
          <p className="panel-title">控制台数据同步失败</p>
          <p className="panel-copy">
            {loadError} 当前不会回退到示例数据，只展示真实读取失败后的状态。
          </p>
        </div>
        <button
          className="action-button secondary small"
          onClick={() => void loadConsoleData({ refresh: true })}
          type="button"
        >
          重试
        </button>
      </div>
    </section>
  ) : null;

  return (
    <ConsoleShell
      activeView={activeView}
      incidentCount={incidentQueue.length}
      releaseCount={releaseQueue.length}
      healthyCount={healthyCount}
      topbarEyebrow={topbarEyebrow}
      topbarTitle={topbarTitle}
      topbarDescription={topbarDescription}
      topbarStatus={
        <div className="sync-strip">
          <span className={`sync-pill ${topbarSyncTone}`}>{topbarSyncLabel}</span>
          <span className="sync-copy">最近同步：{topbarSyncTime}</span>
        </div>
      }
      refreshDisabled={isLoading || isRefreshing}
      refreshLabel={isRefreshing ? "同步中..." : "刷新数据"}
      onRefresh={() => void loadConsoleData({ refresh: true })}
      onNavigate={setActiveView}
      topbarActions={
        <ConsoleTopbarActions
          activeView={activeView}
          selectedAgent={selectedAgent}
          setActiveView={setActiveView}
          setMemorySearchQuery={setMemorySearchQuery}
          onSearchMemoryReset={() => void handleMemorySearch("")}
          onRefreshDocsMemory={() => void refreshDocsMemory()}
          onOpenAgentSession={openAgentSession}
          onOpenAudit={openAuditView}
          onOpenAgentDetail={openAgentDetail}
        />
      }
      errorBanner={errorBanner}
    >
      <ConsoleStageView
        activeView={activeView}
        isBootstrapping={isBootstrapping}
        agents={agents}
        sessions={sessions}
        systemSignals={systemSignals}
        incidentQueue={incidentQueue}
        watchList={watchList}
        releaseQueue={releaseQueue}
        previewAuditEvents={previewAuditEvents}
        healthyCount={healthyCount}
        attentionCount={attentionCount}
        isAutoRefreshing={isAutoRefreshing}
        lastUpdatedAt={lastUpdatedAt}
        firstSession={firstSession}
        firstIncident={firstIncident}
        firstAttentionAgent={firstAttentionAgent}
        queuePendingCount={queuePendingCount}
        approvalBlockedSessions={approvalBlockedSessions}
        approvalBlockedAgents={approvalBlockedAgents}
        releaseCandidates={releaseCandidates}
        selectedAgent={selectedAgent}
        selectedAgentId={selectedAgentId}
        statusFilter={statusFilter}
        selectedAgentChangeState={selectedAgentChangeState}
        selectedAgentMemory={selectedAgentMemory}
        selectedAgentRecall={selectedAgentRecall}
        selectedRecallId={selectedRecallId}
        latestOperationId={latestOperationId}
        latestOperationDetail={latestOperationDetail}
        latestOperationStreamState={latestOperationStreamState}
        latestOperationError={latestOperationError}
        latestRestartVerification={latestRestartVerification}
        restartStrategy={restartStrategy}
        restartActionError={restartActionError}
        restartActionNotice={restartActionNotice}
        isRestartingAgent={isRestartingAgent}
        isVerifyingRestart={isVerifyingRestart}
        isLoadingAgentMemory={isLoadingAgentMemory}
        agentMemoryError={agentMemoryError}
        isLoadingAgentRecall={isLoadingAgentRecall}
        agentRecallError={agentRecallError}
        isLoadingAgentChangeState={isLoadingAgentChangeState}
        selectedAgentRevisionId={selectedAgentRevisionId}
        selectedAgentRevisionCompareMode={selectedAgentRevisionCompareMode}
        selectedAgentRevisionDetail={selectedAgentRevisionDetail}
        selectedAgentLiveRevisionDetail={selectedAgentLiveRevisionDetail}
        isLoadingAgentRevisionDetail={isLoadingAgentRevisionDetail}
        agentRevisionError={agentRevisionError}
        agentDraftError={agentDraftError}
        agentDraftNotice={agentDraftNotice}
        agentDraftModel={agentDraftModel}
        agentDraftWorkspace={agentDraftWorkspace}
        isSavingAgentDraft={isSavingAgentDraft}
        isValidatingAgentDraft={isValidatingAgentDraft}
        isDiffingAgentDraft={isDiffingAgentDraft}
        isApplyingAgentDraft={isApplyingAgentDraft}
        isRollingBackAgentDraft={isRollingBackAgentDraft}
        agentValidateResult={agentValidateResult}
        agentDiffResult={agentDiffResult}
        selectedSession={selectedSession}
        currentPendingRun={currentPendingRun}
        activeLiveOutput={activeLiveOutput}
        sessionStreamState={sessionStreamState}
        isCreatingSession={isCreatingSession}
        isSubmittingMessage={isSubmittingMessage}
        isAbortingRun={isAbortingRun}
        composerError={composerError}
        composerNotice={composerNotice}
        composerMessage={composerMessage}
        approvalScopeDraft={approvalScopeDraft}
        approvalNoteDraft={approvalNoteDraft}
        approvalActionError={approvalActionError}
        approvalActionNotice={approvalActionNotice}
        approvalBusySessionId={approvalBusySessionId}
        approvalBusyDecision={approvalBusyDecision}
        memoryOverview={memoryOverview}
        isLoadingMemoryOverview={isLoadingMemoryOverview}
        memoryOverviewError={memoryOverviewError}
        memoryHealth={memoryHealth}
        isLoadingMemoryHealth={isLoadingMemoryHealth}
        memoryHealthError={memoryHealthError}
        pendingPromotions={pendingPromotions}
        isLoadingPendingPromotions={isLoadingPendingPromotions}
        pendingPromotionsError={pendingPromotionsError}
        reviewedPromotions={reviewedPromotions}
        isLoadingReviewedPromotions={isLoadingReviewedPromotions}
        reviewedPromotionsError={reviewedPromotionsError}
        selectedPromotionKey={selectedPromotionKey}
        selectedPromotionDetail={selectedPromotionDetail}
        isLoadingPromotionDetail={isLoadingPromotionDetail}
        promotionDetailError={promotionDetailError}
        promotionReviewError={promotionReviewError}
        promotionReviewNotice={promotionReviewNotice}
        promotionReviewBusyKey={promotionReviewBusyKey}
        memorySearchData={memorySearchData}
        memorySearchQuery={memorySearchQuery}
        isSearchingMemory={isSearchingMemory}
        memorySearchError={memorySearchError}
        auditEvents={auditEvents}
        auditPagination={auditPagination}
        auditKindFilter={auditKindFilter}
        auditResultFilter={auditResultFilter}
        auditTargetQuery={auditTargetQuery}
        logAgentFilter={logAgentFilter}
        operationEvents={operationEvents}
        operationPagination={operationPagination}
        operationTypeFilter={operationTypeFilter}
        operationStatusFilter={operationStatusFilter}
        operationQuery={operationQuery}
        selectedAuditEventKey={selectedAuditEventKey}
        selectedOperationId={selectedOperationId}
        selectedOperationDetail={selectedOperationDetail}
        selectedOperationStreamState={selectedOperationStreamState}
        selectedRevisionDetail={selectedRevisionDetail}
        isLoadingAuditPage={isLoadingAuditPage}
        isLoadingOperationPage={isLoadingOperationPage}
        isLoadingOperationDetail={isLoadingOperationDetail}
        isLoadingSelectedRevision={isLoadingSelectedRevision}
        operationDetailError={operationDetailError}
        selectedRevisionError={selectedRevisionError}
        operatorProfile={operatorProfile}
        operatorProfileError={operatorProfileError}
        operatorProfileNotice={operatorProfileNotice}
        operatorNameInput={operatorNameInput}
        isSavingOperatorProfile={isSavingOperatorProfile}
        restartTypeInput={restartTypeInput}
        restartServiceInput={restartServiceInput}
        restartCommandInput={restartCommandInput}
        restartTimeoutInput={restartTimeoutInput}
        isSavingRestartStrategy={isSavingRestartStrategy}
        restartStrategyError={restartStrategyError}
        restartStrategyNotice={restartStrategyNotice}
        approvalTemplates={approvalTemplates}
        approvalHistory={approvalHistory}
        approvalRules={approvalRules}
        isSavingApprovalSettings={isSavingApprovalSettings}
        approvalSettingsError={approvalSettingsError}
        approvalSettingsNotice={approvalSettingsNotice}
        cliPathSettings={cliPathSettings}
        cliPathInput={cliPathInput}
        isSavingCliPathSettings={isSavingCliPathSettings}
        cliPathSettingsError={cliPathSettingsError}
        cliPathSettingsNotice={cliPathSettingsNotice}
        settingGroups={settingGroups}
        onOpenQueue={() => setActiveView("queue")}
        onOpenAgents={() => setActiveView("agents")}
        onOpenTarget={openTarget}
        onOpenAudit={openAuditView}
        onOpenAgentDetail={openAgentDetail}
        onOpenSettings={() => setActiveView("settings")}
        onResolveSessionApproval={(
          session: (typeof sessions)[number],
          decision: "approved" | "rejected"
        ) =>
          void handleResolveSessionApproval(session, decision)
        }
        onStatusFilterChange={setStatusFilter}
        onOpenAgentSession={openAgentSession}
        onSelectRecall={setSelectedRecallId}
        onRollbackAgent={(targetRevisionId?: string) =>
          void handleRollbackAgent(targetRevisionId)
        }
        onSelectRevision={setSelectedAgentRevisionId}
        onRevisionCompareModeChange={setSelectedAgentRevisionCompareMode}
        onAgentDraftModelChange={setAgentDraftModel}
        onAgentDraftWorkspaceChange={setAgentDraftWorkspace}
        onSaveAgentDraft={() => void handleSaveAgentDraft()}
        onValidateAgentDraft={() => void handleValidateAgentDraft()}
        onDiffAgentDraft={() => void handleDiffAgentDraft()}
        onApplyAgentDraft={() => void handleApplyAgentDraft()}
        onRestartAgent={(mode: "auto" | "manual") => void handleRestartAgent(mode)}
        onVerifyRestart={() => void handleVerifyRestart()}
        onSelectSession={(session: (typeof sessions)[number]) => {
          setSelectedSessionId(session.id);
          setSelectedAgentId(session.agentId);
        }}
        onRefreshSessions={() => void loadConsoleData({ refresh: true })}
        onStartNewSession={() => void handleStartNewSession()}
        onApprovalScopeChange={setApprovalScopeDraft}
        onApprovalNoteChange={setApprovalNoteDraft}
        onComposerMessageChange={setComposerMessage}
        onSendMessage={() => void handleSendMessage()}
        onAbortRun={() => void handleAbortRun()}
        onMemorySearchQueryChange={setMemorySearchQuery}
        onSearchMemory={() => void handleMemorySearch()}
        onReviewPromotion={(
          promotionKey: string,
          decision: "approved" | "rejected",
          comment?: string
        ) =>
          void reviewPromotion({
            promotionKey,
            decision,
            ...(comment?.trim() ? { comment: comment.trim() } : {})
          }).catch(() => {
            // Error state is handled inside the memory console hook.
          })
        }
        onSelectPromotion={setSelectedPromotionKey}
        onResetSearch={() => {
          setMemorySearchQuery("");
          void handleMemorySearch("");
        }}
        onOpenMemoryActionTarget={openMemoryActionTarget}
        onAddApprovalTemplate={handleAddApprovalTemplate}
        onChangeApprovalTemplate={handleChangeApprovalTemplate}
        onRemoveApprovalTemplate={handleRemoveApprovalTemplate}
        onAddApprovalRule={handleAddApprovalRule}
        onChangeApprovalRule={handleChangeApprovalRule}
        onRemoveApprovalRule={handleRemoveApprovalRule}
        onSaveApprovalSettings={() => void handleSaveApprovalSettings()}
        onCliPathChange={setCliPathInput}
        onSaveCliPathSettings={() => void handleSaveCliPathSettings()}
        onLogAgentFilterChange={setLogAgentFilter}
        onClearFilters={handleClearAuditFilters}
        onAuditKindFilterChange={setAuditKindFilter}
        onAuditResultFilterChange={setAuditResultFilter}
        onAuditTargetQueryChange={setAuditTargetQuery}
        onPrevAuditPage={goPrevAuditPage}
        onNextAuditPage={() => goNextAuditPage(auditPagination)}
        onSelectAuditEvent={handleSelectAuditEvent}
        onOperationTypeFilterChange={setOperationTypeFilter}
        onOperationStatusFilterChange={setOperationStatusFilter}
        onOperationQueryChange={setOperationQuery}
        onPrevOperationPage={goPrevOperationPage}
        onNextOperationPage={() => goNextOperationPage(operationPagination)}
        onSelectOperation={handleSelectOperation}
        onFocusAgentRecords={setLogAgentFilter}
        onFocusLinkedEvent={setSelectedAuditEventKey}
        onOperatorNameChange={setOperatorNameInput}
        onSaveOperatorProfile={() => void handleSaveOperatorProfile()}
        onRestartTypeChange={setRestartTypeInput}
        onRestartServiceChange={setRestartServiceInput}
        onRestartCommandChange={setRestartCommandInput}
        onRestartTimeoutChange={setRestartTimeoutInput}
        onSaveRestartStrategy={() => void handleSaveRestartStrategy()}
      />
    </ConsoleShell>
  );
}
