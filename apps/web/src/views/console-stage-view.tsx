import type { ComponentProps } from "react";
import { ToneChip } from "../console-chips";
import type { AuditOpenOptions } from "../hooks/use-audit-selection";
import type { ViewKey } from "../console-types";
import { AgentDetailView } from "./agent-detail-view";
import { AgentsView } from "./agents-view";
import { AuditView } from "./audit-view";
import { CommandDeckView } from "./command-deck-view";
import { DocsMemoryView } from "./docs-memory-view";
import { QueueView } from "./queue-view";
import { SessionsView } from "./sessions-view";
import { SettingsView } from "./settings-view";

type CommandDeckStageProps = Omit<ComponentProps<typeof CommandDeckView>, "onOpenAudit">;
type QueueStageProps = Omit<ComponentProps<typeof QueueView>, "onOpenAudit">;
type AgentsStageProps = ComponentProps<typeof AgentsView>;
type AgentDetailStageProps = Omit<
  ComponentProps<typeof AgentDetailView>,
  "onOpenAudit" | "selectedAgent"
>;
type DocsMemoryStageProps = ComponentProps<typeof DocsMemoryView>;
type SessionsStageProps = Omit<
  ComponentProps<typeof SessionsView>,
  "onOpenAudit" | "selectedSession"
>;
type AuditStageProps = ComponentProps<typeof AuditView>;
type SettingsStageProps = ComponentProps<typeof SettingsView>;

type OpenAuditHandler = (options?: AuditOpenOptions) => void;

type ConsoleStageViewProps = {
  activeView: ViewKey;
  isBootstrapping: boolean;
  queuePendingCount: number;
  onOpenAudit: OpenAuditHandler;
  selectedAgent: ComponentProps<typeof AgentsView>["selectedAgent"];
  selectedSession: ComponentProps<typeof SessionsView>["selectedSession"] | null;
} & CommandDeckStageProps &
  QueueStageProps &
  AgentsStageProps &
  AgentDetailStageProps &
  DocsMemoryStageProps &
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
        <QueueView
          agents={props.agents}
          incidentQueue={props.incidentQueue}
          approvalBlockedSessions={props.approvalBlockedSessions}
          approvalBlockedAgents={props.approvalBlockedAgents}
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
          onOpenAudit={props.onOpenAudit}
          onOpenAgents={props.onOpenAgents}
          onOpenTarget={props.onOpenTarget}
          onOpenAgentDetail={props.onOpenAgentDetail}
          onResolveSessionApproval={props.onResolveSessionApproval}
        />
      );
    case "agents":
      return (
        <AgentsView
          agents={props.agents}
          selectedAgent={props.selectedAgent}
          selectedAgentId={props.selectedAgentId}
          statusFilter={props.statusFilter}
          onStatusFilterChange={props.onStatusFilterChange}
          onOpenAgentDetail={props.onOpenAgentDetail}
          onOpenAgentSession={props.onOpenAgentSession}
        />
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
        <AgentDetailView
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
      );
    case "docs-memory":
      return (
        <DocsMemoryView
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
        <SessionsView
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
      );
    case "audit":
      return (
        <AuditView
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
        />
      );
    case "settings":
      return (
        <SettingsView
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
          onSaveApprovalSettings={props.onSaveApprovalSettings}
          onCliPathChange={props.onCliPathChange}
          onSaveCliPathSettings={props.onSaveCliPathSettings}
        />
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
