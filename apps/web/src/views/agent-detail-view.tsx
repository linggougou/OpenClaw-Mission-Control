import type { AgentMemoryView, MemoryRecallDetail } from "@openclaw-mission-control/shared";
import { StatusChip, ToneChip } from "../console-chips";
import {
  buildSnapshotDiffChanges,
  diffLineClassName,
  formatDateTimeLabel,
  getCurrentOperationStep,
  getDataSourceStatusMeta,
  getMemoryFactTone,
  getMemoryItemTypeLabel,
  getMemoryLayerLabel,
  getMemoryLoopStatusLabel,
  getNextStepLabel,
  getOperationStatusMeta,
  getOperationStreamMeta,
  getOperationTypeLabel,
  getRestartStrategyLabel,
  getRestartVerificationVerdictLabel,
  getRevisionCompareModeLabel,
  getRevisionDiffSummary,
  getRevisionFieldLabel,
  getRevisionSourceLabel
} from "../console-helpers";
import type {
  AgentChangeState,
  AgentDiffResult,
  AgentRecord,
  AgentRevisionCompareMode,
  AgentRevisionDetail,
  AgentValidateResult,
  OperationDetail,
  OperationStreamState,
  RestartStrategy,
  RestartVerificationResult
} from "../console-types";

type OpenAuditOptions = {
  agentId?: string;
  operationId?: string;
  query?: string;
};

const dutyCopy = {
  latestOperationLoading: "最近操作接入中。现在：先执行一次草稿、回滚、重启或会话动作。",
  latestOperationEmpty: "暂无最近操作。现在：先执行一次草稿、回滚、重启或会话动作。",
  latestOperationError: "最近操作读取失败。现在：重试或检查操作流水。",
  memoryPanel: "先看工作记忆和 open loops，再决定要不要深入。",
  memoryLoading: "记忆视图生成中。现在：先等索引完成。",
  memoryEmpty: "记忆暂不可用。现在：先检查数据源连接。",
  memoryError: "记忆读取失败。现在：先检查数据源连接。",
  memoryLoopEmpty: "暂无 open loops。现在：继续观察或打开关联会话。",
  memoryFactsEmpty: "暂无稳定事实。现在：先补一次记忆索引。",
  memoryEpisodesEmpty: "暂无 episode。现在：接上正式记忆后再看。",
  recallPanel: "看召回为什么选这些条目。",
  recallLoading: "召回解释加载中。现在：先选一条 recall。",
  recallEmpty: "暂无可解释 recall。现在：先从 Memory 面板选一条召回。",
  recallError: "召回读取失败。现在：重新选择一条召回。",
  revisionTimeline: "先选版本，再对比或回滚。",
  revisionLoading: "修订时间线同步中。现在：稍后重试。",
  revisionEmpty: "暂无修订。现在：先保存草稿并应用一次。",
  revisionSelectEmpty: "先选一条修订。现在：从左侧点选版本。",
  revisionDetailLoading: "修订详情读取中。现在：稍后重试。",
  revisionDetailEmpty: "暂无可读修订。现在：先同步修订时间线。",
  revisionError: "修订读取失败。现在：稍后重试或刷新修订时间线。",
  draftPanel: "保存、校验、对比、应用都在这里。",
  draftLoading: "草稿和修订同步中。现在：稍后再改。",
  draftError: "草稿处理失败。现在：检查字段后再试。",
  diffPanel: "先看字段变化，再决定是否应用。",
  diffEmpty: "暂无配置差异。现在：先改模型或工作区再校验。",
  restartPanel: "应用后要不要重启，在这里处理。",
  restartStrategyLoading: "策略读取中。现在：先等设置同步。",
  restartError: "重启执行失败。现在：重试或检查策略。"
} as const;

function formatDutyError(section: string, nextStep: string, error: string | null) {
  if (!error) {
    return null;
  }

  return `${section}。现在：${nextStep}。${error}`;
}

function formatRevisionSnapshotLabel(snapshot: { model: string; workspace: string }) {
  return `模型 ${snapshot.model} · 工作区 ${snapshot.workspace}`;
}

function formatRevisionTimelineLabel(params: {
  isCurrent: boolean;
  isSelected: boolean;
  isLiveCompare: boolean;
}) {
  if (params.isSelected && params.isCurrent) {
    return "当前线上版 / 已选目标";
  }

  if (params.isSelected) {
    return "目标修订 / 已选中";
  }

  if (params.isCurrent) {
    return "当前线上版";
  }

  return params.isLiveCompare ? "对比目标" : "历史修订";
}

function formatRollbackConfirmationCopy(params: {
  selectedRevisionId: string;
  currentRevisionId: string;
  changeCount: number;
  rollbackAllowed: boolean;
}) {
  if (!params.rollbackAllowed) {
    return "当前选中的是线上版，不需要回滚。";
  }

  return `准备把当前线上版 ${params.currentRevisionId} 回退到目标修订 ${params.selectedRevisionId}，预计影响 ${params.changeCount} 个字段。`;
}

