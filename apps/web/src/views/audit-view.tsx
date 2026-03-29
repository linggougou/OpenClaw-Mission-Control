import { ToneChip } from "../console-chips";
import {
  diffLineClassName,
  formatDateTimeLabel,
  getAuditEventKey,
  getApprovalDecisionLabel,
  getApprovalRuleRecommendationHint,
  getApprovalRuleSummary,
  getApprovalTopicLabel,
  classifyApprovalTopic,
  getRecommendedApprovalRules,
  getCurrentOperationStep,
  getFailedOperationStep,
  getSessionApprovalState,
  getNextStepLabel,
  getOperationDiagnosis,
  getOperationStatusMeta,
  getOperationStepStats,
  getOperationStreamMeta,
  getOperationTypeLabel,
  getRevisionDiffSummary,
  getRevisionFieldLabel,
  getRevisionSourceLabel
} from "../console-helpers";
import type {
  AgentChangeState,
  AgentRecord,
  AgentRevisionDetail,
  AuditEvent,
  AuditKindFilter,
  AuditResultFilter,
  OperationDetail,
  OperationStatusFilter,
  OperationStreamState,
  OperationTypeFilter,
  PaginationMeta,
  SessionApprovalDecision,
  SessionApprovalDraftOverrides,
  SessionRecord
} from "../console-types";
import type {
  ApprovalHistoryEntry,
  ApprovalRule
} from "@openclaw-mission-control/shared";

type AuditViewProps = {
  agents: AgentRecord[];
  sessions: SessionRecord[];
  selectedAgent: AgentRecord | null;
  selectedAgentChangeState: AgentChangeState | null;
  auditEvents: AuditEvent[];
  auditPagination: PaginationMeta;
  auditKindFilter: AuditKindFilter;
  auditResultFilter: AuditResultFilter;
  auditTargetQuery: string;
  logAgentFilter: string;
  operationEvents: OperationDetail[];
  operationPagination: PaginationMeta;
  operationTypeFilter: OperationTypeFilter;
  operationStatusFilter: OperationStatusFilter;
  operationQuery: string;
  selectedAuditEventKey: string | null;
  selectedOperationId: string | null;
  selectedOperationDetail: OperationDetail | null;
  selectedOperationStreamState: OperationStreamState;
  selectedRevisionDetail: AgentRevisionDetail | null;
  isLoadingAuditPage: boolean;
  isLoadingOperationPage: boolean;
  isLoadingOperationDetail: boolean;
  isLoadingSelectedRevision: boolean;
  operationDetailError: string | null;
  selectedRevisionError: string | null;
  auditDirectActionState: {
    action: "validate" | "apply" | "restart" | null;
    status: "idle" | "running" | "succeeded" | "failed";
    message: string | null;
    operationId: string | null;
    nextStep: string | null;
  };
  approvalRules: ApprovalRule[];
  approvalHistory: ApprovalHistoryEntry[];
  approvalActionError: string | null;
  approvalActionNotice: string | null;
  approvalBusySessionId: string | null;
  approvalBusyDecision: SessionApprovalDecision | null;
  onLogAgentFilterChange: (value: string) => void;
  onClearFilters: () => void;
  onAuditKindFilterChange: (value: AuditKindFilter) => void;
  onAuditResultFilterChange: (value: AuditResultFilter) => void;
  onAuditTargetQueryChange: (value: string) => void;
  onPrevAuditPage: () => void;
  onNextAuditPage: () => void;
  onSelectAuditEvent: (eventKey: string, operationId?: string) => void;
  onOperationTypeFilterChange: (value: OperationTypeFilter) => void;
  onOperationStatusFilterChange: (value: OperationStatusFilter) => void;
  onOperationQueryChange: (value: string) => void;
  onPrevOperationPage: () => void;
  onNextOperationPage: () => void;
  onSelectOperation: (operationId: string, relatedEventKey?: string) => void;
  onOpenTarget: (target: string) => void;
  onFocusAgentRecords: (agentId: string) => void;
  onOpenAgentDetail: (agentId: string) => void;
  onFocusLinkedEvent: (eventKey: string) => void;
  onRetryValidateAgent: (agentId: string) => void;
  onRetryApplyAgent: (agentId: string) => void;
  onRetryRestartAgent: (agentId: string) => void;
  onResolveSessionApproval: (
    session: SessionRecord,
    decision: SessionApprovalDecision,
    overrides?: SessionApprovalDraftOverrides
  ) => void;
};

function getApprovalRuleActivityLabel(rule: ApprovalRule) {
  if (rule.usageCount <= 0) {
    return "还没命中过，先按场景试一次。";
  }

  return `命中 ${rule.usageCount} 次 · 最近命中 ${formatDateTimeLabel(
    rule.lastMatchedAt ?? rule.updatedAt
  )}`;
}

