import { lazy, Suspense, type ComponentProps } from "react";
import { ToneChip } from "../console-chips";
import type { AuditOpenOptions } from "../hooks/use-audit-selection";
import type { ViewKey } from "../console-types";
import { CommandDeckView } from "./command-deck-view";

const LazyAgentDetailView = lazy(() =>
  import("./agent-detail-view").then((module) => ({ default: module.AgentDetailView }))
);
const LazyAgentsView = lazy(() =>
  import("./agents-view").then((module) => ({ default: module.AgentsView }))
);
const LazyAuditView = lazy(() =>
  import("./audit-view").then((module) => ({ default: module.AuditView }))
);
const LazyDocsMemoryView = lazy(() =>
  import("./docs-memory-view").then((module) => ({ default: module.DocsMemoryView }))
);
const LazyDailyDigestView = lazy(() =>
  import("./daily-digest-view").then((module) => ({ default: module.DailyDigestView }))
);
const LazyQueueView = lazy(() =>
  import("./queue-view").then((module) => ({ default: module.QueueView }))
);
const LazyTeamConsoleView = lazy(() =>
  import("./team-console-view").then((module) => ({ default: module.TeamConsoleView }))
);
const LazySessionsView = lazy(() =>
  import("./sessions-view").then((module) => ({ default: module.SessionsView }))
);
const LazySettingsView = lazy(() =>
  import("./settings-view").then((module) => ({ default: module.SettingsView }))
);

type CommandDeckStageProps = Omit<ComponentProps<typeof CommandDeckView>, "onOpenAudit">;
type QueueStageProps = Omit<
  ComponentProps<typeof LazyQueueView>,
  | "onOpenAudit"
  | "teamWorkflowLanes"
  | "isTransitioningQueueTask"
  | "queueTaskTransitionTaskId"
  | "queueTaskTransitionTargetState"
  | "queueTaskTransitionNotice"
  | "queueTaskTransitionError"
>;
type AgentsStageProps = ComponentProps<typeof LazyAgentsView>;
type AgentDetailStageProps = Omit<
  ComponentProps<typeof LazyAgentDetailView>,
  "onOpenAudit" | "selectedAgent"
>;
type DocsMemoryStageProps = ComponentProps<typeof LazyDocsMemoryView>;
type DailyDigestStageProps = ComponentProps<typeof LazyDailyDigestView>;
type TeamConsoleStageProps = ComponentProps<typeof LazyTeamConsoleView>;
type SessionsStageProps = Omit<
  ComponentProps<typeof LazySessionsView>,
  "onOpenAudit" | "selectedSession"
>;
type AuditStageProps = ComponentProps<typeof LazyAuditView>;
type SettingsStageProps = ComponentProps<typeof LazySettingsView>;

type OpenAuditHandler = (options?: AuditOpenOptions) => void;

type ConsoleStageViewProps = {
  activeView: ViewKey;
  isBootstrapping: boolean;
  queuePendingCount: number;
  queueTaskTransitionTaskId: string | null;
  onOpenAudit: OpenAuditHandler;
  selectedAgent: ComponentProps<typeof LazyAgentsView>["selectedAgent"];
  selectedSession: ComponentProps<typeof LazySessionsView>["selectedSession"] | null;
  selectedTeamLaneId: string;
  selectedTeamFocus: ComponentProps<typeof LazyTeamConsoleView>["selectedTeamFocus"];
} & CommandDeckStageProps &
  QueueStageProps &
  AgentsStageProps &
  AgentDetailStageProps &
  DailyDigestStageProps &
  DocsMemoryStageProps &
  TeamConsoleStageProps &
  SessionsStageProps &
  AuditStageProps &
  SettingsStageProps;