type AgentDetailViewProps = {
  selectedAgent: AgentRecord;
  selectedAgentChangeState: AgentChangeState | null;
  selectedAgentMemory: AgentMemoryView | null;
  selectedAgentRecall: MemoryRecallDetail | null;
  selectedRecallId: string | null;
  latestOperationId: string | null;
  latestOperationDetail: OperationDetail | null;
  latestOperationStreamState: OperationStreamState;
  latestOperationError: string | null;
  latestRestartVerification: RestartVerificationResult | null;
  restartStrategy: RestartStrategy | null;
  restartActionError: string | null;
  restartActionNotice: string | null;
  isRestartingAgent: boolean;
  isVerifyingRestart: boolean;
  isLoadingAgentMemory: boolean;
  agentMemoryError: string | null;
  isLoadingAgentRecall: boolean;
  agentRecallError: string | null;
  isLoadingAgentChangeState: boolean;
  selectedAgentRevisionId: string | null;
  selectedAgentRevisionCompareMode: AgentRevisionCompareMode;
  selectedAgentRevisionDetail: AgentRevisionDetail | null;
  selectedAgentLiveRevisionDetail: AgentRevisionDetail | null;
  isLoadingAgentRevisionDetail: boolean;
  agentRevisionError: string | null;
  agentDraftError: string | null;
  agentDraftNotice: string | null;
  agentDraftModel: string;
  agentDraftWorkspace: string;
  isSavingAgentDraft: boolean;
  isValidatingAgentDraft: boolean;
  isDiffingAgentDraft: boolean;
  isApplyingAgentDraft: boolean;
  isRollingBackAgentDraft: boolean;
  agentValidateResult: AgentValidateResult | null;
  agentDiffResult: AgentDiffResult | null;
  onSelectRecall: (recallId: string) => void;
  onOpenTarget: (target: string) => void;
  onOpenAgentSession: (agentId: string) => void;
  onOpenAudit: (options?: OpenAuditOptions) => void;
  onRollbackAgent: (targetRevisionId?: string) => void;
  onSelectRevision: (revisionId: string) => void;
  onRevisionCompareModeChange: (mode: AgentRevisionCompareMode) => void;
  onAgentDraftModelChange: (value: string) => void;
  onAgentDraftWorkspaceChange: (value: string) => void;
  onSaveAgentDraft: () => void;
  onValidateAgentDraft: () => void;
  onDiffAgentDraft: () => void;
  onApplyAgentDraft: () => void;
  onRestartAgent: (mode: "auto" | "manual") => void;
  onVerifyRestart: () => void;
};