export function AuditView({
  agents,
  sessions,
  selectedAgent,
  selectedAgentChangeState,
  auditEvents,
  auditPagination,
  auditKindFilter,
  auditResultFilter,
  auditTargetQuery,
  logAgentFilter,
  operationEvents,
  operationPagination,
  operationTypeFilter,
  operationStatusFilter,
  operationQuery,
  selectedAuditEventKey,
  selectedOperationId,
  selectedOperationDetail,
  selectedOperationStreamState,
  selectedRevisionDetail,
  isLoadingAuditPage,
  isLoadingOperationPage,
  isLoadingOperationDetail,
  isLoadingSelectedRevision,
  operationDetailError,
  selectedRevisionError,
  auditDirectActionState,
  approvalRules,
  approvalHistory,
  approvalActionError,
  approvalActionNotice,
  approvalBusySessionId,
  approvalBusyDecision,
  onLogAgentFilterChange,
  onClearFilters,
  onAuditKindFilterChange,
  onAuditResultFilterChange,
  onAuditTargetQueryChange,
  onPrevAuditPage,
  onNextAuditPage,
  onSelectAuditEvent,
  onOperationTypeFilterChange,
  onOperationStatusFilterChange,
  onOperationQueryChange,
  onPrevOperationPage,
  onNextOperationPage,
  onSelectOperation,
  onOpenTarget,
  onFocusAgentRecords,
  onOpenAgentDetail,
  onFocusLinkedEvent,
  onRetryValidateAgent,
  onRetryApplyAgent,
  onRetryRestartAgent,
  onResolveSessionApproval
}: AuditViewProps) {
  const noAuditEventsCopy = "没查到事件。先清空筛选，或切到全部智能体。";
  const noOperationEventsCopy = "没查到操作。先清空筛选，或放宽类型/状态。";
  const noSelectionCopy = "先选一条记录，右侧才会展开。";
  const loadingOperationCopy = "正在读取操作，稍等。";
  const loadingRevisionCopy = "正在读取修订，稍等。";
  const revisionMissingCopy = "这条操作没带修订号。先回智能体详情核对草稿。";
  const formatErrorCopy = (message: string, nextStep: string) => `读取失败：${message}。${nextStep}`;

  const selectedAuditEvent =
    auditEvents.find((event) => getAuditEventKey(event) === selectedAuditEventKey) ??
    auditEvents[0] ??
    null;
  const linkedAuditEvent =
    auditEvents.find((event) => event.operationId === selectedOperationId) ?? null;
  const selectedOperationStreamMeta = getOperationStreamMeta(selectedOperationStreamState);
  const selectedOperationCurrentStep = getCurrentOperationStep(selectedOperationDetail);
  const selectedOperationFailedStep = getFailedOperationStep(selectedOperationDetail);
  const selectedOperationStepStats = getOperationStepStats(selectedOperationDetail);
  const selectedOperationDiagnosis = getOperationDiagnosis(selectedOperationDetail);
  const selectedOperationAgent = selectedOperationDetail?.agentId
    ? agents.find((agent) => agent.id === selectedOperationDetail.agentId) ?? null
    : null;
  const selectedOperationSession = selectedOperationDetail?.sessionId
    ? sessions.find((session) => session.id === selectedOperationDetail.sessionId) ?? null
    : null;
  const selectedOperationSessionFromEvent = selectedAuditEvent?.sessionId
    ? sessions.find((session) => session.id === selectedAuditEvent.sessionId) ?? null
    : null;
  const approvalSession = selectedOperationSession ?? selectedOperationSessionFromEvent;
  const selectedOperationSessionApproval = selectedOperationSession
    ? getSessionApprovalState(selectedOperationSession)
    : null;
  const selectedOperationApprovalState =
    selectedOperationSessionApproval ??
    (selectedOperationDetail?.type === "approval.resolve" || selectedAuditEvent?.kind === "session.approval"
      ? {
          status: "blocked" as const,
          decision: null,
          scope: null,
          reason:
            approvalSession?.summary ??
            selectedOperationSession?.summary ??
            selectedOperationDetail?.summary ??
            linkedAuditEvent?.detail ??
            "当前审批待处理",
          recommendation: "先按推荐确认范围后处理。"
        }
      : null);
  const selectedOperationSessionApprovalLabel = selectedOperationSessionApproval
    ? selectedOperationSessionApproval.decision
      ? getApprovalDecisionLabel(selectedOperationSessionApproval.decision)
      : "已处理"
    : "未命中";
  const selectedOperationRecommendedRule = approvalSession
    ? getRecommendedApprovalRules(approvalSession, approvalRules, approvalHistory, 1)[0] ??
      null
    : null;
  const isApprovalActionBusy =
    approvalSession !== null && approvalBusySessionId === approvalSession.id;
  const selectedRevisionChangeLines =
    selectedRevisionDetail?.changes.flatMap((change) => [
      `- ${getRevisionFieldLabel(change.path)}: ${change.before}`,
      `+ ${getRevisionFieldLabel(change.path)}: ${change.after}`
    ]) ?? [];
  const selectedOperationActionLead = selectedOperationDetail
    ? selectedOperationDetail.status === "failed"
      ? "这条操作已经失败，先回对象页排障，再回来补审计证据。"
      : selectedOperationDetail.type === "approval.resolve"
        ? "这是审批回写结果，先打开会话确认是继续放行还是补说明。"
        : selectedOperationDetail.type === "rollback"
          ? "这是回滚链路，先打开对象核对目标版本，再看对应修订。"
          : selectedOperationDetail.type === "restart"
            ? "这是重启链路，先打开对象复核恢复状态，再检查验证结果。"
            : selectedOperationDetail.type === "validate"
              ? "这是校验链路，先打开对象看草稿差异，再决定是否应用。"
              : "先按关联对象继续处理，再回审计确认链路是否闭合。"
    : "";
  const selectedOperationPrimaryTargetIsSession =
    selectedOperationDetail?.type === "approval.resolve" ||
    selectedOperationDetail?.type?.startsWith("chat") ||
    selectedOperationDetail?.type === "session.new";
  const selectedOperationPrimaryActionLabel = selectedOperationPrimaryTargetIsSession
    ? "打开会话继续处理"
    : selectedOperationDetail?.status === "failed"
      ? "打开对象并排障"
      : "打开对象并核对修订";
  const selectedOperationFailureGuide = selectedOperationDetail
    ? selectedOperationDetail.status === "failed"
      ? selectedOperationDetail.type === "validate"
        ? {
            label: "校验失败先处理什么",
            lead: "先回对象页修草稿，再重新校验，别在审计里反复确认同一条失败。",
            detail:
              selectedOperationFailedStep?.detail ??
              "先核对校验报错字段，再决定继续修改还是放弃这版草稿。",
            primaryLabel: "回对象改草稿",
            primaryTarget: "agent" as const,
            secondaryLabel: selectedOperationDetail.sessionId ? "打开关联会话" : null,
            secondaryTarget: selectedOperationDetail.sessionId ? ("session" as const) : null
          }
        : selectedOperationDetail.type === "restart"
          ? {
              label: "重启失败先处理什么",
              lead: "先回对象页确认重启策略和恢复信号，再决定是重试还是切人工。",
              detail:
                selectedOperationFailedStep?.detail ??
                "systemd 或自定义命令没有形成闭环，先核对策略和恢复窗口。",
              primaryLabel: "回对象看恢复态",
              primaryTarget: "agent" as const,
              secondaryLabel: selectedOperationDetail.sessionId ? "打开关联会话" : null,
              secondaryTarget: selectedOperationDetail.sessionId ? ("session" as const) : null
            }
          : selectedOperationPrimaryTargetIsSession
            ? {
                label: "会话失败先处理什么",
                lead: "先回失败会话看最后一轮输出，再决定重发、补说明还是人工接手。",
                detail:
                  selectedOperationFailedStep?.detail ??
                  selectedOperationDetail.summary,
                primaryLabel: "打开会话排查",
                primaryTarget: "session" as const,
                secondaryLabel: selectedOperationAgent ? "打开对象详情" : null,
                secondaryTarget: selectedOperationAgent ? ("agent" as const) : null
              }
            : {
                label: "失败链路先处理什么",
                lead: "先回对象页处理根因，再回来确认审计记录是不是补齐了。",
                detail:
                  selectedOperationFailedStep?.detail ??
                  selectedOperationDetail.summary,
                primaryLabel: "打开对象排障",
                primaryTarget: "agent" as const,
                secondaryLabel: selectedOperationDetail.sessionId ? "打开关联会话" : null,
                secondaryTarget: selectedOperationDetail.sessionId ? ("session" as const) : null
              }
      : null
    : null;
  const isAuditDirectActionRunning = auditDirectActionState.status === "running";
  const currentAuditActionLabel =
    auditDirectActionState.action === "validate"
      ? "草稿校验"
      : auditDirectActionState.action === "apply"
        ? "配置应用"
        : auditDirectActionState.action === "restart"
          ? "重启流程"
          : "直接处置";
  const auditDirectActionStatusTone =
    auditDirectActionState.status === "running"
      ? "amber"
      : auditDirectActionState.status === "succeeded"
        ? "mint"
        : auditDirectActionState.status === "failed"
          ? "rust"
          : "dark";
  const auditDirectActionStatusLabel =
    auditDirectActionState.status === "running"
      ? "执行中"
      : auditDirectActionState.status === "succeeded"
        ? "已切到新流水"
        : auditDirectActionState.status === "failed"
          ? "执行失败"
          : "等待执行";
  const focusCurrentFailureRuns = () => {
    if (!selectedOperationDetail || selectedOperationDetail.status !== "failed") {
      return;
    }

    onOperationTypeFilterChange(selectedOperationDetail.type);
    onOperationStatusFilterChange("failed");
    onOperationQueryChange(
      selectedOperationDetail.sessionId ??
        selectedOperationDetail.agentId ??
        selectedOperationDetail.revisionId ??
        ""
    );

    if (selectedOperationDetail.agentId) {
      onLogAgentFilterChange(selectedOperationDetail.agentId);
    }
  };
  const selectedOperationApprovalLead = selectedOperationApprovalState
    ? selectedOperationApprovalState.status === "blocked"
      ? "这是审批回写入口，先按推荐确认范围，再直接批准或驳回。"
      : selectedOperationApprovalState.decision === "approved"
        ? "这条审批已经放行，回到会话确认后续输出。"
        : "这条审批已经驳回，回到会话补说明或改方案。"
    : null;

  return (
    <div className="view-stack">
      <section className="panel-card emphasis-card">
        <div className="panel-header">
          <div>
            <p className="panel-title">按时间回看最近操作与结果</p>
            <p className="panel-copy">先找事件，再锁定操作，最后确认步骤是否闭合。</p>
          </div>
          <ToneChip
            tone="amber"
            label={`审计 ${auditPagination.totalItems} 条 · 操作 ${operationPagination.totalItems} 条`}
          />
        </div>
        <div className="composer-meta">
          <span>审计页：第 {auditPagination.page} / {auditPagination.totalPages} 页</span>
          <span>操作页：第 {operationPagination.page} / {operationPagination.totalPages} 页</span>
          <span>当前详情：{selectedOperationId ?? "未选中操作"}</span>
        </div>
        <div className="filter-row">
          <select
            className="audit-filter-input audit-filter-select"
            onChange={(event) => onLogAgentFilterChange(event.target.value)}
            value={logAgentFilter}
          >
            <option value="all">全部智能体</option>
            {agents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.name} · {agent.id}
              </option>
            ))}
          </select>
          <button className="action-button secondary small" onClick={onClearFilters} type="button">
            清空过滤
          </button>
          {selectedAgent ? (
            <button
              className="action-button secondary small"
              onClick={() => onLogAgentFilterChange(selectedAgent.id)}
              type="button"
            >
              只看当前智能体
            </button>
          ) : null}
        </div>
      </section>

      <section className="card-grid two">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">事件时间线</p>
              <p className="panel-copy">按事件类型和结果筛选，再点进去锁定对应操作。</p>
            </div>
            <ToneChip
              tone={isLoadingAuditPage ? "amber" : "mint"}
              label={isLoadingAuditPage ? "读取中" : `${auditPagination.totalItems} 条`}
            />
          </div>
          <div className="filter-row">
            <select
              className="audit-filter-input audit-filter-select"
              onChange={(event) => onAuditKindFilterChange(event.target.value as AuditKindFilter)}
              value={auditKindFilter}
            >
              <option value="all">全部事件</option>
              <option value="config">配置变更</option>
              <option value="session">会话动作</option>
              <option value="system">系统事件</option>
            </select>
            <select
              className="audit-filter-input audit-filter-select"
              onChange={(event) =>
                onAuditResultFilterChange(event.target.value as AuditResultFilter)
              }
              value={auditResultFilter}
            >
              <option value="all">全部结果</option>
              <option value="succeeded">成功</option>
              <option value="attention">需关注</option>
              <option value="failed">失败</option>
            </select>
            <input
              className="audit-filter-input"
              onChange={(event) => onAuditTargetQueryChange(event.target.value)}
              placeholder="筛选对象 / 标题 / operationId"
              value={auditTargetQuery}
            />
          </div>
          <div className="panel-actions">
            <button
              className="action-button secondary small"
              disabled={auditPagination.page <= 1}
              onClick={onPrevAuditPage}
              type="button"
            >
              上一页
            </button>
            <button
              className="action-button secondary small"
              disabled={auditPagination.page >= auditPagination.totalPages}
              onClick={onNextAuditPage}
              type="button"
            >
              下一页
            </button>
          </div>
          <div className="timeline">
            {auditEvents.length === 0 ? (
              <div className="empty-note">{noAuditEventsCopy}</div>
            ) : (
              auditEvents.map((event) => {
                const eventKey = getAuditEventKey(event);
                const isActive =
                  selectedAuditEvent && getAuditEventKey(selectedAuditEvent) === eventKey;

                return (
                  <button
                    key={eventKey}
                    className={`timeline-item-button ${isActive ? "active" : ""}`}
                    onClick={() => onSelectAuditEvent(eventKey, event.operationId)}
                    type="button"
                  >
                    <div className="timeline-time">{event.time}</div>
                    <div className="timeline-body">
                      <div className="list-head">
                        <div className="list-title">{event.title}</div>
                        <ToneChip tone={event.tone} label={event.result} />
                      </div>
                      <p className="timeline-meta">
                        {event.actor} · {event.target}
                        {event.operationId ? ` · ${event.operationId}` : ""}
                        {event.runId ? ` · ${event.runId}` : ""}
                      </p>
                      <p className="list-copy">{event.detail}</p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">操作列表</p>
              <p className="panel-copy">这里按操作类型、状态和关键词查具体执行链路。</p>
            </div>
            <ToneChip
              tone={isLoadingOperationPage ? "amber" : "mint"}
              label={isLoadingOperationPage ? "读取中" : `${operationPagination.totalItems} 条`}
            />
          </div>
          <div className="filter-row">
            <select
              className="audit-filter-input audit-filter-select"
              onChange={(event) =>
                onOperationTypeFilterChange(event.target.value as OperationTypeFilter)
              }
              value={operationTypeFilter}
            >
              <option value="all">全部类型</option>
              <option value="draft.patch">草稿编辑</option>
              <option value="validate">草稿校验</option>
              <option value="apply">配置应用</option>
              <option value="restart">重启流程</option>
              <option value="rollback">版本回滚</option>
              <option value="approval.resolve">审批处理</option>
              <option value="chat.send">发送消息</option>
              <option value="chat.abort">中止运行</option>
              <option value="session.new">创建会话</option>
            </select>
            <select
              className="audit-filter-input audit-filter-select"
              onChange={(event) =>
                onOperationStatusFilterChange(event.target.value as OperationStatusFilter)
              }
              value={operationStatusFilter}
            >
              <option value="all">全部状态</option>
              <option value="queued">排队中</option>
              <option value="running">运行中</option>
              <option value="succeeded">成功</option>
              <option value="failed">失败</option>
              <option value="cancelled">已取消</option>
            </select>
            <input
              className="audit-filter-input"
              onChange={(event) => onOperationQueryChange(event.target.value)}
              placeholder="筛选操作号 / 摘要 / 步骤说明"
              value={operationQuery}
            />
          </div>
          <div className="panel-actions">
            <button
              className="action-button secondary small"
              disabled={operationPagination.page <= 1}
              onClick={onPrevOperationPage}
              type="button"
            >
              上一页
            </button>
            <button
              className="action-button secondary small"
              disabled={operationPagination.page >= operationPagination.totalPages}
              onClick={onNextOperationPage}
              type="button"
            >
              下一页
            </button>
          </div>
          <div className="list dense">
            {operationEvents.length === 0 ? (
              <div className="empty-note">{noOperationEventsCopy}</div>
            ) : (
              operationEvents.map((operation) => {
                const relatedAgent = operation.agentId
                  ? agents.find((agent) => agent.id === operation.agentId) ?? null
                  : null;
                const relatedSession = operation.sessionId
                  ? sessions.find((session) => session.id === operation.sessionId) ?? null
                  : null;
                const relatedEvent = auditEvents.find(
                  (event) => event.operationId === operation.operationId
                );

                return (
                  <button
                    key={operation.operationId}
                    className={`list-item clickable ${
                      selectedOperationId === operation.operationId ? "active" : ""
                    }`}
                    onClick={() =>
                      onSelectOperation(
                        operation.operationId,
                        relatedEvent ? getAuditEventKey(relatedEvent) : undefined
                      )
                    }
                    type="button"
                  >
                    <div className="list-head">
                      <div className="list-title">
                        {getOperationTypeLabel(operation.type)} · {operation.operationId}
                      </div>
                      <ToneChip
                        tone={getOperationStatusMeta(operation.status).tone}
                        label={getOperationStatusMeta(operation.status).label}
                      />
                    </div>
                    <div className="list-copy">
                      {(relatedAgent?.name ?? operation.agentId ?? "system")} ·{" "}
                      {getNextStepLabel(operation.nextStep)} · {operation.summary}
                    </div>
                    {relatedSession || operation.revisionId ? (
                      <div className="composer-meta">
                        {relatedSession ? <span>{relatedSession.title}</span> : null}
                        {operation.revisionId ? (
                          <span>修订：{operation.revisionId}</span>
                        ) : null}
                      </div>
                    ) : null}
                  </button>
                );
              })
            )}
          </div>
        </article>
      </section>

      <section className="panel-card">
        <div className="panel-header">
          <div>
            <p className="panel-title">操作流水详情</p>
            <p className="panel-copy">确认每一步状态、说明、开始结束时间和下一动作。</p>
          </div>
          <ToneChip tone={selectedOperationStreamMeta.tone} label={selectedOperationStreamMeta.label} />
        </div>
        {!selectedOperationId ? (
          <div className="empty-note">{noSelectionCopy}</div>
        ) : isLoadingOperationDetail ? (
          <div className="empty-note">{loadingOperationCopy}</div>
        ) : operationDetailError ? (
          <div className="composer-banner error">
            {formatErrorCopy(operationDetailError, "重试，或换一条记录。")}
          </div>
        ) : selectedOperationDetail ? (
          <>
            {linkedAuditEvent ? (
              <div className="detail-pairs compact">
                <div>
                  <span>关联事件对象</span>
                  <strong>{linkedAuditEvent.target}</strong>
                </div>
                <div>
                  <span>事件类型</span>
                  <strong>{linkedAuditEvent.kind ?? "未标注"}</strong>
                </div>
                <div>
                  <span>执行人</span>
                  <strong>{linkedAuditEvent.actor}</strong>
                </div>
              </div>
            ) : (
              <div className="detail-pairs compact">
                <div>
                  <span>触发对象</span>
                  <strong>{selectedOperationDetail.agentId ?? "system"}</strong>
                </div>
                <div>
                  <span>关联会话</span>
                  <strong>{selectedOperationDetail.sessionId ?? "无"}</strong>
                </div>
                <div>
                  <span>触发人</span>
                  <strong>{selectedOperationDetail.triggeredBy}</strong>
                </div>
              </div>
            )}
            <div className="detail-pairs compact">
              <div>
                <span>操作号</span>
                <strong>{selectedOperationDetail.operationId}</strong>
              </div>
              <div>
                <span>类型 / 状态</span>
                <strong>
                  {getOperationTypeLabel(selectedOperationDetail.type)} ·{" "}
                  {getOperationStatusMeta(selectedOperationDetail.status).label}
                </strong>
              </div>
              <div>
                <span>下一动作</span>
                <strong>{getNextStepLabel(selectedOperationDetail.nextStep)}</strong>
              </div>
              <div>
                <span>开始时间</span>
                <strong>{selectedOperationDetail.startedAt}</strong>
              </div>
              <div>
                <span>修订号</span>
                <strong>{selectedOperationDetail.revisionId ?? "无"}</strong>
              </div>
            </div>
            <div className="comparison-grid">
              <div className="comparison-card">
                <span className="comparison-label">执行判断</span>
                <strong>
                  {selectedOperationDiagnosis
                    ? selectedOperationDiagnosis.label
                    : "等待更多运行信息"}
                </strong>
                <p>
                  {selectedOperationDiagnosis?.summary ??
                    selectedOperationCurrentStep?.detail ??
                    selectedOperationDetail.summary}
                </p>
              </div>
              <div className="comparison-card">
                <span className="comparison-label">关联上下文</span>
                <strong>
                  {selectedOperationAgent?.name ??
                    selectedOperationDetail.agentId ??
                    "system"}
                  {selectedOperationSession ? ` · ${selectedOperationSession.title}` : ""}
                </strong>
                <p>
                  {selectedOperationSession?.summary ??
                    linkedAuditEvent?.detail ??
                    "当前没有会话摘要，建议优先查看关联对象。"}
                </p>
              </div>
            </div>
            {selectedOperationDetail.revisionId ? (
              <>
                <div className="comparison-grid">
                  <div className="comparison-card">
                    <span className="comparison-label">修订定位</span>
                    <strong>
                      {selectedRevisionDetail
                        ? `${selectedRevisionDetail.revision.label} · ${getRevisionSourceLabel(
                            selectedRevisionDetail.revision.source
                          )}`
                        : isLoadingSelectedRevision
                          ? "正在读取修订详情"
                          : "修订详情暂不可用"}
                    </strong>
                    <p>
                      {selectedRevisionDetail
                        ? `${selectedRevisionDetail.isCurrent ? "当前线上版" : "历史修订"} · 创建于 ${formatDateTimeLabel(
                            selectedRevisionDetail.revision.createdAt
                          )} · ${getRevisionDiffSummary(selectedRevisionDetail)}`
                        : selectedRevisionError
                          ? formatErrorCopy(selectedRevisionError, "先查看智能体详情里的修订时间线。")
                          : `操作关联修订 ${selectedOperationDetail.revisionId}。先查看智能体详情里的修订时间线。`}
                    </p>
                  </div>
                  <div className="comparison-card">
                    <span className="comparison-label">修订快照</span>
                    <strong>
                      {selectedRevisionDetail?.summary.changed
                        ? `变更 ${selectedRevisionDetail.summary.changed} 个字段`
                        : isLoadingSelectedRevision
                          ? loadingRevisionCopy
                          : "没读到变更。先回修订列表核对版本。"}
                    </strong>
                    <p>
                      {selectedRevisionDetail
                        ? `模型：${selectedRevisionDetail.revision.snapshot.model}；工作区：${selectedRevisionDetail.revision.snapshot.workspace}`
                        : isLoadingSelectedRevision
                          ? "修订加载后，这里会显示本版实际生效的模型与工作区。"
                          : "先打开修订详情，再看模型和工作区。"}
                    </p>
                  </div>
                </div>
                {selectedRevisionError && !selectedRevisionDetail ? (
                  <div className="composer-banner error">{selectedRevisionError}</div>
                ) : null}
                {selectedRevisionChangeLines.length > 0 ? (
                  <div className="diff-panel">
                    {selectedRevisionChangeLines.map((line) => (
                      <div key={line} className={diffLineClassName(line)}>
                        {line}
                      </div>
                    ))}
                  </div>
                ) : selectedRevisionDetail ? (
                  <div className="empty-note">{getRevisionDiffSummary(selectedRevisionDetail)}</div>
                ) : null}
              </>
            ) : selectedOperationDetail.type === "validate" ? (
              <div className="comparison-grid">
                <div className="comparison-card">
                  <span className="comparison-label">修订上下文</span>
                  <strong>校验类操作不会生成新修订</strong>
                  <p>
                    {selectedOperationDetail.agentId === selectedAgentChangeState?.agentId
                      ? `当前草稿基线：${
                          selectedAgentChangeState?.draft?.baseRevisionId ??
                          selectedAgentChangeState?.revisions[
                            selectedAgentChangeState.revisions.length - 1
                          ]?.revisionId ??
                          "无"
                        }`
                      : "先打开关联智能体详情，查看当前草稿基线和差异预览。"}
                  </p>
                </div>
                <div className="comparison-card">
                  <span className="comparison-label">继续处理</span>
                  <strong>
                    {selectedOperationDetail.agentId === selectedAgentChangeState?.agentId &&
                    selectedAgentChangeState?.draft
                      ? "可继续看差异或直接应用"
                      : "回智能体详情继续处置"}
                  </strong>
                  <p>
                    {selectedOperationDetail.agentId === selectedAgentChangeState?.agentId &&
                    selectedAgentChangeState?.draft
                      ? "先看差异和风险，再决定应用还是继续修改。"
                      : "校验只给结论，真正动作还在智能体详情页。"}
                  </p>
                </div>
              </div>
            ) : (
              <div className="comparison-grid">
                <div className="comparison-card">
                  <span className="comparison-label">修订上下文</span>
                  <strong>{revisionMissingCopy}</strong>
                  <p>先回智能体详情看草稿、差异和最近一次应用结果。</p>
                </div>
                <div className="comparison-card">
                  <span className="comparison-label">下一步</span>
                  <strong>回到对象页继续处理</strong>
                  <p>先定位关联智能体或会话，再决定要不要补修订。</p>
                </div>
              </div>
            )}
            <div className="detail-pairs compact">
              <div>
                <span>当前阻塞点</span>
                <strong>
                  {selectedOperationFailedStep?.label ??
                    selectedOperationCurrentStep?.label ??
                    "当前没有阻塞步骤"}
                </strong>
              </div>
              <div>
                <span>阻塞说明</span>
                <strong>
                  {selectedOperationFailedStep?.detail ??
                    selectedOperationCurrentStep?.detail ??
                    "步骤已闭环，继续看下一条记录。"}
                </strong>
              </div>
              <div>
                <span>建议动作</span>
                <strong>
                  {selectedOperationDiagnosis?.followUp ??
                    getNextStepLabel(selectedOperationDetail.nextStep)}
                </strong>
              </div>
              <div>
                <span>步骤统计</span>
                <strong>
                  {selectedOperationStepStats
                    ? `总 ${selectedOperationStepStats.total} · 成功 ${selectedOperationStepStats.succeeded} · 运行 ${selectedOperationStepStats.running} · 失败 ${selectedOperationStepStats.failed}`
                    : "暂无步骤"}
                </strong>
              </div>
            </div>
            {auditDirectActionState.status !== "idle" ? (
              <div
                className={
                  auditDirectActionState.status === "failed"
                    ? "composer-banner error"
                    : "composer-banner"
                }
              >
                <div className="detail-action-band detail-action-band--direct">
                  <div className="detail-action-lead">
                    <span className="comparison-label">审计台直接处置状态</span>
                    <strong>{`${currentAuditActionLabel} · ${auditDirectActionStatusLabel}`}</strong>
                    <p>
                      {auditDirectActionState.message ??
                        "这条处置还没开始执行。"}
                      {auditDirectActionState.operationId
                        ? ` · 操作号 ${auditDirectActionState.operationId}`
                        : ""}
                      {auditDirectActionState.nextStep
                        ? ` · 下一动作 ${getNextStepLabel(auditDirectActionState.nextStep)}`
                        : ""}
                    </p>
                  </div>
                  <ToneChip tone={auditDirectActionStatusTone} label={auditDirectActionStatusLabel} />
                </div>
              </div>
            ) : null}
            {!selectedOperationDetail && selectedOperationApprovalState ? (
              <div className="composer-card approval-console">
                <div className="composer-head">
                  <div>
                    <div className="composer-title">推荐处置</div>
                    <p>操作详情还在读取，先直接处理这条审批。</p>
                  </div>
                  <ToneChip tone="amber" label="等待审批" />
                </div>
                <div className="detail-action-band detail-action-band--direct">
                  <div className="detail-action-lead">
                    <span className="comparison-label">审计台处置建议</span>
                    <strong>{selectedOperationApprovalLead}</strong>
                    <p>{selectedOperationApprovalState.reason}</p>
                  </div>
                  <div className="detail-action-buttons">
                    <button
                      className="action-button primary small"
                      disabled={isApprovalActionBusy}
                      onClick={() =>
                        onResolveSessionApproval(
                          approvalSession!,
                          "approved",
                          selectedOperationRecommendedRule
                            ? {
                                scope: selectedOperationRecommendedRule.scope,
                                note: selectedOperationRecommendedRule.note
                              }
                            : undefined
                        )
                      }
                      type="button"
                    >
                      {isApprovalActionBusy && approvalBusyDecision === "approved"
                        ? "批准中..."
                        : "批准继续执行"}
                    </button>
                    <button
                      className="action-button secondary small"
                      disabled={isApprovalActionBusy}
                      onClick={() =>
                        onResolveSessionApproval(
                          approvalSession!,
                          "rejected",
                          selectedOperationRecommendedRule
                            ? {
                                scope: selectedOperationRecommendedRule.scope,
                                note: selectedOperationRecommendedRule.note
                              }
                            : undefined
                        )
                      }
                      type="button"
                    >
                      {isApprovalActionBusy && approvalBusyDecision === "rejected"
                        ? "驳回中..."
                        : "驳回并回写"}
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
            {selectedOperationApprovalState ? (
              <div className="composer-card approval-console">
                <div className="composer-head">
                  <div>
                    <div className="composer-title">推荐处置</div>
                    <p>
                      {selectedOperationApprovalState.status === "blocked"
                        ? "先按推荐套用范围，再直接批准或驳回。"
                        : "这条审批已经回写，主要看结果和后续动作。"}
                    </p>
                  </div>
                  <ToneChip
                    tone={
                      selectedOperationApprovalState.status === "blocked"
                        ? "amber"
                        : selectedOperationApprovalState.decision === "approved"
                          ? "mint"
                          : "amber"
                    }
                    label={
                      selectedOperationApprovalState.status === "blocked"
                        ? "等待审批"
                        : selectedOperationSessionApprovalLabel
                    }
                  />
                </div>
                {approvalActionError ? (
                  <div className="composer-banner error">{approvalActionError}</div>
                ) : null}
                {approvalActionNotice ? (
                  <div className="composer-banner">{approvalActionNotice}</div>
                ) : null}
                <div className="detail-pairs compact">
                  <div>
                    <span>处理状态</span>
                    <strong>
                      {selectedOperationApprovalState.status === "blocked"
                        ? "待处理"
                        : selectedOperationSessionApprovalLabel}
                    </strong>
                  </div>
                  <div>
                    <span>当前场景</span>
                    <strong>
                      {getApprovalTopicLabel(
                        classifyApprovalTopic(
                          [
                            selectedOperationApprovalState.reason,
                            selectedOperationApprovalState.recommendation,
                            selectedOperationApprovalState.scope,
                            selectedOperationSession?.summary ?? "",
                            selectedOperationSession?.title ?? ""
                          ]
                            .filter(Boolean)
                            .join(" ")
                        )
                      )}
                    </strong>
                  </div>
                  <div>
                    <span>范围</span>
                    <strong>{selectedOperationApprovalState.scope ?? "沿用当前请求"}</strong>
                  </div>
                </div>
                {selectedOperationApprovalState.status === "blocked" ? (
                  <>
                    {selectedOperationRecommendedRule ? (
                      <div className="note-item">
                        <strong>
                          {selectedOperationRecommendedRule.label}
                          <span>
                            {" "}
                            · {getApprovalDecisionLabel(selectedOperationRecommendedRule.decision)} ·{" "}
                            {getApprovalTopicLabel(selectedOperationRecommendedRule.topic)}
                          </span>
                        </strong>
                        <p>{getApprovalRuleSummary(selectedOperationRecommendedRule)}</p>
                        <div className="composer-meta">
                          <span>{getApprovalRuleActivityLabel(selectedOperationRecommendedRule)}</span>
                          <span>
                            {getApprovalRuleRecommendationHint(
                              selectedOperationRecommendedRule,
                              approvalSession!,
                              approvalHistory
                            )}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="empty-note">这条审批还没命中现成规则，先按会话上下文手动处理。</div>
                    )}
                    <div className="detail-action-band detail-action-band--direct">
                      <div className="detail-action-lead">
                        <span className="comparison-label">审计台处置建议</span>
                        <strong>{selectedOperationApprovalLead}</strong>
                        <p>{selectedOperationApprovalState.reason}</p>
                      </div>
                      <div className="detail-action-buttons">
                        <button
                          className="action-button primary small"
                          disabled={isApprovalActionBusy}
                          onClick={() =>
                            onResolveSessionApproval(approvalSession!, "approved", selectedOperationRecommendedRule
                              ? {
                                  scope: selectedOperationRecommendedRule.scope,
                                  note: selectedOperationRecommendedRule.note
                                }
                              : undefined)
                          }
                          type="button"
                        >
                          {isApprovalActionBusy && approvalBusyDecision === "approved"
                            ? "批准中..."
                            : "批准继续执行"}
                        </button>
                        <button
                          className="action-button secondary small"
                          disabled={isApprovalActionBusy}
                          onClick={() =>
                            onResolveSessionApproval(approvalSession!, "rejected", selectedOperationRecommendedRule
                              ? {
                                  scope: selectedOperationRecommendedRule.scope,
                                  note: selectedOperationRecommendedRule.note
                                }
                              : undefined)
                          }
                          type="button"
                        >
                          {isApprovalActionBusy && approvalBusyDecision === "rejected"
                            ? "驳回中..."
                            : "驳回并回写"}
                        </button>
                        <button
                          className="action-button secondary small"
                          onClick={() => onOpenTarget(approvalSession!.id)}
                          type="button"
                        >
                          打开会话核对
                        </button>
                      </div>
                    </div>
                  </>
                ) : null}
              </div>
            ) : null}
            {selectedOperationFailureGuide ? (
              <div className="detail-action-band detail-action-band--direct">
                <div className="detail-action-lead">
                  <span className="comparison-label">{selectedOperationFailureGuide.label}</span>
                  <strong>{selectedOperationFailureGuide.lead}</strong>
                  <p>{selectedOperationFailureGuide.detail}</p>
                </div>
                <div className="detail-action-buttons">
                  {selectedOperationFailureGuide.primaryTarget === "session" &&
                  selectedOperationDetail.sessionId ? (
                    <button
                      className="action-button primary small"
                      onClick={() => onOpenTarget(selectedOperationDetail.sessionId!)}
                      type="button"
                    >
                      {selectedOperationFailureGuide.primaryLabel}
                    </button>
                  ) : selectedOperationAgent ? (
                    <button
                      className="action-button primary small"
                      onClick={() => onOpenAgentDetail(selectedOperationAgent.id)}
                      type="button"
                    >
                      {selectedOperationFailureGuide.primaryLabel}
                    </button>
                  ) : null}
                  {selectedOperationFailureGuide.secondaryTarget === "session" &&
                  selectedOperationDetail.sessionId ? (
                    <button
                      className="action-button secondary small"
                      onClick={() => onOpenTarget(selectedOperationDetail.sessionId!)}
                      type="button"
                    >
                      {selectedOperationFailureGuide.secondaryLabel}
                    </button>
                  ) : selectedOperationFailureGuide.secondaryTarget === "agent" &&
                    selectedOperationAgent ? (
                    <button
                      className="action-button secondary small"
                      onClick={() => onOpenAgentDetail(selectedOperationAgent.id)}
                      type="button"
                    >
                      {selectedOperationFailureGuide.secondaryLabel}
                    </button>
                  ) : null}
                  {selectedOperationDetail.agentId &&
                  selectedOperationDetail.type === "validate" ? (
                    <button
                      className="action-button secondary small"
                      disabled={isAuditDirectActionRunning}
                      onClick={() => onRetryValidateAgent(selectedOperationDetail.agentId!)}
                      type="button"
                    >
                      {isAuditDirectActionRunning && auditDirectActionState.action === "validate"
                        ? "校验中..."
                        : "重新校验草稿"}
                    </button>
                  ) : null}
                  {selectedOperationDetail.agentId &&
                  selectedOperationDetail.type === "apply" ? (
                    <button
                      className="action-button secondary small"
                      disabled={isAuditDirectActionRunning}
                      onClick={() => onRetryApplyAgent(selectedOperationDetail.agentId!)}
                      type="button"
                    >
                      {isAuditDirectActionRunning && auditDirectActionState.action === "apply"
                        ? "应用中..."
                        : "重新应用草稿"}
                    </button>
                  ) : null}
                  {selectedOperationDetail.agentId &&
                  selectedOperationDetail.type === "restart" ? (
                    <button
                      className="action-button secondary small"
                      disabled={isAuditDirectActionRunning}
                      onClick={() => onRetryRestartAgent(selectedOperationDetail.agentId!)}
                      type="button"
                    >
                      {isAuditDirectActionRunning && auditDirectActionState.action === "restart"
                        ? "重启中..."
                        : "按当前策略重启"}
                    </button>
                  ) : null}
                  <button
                    className="action-button ghost small"
                    onClick={focusCurrentFailureRuns}
                    type="button"
                  >
                    只看同类失败
                  </button>
                  {selectedOperationDetail.agentId ? (
                    <button
                      className="action-button secondary small"
                      onClick={() => onFocusAgentRecords(selectedOperationDetail.agentId!)}
                      type="button"
                    >
                      看该对象最近记录
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
            <div className="detail-action-band detail-action-band--direct">
              <div className="detail-action-lead">
                <span className="comparison-label">下一步建议</span>
                <strong>{selectedOperationActionLead}</strong>
                <p>{selectedOperationDetail.summary}</p>
              </div>
              <div className="detail-action-buttons">
                {selectedOperationDetail.sessionId && selectedOperationPrimaryTargetIsSession ? (
                  <button
                    className="action-button primary small"
                    onClick={() => onOpenTarget(selectedOperationDetail.sessionId!)}
                    type="button"
                  >
                    {selectedOperationPrimaryActionLabel}
                  </button>
                ) : selectedOperationAgent ? (
                  <button
                    className="action-button primary small"
                    onClick={() => onOpenAgentDetail(selectedOperationAgent.id)}
                    type="button"
                  >
                    {selectedOperationPrimaryActionLabel}
                  </button>
                ) : null}
                {selectedOperationPrimaryTargetIsSession && selectedOperationAgent ? (
                  <button
                    className="action-button secondary small"
                    onClick={() => onOpenAgentDetail(selectedOperationAgent.id)}
                    type="button"
                  >
                    打开对象详情
                  </button>
                ) : selectedOperationDetail.sessionId && !selectedOperationPrimaryTargetIsSession ? (
                  <button
                    className="action-button secondary small"
                    onClick={() => onOpenTarget(selectedOperationDetail.sessionId!)}
                    type="button"
                  >
                    打开关联会话
                  </button>
                ) : null}
                {selectedOperationDetail.agentId ? (
                  <button
                    className="action-button secondary small"
                    onClick={() => onFocusAgentRecords(selectedOperationDetail.agentId!)}
                    type="button"
                  >
                    只看该对象记录
                  </button>
                ) : null}
                {linkedAuditEvent &&
                selectedAuditEvent &&
                getAuditEventKey(linkedAuditEvent) !== getAuditEventKey(selectedAuditEvent) ? (
                  <button
                    className="action-button secondary small"
                    onClick={() => onFocusLinkedEvent(getAuditEventKey(linkedAuditEvent))}
                    type="button"
                  >
                    定位关联事件
                  </button>
                ) : null}
              </div>
            </div>
            <div className="empty-note">
              {selectedOperationDetail.summary}。先按上面的直接动作处理，再回来看步骤。
            </div>
            {selectedOperationSession?.guidance?.length ? (
              <div className="note-list">
                {selectedOperationSession.guidance.slice(0, 3).map((guide) => (
                  <div key={guide} className="note-item">
                    {guide}
                  </div>
                ))}
              </div>
            ) : null}
            <div className="list dense">
              {selectedOperationDetail.steps.map((step) => {
                const meta = getOperationStatusMeta(step.status);

                return (
                  <div key={step.stepId} className="operation-step">
                    <div className="list-head">
                      <div className="list-title">{step.label}</div>
                      <ToneChip tone={meta.tone} label={meta.label} />
                    </div>
                    <div className="list-copy">
                      {step.detail ?? "无附加说明。"}
                      <br />
                      开始：{step.startedAt}
                      {step.finishedAt ? ` · 结束：${step.finishedAt}` : ""}
                    </div>
                  </div>
                );
              })}
            </div>
            {selectedOperationDetail.error ? (
              <div className="composer-banner error">
                {formatErrorCopy(selectedOperationDetail.error, "先重试，或回到对象页继续排查。")}
              </div>
            ) : null}
          </>
        ) : (
          <div className="empty-note">没读到步骤。先换一条记录，或检查是否还没生成完成。</div>
        )}
      </section>
    </div>
  );
}