function DataStateView({
  title,
  copy,
  actionLabel
}: {
  title: string;
  copy: string;
  actionLabel?: string;
}) {
  return (
    <div className="view-stack">
      <section className="panel-card emphasis-card notice-card">
        <div className="panel-header">
          <div>
            <p className="panel-title">{title}</p>
            <p className="panel-copy">{copy}</p>
          </div>
          {actionLabel ? <ToneChip tone="amber" label={actionLabel} /> : null}
        </div>
      </section>
    </div>
  );
}

export function ConsoleStageView(props: ConsoleStageViewProps) {
  if (props.isBootstrapping) {
    return (
      <DataStateView
        title="正在同步控制台数据"
        copy="正在从服务端读取系统、智能体、会话、审计和设置状态。"
        actionLabel="同步中"
      />
    );
  }

  switch (props.activeView) {
    case "command-deck":
      return (
        <CommandDeckView
          agents={props.agents}
          sessions={props.sessions}
          systemSignals={props.systemSignals}
          incidentQueue={props.incidentQueue}
          watchList={props.watchList}
          releaseQueue={props.releaseQueue}
          previewAuditEvents={props.previewAuditEvents}
          healthyCount={props.healthyCount}
          attentionCount={props.attentionCount}
          isAutoRefreshing={props.isAutoRefreshing}
          lastUpdatedAt={props.lastUpdatedAt}
          firstSession={props.firstSession}
          firstIncident={props.firstIncident}
          firstAttentionAgent={props.firstAttentionAgent}
          onOpenQueue={props.onOpenQueue}
          onOpenAgents={props.onOpenAgents}
          onOpenTarget={props.onOpenTarget}
          onOpenAudit={props.onOpenAudit}
          onOpenAgentDetail={props.onOpenAgentDetail}
          onOpenSettings={props.onOpenSettings}
        />
      );
    case "queue":
      return (
        <Suspense
          fallback={
            <DataStateView
              title="正在加载待办台"
              copy="这个视图稍大，先把需要的面板单独拉取。"
              actionLabel="加载中"
            />
          }
        >
          <LazyQueueView
            agents={props.agents}
            incidentQueue={props.incidentQueue}
            approvalBlockedSessions={props.approvalBlockedSessions}
            approvalBlockedAgents={props.approvalBlockedAgents}
            approvalRules={props.approvalRules}
            approvalHistory={props.approvalHistory}
            releaseCandidates={props.releaseCandidates}
            watchList={props.watchList}
            releaseQueue={props.releaseQueue}
            queuePendingCount={props.queuePendingCount}
            isAutoRefreshing={props.isAutoRefreshing}
            lastUpdatedAt={props.lastUpdatedAt}
            approvalActionError={props.approvalActionError}
            approvalActionNotice={props.approvalActionNotice}
            approvalBusySessionId={props.approvalBusySessionId}
            approvalBusyDecision={props.approvalBusyDecision}
            teamWorkflowLanes={props.teamWorkflow?.lanes ?? []}
            isTransitioningQueueTask={props.isTransitioningTeamTask}
            queueTaskTransitionTaskId={props.queueTaskTransitionTaskId}
            queueTaskTransitionTargetState={props.teamTaskTransitionTargetState}
            queueTaskTransitionNotice={props.teamTaskTransitionNotice}
            queueTaskTransitionError={props.teamTaskTransitionError}
            onOpenAudit={props.onOpenAudit}
            onOpenAgents={props.onOpenAgents}
            onOpenTarget={props.onOpenTarget}
            onOpenAgentDetail={props.onOpenAgentDetail}
            onOpenTeamLane={props.onOpenTeamLane}
            onOpenTeamTask={props.onOpenTeamTask}
            onTransitionQueueTaskState={props.onTransitionQueueTaskState}
            onResolveSessionApproval={props.onResolveSessionApproval}
          />
        </Suspense>
      );
    case "agents":
      return (
        <Suspense
          fallback={
            <DataStateView
              title="正在加载智能体页"
              copy="先把智能体列表单独拉取。"
              actionLabel="加载中"
            />
          }
        >
          <LazyAgentsView
            agents={props.agents}
            selectedAgent={props.selectedAgent}
            selectedAgentId={props.selectedAgentId}
            statusFilter={props.statusFilter}
            onStatusFilterChange={props.onStatusFilterChange}
            onOpenAgentDetail={props.onOpenAgentDetail}
            onOpenAgentSession={props.onOpenAgentSession}
          />
        </Suspense>
      );
    case "team":
      return (
        <Suspense
          fallback={
            <DataStateView
              title="正在加载指挥台"
              copy="团队看板和记忆面板单独加载，先别急。"
              actionLabel="加载中"
            />
          }
        >
          <LazyTeamConsoleView
            agents={props.agents}
            sessions={props.sessions}
            previewAuditEvents={props.previewAuditEvents}
            memoryOverview={props.memoryOverview}
            isLoadingMemoryOverview={props.isLoadingMemoryOverview}
            memoryOverviewError={props.memoryOverviewError}
            memoryHealth={props.memoryHealth}
            isLoadingMemoryHealth={props.isLoadingMemoryHealth}
            memoryHealthError={props.memoryHealthError}
            pendingPromotions={props.pendingPromotions}
            isLoadingPendingPromotions={props.isLoadingPendingPromotions}
            pendingPromotionsError={props.pendingPromotionsError}
            reviewedPromotions={props.reviewedPromotions}
            isLoadingReviewedPromotions={props.isLoadingReviewedPromotions}
            reviewedPromotionsError={props.reviewedPromotionsError}
            teamWorkflow={props.teamWorkflow}
            isLoadingTeamWorkflow={props.isLoadingTeamWorkflow}
            teamWorkflowError={props.teamWorkflowError}
            latestTeamSmokeResult={props.latestTeamSmokeResult}
            isLoadingLatestTeamSmokeResult={props.isLoadingLatestTeamSmokeResult}
            latestTeamSmokeResultError={props.latestTeamSmokeResultError}
            recentTeamSmokeReports={props.recentTeamSmokeReports}
            isLoadingRecentTeamSmokeReports={props.isLoadingRecentTeamSmokeReports}
            recentTeamSmokeReportsError={props.recentTeamSmokeReportsError}
            selectedTeamLaneDetail={props.selectedTeamLaneDetail}
            isLoadingTeamLaneDetail={props.isLoadingTeamLaneDetail}
            teamLaneDetailError={props.teamLaneDetailError}
            selectedTeamTask={props.selectedTeamTask}
            selectedTeamTaskDetail={props.selectedTeamTaskDetail}
            isLoadingTeamTaskDetail={props.isLoadingTeamTaskDetail}
            teamTaskDetailError={props.teamTaskDetailError}
            isTransitioningTeamTask={props.isTransitioningTeamTask}
            teamTaskTransitionTargetState={props.teamTaskTransitionTargetState}
            teamTaskTransitionNotice={props.teamTaskTransitionNotice}
            teamTaskTransitionError={props.teamTaskTransitionError}
            onOpenQueue={props.onOpenQueue}
            onOpenAgents={props.onOpenAgents}
            onOpenAgentDetail={props.onOpenAgentDetail}
            onOpenAgentSession={props.onOpenAgentSession}
            onOpenAudit={props.onOpenAudit}
            onOpenMemoryActionTarget={props.onOpenMemoryActionTarget}
            selectedTeamLaneId={props.selectedTeamLaneId}
            selectedTeamFocus={props.selectedTeamFocus}
            onSelectTeamTask={props.onSelectTeamTask}
            onTransitionTeamTaskState={props.onTransitionTeamTaskState}
            onSelectTeamLane={props.onSelectTeamLane}
            onSelectTeamFocus={props.onSelectTeamFocus}
          />
        </Suspense>
      );
    case "agent-detail":
      if (!props.selectedAgent) {
        return (
          <DataStateView
            title="智能体详情暂不可用"
            copy="还没有同步到可查看的智能体数据。"
          />
        );
      }

      return (
        <Suspense
          fallback={
            <DataStateView
              title="正在加载智能体详情"
              copy="修订、草稿和重启面板单独加载。"
              actionLabel="加载中"
            />
          }
        >
          <LazyAgentDetailView
            selectedAgent={props.selectedAgent}
            selectedAgentChangeState={props.selectedAgentChangeState}
            selectedAgentMemory={props.selectedAgentMemory}
            selectedAgentRecall={props.selectedAgentRecall}
            selectedRecallId={props.selectedRecallId}
            latestOperationId={props.latestOperationId}
            latestOperationDetail={props.latestOperationDetail}
            latestOperationStreamState={props.latestOperationStreamState}
            latestOperationError={props.latestOperationError}
            latestRestartVerification={props.latestRestartVerification}
            restartStrategy={props.restartStrategy}
            restartActionError={props.restartActionError}
            restartActionNotice={props.restartActionNotice}
            isRestartingAgent={props.isRestartingAgent}
            isVerifyingRestart={props.isVerifyingRestart}
            isLoadingAgentMemory={props.isLoadingAgentMemory}
            agentMemoryError={props.agentMemoryError}
            isLoadingAgentRecall={props.isLoadingAgentRecall}
            agentRecallError={props.agentRecallError}
            isLoadingAgentChangeState={props.isLoadingAgentChangeState}
            selectedAgentRevisionId={props.selectedAgentRevisionId}
            selectedAgentRevisionCompareMode={props.selectedAgentRevisionCompareMode}
            selectedAgentRevisionDetail={props.selectedAgentRevisionDetail}
            selectedAgentLiveRevisionDetail={props.selectedAgentLiveRevisionDetail}
            isLoadingAgentRevisionDetail={props.isLoadingAgentRevisionDetail}
            agentRevisionError={props.agentRevisionError}
            agentDraftError={props.agentDraftError}
            agentDraftNotice={props.agentDraftNotice}
            agentDraftModel={props.agentDraftModel}
            agentDraftWorkspace={props.agentDraftWorkspace}
            isSavingAgentDraft={props.isSavingAgentDraft}
            isValidatingAgentDraft={props.isValidatingAgentDraft}
            isDiffingAgentDraft={props.isDiffingAgentDraft}
            isApplyingAgentDraft={props.isApplyingAgentDraft}
            isRollingBackAgentDraft={props.isRollingBackAgentDraft}
            agentValidateResult={props.agentValidateResult}
            agentDiffResult={props.agentDiffResult}
            onSelectRecall={props.onSelectRecall}
            onOpenTarget={props.onOpenTarget}
            onOpenAgentSession={props.onOpenAgentSession}
            onOpenAudit={props.onOpenAudit}
            onRollbackAgent={props.onRollbackAgent}
            onSelectRevision={props.onSelectRevision}
            onRevisionCompareModeChange={props.onRevisionCompareModeChange}
            onAgentDraftModelChange={props.onAgentDraftModelChange}
            onAgentDraftWorkspaceChange={props.onAgentDraftWorkspaceChange}
            onSaveAgentDraft={props.onSaveAgentDraft}
            onValidateAgentDraft={props.onValidateAgentDraft}
            onDiffAgentDraft={props.onDiffAgentDraft}
            onApplyAgentDraft={props.onApplyAgentDraft}
            onRestartAgent={props.onRestartAgent}
            onVerifyRestart={props.onVerifyRestart}
          />
        </Suspense>
      );
    case "digest":
      return (
        <Suspense
          fallback={
            <DataStateView
              title="正在加载日报归档"
              copy="归档目录和正文分开读取，先把版面搭起来。"
              actionLabel="加载中"
            />
          }
        >
          <LazyDailyDigestView
            digestArchives={props.digestArchives}
            isLoadingDigestArchives={props.isLoadingDigestArchives}
            digestArchivesError={props.digestArchivesError}
            selectedDigestId={props.selectedDigestId}
            selectedDigestDetail={props.selectedDigestDetail}
            isLoadingDigestDetail={props.isLoadingDigestDetail}
            digestDetailError={props.digestDetailError}
            onSelectDigest={props.onSelectDigest}
            onRefreshDigests={props.onRefreshDigests}
          />
        </Suspense>
      );
    case "docs-memory":
      return (
        <Suspense
          fallback={
            <DataStateView
              title="正在加载记忆总览"
              copy="记忆、检索和待处理项目分开拉取。"
              actionLabel="加载中"
            />
          }
        >
          <LazyDocsMemoryView
            memoryOverview={props.memoryOverview}
            isLoadingMemoryOverview={props.isLoadingMemoryOverview}
            memoryOverviewError={props.memoryOverviewError}
            memoryHealth={props.memoryHealth}
            isLoadingMemoryHealth={props.isLoadingMemoryHealth}
            memoryHealthError={props.memoryHealthError}
            pendingPromotions={props.pendingPromotions}
            isLoadingPendingPromotions={props.isLoadingPendingPromotions}
            pendingPromotionsError={props.pendingPromotionsError}
            reviewedPromotions={props.reviewedPromotions}
            isLoadingReviewedPromotions={props.isLoadingReviewedPromotions}
            reviewedPromotionsError={props.reviewedPromotionsError}
            selectedPromotionKey={props.selectedPromotionKey}
            selectedPromotionDetail={props.selectedPromotionDetail}
            isLoadingPromotionDetail={props.isLoadingPromotionDetail}
            promotionDetailError={props.promotionDetailError}
            promotionReviewError={props.promotionReviewError}
            promotionReviewNotice={props.promotionReviewNotice}
            promotionReviewBusyKey={props.promotionReviewBusyKey}
            memorySearchData={props.memorySearchData}
            memorySearchQuery={props.memorySearchQuery}
            isSearchingMemory={props.isSearchingMemory}
            memorySearchError={props.memorySearchError}
            onMemorySearchQueryChange={props.onMemorySearchQueryChange}
            onSearchMemory={props.onSearchMemory}
            onReviewPromotion={props.onReviewPromotion}
            onSelectPromotion={props.onSelectPromotion}
            onResetSearch={props.onResetSearch}
            onOpenTarget={props.onOpenTarget}
            onOpenMemoryActionTarget={props.onOpenMemoryActionTarget}
          />
        </Suspense>
      );
    case "sessions":
      if (!props.selectedSession) {
        return (
          <DataStateView
            title="会话中心暂不可用"
            copy="还没有同步到可查看的会话数据。"
          />
        );
      }

      return (
        <Suspense
          fallback={
            <DataStateView
              title="正在加载会话中心"
              copy="会话、消息和审批台分开拉取。"
              actionLabel="加载中"
            />
          }
        >
          <LazySessionsView
            agents={props.agents}
            sessions={props.sessions}
            selectedSession={props.selectedSession}
            currentPendingRun={props.currentPendingRun}
            activeLiveOutput={props.activeLiveOutput}
            sessionStreamState={props.sessionStreamState}
            isCreatingSession={props.isCreatingSession}
            isSubmittingMessage={props.isSubmittingMessage}
            isAbortingRun={props.isAbortingRun}
            composerError={props.composerError}
            composerNotice={props.composerNotice}
            composerMessage={props.composerMessage}
            approvalScopeDraft={props.approvalScopeDraft}
            approvalNoteDraft={props.approvalNoteDraft}
            approvalActionError={props.approvalActionError}
            approvalActionNotice={props.approvalActionNotice}
            approvalBusySessionId={props.approvalBusySessionId}
            approvalBusyDecision={props.approvalBusyDecision}
            onSelectSession={props.onSelectSession}
            onRefreshSessions={props.onRefreshSessions}
            onStartNewSession={props.onStartNewSession}
            onOpenAudit={props.onOpenAudit}
            onApprovalScopeChange={props.onApprovalScopeChange}
            onApprovalNoteChange={props.onApprovalNoteChange}
            onResolveSessionApproval={props.onResolveSessionApproval}
            onComposerMessageChange={props.onComposerMessageChange}
            onSendMessage={props.onSendMessage}
            onAbortRun={props.onAbortRun}
            onOpenAgentDetail={props.onOpenAgentDetail}
          />
        </Suspense>
      );
    case "audit":
      return (
        <Suspense
          fallback={
            <DataStateView
              title="正在加载审计台"
              copy="审计事件、操作流水和详情分开拉取。"
              actionLabel="加载中"
            />
          }
        >
          <LazyAuditView
            agents={props.agents}
            sessions={props.sessions}
            selectedAgent={props.selectedAgent}
            selectedAgentChangeState={props.selectedAgentChangeState}
            auditEvents={props.auditEvents}
            auditPagination={props.auditPagination}
            auditKindFilter={props.auditKindFilter}
            auditResultFilter={props.auditResultFilter}
            auditTargetQuery={props.auditTargetQuery}
            logAgentFilter={props.logAgentFilter}
            operationEvents={props.operationEvents}
            operationPagination={props.operationPagination}
            operationTypeFilter={props.operationTypeFilter}
            operationStatusFilter={props.operationStatusFilter}
            operationQuery={props.operationQuery}
            selectedAuditEventKey={props.selectedAuditEventKey}
            selectedOperationId={props.selectedOperationId}
            selectedOperationDetail={props.selectedOperationDetail}
            selectedOperationStreamState={props.selectedOperationStreamState}
            selectedRevisionDetail={props.selectedRevisionDetail}
            isLoadingAuditPage={props.isLoadingAuditPage}
            isLoadingOperationPage={props.isLoadingOperationPage}
          isLoadingOperationDetail={props.isLoadingOperationDetail}
          isLoadingSelectedRevision={props.isLoadingSelectedRevision}
          operationDetailError={props.operationDetailError}
          selectedRevisionError={props.selectedRevisionError}
          auditDirectActionState={props.auditDirectActionState}
          approvalRules={props.approvalRules}
          approvalHistory={props.approvalHistory}
          approvalActionError={props.approvalActionError}
            approvalActionNotice={props.approvalActionNotice}
            approvalBusySessionId={props.approvalBusySessionId}
            approvalBusyDecision={props.approvalBusyDecision}
            onLogAgentFilterChange={props.onLogAgentFilterChange}
            onClearFilters={props.onClearFilters}
            onAuditKindFilterChange={props.onAuditKindFilterChange}
            onAuditResultFilterChange={props.onAuditResultFilterChange}
            onAuditTargetQueryChange={props.onAuditTargetQueryChange}
            onPrevAuditPage={props.onPrevAuditPage}
            onNextAuditPage={props.onNextAuditPage}
            onSelectAuditEvent={props.onSelectAuditEvent}
            onOperationTypeFilterChange={props.onOperationTypeFilterChange}
            onOperationStatusFilterChange={props.onOperationStatusFilterChange}
            onOperationQueryChange={props.onOperationQueryChange}
            onPrevOperationPage={props.onPrevOperationPage}
            onNextOperationPage={props.onNextOperationPage}
            onSelectOperation={props.onSelectOperation}
            onOpenTarget={props.onOpenTarget}
            onFocusAgentRecords={props.onFocusAgentRecords}
          onOpenAgentDetail={props.onOpenAgentDetail}
          onFocusLinkedEvent={props.onFocusLinkedEvent}
          onRetryValidateAgent={props.onRetryValidateAgent}
          onRetryApplyAgent={props.onRetryApplyAgent}
          onRetryRestartAgent={props.onRetryRestartAgent}
          onResolveSessionApproval={props.onResolveSessionApproval}
        />
      </Suspense>
      );
    case "settings":
      return (
        <Suspense
          fallback={
            <DataStateView
              title="正在加载设置页"
              copy="设置、审批规则和 CLI 诊断分开拉取。"
              actionLabel="加载中"
            />
          }
        >
          <LazySettingsView
            operatorProfile={props.operatorProfile}
            operatorProfileError={props.operatorProfileError}
            operatorProfileNotice={props.operatorProfileNotice}
            operatorNameInput={props.operatorNameInput}
            isSavingOperatorProfile={props.isSavingOperatorProfile}
            restartStrategy={props.restartStrategy}
            restartTypeInput={props.restartTypeInput}
            restartServiceInput={props.restartServiceInput}
            restartCommandInput={props.restartCommandInput}
            restartTimeoutInput={props.restartTimeoutInput}
            isSavingRestartStrategy={props.isSavingRestartStrategy}
            restartStrategyError={props.restartStrategyError}
            restartStrategyNotice={props.restartStrategyNotice}
            approvalTemplates={props.approvalTemplates}
            approvalHistory={props.approvalHistory}
            approvalRules={props.approvalRules}
            archivedApprovalRules={props.archivedApprovalRules}
            isSavingApprovalSettings={props.isSavingApprovalSettings}
            approvalSettingsError={props.approvalSettingsError}
            approvalSettingsNotice={props.approvalSettingsNotice}
            cliPathSettings={props.cliPathSettings}
            cliPathInput={props.cliPathInput}
            isSavingCliPathSettings={props.isSavingCliPathSettings}
            cliPathSettingsError={props.cliPathSettingsError}
            cliPathSettingsNotice={props.cliPathSettingsNotice}
            settingGroups={props.settingGroups}
            onOperatorNameChange={props.onOperatorNameChange}
            onSaveOperatorProfile={props.onSaveOperatorProfile}
            onRestartTypeChange={props.onRestartTypeChange}
            onRestartServiceChange={props.onRestartServiceChange}
            onRestartCommandChange={props.onRestartCommandChange}
            onRestartTimeoutChange={props.onRestartTimeoutChange}
            onSaveRestartStrategy={props.onSaveRestartStrategy}
            onAddApprovalTemplate={props.onAddApprovalTemplate}
            onChangeApprovalTemplate={props.onChangeApprovalTemplate}
            onRemoveApprovalTemplate={props.onRemoveApprovalTemplate}
            onAddApprovalRule={props.onAddApprovalRule}
            onChangeApprovalRule={props.onChangeApprovalRule}
            onRemoveApprovalRule={props.onRemoveApprovalRule}
            onArchiveApprovalRule={props.onArchiveApprovalRule}
            onRestoreApprovalRule={props.onRestoreApprovalRule}
            onDemoteApprovalRuleToGeneral={props.onDemoteApprovalRuleToGeneral}
            onDeleteArchivedApprovalRule={props.onDeleteArchivedApprovalRule}
            onAdoptApprovalRuleSuggestion={props.onAdoptApprovalRuleSuggestion}
            onSaveApprovalSettings={props.onSaveApprovalSettings}
            onCliPathChange={props.onCliPathChange}
            onSaveCliPathSettings={props.onSaveCliPathSettings}
          />
        </Suspense>
      );
    default:
      return (
        <CommandDeckView
          agents={props.agents}
          sessions={props.sessions}
          systemSignals={props.systemSignals}
          incidentQueue={props.incidentQueue}
          watchList={props.watchList}
          releaseQueue={props.releaseQueue}
          previewAuditEvents={props.previewAuditEvents}
          healthyCount={props.healthyCount}
          attentionCount={props.attentionCount}
          firstSession={props.firstSession}
          firstIncident={props.firstIncident}
          firstAttentionAgent={props.firstAttentionAgent}
          onOpenQueue={props.onOpenQueue}
          onOpenAgents={props.onOpenAgents}
          onOpenTarget={props.onOpenTarget}
          onOpenAudit={() => props.onOpenAudit()}
          onOpenAgentDetail={props.onOpenAgentDetail}
          onOpenSettings={props.onOpenSettings}
        />
      );
  }
}