export function AgentDetailView({
  selectedAgent,
  selectedAgentChangeState,
  selectedAgentMemory,
  selectedAgentRecall,
  selectedRecallId,
  latestOperationId,
  latestOperationDetail,
  latestOperationStreamState,
  latestOperationError,
  latestRestartVerification,
  restartStrategy,
  restartActionError,
  restartActionNotice,
  isRestartingAgent,
  isVerifyingRestart,
  isLoadingAgentMemory,
  agentMemoryError,
  isLoadingAgentRecall,
  agentRecallError,
  isLoadingAgentChangeState,
  selectedAgentRevisionId,
  selectedAgentRevisionCompareMode,
  selectedAgentRevisionDetail,
  selectedAgentLiveRevisionDetail,
  isLoadingAgentRevisionDetail,
  agentRevisionError,
  agentDraftError,
  agentDraftNotice,
  agentDraftModel,
  agentDraftWorkspace,
  isSavingAgentDraft,
  isValidatingAgentDraft,
  isDiffingAgentDraft,
  isApplyingAgentDraft,
  isRollingBackAgentDraft,
  agentValidateResult,
  agentDiffResult,
  onSelectRecall,
  onOpenTarget,
  onOpenAgentSession,
  onOpenAudit,
  onRollbackAgent,
  onSelectRevision,
  onRevisionCompareModeChange,
  onAgentDraftModelChange,
  onAgentDraftWorkspaceChange,
  onSaveAgentDraft,
  onValidateAgentDraft,
  onDiffAgentDraft,
  onApplyAgentDraft,
  onRestartAgent,
  onVerifyRestart
}: AgentDetailViewProps) {
  const effectiveDiffLines =
    agentDiffResult && agentDiffResult.changes.length > 0
      ? agentDiffResult.changes.map(
          (change) => `~ ${change.path}: ${change.before} -> ${change.after}`
        )
      : selectedAgent.pendingDiff ?? [];
  const restartLikelyRequired = agentDiffResult
    ? agentDiffResult.restartRequired
    : selectedAgent.restartPlan.includes("重启");
  const memorySourceMeta = getDataSourceStatusMeta(
    selectedAgentMemory?.sourceStatus ?? (agentMemoryError ? "not_connected" : "partial")
  );
  const activeRecallId =
    selectedRecallId ?? selectedAgentMemory?.recentRecalls[0]?.recallId ?? null;
  const activeRecallPreview =
    selectedAgentMemory?.recentRecalls.find((item) => item.recallId === activeRecallId) ??
    null;
  const recallStatusMeta = getDataSourceStatusMeta(
    selectedAgentRecall?.status ?? (agentRecallError ? "not_connected" : "partial")
  );
  const revisionTimeline = [...(selectedAgentChangeState?.revisions ?? [])].reverse();
  const latestOperationStreamMeta = getOperationStreamMeta(latestOperationStreamState);
  const latestOperationStep = getCurrentOperationStep(latestOperationDetail);
  const latestAgentRevision =
    selectedAgentChangeState?.revisions[selectedAgentChangeState.revisions.length - 1] ?? null;
  const selectedAgentRevisionSummary =
    selectedAgentChangeState?.revisions.find(
      (revision) => revision.revisionId === selectedAgentRevisionId
    ) ?? latestAgentRevision;
  const selectedAgentRevisionCompareChanges =
    selectedAgentRevisionCompareMode === "current"
      ? selectedAgentRevisionDetail && selectedAgentLiveRevisionDetail
        ? buildSnapshotDiffChanges(
            selectedAgentLiveRevisionDetail.revision.snapshot,
            selectedAgentRevisionDetail.revision.snapshot
          )
        : []
      : selectedAgentRevisionDetail?.changes ?? [];
  const selectedAgentRevisionCompareLines = selectedAgentRevisionCompareChanges.flatMap(
    (change) => [
      `- ${getRevisionFieldLabel(change.path)}: ${change.before}`,
      `+ ${getRevisionFieldLabel(change.path)}: ${change.after}`
    ]
  );
  const selectedAgentRevisionCompareChangeCount = selectedAgentRevisionCompareChanges.length;
  const selectedAgentRevisionCanRollback =
    !!selectedAgentRevisionSummary &&
    !!latestAgentRevision &&
    selectedAgentRevisionSummary.revisionId !== latestAgentRevision.revisionId;
  const selectedAgentRevisionIsCurrent =
    !!latestAgentRevision &&
    !!selectedAgentRevisionSummary &&
    selectedAgentRevisionSummary.revisionId === latestAgentRevision.revisionId;
  const selectedAgentRevisionPositionLabel = selectedAgentRevisionIsCurrent
    ? "当前线上版"
    : "目标修订";
  const selectedAgentRevisionTimelineLabel = formatRevisionTimelineLabel({
    isCurrent: selectedAgentRevisionIsCurrent,
    isSelected: true,
    isLiveCompare: selectedAgentRevisionCompareMode === "current"
  });
  const revisionCompareTargetLabel =
    selectedAgentRevisionCompareMode === "current"
      ? selectedAgentLiveRevisionDetail?.revision.revisionId ?? "当前线上版"
      : selectedAgentRevisionDetail?.previousRevision?.revisionId ?? "无上一版";
  const revisionCompareModeLabel = getRevisionCompareModeLabel(
    selectedAgentRevisionCompareMode
  );
  const revisionCompareSummary =
    selectedAgentRevisionCompareMode === "current"
      ? selectedAgentRevisionSummary
        ? selectedAgentRevisionCanRollback
          ? `如果回到 ${selectedAgentRevisionSummary.revisionId}，将相对当前线上版调整 ${selectedAgentRevisionCompareChangeCount} 个字段。`
          : "当前选中的就是线上修订，不会产生额外配置变化。"
        : "先选择一条修订记录。"
      : getRevisionDiffSummary(selectedAgentRevisionDetail);
  const rollbackConfirmationCopy = selectedAgentRevisionSummary && latestAgentRevision
    ? formatRollbackConfirmationCopy({
        selectedRevisionId: selectedAgentRevisionSummary.revisionId,
        currentRevisionId: latestAgentRevision.revisionId,
        changeCount: selectedAgentRevisionCompareChangeCount,
        rollbackAllowed: selectedAgentRevisionCanRollback
      })
    : null;
  const rollbackSafetyLabel = selectedAgentRevisionCanRollback
    ? `可回滚到 ${selectedAgentRevisionSummary?.revisionId ?? "当前目标"}`
    : "当前线上版，无需回滚";

  return (
    <div className="view-stack">
      <section className="hero-panel compact">
        <div className="hero-copy">
          <p className="eyebrow">当前选中智能体</p>
          <h1 className="hero-title">{selectedAgent.name}</h1>
          <p className="lede">
            {selectedAgent.role} · {selectedAgent.id} · {selectedAgent.summary}
          </p>
          <div className="hero-actions">
            <StatusChip status={selectedAgent.status} />
            <ToneChip tone="dark" label={selectedAgent.draftState} />
            <ToneChip tone="amber" label={selectedAgent.releaseStage} />
          </div>
        </div>
        <div className="summary-card">
          <div className="summary-header">
            <div>
              <p className="panel-title">当前处置重点</p>
              <p className="panel-copy">先确认状态是否可信，再决定应用、恢复还是继续观察。</p>
            </div>
          </div>
          <div className="summary-list">
            <div className="summary-item">
              <span className="summary-dot" />
              <span>{selectedAgent.releaseStage}</span>
            </div>
            <div className="summary-item">
              <span className="summary-dot" />
              <span>{selectedAgent.restartPlan}</span>
            </div>
            <div className="summary-item">
              <span className="summary-dot" />
              <span>{selectedAgent.riskNote}</span>
            </div>
          </div>
        </div>
      </section>

      <section className="stat-band">
        <div className="stat-card">
          <div className="stat-label">模型</div>
          <div className="stat-value small-text">{selectedAgent.model}</div>
          <div className="stat-note">当前执行模型</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">工作区</div>
          <div className="stat-value small-text">{selectedAgent.workspace}</div>
          <div className="stat-note">本次任务所在工作区</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">责任人</div>
          <div className="stat-value small-text">{selectedAgent.owner}</div>
          <div className="stat-note">当前责任人</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">最近信号</div>
          <div className="stat-value small-text">{selectedAgent.lastSeen}</div>
          <div className="stat-note">最近一次可信状态更新时间</div>
        </div>
      </section>

      <section className="card-grid">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">最近操作</p>
              <p className="panel-copy">追踪最近一次动作。先看状态，再看下一步。</p>
            </div>
            <ToneChip
              tone={latestOperationStreamMeta.tone}
              label={latestOperationStreamMeta.label}
            />
          </div>
          {formatDutyError("最近操作读取失败", dutyCopy.latestOperationError, latestOperationError) ? (
            <div className="composer-banner error">
              {formatDutyError("最近操作读取失败", dutyCopy.latestOperationError, latestOperationError)}
            </div>
          ) : null}
          {latestOperationDetail ? (
            <>
              <div className="detail-pairs compact">
                <div>
                  <span>操作类型</span>
                  <strong>{getOperationTypeLabel(latestOperationDetail.type)}</strong>
                </div>
                <div>
                  <span>当前状态</span>
                  <strong>
                    {getOperationStatusMeta(latestOperationDetail.status).label}
                  </strong>
                </div>
                <div>
                  <span>下一动作</span>
                  <strong>{getNextStepLabel(latestOperationDetail.nextStep)}</strong>
                </div>
              </div>
              <div className="empty-note">{latestOperationDetail.summary}</div>
              {latestOperationStep ? (
                <div className="detail-pairs compact">
                  <div>
                    <span>当前步骤</span>
                    <strong>{latestOperationStep.label}</strong>
                  </div>
                  <div>
                    <span>步骤状态</span>
                    <strong>
                      {getOperationStatusMeta(latestOperationStep.status).label}
                    </strong>
                  </div>
                  <div>
                    <span>步骤说明</span>
                    <strong>{latestOperationStep.detail ?? "等待步骤回写"}</strong>
                  </div>
                </div>
              ) : null}
            </>
          ) : latestOperationId ? (
            <div className="empty-note">{dutyCopy.latestOperationLoading}</div>
          ) : (
            <div className="empty-note">{dutyCopy.latestOperationEmpty}</div>
          )}
        </article>
      </section>

      <section className="card-grid two">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">Memory 面板</p>
              <p className="panel-copy">{dutyCopy.memoryPanel}</p>
            </div>
            <ToneChip tone={memorySourceMeta.tone} label={memorySourceMeta.label} />
          </div>
          {formatDutyError("记忆读取失败", dutyCopy.memoryError, agentMemoryError) ? (
            <div className="composer-banner error">
              {formatDutyError("记忆读取失败", dutyCopy.memoryError, agentMemoryError)}
            </div>
          ) : null}
          {isLoadingAgentMemory && !selectedAgentMemory ? (
            <div className="empty-note">{dutyCopy.memoryLoading}</div>
          ) : selectedAgentMemory ? (
            <div className="view-stack">
              <div className="memory-callout">
                <strong>工作记忆摘要</strong>
                <p>{selectedAgentMemory.workingSummary}</p>
              </div>
              <div className="detail-pairs compact">
                <div>
                  <span>最近索引</span>
                  <strong>{formatDateTimeLabel(selectedAgentMemory.lastIndexedAt)}</strong>
                </div>
                <div>
                  <span>Open Loops</span>
                  <strong>{selectedAgentMemory.openLoops.length} 条</strong>
                </div>
                <div>
                  <span>近期 Episodes</span>
                  <strong>{selectedAgentMemory.recentEpisodes.length} 条</strong>
                </div>
                <div>
                  <span>稳定事实</span>
                  <strong>{selectedAgentMemory.stableFacts.length} 条</strong>
                </div>
              </div>
              {selectedAgentMemory.recentRecalls.length > 0 ? (
                <div className="filter-row">
                  {selectedAgentMemory.recentRecalls.map((item) => (
                    <button
                      key={item.recallId}
                      className={`filter-button ${
                        activeRecallId === item.recallId ? "active" : ""
                      }`}
                      onClick={() => onSelectRecall(item.recallId)}
                      type="button"
                    >
                      <strong>{item.title}</strong>
                      <span>{item.selectedCount} 条</span>
                    </button>
                  ))}
                </div>
              ) : null}
              {selectedAgentMemory.openLoops.length > 0 ? (
                <div className="tool-list">
                  {selectedAgentMemory.openLoops.map((loop) => {
                    const relatedTarget = loop.relatedEntities.find(
                      (entity) =>
                        entity.entityType === "session" || entity.entityType === "agent"
                    );

                    return (
                      <div key={loop.id} className="tool-item">
                        <div className="list-head">
                          <div className="list-title">{loop.title}</div>
                          <ToneChip
                            tone={loop.tone}
                            label={getMemoryLoopStatusLabel(loop.status)}
                          />
                        </div>
                        <div className="list-copy">{loop.nextAction}</div>
                        <div className="composer-meta">
                          <span>负责人：{loop.owner}</span>
                          <span>最近更新：{formatDateTimeLabel(loop.updatedAt)}</span>
                          {loop.relatedEntities[0] ? (
                            <span>关联：{loop.relatedEntities[0].label}</span>
                          ) : null}
                        </div>
                        {relatedTarget ? (
                          <div className="panel-actions">
                            <button
                              className="action-button secondary small"
                              onClick={() => onOpenTarget(relatedTarget.entityId)}
                              type="button"
                            >
                              {relatedTarget.entityType === "session"
                                ? "打开关联会话"
                                : "打开关联智能体"}
                            </button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="empty-note">{dutyCopy.memoryLoopEmpty}</div>
              )}
            </div>
          ) : (
            <div className="empty-note">{dutyCopy.memoryEmpty}</div>
          )}
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">Recall Inspector</p>
              <p className="panel-copy">{dutyCopy.recallPanel}</p>
            </div>
            <ToneChip
              tone={selectedAgentRecall ? recallStatusMeta.tone : "dark"}
              label={selectedAgentRecall ? recallStatusMeta.label : "未选择"}
            />
          </div>
          {formatDutyError("召回读取失败", dutyCopy.recallError, agentRecallError) ? (
            <div className="composer-banner error">
              {formatDutyError("召回读取失败", dutyCopy.recallError, agentRecallError)}
            </div>
          ) : null}
          {isLoadingAgentRecall && !selectedAgentRecall ? (
            <div className="empty-note">{dutyCopy.recallLoading}</div>
          ) : selectedAgentRecall ? (
            <div className="view-stack">
              <div className="detail-pairs compact">
                <div>
                  <span>Recall ID</span>
                  <strong>{selectedAgentRecall.recallId}</strong>
                </div>
                <div>
                  <span>召回范围</span>
                  <strong>{selectedAgentRecall.scope.label}</strong>
                </div>
                <div>
                  <span>生成时间</span>
                  <strong>{formatDateTimeLabel(selectedAgentRecall.createdAt)}</strong>
                </div>
                <div>
                  <span>选中条目</span>
                  <strong>{selectedAgentRecall.selectedItems.length} 条</strong>
                </div>
                <div>
                  <span>被抑制条目</span>
                  <strong>{selectedAgentRecall.suppressedItems.length} 条</strong>
                </div>
                <div>
                  <span>预算</span>
                  <strong>{selectedAgentRecall.finalContextPack.budgetTokens} tokens</strong>
                </div>
              </div>
              <div className="memory-callout">
                <strong>{recallStatusMeta.label}</strong>
                <p>
                  {selectedAgentRecall.query}
                  {activeRecallPreview ? `\n\n摘要：${activeRecallPreview.summary}` : ""}
                </p>
              </div>
              <div className="card-grid two">
                <div>
                  <p className="panel-copy">Ranking Factors</p>
                  <div className="note-list">
                    {selectedAgentRecall.rankingFactors.map((factor) => (
                      <div key={factor.label} className="note-item">
                        <strong>{factor.label}</strong> · 权重{" "}
                        {(factor.weight * 100).toFixed(0)}% · {factor.reason}
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="panel-copy">Context Pack</p>
                  <div className="note-list">
                    {selectedAgentRecall.finalContextPack.includedSections.map((section) => (
                      <div key={section} className="note-item">
                        已注入：{section}
                      </div>
                    ))}
                    {selectedAgentRecall.finalContextPack.omittedNotes.map((note) => (
                      <div key={note} className="note-item">
                        省略：{note}
                      </div>
                    ))}
                    <div className="note-item">{selectedAgentRecall.finalContextPack.guidance}</div>
                  </div>
                </div>
              </div>
              <div>
                <p className="panel-copy">Selected Items</p>
              <div className="tool-list">
                {selectedAgentRecall.selectedItems.map((item) => {
                  const relatedTarget = item.relatedEntities.find(
                    (entity) =>
                      entity.entityType === "session" || entity.entityType === "agent"
                  );

                  return (
                    <div key={item.itemId} className="tool-item">
                      <div className="list-head">
                        <div className="list-title">{item.title}</div>
                        <ToneChip
                          tone={item.itemType === "open_loop" ? "amber" : "teal"}
                          label={getMemoryItemTypeLabel(item.itemType)}
                        />
                      </div>
                      <div className="list-copy">{item.summary}</div>
                      <div className="composer-meta">
                        <span>来源：{item.sourceLabel}</span>
                        <span>层级：{getMemoryLayerLabel(item.layer)}</span>
                        <span>分数：{(item.score * 100).toFixed(0)}%</span>
                        <span>更新于：{formatDateTimeLabel(item.updatedAt)}</span>
                      </div>
                      {item.relatedEntities.length > 0 ? (
                        <div className="composer-meta">
                          {item.relatedEntities.slice(0, 3).map((entity) => (
                            <span key={`${item.itemId}-${entity.entityType}-${entity.entityId}`}>
                              {entity.label}
                            </span>
                          ))}
                        </div>
                      ) : null}
                      {relatedTarget ? (
                        <div className="panel-actions">
                          <button
                            className="action-button secondary small"
                            onClick={() => onOpenTarget(relatedTarget.entityId)}
                            type="button"
                          >
                            {relatedTarget.entityType === "session"
                              ? "打开来源会话"
                              : "打开来源智能体"}
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              </div>
              <div>
                <p className="panel-copy">Suppressed Items</p>
                {selectedAgentRecall.suppressedItems.length > 0 ? (
                  <div className="tool-list">
                    {selectedAgentRecall.suppressedItems.map((item) => (
                      <div key={item.itemId} className="tool-item">
                        <div className="list-head">
                          <div className="list-title">{item.title}</div>
                          <ToneChip
                            tone="dark"
                            label={`${getMemoryItemTypeLabel(item.itemType)} · ${(item.score * 100).toFixed(0)}%`}
                          />
                        </div>
                        <div className="list-copy">{item.summary}</div>
                        <div className="composer-meta">
                          <span>{item.sourceLabel}</span>
                          <span>{getMemoryLayerLabel(item.layer)}</span>
                          <span>{formatDateTimeLabel(item.updatedAt)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="empty-note">当前没有被抑制的 recall 条目。</div>
                )}
              </div>
            </div>
          ) : (
            <div className="empty-note">{dutyCopy.recallEmpty}</div>
          )}
        </article>
      </section>

      <section className="card-grid two">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">近期 Episodes</p>
              <p className="panel-copy">把最近决策、会话、修复和问题当作情景记忆来看。</p>
            </div>
          </div>
          {selectedAgentMemory && selectedAgentMemory.recentEpisodes.length > 0 ? (
            <div className="tool-list">
              {selectedAgentMemory.recentEpisodes.map((episode) => {
                const relatedTarget = episode.relatedEntities.find(
                  (entity) =>
                    entity.entityType === "session" || entity.entityType === "agent"
                );

                return (
                  <div key={episode.id} className="tool-item">
                    <div className="list-head">
                      <div className="list-title">{episode.title}</div>
                      <ToneChip tone={episode.tone} label={episode.kind} />
                    </div>
                    <div className="list-copy">{episode.summary}</div>
                    <div className="composer-meta">
                      <span>{getMemoryLayerLabel(episode.sourceLayer)}</span>
                      <span>{formatDateTimeLabel(episode.occurredAt)}</span>
                    </div>
                    {relatedTarget ? (
                      <div className="panel-actions">
                        <button
                          className="action-button secondary small"
                          onClick={() => onOpenTarget(relatedTarget.entityId)}
                          type="button"
                        >
                          {relatedTarget.entityType === "session"
                            ? "查看关联会话"
                            : "查看关联智能体"}
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="empty-note">{dutyCopy.memoryEpisodesEmpty}</div>
          )}
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">稳定事实与来源健康</p>
              <p className="panel-copy">长期事实和记忆来源放在一起看，方便判断这条记忆能不能信。</p>
            </div>
          </div>
          {selectedAgentMemory ? (
            <div className="view-stack">
              <div className="tool-list">
                {selectedAgentMemory.stableFacts.map((fact) => (
                  <div key={fact.id} className="tool-item">
                    <div className="list-head">
                      <div className="list-title">{fact.title}</div>
                      <ToneChip
                        tone={getMemoryFactTone(fact.confidence)}
                        label={`可信度 ${(fact.confidence * 100).toFixed(0)}%`}
                      />
                    </div>
                    <div className="list-copy">{fact.summary}</div>
                    <div className="composer-meta">
                      <span>{getMemoryLayerLabel(fact.sourceLayer)}</span>
                      <span>更新于 {formatDateTimeLabel(fact.updatedAt)}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div>
                <p className="panel-copy">来源健康</p>
                <div className="tool-list">
                  {selectedAgentMemory.sourceHealth.map((source) => {
                    const sourceMeta = getDataSourceStatusMeta(source.status);

                    return (
                      <div key={source.sourceId} className="tool-item">
                        <div className="list-head">
                          <div className="list-title">{source.label}</div>
                          <ToneChip tone={sourceMeta.tone} label={sourceMeta.label} />
                        </div>
                        <div className="list-copy">{source.note}</div>
                        <div className="composer-meta">
                          <span>{getMemoryLayerLabel(source.layer)}</span>
                          <span>{formatDateTimeLabel(source.lastUpdatedAt)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="empty-note">{dutyCopy.memoryFactsEmpty}</div>
          )}
        </article>
      </section>

      <section className="card-grid two">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">期望态 vs 观察态</p>
              <p className="panel-copy">先确认目标配置和当前运行态差在哪里。</p>
            </div>
          </div>
          <div className="comparison-grid">
            <div className="comparison-card">
              <span className="comparison-label">期望态</span>
              <p>{selectedAgent.desiredState}</p>
            </div>
            <div className="comparison-card">
              <span className="comparison-label">观察态</span>
              <p>{selectedAgent.observedState}</p>
            </div>
          </div>
          <div className="note-list">
            {selectedAgent.recentSignals.map((signal) => (
              <div key={signal} className="note-item">
                {signal}
              </div>
            ))}
          </div>
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">发布与恢复计划</p>
              <p className="panel-copy">把当前阶段、恢复方式和风险提醒放在一起看。</p>
            </div>
          </div>
          <div className="detail-pairs">
            <div>
              <span>当前阶段</span>
              <strong>{selectedAgent.releaseStage}</strong>
            </div>
            <div>
              <span>重启策略</span>
              <strong>{selectedAgent.restartPlan}</strong>
            </div>
            <div>
              <span>风险提醒</span>
              <strong>{selectedAgent.riskNote}</strong>
            </div>
          </div>
          <div className="panel-actions">
            <button
              className="action-button primary small"
              onClick={() => onOpenAgentSession(selectedAgent.id)}
              type="button"
            >
              打开关联会话
            </button>
            <button
              className="action-button secondary small"
              disabled={
                isRollingBackAgentDraft ||
                !selectedAgentChangeState ||
                selectedAgentChangeState.revisions.length < 2
              }
              onClick={() => onRollbackAgent()}
              type="button"
            >
              {isRollingBackAgentDraft ? "回滚中..." : "回滚到上一修订"}
            </button>
            <button
              className="action-button secondary small"
              onClick={() => onOpenAudit({ agentId: selectedAgent.id })}
              type="button"
            >
              查看审计轨迹
            </button>
          </div>
        </article>
      </section>

      <section className="card-grid two">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">修订时间线</p>
              <p className="panel-copy">{dutyCopy.revisionTimeline}</p>
            </div>
            <ToneChip
              tone={latestAgentRevision ? "mint" : "dark"}
              label={latestAgentRevision ? `${revisionTimeline.length} 个修订` : "暂无修订"}
            />
          </div>
          {isLoadingAgentChangeState ? (
            <div className="empty-note">{dutyCopy.revisionLoading}</div>
          ) : revisionTimeline.length > 0 ? (
            <div className="list dense revision-list">
              {revisionTimeline.map((revision) => {
                const isCurrent = latestAgentRevision?.revisionId === revision.revisionId;
                const isSelected =
                  selectedAgentRevisionSummary?.revisionId === revision.revisionId;

                return (
                  <button
                    key={revision.revisionId}
                    className={`list-item clickable ${isSelected ? "active" : ""}`}
                    onClick={() => onSelectRevision(revision.revisionId)}
                    type="button"
                  >
                    <div className="list-head">
                      <div className="list-title">{revision.label}</div>
                      <ToneChip
                        tone={isCurrent ? "mint" : isSelected ? "amber" : "dark"}
                        label={formatRevisionTimelineLabel({
                          isCurrent,
                          isSelected,
                          isLiveCompare: selectedAgentRevisionCompareMode === "current"
                        })}
                      />
                    </div>
                    <div className="list-copy">
                      {getRevisionSourceLabel(revision.source)} ·{" "}
                      {formatDateTimeLabel(revision.createdAt)}
                    </div>
                    <div className="composer-meta">
                      <span>{revision.revisionId}</span>
                      {isCurrent ? <span>当前线上版</span> : null}
                      {isSelected ? <span>已选中目标</span> : null}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="empty-note">{dutyCopy.revisionEmpty}</div>
          )}
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">修订对比与回滚</p>
              <p className="panel-copy">先看当前线上版，再决定要不要回到这条目标修订。</p>
            </div>
            <ToneChip
              tone={
                isLoadingAgentRevisionDetail
                  ? "amber"
                  : selectedAgentRevisionCanRollback
                    ? "amber"
                    : "mint"
              }
              label={
                isLoadingAgentRevisionDetail
                  ? "读取中"
                  : selectedAgentRevisionCanRollback
                    ? "可回滚"
                    : "当前线上版"
              }
            />
          </div>
          {!selectedAgentRevisionSummary ? (
            <div className="empty-note">{dutyCopy.revisionSelectEmpty}</div>
          ) : (
            <>
              <div className="revision-rail">
                <div
                  className={`revision-rail-card ${
                    selectedAgentRevisionIsCurrent ? "is-current" : ""
                  }`}
                >
                  <span>当前线上版</span>
                  <strong>
                    {selectedAgentLiveRevisionDetail?.revision.revisionId ?? "未同步"}
                  </strong>
                  <p>回滚前的对照基线</p>
                </div>
                <div
                  className={`revision-rail-card ${
                    selectedAgentRevisionIsCurrent ? "is-current" : "is-target"
                  }`}
                >
                  <span>目标修订</span>
                  <strong>{selectedAgentRevisionSummary.revisionId}</strong>
                  <p>{selectedAgentRevisionTimelineLabel}</p>
                </div>
                <div className="revision-rail-card">
                  <span>对比模式</span>
                  <strong>{revisionCompareModeLabel}</strong>
                  <p>
                    {selectedAgentRevisionCompareMode === "current"
                      ? "先看回滚后会改什么"
                      : "先看这版和上一版的差异"}
                  </p>
                </div>
              </div>
              <div className="filter-row">
                <button
                  className={`filter-button ${
                    selectedAgentRevisionCompareMode === "current" ? "active" : ""
                  }`}
                  onClick={() => onRevisionCompareModeChange("current")}
                  type="button"
                >
                  <strong>对比当前线上版</strong>
                  <span>回滚前先看会改什么</span>
                </button>
                <button
                  className={`filter-button ${
                    selectedAgentRevisionCompareMode === "previous" ? "active" : ""
                  }`}
                  onClick={() => onRevisionCompareModeChange("previous")}
                  type="button"
                >
                  <strong>对比上一版</strong>
                  <span>看这版当时改了什么</span>
                </button>
              </div>
              {agentRevisionError ? (
                <div className="composer-banner error">
                  {formatDutyError("修订读取失败", dutyCopy.revisionError, agentRevisionError)}
                </div>
              ) : null}
              {isLoadingAgentRevisionDetail && !selectedAgentRevisionDetail ? (
                <div className="empty-note">{dutyCopy.revisionDetailLoading}</div>
              ) : selectedAgentRevisionDetail ? (
                <>
                  <div className="detail-pairs compact">
                    <div>
                      <span>选中修订</span>
                      <strong>{selectedAgentRevisionSummary.revisionId}</strong>
                    </div>
                    <div>
                      <span>当前位置</span>
                      <strong>{selectedAgentRevisionPositionLabel}</strong>
                    </div>
                    <div>
                      <span>对比基准</span>
                      <strong>{revisionCompareTargetLabel}</strong>
                    </div>
                    <div>
                      <span>修订来源</span>
                      <strong>
                        {getRevisionSourceLabel(selectedAgentRevisionDetail.revision.source)}
                      </strong>
                    </div>
                    <div>
                      <span>创建时间</span>
                      <strong>
                        {formatDateTimeLabel(selectedAgentRevisionDetail.revision.createdAt)}
                      </strong>
                    </div>
                  </div>
                  <div className="comparison-grid">
                    <div className="comparison-card revision-confirmation-card">
                      <span className="comparison-label">回滚前确认</span>
                      <strong>{rollbackSafetyLabel}</strong>
                      <p>{rollbackConfirmationCopy}</p>
                      <div className="revision-confirmation-meta">
                        <span>
                          当前线上版：
                          {selectedAgentLiveRevisionDetail?.revision.revisionId ?? "未同步"}
                        </span>
                        <span>目标修订：{selectedAgentRevisionSummary.revisionId}</span>
                        <span>
                          影响字段：
                          {selectedAgentRevisionCanRollback
                            ? `${selectedAgentRevisionCompareChangeCount} 个`
                            : "无额外变化"}
                        </span>
                      </div>
                    </div>
                    <div className="comparison-card">
                      <span className="comparison-label">选中修订快照</span>
                      <strong>{selectedAgentRevisionDetail.revision.label}</strong>
                      <p>
                        {formatRevisionSnapshotLabel(selectedAgentRevisionDetail.revision.snapshot)}
                        <br />
                        修订来源：{getRevisionSourceLabel(selectedAgentRevisionDetail.revision.source)}
                      </p>
                    </div>
                    <div className="comparison-card">
                      <span className="comparison-label">{revisionCompareModeLabel}</span>
                      <strong>
                        {selectedAgentRevisionCompareChanges.length > 0
                          ? `变更 ${selectedAgentRevisionCompareChanges.length} 个字段`
                          : "没有字段变化"}
                      </strong>
                      <p>{revisionCompareSummary}</p>
                    </div>
                  </div>
                  {selectedAgentRevisionCompareLines.length > 0 ? (
                    <div className="diff-panel">
                      {selectedAgentRevisionCompareLines.map((line) => (
                        <div key={line} className={diffLineClassName(line)}>
                          {line}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="empty-note">本版和对比目标没有字段变化。</div>
                  )}
                  <div className="panel-actions">
                    <button
                      className="action-button primary small"
                      disabled={!selectedAgentRevisionCanRollback || isRollingBackAgentDraft}
                      onClick={() => onRollbackAgent(selectedAgentRevisionSummary.revisionId)}
                      type="button"
                    >
                      {isRollingBackAgentDraft
                        ? "回滚中..."
                        : selectedAgentRevisionCanRollback
                          ? `确认回滚到 ${selectedAgentRevisionSummary.revisionId}`
                          : "当前线上版，无需回滚"}
                    </button>
                    <button
                      className="action-button secondary small"
                      onClick={() =>
                        onOpenAudit({
                          agentId: selectedAgent.id,
                          query: selectedAgentRevisionSummary.revisionId
                        })
                      }
                      type="button"
                    >
                      查看该修订流水
                    </button>
                    {latestAgentRevision &&
                    selectedAgentRevisionSummary.revisionId !== latestAgentRevision.revisionId ? (
                      <button
                        className="action-button secondary small"
                        onClick={() => onSelectRevision(latestAgentRevision.revisionId)}
                        type="button"
                      >
                        回看当前线上版
                      </button>
                    ) : null}
                  </div>
                </>
              ) : (
                <div className="empty-note">{dutyCopy.revisionDetailEmpty}</div>
              )}
            </>
          )}
        </article>
      </section>

      <section className="card-grid two">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">草稿发布台</p>
              <p className="panel-copy">{dutyCopy.draftPanel}</p>
            </div>
          </div>
          {formatDutyError("草稿处理失败", dutyCopy.draftError, agentDraftError) ? (
            <div className="composer-banner error">
              {formatDutyError("草稿处理失败", dutyCopy.draftError, agentDraftError)}
            </div>
          ) : null}
          {agentDraftNotice ? <div className="composer-banner">{agentDraftNotice}</div> : null}
          {latestOperationId ? (
            <div className="panel-actions">
              <button
                className="action-button secondary small"
                onClick={() =>
                  onOpenAudit({
                    agentId: selectedAgent.id,
                    operationId: latestOperationId
                  })
                }
                type="button"
              >
                在审计中查看最近操作
              </button>
            </div>
          ) : null}
          {isLoadingAgentChangeState ? (
            <div className="empty-note">{dutyCopy.draftLoading}</div>
          ) : (
            <div className="draft-editor">
              <label className="draft-field">
                <span>模型</span>
                <input
                  className="draft-input"
                  onChange={(event) => onAgentDraftModelChange(event.target.value)}
                  value={agentDraftModel}
                />
              </label>
              <label className="draft-field">
                <span>工作区</span>
                <input
                  className="draft-input"
                  onChange={(event) => onAgentDraftWorkspaceChange(event.target.value)}
                  value={agentDraftWorkspace}
                />
              </label>
              <div className="panel-actions">
                <button
                  className="action-button secondary small"
                  disabled={isSavingAgentDraft}
                  onClick={onSaveAgentDraft}
                  type="button"
                >
                  {isSavingAgentDraft ? "保存中..." : "保存草稿"}
                </button>
                <button
                  className="action-button secondary small"
                  disabled={isValidatingAgentDraft}
                  onClick={onValidateAgentDraft}
                  type="button"
                >
                  {isValidatingAgentDraft ? "校验中..." : "校验草稿"}
                </button>
                <button
                  className="action-button secondary small"
                  disabled={isDiffingAgentDraft}
                  onClick={onDiffAgentDraft}
                  type="button"
                >
                  {isDiffingAgentDraft ? "生成中..." : "预览差异"}
                </button>
                <button
                  className="action-button primary small"
                  disabled={isApplyingAgentDraft}
                  onClick={onApplyAgentDraft}
                  type="button"
                >
                  {isApplyingAgentDraft ? "应用中..." : "应用草稿"}
                </button>
              </div>
              <div className="composer-meta">
                <span>
                  草稿：
                  {selectedAgentChangeState?.draft
                    ? selectedAgentChangeState.draft.draftId
                    : "无"}
                </span>
                <span>
                  基线：
                  {selectedAgentChangeState?.draft?.baseRevisionId ??
                    selectedAgentChangeState?.revisions[
                      (selectedAgentChangeState.revisions.length || 1) - 1
                    ]?.revisionId ??
                    "无"}
                </span>
                <span>修订数：{selectedAgentChangeState?.revisions.length ?? 0}</span>
              </div>
              {agentValidateResult ? (
                <div className="note-list">
                  <div className="note-item">
                    校验结果：{agentValidateResult.valid ? "通过" : "未通过"}
                  </div>
                  {agentValidateResult.issues.map((issue) => (
                    <div key={`issue-${issue.path}-${issue.message}`} className="note-item">
                      错误 · {issue.path} · {issue.message}
                    </div>
                  ))}
                  {agentValidateResult.warnings.map((warning) => (
                    <div
                      key={`warning-${warning.path}-${warning.message}`}
                      className="note-item"
                    >
                      警告 · {warning.path} · {warning.message}
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          )}
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">差异预览</p>
              <p className="panel-copy">{dutyCopy.diffPanel}</p>
            </div>
            {agentDiffResult ? (
              <ToneChip
                tone={agentDiffResult.restartRequired ? "amber" : "mint"}
                label={agentDiffResult.restartRequired ? "建议重启验证" : "可热更新"}
              />
            ) : null}
          </div>
          {effectiveDiffLines.length > 0 ? (
            <div className="diff-panel">
              {effectiveDiffLines.map((line) => (
                <div key={line} className={diffLineClassName(line)}>
                  {line}
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-note">{dutyCopy.diffEmpty}</div>
          )}
          {agentDiffResult ? (
            <div className="composer-meta">
              <span>变更字段：{agentDiffResult.summary.changed}</span>
              <span>{agentDiffResult.restartReason}</span>
            </div>
          ) : null}
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">重启执行台</p>
              <p className="panel-copy">{dutyCopy.restartPanel}</p>
            </div>
            <div className="hero-actions">
              <ToneChip
                tone={restartLikelyRequired ? "amber" : "mint"}
                label={restartLikelyRequired ? "建议执行重启流程" : "可继续观察"}
              />
              <ToneChip
                tone={latestOperationStreamMeta.tone}
                label={latestOperationStreamMeta.shortLabel}
              />
            </div>
          </div>
          {formatDutyError("重启执行失败", dutyCopy.restartError, restartActionError) ? (
            <div className="composer-banner error">
              {formatDutyError("重启执行失败", dutyCopy.restartError, restartActionError)}
            </div>
          ) : null}
          {restartActionNotice ? <div className="composer-banner">{restartActionNotice}</div> : null}
          <div className="detail-pairs compact">
            <div>
              <span>当前策略</span>
              <strong>
                {restartStrategy
                  ? getRestartStrategyLabel(restartStrategy.type)
                  : dutyCopy.restartStrategyLoading}
              </strong>
            </div>
            <div>
              <span>推荐下一步</span>
              <strong>{restartLikelyRequired ? "执行重启并补验证会话" : "先观察运行态"}</strong>
            </div>
          </div>
          <div className="panel-actions">
            <button
              className="action-button primary small"
              disabled={isRestartingAgent}
              onClick={() => onRestartAgent("auto")}
              type="button"
            >
              {isRestartingAgent ? "执行中..." : "按当前策略执行重启"}
            </button>
            <button
              className="action-button secondary small"
              disabled={isRestartingAgent}
              onClick={() => onRestartAgent("manual")}
              type="button"
            >
              生成人工重启指令
            </button>
            <button
              className="action-button secondary small"
              disabled={isVerifyingRestart}
              onClick={onVerifyRestart}
              type="button"
            >
              {isVerifyingRestart ? "验证中..." : "发送重启后验证"}
            </button>
          </div>
          {latestRestartVerification ? (
            <div className="detail-pairs compact">
              <div>
                <span>验证结论</span>
                <strong>
                  {getRestartVerificationVerdictLabel(latestRestartVerification.verdict)}
                </strong>
              </div>
              <div>
                <span>验证会话</span>
                <strong>{latestRestartVerification.sessionId}</strong>
              </div>
              <div>
                <span>下一动作</span>
                <strong>{getNextStepLabel(latestRestartVerification.nextStep)}</strong>
              </div>
            </div>
          ) : null}
          {latestRestartVerification?.responsePreview ? (
            <div className="empty-note">{latestRestartVerification.responsePreview}</div>
          ) : null}
          {latestRestartVerification ? (
            <div className="panel-actions">
              <button
                className="action-button secondary small"
                onClick={() => onOpenTarget(latestRestartVerification.sessionId)}
                type="button"
              >
                打开验证会话
              </button>
            </div>
          ) : null}
          {latestOperationId ? (
            <div className="panel-actions">
              <button
                className="action-button secondary small"
                onClick={() =>
                  onOpenAudit({
                    agentId: selectedAgent.id,
                    operationId: latestOperationId
                  })
                }
                type="button"
              >
                打开本次重启流水
              </button>
            </div>
          ) : null}
        </article>
      </section>
    </div>
  );
}
