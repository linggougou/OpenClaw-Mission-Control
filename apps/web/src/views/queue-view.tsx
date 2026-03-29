import { useEffect, useState } from "react";
import { ToneChip } from "../console-chips";
import { statusMeta } from "../console-constants";
import {
  getApprovalDecisionLabel,
  getApprovalRuleRecommendationHint,
  getRecommendedApprovalRules,
  getSessionApprovalState
} from "../console-helpers";
import type { AuditOpenOptions } from "../hooks/use-audit-selection";
import type {
  AgentRecord,
  IncidentItem,
  TeamWorkflowLane,
  SessionApprovalDraftOverrides,
  SessionApprovalDecision,
  SessionRecord,
  WatchItem
} from "../console-types";
import type {
  ApprovalHistoryEntry,
  ApprovalRule,
  QueueTaskState,
  SystemSummary as SystemSummaryData
} from "@openclaw-mission-control/shared";

type QueueViewProps = {
  agents: AgentRecord[];
  incidentQueue: IncidentItem[];
  approvalBlockedSessions: SessionRecord[];
  approvalBlockedAgents: AgentRecord[];
  approvalRules: ApprovalRule[];
  approvalHistory: ApprovalHistoryEntry[];
  releaseCandidates: AgentRecord[];
  watchList: WatchItem[];
  releaseQueue: SystemSummaryData["releaseQueue"];
  queuePendingCount: number;
  isAutoRefreshing?: boolean | undefined;
  lastUpdatedAt?: number | null | undefined;
  approvalActionError: string | null;
  approvalActionNotice: string | null;
  approvalBusySessionId: string | null;
  approvalBusyDecision: SessionApprovalDecision | null;
  teamWorkflowLanes?: TeamWorkflowLane[] | undefined;
  isTransitioningQueueTask?: boolean | undefined;
  queueTaskTransitionTaskId?: string | null | undefined;
  queueTaskTransitionTargetState?: QueueTaskState | null | undefined;
  queueTaskTransitionNotice?: string | null | undefined;
  queueTaskTransitionError?: string | null | undefined;
  onOpenAudit: (options?: AuditOpenOptions) => void;
  onOpenAgents: () => void;
  onOpenTarget: (target: string) => void;
  onOpenAgentDetail: (agentId: string) => void;
  onOpenTeamLane?: ((agentId: string) => void) | undefined;
  onOpenTeamTask?: ((
    task: {
      taskId: string;
      taskPath: string;
      taskTitle: string;
      agentId: string;
    }
  ) => void) | undefined;
  onTransitionQueueTaskState?: ((
    task: {
      taskId: string;
      taskPath: string;
      taskTitle: string;
      agentId: string;
    },
    state: QueueTaskState,
    note?: string
  ) => Promise<void> | void) | undefined;
  onResolveSessionApproval: (
    session: SessionRecord,
    decision: SessionApprovalDecision,
    overrides?: SessionApprovalDraftOverrides
  ) => void;
};

type QueueTaskQuickAction = {
  state: QueueTaskState;
  label: string;
  tone: "primary" | "secondary";
  requiresNote?: boolean;
};

type PendingQueueTaskBatchTransition = {
  nextState: QueueTaskState;
  taskIds: string[];
  taskTitles: string[];
};

export function QueueView({
  agents,
  incidentQueue,
  approvalBlockedSessions,
  approvalBlockedAgents,
  approvalRules,
  approvalHistory,
  releaseCandidates,
  watchList,
  releaseQueue,
  queuePendingCount,
  isAutoRefreshing = false,
  lastUpdatedAt = null,
  approvalActionError,
  approvalActionNotice,
  approvalBusySessionId,
  approvalBusyDecision,
  teamWorkflowLanes = [],
  isTransitioningQueueTask = false,
  queueTaskTransitionTaskId = null,
  queueTaskTransitionTargetState = null,
  queueTaskTransitionNotice = null,
  queueTaskTransitionError = null,
  onOpenAudit,
  onOpenAgents,
  onOpenTarget,
  onOpenAgentDetail,
  onOpenTeamLane = () => {},
  onOpenTeamTask = () => {},
  onTransitionQueueTaskState = () => {},
  onResolveSessionApproval
}: QueueViewProps) {
  const [queueTaskTransitionNotes, setQueueTaskTransitionNotes] = useState<Record<string, string>>(
    {}
  );
  const [selectedQueueTaskIds, setSelectedQueueTaskIds] = useState<string[]>([]);
  const [queueTaskBatchNote, setQueueTaskBatchNote] = useState("");
  const [queueTaskBatchNotice, setQueueTaskBatchNotice] = useState<string | null>(null);
  const [queueTaskBatchError, setQueueTaskBatchError] = useState<string | null>(null);
  const [isTransitioningQueueTaskBatch, setIsTransitioningQueueTaskBatch] = useState(false);
  const [pendingQueueTaskBatchTransition, setPendingQueueTaskBatchTransition] =
    useState<PendingQueueTaskBatchTransition | null>(null);
  const firstIncidentItem = incidentQueue[0] ?? null;
  const firstBlockedSession = approvalBlockedSessions[0] ?? null;
  const firstBlockedAgent = approvalBlockedAgents[0] ?? null;
  const firstReleaseCandidate = releaseCandidates[0] ?? null;
  const firstWatchItem = watchList[0] ?? null;
  const firstWatchAgent = firstWatchItem
    ? agents.find((entry) => entry.id === firstWatchItem.agentId) ?? null
    : null;
  const firstBlockedSessionApproval = firstBlockedSession
    ? getSessionApprovalState(firstBlockedSession)
    : null;
  const firstBlockedSessionHint = firstBlockedSessionApproval
    ? firstBlockedSessionApproval.status === "blocked"
      ? `阻塞点：${firstBlockedSessionApproval.reason}。先批准继续或驳回回写。`
      : firstBlockedSessionApproval.decision === "approved"
        ? "已经批准过了，打开会话确认是否已继续推进。"
        : "已经驳回过了，回到会话里补说明后再处理。"
    : null;

  const getRecommendedApprovalRule = (session: SessionRecord) => {
    return getRecommendedApprovalRules(session, approvalRules, approvalHistory, 1)[0] ?? null;
  };

  const getTaskStateLabel = (state: QueueTaskState) => {
    switch (state) {
      case "doing":
        return "进行中";
      case "blocked":
        return "阻塞";
      case "review":
        return "待复核";
      case "inbox":
        return "待接收";
      case "done":
        return "已完成";
      default:
        return state;
    }
  };

  const getTaskUrgencyScore = (state: QueueTaskState) => {
    switch (state) {
      case "blocked":
        return 400;
      case "review":
        return 300;
      case "doing":
        return 200;
      case "inbox":
        return 100;
      case "done":
      default:
        return 0;
    }
  };

  const workflowTaskQuickList = teamWorkflowLanes
    .flatMap((lane) => {
      const laneQueueTasks = lane.queueTasks ?? [];
      const laneTasks = laneQueueTasks.length > 0
        ? laneQueueTasks
        : lane.activeTask
          ? [lane.activeTask]
          : [];
      const uniqueLaneTasks = laneTasks.filter(
        (task, index, allTasks) => allTasks.findIndex((entry) => entry.id === task.id) === index
      );

      return uniqueLaneTasks
        .filter((task) => task.state !== "done")
        .map((task) => ({
          agentId: lane.agentId,
          agentName: lane.agentName,
          workflowLabel: lane.workflowLabel,
          task
        }));
    })
    .sort((left, right) => {
      const urgencyDelta =
        getTaskUrgencyScore(right.task.state) - getTaskUrgencyScore(left.task.state);

      if (urgencyDelta !== 0) {
        return urgencyDelta;
      }

      return right.task.updatedAt.localeCompare(left.task.updatedAt);
    })
    .slice(0, 8);
  const selectedQueueTaskCount = selectedQueueTaskIds.length;
  const selectedQueueTaskSet = new Set(selectedQueueTaskIds);
  const queueTaskBatchNoteTrimmed = queueTaskBatchNote.trim();

  const getQueueTaskTransitionNote = (taskId: string) => {
    return queueTaskTransitionNotes[taskId] ?? "";
  };

  const getQueueTaskActionTarget = (item: (typeof workflowTaskQuickList)[number]) => ({
    taskId: item.task.id,
    taskPath: item.task.path,
    taskTitle: item.task.title,
    agentId: item.agentId
  });

  useEffect(() => {
    if (!queueTaskTransitionTaskId || !queueTaskTransitionNotice) {
      return;
    }

    setQueueTaskTransitionNotes((current) => ({
      ...current,
      [queueTaskTransitionTaskId]: ""
    }));
  }, [queueTaskTransitionTaskId, queueTaskTransitionNotice]);

  useEffect(() => {
    const availableTaskIds = new Set(workflowTaskQuickList.map((item) => item.task.id));

    setSelectedQueueTaskIds((current) => {
      const next = current.filter((taskId) => availableTaskIds.has(taskId));
      const isUnchanged =
        next.length === current.length &&
        next.every((taskId, index) => taskId === current[index]);

      return isUnchanged ? current : next;
    });
    setPendingQueueTaskBatchTransition((current) => {
      if (!current) {
        return current;
      }

      const hasMissingTask = current.taskIds.some((taskId) => !availableTaskIds.has(taskId));

      return hasMissingTask ? null : current;
    });
  }, [workflowTaskQuickList]);

  const getQueueTaskQuickActions = (state: QueueTaskState): QueueTaskQuickAction[] => {
    switch (state) {
      case "inbox":
        return [
          { state: "doing", label: "接手执行", tone: "secondary" },
          { state: "done", label: "完成收口", tone: "primary" },
          { state: "blocked", label: "标记阻塞", tone: "secondary", requiresNote: true }
        ];
      case "blocked":
        return [
          { state: "doing", label: "恢复执行", tone: "secondary" },
          { state: "review", label: "转复核", tone: "secondary" },
          { state: "done", label: "完成收口", tone: "primary" }
        ];
      case "review":
        return [
          { state: "doing", label: "退回执行", tone: "secondary" },
          { state: "done", label: "完成收口", tone: "primary" },
          { state: "blocked", label: "标记阻塞", tone: "secondary", requiresNote: true }
        ];
      case "doing":
      default:
        return [
          { state: "review", label: "转复核", tone: "secondary" },
          { state: "done", label: "完成收口", tone: "primary" },
          { state: "blocked", label: "标记阻塞", tone: "secondary", requiresNote: true }
        ];
    }
  };

  const toggleQueueTaskSelection = (taskId: string) => {
    setSelectedQueueTaskIds((current) =>
      current.includes(taskId)
        ? current.filter((entry) => entry !== taskId)
        : [...current, taskId]
    );
    setQueueTaskBatchNotice(null);
    setQueueTaskBatchError(null);
    setPendingQueueTaskBatchTransition(null);
  };

  const toggleSelectAllQueueTasks = () => {
    if (selectedQueueTaskIds.length === workflowTaskQuickList.length) {
      setSelectedQueueTaskIds([]);
    } else {
      setSelectedQueueTaskIds(workflowTaskQuickList.map((item) => item.task.id));
    }

    setQueueTaskBatchNotice(null);
    setQueueTaskBatchError(null);
    setPendingQueueTaskBatchTransition(null);
  };

  const selectPriorityQueueTasks = () => {
    const priorityTaskIds = workflowTaskQuickList
      .filter((item) => item.task.state === "blocked" || item.task.state === "review")
      .map((item) => item.task.id);

    setSelectedQueueTaskIds(priorityTaskIds);
    setQueueTaskBatchNotice(
      priorityTaskIds.length > 0
        ? `已选中 ${priorityTaskIds.length} 条阻塞/待复核任务。`
        : "当前没有阻塞或待复核任务。"
    );
    setQueueTaskBatchError(null);
    setPendingQueueTaskBatchTransition(null);
  };

  const requestQueueTaskBatchTransition = (nextState: QueueTaskState) => {
    if (selectedQueueTaskIds.length === 0 || isTransitioningQueueTaskBatch) {
      return;
    }

    if (nextState === "blocked" && !queueTaskBatchNoteTrimmed) {
      setQueueTaskBatchError("批量标记阻塞时，批量备注必填。");
      setQueueTaskBatchNotice(null);
      return;
    }

    const selectedTasks = workflowTaskQuickList
      .filter((item) =>
      selectedQueueTaskSet.has(item.task.id)
      )
      .sort((left, right) => left.task.title.localeCompare(right.task.title));

    if (selectedTasks.length === 0) {
      setQueueTaskBatchError("已选任务不可用，请重新选择。");
      setQueueTaskBatchNotice(null);
      setSelectedQueueTaskIds([]);
      setPendingQueueTaskBatchTransition(null);
      return;
    }

    setPendingQueueTaskBatchTransition({
      nextState,
      taskIds: selectedTasks.map((item) => item.task.id),
      taskTitles: selectedTasks.map((item) => item.task.title)
    });
    setQueueTaskBatchNotice(null);
    setQueueTaskBatchError(null);
  };

  const confirmQueueTaskBatchTransition = async () => {
    const pending = pendingQueueTaskBatchTransition;

    if (!pending || isTransitioningQueueTaskBatch) {
      return;
    }

    if (pending.nextState === "blocked" && !queueTaskBatchNoteTrimmed) {
      setQueueTaskBatchError("批量标记阻塞时，批量备注必填。");
      setQueueTaskBatchNotice(null);
      return;
    }

    const pendingTaskIds = new Set(pending.taskIds);
    const selectedTasks = workflowTaskQuickList.filter((item) => pendingTaskIds.has(item.task.id));

    if (selectedTasks.length === 0) {
      setQueueTaskBatchError("确认批量时未命中有效任务，请重新选择。");
      setQueueTaskBatchNotice(null);
      setPendingQueueTaskBatchTransition(null);
      return;
    }

    setIsTransitioningQueueTaskBatch(true);
    setQueueTaskBatchError(null);
    setQueueTaskBatchNotice(null);

    const failedTasks: string[] = [];

    for (const item of selectedTasks) {
      try {
        await Promise.resolve(
              onTransitionQueueTaskState(
                getQueueTaskActionTarget(item),
                pending.nextState,
                pending.nextState === "blocked" ? queueTaskBatchNoteTrimmed : undefined
              )
            );
          } catch (error) {
        failedTasks.push(item.task.title);

        if (!queueTaskBatchError) {
          setQueueTaskBatchError(
            error instanceof Error ? error.message : "批量更新队列任务状态失败。"
          );
        }
      }
    }

    const successCount = selectedTasks.length - failedTasks.length;
    const targetStateLabel = getTaskStateLabel(pending.nextState);

    if (successCount > 0 && failedTasks.length === 0) {
      setQueueTaskBatchNotice(`已批量把 ${successCount} 条任务更新为 ${targetStateLabel}。`);
      setQueueTaskBatchError(null);
      setSelectedQueueTaskIds([]);
      setPendingQueueTaskBatchTransition(null);

      if (pending.nextState === "blocked") {
        setQueueTaskBatchNote("");
      }
    } else if (successCount > 0) {
      setQueueTaskBatchNotice(
        `${successCount} 条任务已更新为 ${targetStateLabel}，${failedTasks.length} 条失败。`
      );
      setQueueTaskBatchError(`失败任务：${failedTasks.join("、")}。`);
    } else {
      setQueueTaskBatchNotice(null);
      setQueueTaskBatchError(
        `批量更新失败：${failedTasks.join("、") || "请稍后重试。"}`
      );
    }

    setPendingQueueTaskBatchTransition(null);
    setIsTransitioningQueueTaskBatch(false);
  };

  return (
    <div className="view-stack">
      <section className="panel-card emphasis-card command-hero">
        <div className="panel-header">
          <div>
            <p className="eyebrow">值班待办台</p>
            <h2 className="command-hero-title">先把要处理的事集中起来，再决定往哪条链路钻。</h2>
            <p className="panel-copy">异常、审批、恢复、观察，先按优先级拆开看。</p>
          </div>
          <div className="inline-group">
            <ToneChip tone="rust" label={`${incidentQueue.length} 条异常`} />
            <ToneChip
              tone="amber"
              label={`${approvalBlockedSessions.length + approvalBlockedAgents.length} 条审批 / 阻塞`}
            />
            <ToneChip tone="teal" label={`${queuePendingCount} 条待推进`} />
          </div>
        </div>
        <div className="console-status-row">
          <span className={`sync-pill ${isAutoRefreshing ? "busy" : "ready"}`}>
            {isAutoRefreshing ? "自动刷新中" : "自动刷新已启用"}
          </span>
          <span className="sync-copy">
            最近同步：
            {lastUpdatedAt
              ? new Intl.DateTimeFormat("zh-CN", {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                  hour12: false
                }).format(new Date(lastUpdatedAt))
              : "尚未完成首轮同步"}
          </span>
        </div>
        <div className="metric-grid">
          <div className="metric-card">
            <div className="metric-topline">
              <span className="metric-label">异常待处理</span>
              <ToneChip tone="rust" label={`${incidentQueue.length} 条`} />
            </div>
            <p className="metric-note">优先看断连、审批阻塞和未闭合验证。</p>
          </div>
          <div className="metric-card">
            <div className="metric-topline">
              <span className="metric-label">审批 / 阻塞</span>
              <ToneChip
                tone="amber"
                label={`${approvalBlockedSessions.length + approvalBlockedAgents.length} 条`}
              />
            </div>
            <p className="metric-note">先放通边界，再继续会话或配置发布。</p>
          </div>
          <div className="metric-card">
            <div className="metric-topline">
              <span className="metric-label">发布 / 恢复</span>
              <ToneChip tone="amber" label={`${releaseCandidates.length} 个对象`} />
            </div>
            <p className="metric-note">把待应用、待验证和配置错误对象放在一起看。</p>
          </div>
          <div className="metric-card">
            <div className="metric-topline">
              <span className="metric-label">持续观察</span>
              <ToneChip tone="teal" label={`${watchList.length} 个对象`} />
            </div>
            <p className="metric-note">不急着动手，但需要当班持续盯住。</p>
          </div>
        </div>
        <div className="panel-actions">
          <button className="action-button primary" onClick={() => onOpenAudit()} type="button">
            打开审计台
          </button>
          <button className="action-button secondary" onClick={onOpenAgents} type="button">
            回到智能体列表
          </button>
        </div>
        <div className="panel-actions compact-actions">
          <button
            className="action-button secondary small"
            onClick={() =>
              onOpenAudit({
                auditKind: "session",
                operationType: "approval.resolve",
                query: "审批"
              })
            }
            type="button"
          >
            只看待审批
          </button>
          <button
            className="action-button secondary small"
            onClick={() =>
              onOpenAudit({
                auditResult: "failed",
                operationStatus: "failed",
                query: "失败"
              })
            }
            type="button"
          >
            只看失败操作
          </button>
        </div>
      </section>

      <section className="panel-card duty-switchboard">
        <div className="panel-header">
          <div>
            <p className="panel-title">先处理哪一条</p>
            <p className="panel-copy">四条线直接分流，少来回切页。</p>
          </div>
          <ToneChip tone="teal" label="快捷分流" />
        </div>
        <div className="duty-switchboard-grid">
          <div className="duty-switchboard-action-card duty-switchboard-action-card--primary">
            <div className="duty-switchboard-label">先看异常</div>
            <strong>{firstIncidentItem ? firstIncidentItem.title : "当前没有高优先级异常"}</strong>
            <span>
              {firstIncidentItem
                ? `${firstIncidentItem.owner} · ${firstIncidentItem.nextAction}`
                : "去审计台继续扫最近操作。"}
            </span>
            <div className="duty-switchboard-actions">
              <button
                className="action-button primary small"
                onClick={() => {
                  if (firstIncidentItem) {
                    onOpenTarget(firstIncidentItem.target);
                    return;
                  }

                  onOpenAudit({
                    auditResult: "failed",
                    operationStatus: "failed",
                    query: "失败"
                  });
                }}
                type="button"
              >
                {firstIncidentItem ? "打开对象" : "去审计台看失败"}
              </button>
              <button
                className="action-button secondary small"
                onClick={() =>
                  onOpenAudit({
                    auditResult: "failed",
                    operationStatus: "failed",
                    query: firstIncidentItem ? firstIncidentItem.target : "失败"
                  })
                }
                type="button"
              >
                看失败操作
              </button>
            </div>
          </div>

          <div className="duty-switchboard-action-card">
            <div className="duty-switchboard-label">先处理审批</div>
            <strong>
              {firstBlockedSession ? firstBlockedSession.title : "当前没有审批阻塞"}
            </strong>
            <span>
              {firstBlockedSession
                ? getSessionApprovalState(firstBlockedSession)?.reason ?? "立即回写"
                : firstBlockedAgent
                  ? `关联对象：${firstBlockedAgent.name}`
                  : "没有阻塞会话就回到异常和恢复。"}
            </span>
            {firstBlockedSession ? (
              <>
                <div className="duty-switchboard-actions">
                  {(() => {
                    const recommendedRule = getRecommendedApprovalRule(firstBlockedSession);

                    if (!recommendedRule) {
                      return (
                        <>
                          <button
                            className="action-button primary small"
                            onClick={() => onResolveSessionApproval(firstBlockedSession, "approved")}
                            type="button"
                          >
                            批准继续
                          </button>
                          <button
                            className="action-button secondary small"
                            onClick={() => onResolveSessionApproval(firstBlockedSession, "rejected")}
                            type="button"
                          >
                            驳回回写
                          </button>
                        </>
                      );
                    }

                    return (
                      <>
                        <button
                          className="action-button primary small"
                          onClick={() =>
                            onResolveSessionApproval(
                              firstBlockedSession,
                              recommendedRule.decision,
                              {
                                scope: recommendedRule.scope,
                                note: recommendedRule.note
                              }
                            )
                          }
                          type="button"
                        >
                          {recommendedRule.decision === "approved" ? "按推荐放行" : "按推荐驳回"}
                        </button>
                        <button
                          className="action-button secondary small"
                          onClick={() =>
                            onResolveSessionApproval(
                              firstBlockedSession,
                              recommendedRule.decision === "approved" ? "rejected" : "approved"
                            )
                          }
                          type="button"
                        >
                          {recommendedRule.decision === "approved" ? "改为驳回" : "改为批准"}
                        </button>
                      </>
                    );
                  })()}
                  <button
                    className="action-button secondary small"
                    onClick={() => onOpenTarget(firstBlockedSession.id)}
                    type="button"
                  >
                    去审批
                  </button>
                </div>
                {(() => {
                  const recommendedRule = getRecommendedApprovalRule(firstBlockedSession);

                  if (!recommendedRule) {
                    return null;
                  }

                  return (
                    <div className="duty-switchboard-hint">
                      推荐：{getApprovalDecisionLabel(recommendedRule.decision)} ·{" "}
                      {recommendedRule.scope} · {recommendedRule.note} ·{" "}
                      {getApprovalRuleRecommendationHint(
                        recommendedRule,
                        firstBlockedSession,
                        approvalHistory
                      )}
                    </div>
                  );
                })()}
              </>
            ) : firstBlockedAgent ? (
              <div className="duty-switchboard-actions">
                <button
                  className="action-button primary small"
                  onClick={() => onOpenAgentDetail(firstBlockedAgent.id)}
                  type="button"
                >
                  打开关联对象
                </button>
                <button
                  className="action-button secondary small"
                  onClick={() =>
                    onOpenAudit({
                      agentId: firstBlockedAgent.id,
                      query: firstBlockedAgent.name
                    })
                  }
                  type="button"
                >
                  看对象审计
                </button>
              </div>
            ) : (
              <div className="duty-switchboard-actions">
                <button
                  className="action-button secondary small"
                  onClick={() =>
                    onOpenAudit({
                      auditKind: "session",
                      operationType: "approval.resolve",
                      query: "审批"
                    })
                  }
                  type="button"
                >
                  去审计台看审批
                </button>
                <button
                  className="action-button secondary small"
                  onClick={() =>
                    onOpenAudit({
                      auditResult: "failed",
                      operationStatus: "failed",
                      query: "失败"
                    })
                  }
                  type="button"
                >
                  去审计台看失败
                </button>
              </div>
            )}
          </div>

          <div className="duty-switchboard-action-card duty-switchboard-action-card--primary">
            <div className="duty-switchboard-label">先看发布恢复</div>
            <strong>
              {firstReleaseCandidate ? firstReleaseCandidate.name : "当前没有待恢复对象"}
            </strong>
            <span>
              {firstReleaseCandidate
                ? `${firstReleaseCandidate.releaseStage} · ${firstReleaseCandidate.restartPlan}`
                : "回智能体列表继续看对象状态。"}
            </span>
            <div className="duty-switchboard-actions">
              <button
                className="action-button primary small"
                onClick={() => {
                  if (firstReleaseCandidate) {
                    onOpenAgentDetail(firstReleaseCandidate.id);
                    return;
                  }

                  onOpenAgents();
                }}
                type="button"
              >
                {firstReleaseCandidate ? "去回滚对象" : "去智能体列表"}
              </button>
              <button
                className="action-button secondary small"
                onClick={() =>
                  onOpenAudit({
                    operationType: "rollback",
                    query: firstReleaseCandidate ? firstReleaseCandidate.id : "回滚"
                  })
                }
                type="button"
              >
                看回滚记录
              </button>
            </div>
          </div>

          <div className="duty-switchboard-action-card">
            <div className="duty-switchboard-label">继续观察</div>
            <strong>{firstWatchAgent ? firstWatchAgent.name : "当前没有观察对象"}</strong>
            <span>
              {firstWatchItem
                ? `${firstWatchItem.owner} · 心跳 ${firstWatchItem.heartbeat}`
                : "去智能体列表继续筛查关注对象。"}
            </span>
            <div className="duty-switchboard-actions">
              <button
                className="action-button primary small"
                onClick={() => {
                  if (firstWatchAgent) {
                    onOpenAgentDetail(firstWatchAgent.id);
                    return;
                  }

                  onOpenAgents();
                }}
                type="button"
              >
                {firstWatchAgent ? "打开对象" : "去智能体列表"}
              </button>
              <button
                className="action-button secondary small"
                onClick={() =>
                  firstWatchAgent
                    ? onOpenAudit({
                        agentId: firstWatchAgent.id,
                        query: firstWatchAgent.name
                      })
                    : firstWatchItem
                      ? onOpenAudit({
                          agentId: firstWatchItem.agentId,
                          query: firstWatchItem.agentId
                        })
                      : onOpenAudit({
                          query: "观察"
                        })
                }
                type="button"
              >
                看审计记录
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-header">
          <div>
            <p className="panel-title">任务推进快捷区</p>
            <p className="panel-copy">从待办台直接推进开放任务，不用先切到团队车道。</p>
          </div>
          <ToneChip
            tone={workflowTaskQuickList.length > 0 ? "teal" : "dark"}
            label={`${workflowTaskQuickList.length} 条`}
          />
        </div>
        {queueTaskTransitionError ? (
          <div className="composer-banner error">{queueTaskTransitionError}</div>
        ) : null}
        {queueTaskTransitionNotice ? (
          <div className="composer-banner">{queueTaskTransitionNotice}</div>
        ) : null}
        {queueTaskBatchError ? (
          <div className="composer-banner error">{queueTaskBatchError}</div>
        ) : null}
        {queueTaskBatchNotice ? (
          <div className="composer-banner">{queueTaskBatchNotice}</div>
        ) : null}
        {workflowTaskQuickList.length > 0 ? (
          <div className="ops-list">
            <div className="queue-batch-bar">
              <div className="queue-batch-head">
                <span>已选 {selectedQueueTaskCount} / {workflowTaskQuickList.length}</span>
                <div className="queue-batch-head-actions">
                  <button
                    className="action-button ghost small"
                    disabled={isTransitioningQueueTaskBatch || isTransitioningQueueTask}
                    onClick={selectPriorityQueueTasks}
                    type="button"
                  >
                    只选阻塞/待复核
                  </button>
                  <button
                    className="action-button ghost small"
                    disabled={isTransitioningQueueTaskBatch || isTransitioningQueueTask}
                    onClick={toggleSelectAllQueueTasks}
                    type="button"
                  >
                    {selectedQueueTaskCount === workflowTaskQuickList.length ? "清空已选" : "全选开放任务"}
                  </button>
                </div>
              </div>
              <label className="composer-field" htmlFor="queue-task-batch-note">
                <span>批量备注（阻塞必填）</span>
                <input
                  id="queue-task-batch-note"
                  className="draft-input queue-task-transition-note"
                  disabled={isTransitioningQueueTaskBatch || isTransitioningQueueTask}
                  onChange={(event) => setQueueTaskBatchNote(event.target.value)}
                  placeholder="例如：等待 main 确认发布窗口"
                  type="text"
                  value={queueTaskBatchNote}
                />
              </label>
              <div className="ops-row-inline-actions">
                <button
                  className="action-button secondary small"
                  disabled={
                    selectedQueueTaskCount === 0 ||
                    isTransitioningQueueTaskBatch ||
                    isTransitioningQueueTask
                  }
                  onClick={() => requestQueueTaskBatchTransition("review")}
                  type="button"
                >
                  {isTransitioningQueueTaskBatch ? "批量处理中..." : "批量转复核"}
                </button>
                <button
                  className="action-button primary small"
                  disabled={
                    selectedQueueTaskCount === 0 ||
                    isTransitioningQueueTaskBatch ||
                    isTransitioningQueueTask
                  }
                  onClick={() => requestQueueTaskBatchTransition("done")}
                  type="button"
                >
                  {isTransitioningQueueTaskBatch ? "批量处理中..." : "批量完成"}
                </button>
                <button
                  className="action-button secondary small"
                  disabled={
                    selectedQueueTaskCount === 0 ||
                    !queueTaskBatchNoteTrimmed ||
                    isTransitioningQueueTaskBatch ||
                    isTransitioningQueueTask
                  }
                  onClick={() => requestQueueTaskBatchTransition("blocked")}
                  type="button"
                >
                  {isTransitioningQueueTaskBatch ? "批量处理中..." : "批量阻塞"}
                </button>
              </div>
              {pendingQueueTaskBatchTransition ? (
                <div className="queue-batch-confirm">
                  <p className="queue-batch-confirm-copy">
                    确认把 {pendingQueueTaskBatchTransition.taskIds.length} 条任务批量更新为
                    {` ${getTaskStateLabel(pendingQueueTaskBatchTransition.nextState)} `}
                    吗？
                  </p>
                  <div className="queue-batch-targets">
                    {pendingQueueTaskBatchTransition.taskTitles.slice(0, 4).map((title) => (
                      <span key={title}>{title}</span>
                    ))}
                    {pendingQueueTaskBatchTransition.taskTitles.length > 4 ? (
                      <span>+{pendingQueueTaskBatchTransition.taskTitles.length - 4} 条</span>
                    ) : null}
                  </div>
                  <div className="ops-row-inline-actions">
                    <button
                      className="action-button primary small"
                      disabled={isTransitioningQueueTaskBatch || isTransitioningQueueTask}
                      onClick={() => void confirmQueueTaskBatchTransition()}
                      type="button"
                    >
                      {isTransitioningQueueTaskBatch ? "批量执行中..." : "确认批量执行"}
                    </button>
                    <button
                      className="action-button ghost small"
                      disabled={isTransitioningQueueTaskBatch || isTransitioningQueueTask}
                      onClick={() => setPendingQueueTaskBatchTransition(null)}
                      type="button"
                    >
                      取消
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
            {workflowTaskQuickList.map((item) => {
              const isTaskBusy =
                isTransitioningQueueTaskBatch ||
                (isTransitioningQueueTask && queueTaskTransitionTaskId === item.task.id);
              const queueTaskTransitionNote = getQueueTaskTransitionNote(item.task.id);
              const queueTaskTransitionNoteTrimmed = queueTaskTransitionNote.trim();
              const isBlockedTransitionDisabled =
                isTaskBusy || queueTaskTransitionNoteTrimmed.length === 0;
              const quickActions = getQueueTaskQuickActions(item.task.state);
              const taskActionTarget = getQueueTaskActionTarget(item);
              const isTaskSelected = selectedQueueTaskSet.has(item.task.id);

              return (
                <div key={item.task.id} className="ops-row-card">
                  <label className="queue-task-bulk-select" htmlFor={`queue-task-select-${item.task.id}`}>
                    <input
                      id={`queue-task-select-${item.task.id}`}
                      checked={isTaskSelected}
                      disabled={isTaskBusy}
                      onChange={() => toggleQueueTaskSelection(item.task.id)}
                      type="checkbox"
                    />
                    <span>纳入批量处置</span>
                  </label>
                  <div className="ops-row">
                    <div className="ops-row-side">
                      <ToneChip tone="teal" label={item.workflowLabel} />
                      <span>{item.agentName}</span>
                    </div>
                    <div className="ops-row-main">
                      <div className="ops-row-title">{item.task.title}</div>
                      <div className="ops-row-meta">
                        <span>{item.task.path}</span>
                        {item.task.owner ? <span>{item.task.owner}</span> : null}
                      </div>
                    </div>
                    <div className="ops-row-next">
                      <span>当前状态</span>
                      <strong>{getTaskStateLabel(item.task.state)}</strong>
                    </div>
                  </div>
                  <label className="composer-field" htmlFor={`queue-task-note-${item.task.id}`}>
                    <span>阻塞备注</span>
                    <input
                      id={`queue-task-note-${item.task.id}`}
                      className="draft-input queue-task-transition-note"
                      disabled={isTaskBusy}
                      onChange={(event) =>
                        setQueueTaskTransitionNotes((current) => ({
                          ...current,
                          [item.task.id]: event.target.value
                        }))
                      }
                      placeholder="例如：等待 data-export 审批确认"
                      value={queueTaskTransitionNote}
                      type="text"
                    />
                  </label>
                  <div className="ops-row-inline-actions">
                    {quickActions.map((action) => (
                      <button
                        key={`${item.task.id}-${action.state}`}
                        className={`action-button ${action.tone} small`}
                        disabled={
                          action.requiresNote ? isBlockedTransitionDisabled : isTaskBusy
                        }
                        onClick={() =>
                          onTransitionQueueTaskState(
                            taskActionTarget,
                            action.state,
                            action.requiresNote ? queueTaskTransitionNoteTrimmed : undefined
                          )
                        }
                        type="button"
                      >
                        {isTaskBusy && queueTaskTransitionTargetState === action.state
                          ? `${action.label}中...`
                          : action.label}
                      </button>
                    ))}
                    <button
                      className="action-button ghost small"
                      onClick={() => {
                        onOpenTeamTask(taskActionTarget);
                        onOpenTeamLane(item.agentId);
                      }}
                      type="button"
                    >
                      打开任务详情
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty-note">当前没有可直接推进的开放任务。</div>
        )}
      </section>

      <section className="card-grid two">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">异常处置</p>
              <p className="panel-copy">先处理最急的一条。</p>
            </div>
            <ToneChip tone="rust" label={`${incidentQueue.length} 条`} />
          </div>
          {incidentQueue.length > 0 ? (
            <div className="ops-list">
              {incidentQueue.map((incident) => (
                <button
                  key={incident.id}
                  className="ops-row"
                  onClick={() => onOpenTarget(incident.target)}
                  type="button"
                >
                  <div className="ops-row-side">
                    <ToneChip tone={incident.tone} label={incident.level} />
                    <span>{incident.age}</span>
                  </div>
                  <div className="ops-row-main">
                    <div className="ops-row-title">{incident.title}</div>
                    <div className="ops-row-meta">
                      <span>{incident.target}</span>
                      <span>{incident.owner}</span>
                    </div>
                  </div>
                  <div className="ops-row-next">
                    <span>下一动作</span>
                    <strong>{incident.nextAction}</strong>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="empty-note">当前没有排队中的高优先级异常。</div>
          )}
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">审批与阻塞</p>
              <p className="panel-copy">先看卡住的会话，再放行或回退。</p>
            </div>
            <ToneChip
              tone="amber"
              label={`${approvalBlockedSessions.length + approvalBlockedAgents.length} 条`}
            />
          </div>
          {approvalActionError ? (
            <div className="composer-banner error">{approvalActionError}</div>
          ) : null}
          {approvalActionNotice ? (
            <div className="composer-banner">{approvalActionNotice}</div>
          ) : null}
          {approvalBlockedSessions.length > 0 || approvalBlockedAgents.length > 0 ? (
            <div className="ops-list">
              {approvalBlockedSessions.map((session) => {
                const approval = getSessionApprovalState(session);
                const isBusy = approvalBusySessionId === session.id;
                const recommendedRule = getRecommendedApprovalRule(session);

                if (!approval) {
                  return null;
                }

                return (
                  <div key={session.id} className="ops-row-card">
                    <button
                      className="ops-row ops-row-button"
                      onClick={() => onOpenTarget(session.id)}
                      type="button"
                    >
                      <div className="ops-row-side">
                        <ToneChip tone={session.tone} label={session.statusLabel} />
                        <span>{session.startedAt}</span>
                      </div>
                      <div className="ops-row-main">
                        <div className="ops-row-title">{session.title}</div>
                        <div className="ops-row-meta">
                          <span>{session.agentId}</span>
                          <span>{session.operator}</span>
                          <span>{session.id}</span>
                          {approval.scope ? <span>范围：{approval.scope}</span> : null}
                        </div>
                      </div>
                      <div className="ops-row-next">
                        <span>阻塞说明</span>
                        <strong>{approval.reason}</strong>
                      </div>
                    </button>
                    <div className="ops-row-inline-actions">
                      <button
                        className="action-button secondary small"
                        onClick={() => onOpenTarget(session.id)}
                        type="button"
                      >
                        打开会话核对
                      </button>
                      <button
                        className="action-button primary small"
                        disabled={isBusy}
                        onClick={() =>
                          onResolveSessionApproval(
                            session,
                            recommendedRule?.decision ?? "approved",
                            recommendedRule
                              ? {
                                  scope: recommendedRule.scope,
                                  note: recommendedRule.note
                                }
                              : undefined
                          )
                        }
                        type="button"
                      >
                        {isBusy
                          ? approvalBusyDecision === (recommendedRule?.decision ?? "approved")
                            ? recommendedRule?.decision === "rejected"
                              ? "驳回中..."
                              : "批准中..."
                            : "处理中..."
                          : recommendedRule
                            ? recommendedRule.decision === "approved"
                              ? "按推荐放行"
                              : "按推荐驳回"
                            : "批准继续并放行"}
                      </button>
                      <button
                        className="action-button secondary small"
                        disabled={isBusy}
                        onClick={() =>
                          onResolveSessionApproval(
                            session,
                            recommendedRule?.decision === "rejected" ? "approved" : "rejected"
                          )
                        }
                        type="button"
                      >
                        {isBusy && approvalBusyDecision === "rejected"
                          ? "驳回中..."
                          : recommendedRule?.decision === "rejected"
                            ? "改为批准"
                            : "驳回并要求补充"}
                      </button>
                    </div>
                    {recommendedRule ? (
                      <div className="duty-switchboard-hint">
                        推荐：{getApprovalDecisionLabel(recommendedRule.decision)} ·{" "}
                        {recommendedRule.scope} · {recommendedRule.note} ·{" "}
                        {getApprovalRuleRecommendationHint(
                          recommendedRule,
                          session,
                          approvalHistory
                        )}
                      </div>
                    ) : null}
                    {firstBlockedSessionHint ? (
                      <div className="duty-switchboard-hint">{firstBlockedSessionHint}</div>
                    ) : null}
                  </div>
                );
              })}
              {approvalBlockedAgents.map((agent) => {
                const agentHint = `建议动作：${agent.riskNote}。先打开对象，再看审计记录。`;

                return (
                  <div key={agent.id} className="ops-row-card">
                    <button
                      className="ops-row ops-row-button"
                      onClick={() => onOpenAgentDetail(agent.id)}
                      type="button"
                    >
                      <div className="ops-row-side">
                        <ToneChip tone={statusMeta[agent.status].tone} label={agent.releaseStage} />
                        <span>{agent.lastSeen}</span>
                      </div>
                      <div className="ops-row-main">
                        <div className="ops-row-title">{agent.name}</div>
                        <div className="ops-row-meta">
                          <span>{agent.id}</span>
                          <span>{agent.owner}</span>
                        </div>
                      </div>
                      <div className="ops-row-next">
                        <span>建议动作</span>
                        <strong>{agent.riskNote}</strong>
                      </div>
                    </button>
                    <div className="ops-row-inline-actions">
                      <button
                        className="action-button primary small"
                        onClick={() => onOpenAgentDetail(agent.id)}
                        type="button"
                      >
                        打开对象并处置
                      </button>
                      <button
                        className="action-button secondary small"
                        onClick={() =>
                          onOpenAudit({
                            agentId: agent.id,
                            query: agent.name
                          })
                        }
                        type="button"
                      >
                        看对象审计
                      </button>
                    </div>
                    <div className="duty-switchboard-hint">{agentHint}</div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="empty-note">当前没有审批阻塞中的对象。</div>
          )}
        </article>
      </section>

      <section className="card-grid two">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">发布 / 恢复 / 验证</p>
              <p className="panel-copy">先收口待应用、待验证和修复对象。</p>
            </div>
            <ToneChip tone="amber" label={`${releaseCandidates.length} 个对象`} />
          </div>
          {releaseCandidates.length > 0 ? (
            <div className="ops-list">
              {releaseCandidates.map((agent) => {
                const releaseHint = `当前阶段：${agent.releaseStage}。先打开对象核对修订，再决定是否回滚。`;

                return (
                  <div key={agent.id} className="ops-row-card">
                    <button
                      className="ops-row ops-row-button"
                      onClick={() => onOpenAgentDetail(agent.id)}
                      type="button"
                    >
                      <div className="ops-row-side">
                        <ToneChip
                          tone={statusMeta[agent.status].tone}
                          label={statusMeta[agent.status].label}
                        />
                        <span>{agent.lastSeen}</span>
                      </div>
                      <div className="ops-row-main">
                        <div className="ops-row-title">{agent.name}</div>
                        <div className="ops-row-meta">
                          <span>{agent.releaseStage}</span>
                          <span>{agent.owner}</span>
                          <span>{agent.id}</span>
                        </div>
                      </div>
                      <div className="ops-row-next">
                        <span>下一动作</span>
                        <strong>{agent.restartPlan}</strong>
                      </div>
                    </button>
                    <div className="ops-row-inline-actions">
                      <button
                        className="action-button primary small"
                        onClick={() => onOpenAgentDetail(agent.id)}
                        type="button"
                      >
                        打开对象并检查修订
                      </button>
                      <button
                        className="action-button secondary small"
                        onClick={() =>
                          onOpenAudit({
                            operationType: "rollback",
                            query: agent.id
                          })
                        }
                        type="button"
                      >
                        看回滚记录
                      </button>
                    </div>
                    <div className="duty-switchboard-hint">{releaseHint}</div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="empty-note">当前没有待发布或待恢复对象。</div>
          )}
          {releaseQueue.length > 0 ? (
            <div className="list dense">
              {releaseQueue.map((item) => {
                const related = agents.find((agent) => agent.name === item.title);

                return (
                  <button
                    key={`${item.title}-${item.badge}`}
                    className="list-item clickable"
                    onClick={() => {
                      if (related) {
                        onOpenAgentDetail(related.id);
                      }
                    }}
                    type="button"
                  >
                    <div className="list-head">
                      <div className="list-title">{item.title}</div>
                      <ToneChip tone={item.tone} label={item.badge} />
                    </div>
                    <div className="list-copy">{item.detail}</div>
                  </button>
                );
              })}
            </div>
          ) : null}
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">持续观察名单</p>
              <p className="panel-copy">把要盯住的对象单独列出来。</p>
            </div>
            <ToneChip tone="teal" label={`${watchList.length} 个对象`} />
          </div>
          {watchList.length > 0 ? (
            <div className="watch-list">
              {watchList.map((item) => {
                const agent = agents.find((entry) => entry.id === item.agentId);
                const watchHint = `关注点：${item.focus}。先打开对象复核状态，再回审计看近况。`;

                return (
                  <div key={item.agentId} className="watch-item">
                    <button
                      className="watch-item-button"
                      onClick={() => onOpenAgentDetail(item.agentId)}
                      type="button"
                    >
                      <div className="list-head">
                        <div className="list-title">{agent?.name ?? item.agentId}</div>
                        <ToneChip tone={item.tone} label="观察中" />
                      </div>
                      <div className="watch-meta">
                        <span>{item.owner}</span>
                        <span>心跳 {item.heartbeat}</span>
                      </div>
                      <div className="list-copy">{item.focus}</div>
                    </button>
                    <div className="ops-row-inline-actions">
                      <button
                        className="action-button primary small"
                        onClick={() => onOpenAgentDetail(item.agentId)}
                        type="button"
                      >
                        打开对象并复核
                      </button>
                      <button
                        className="action-button secondary small"
                        onClick={() =>
                          onOpenAudit({
                            agentId: item.agentId,
                            query: item.agentId
                          })
                        }
                        type="button"
                      >
                        看审计记录
                      </button>
                    </div>
                    <div className="duty-switchboard-hint">{watchHint}</div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="empty-note">当前没有需要持续盯住的观察对象。</div>
          )}
        </article>
      </section>
    </div>
  );
}
