import { useEffect, useMemo, useState } from "react";
import { StatusChip, ToneChip } from "../console-chips";
import { statusMeta } from "../console-constants";
import {
  formatDateTimeLabel,
  getDataSourceStatusMeta,
  getMemoryLayerLabel,
  getMemoryProviderModeMeta,
  getSessionApprovalState
} from "../console-helpers";
import type { AuditOpenOptions } from "../hooks/use-audit-selection";
import type {
  AgentRecord,
  AuditEvent,
  SessionRecord,
  TeamTaskDetail,
  TeamTaskSelection,
  TeamFocus,
  TeamWorkflowLane,
  TeamWorkflowLaneDetail,
  TeamWorkflowReadModel,
  Tone
} from "../console-types";
import type {
  MemoryHealth,
  MemoryOverview,
  MemoryPromotionItem,
  MemoryPromotionListData,
  QueueTaskState,
  TeamSmokeLatestReport,
  TeamSmokeReportSummary
} from "@openclaw-mission-control/shared";

type TeamConsoleViewProps = {
  agents: AgentRecord[];
  sessions: SessionRecord[];
  previewAuditEvents: AuditEvent[];
  memoryOverview: MemoryOverview | null;
  isLoadingMemoryOverview: boolean;
  memoryOverviewError: string | null;
  memoryHealth: MemoryHealth | null;
  isLoadingMemoryHealth: boolean;
  memoryHealthError: string | null;
  pendingPromotions: MemoryPromotionListData | null;
  isLoadingPendingPromotions: boolean;
  pendingPromotionsError: string | null;
  reviewedPromotions: MemoryPromotionListData | null;
  isLoadingReviewedPromotions: boolean;
  reviewedPromotionsError: string | null;
  teamWorkflow: TeamWorkflowReadModel | null;
  isLoadingTeamWorkflow: boolean;
  teamWorkflowError: string | null;
  latestTeamSmokeResult: TeamSmokeLatestReport | null;
  isLoadingLatestTeamSmokeResult: boolean;
  latestTeamSmokeResultError: string | null;
  recentTeamSmokeReports: TeamSmokeReportSummary[];
  isLoadingRecentTeamSmokeReports: boolean;
  recentTeamSmokeReportsError: string | null;
  selectedTeamLaneDetail: TeamWorkflowLaneDetail | null;
  isLoadingTeamLaneDetail: boolean;
  teamLaneDetailError: string | null;
  selectedTeamTask: TeamTaskSelection | null;
  selectedTeamTaskDetail: TeamTaskDetail | null;
  isLoadingTeamTaskDetail: boolean;
  teamTaskDetailError: string | null;
  isTransitioningTeamTask: boolean;
  teamTaskTransitionTargetState: QueueTaskState | null;
  teamTaskTransitionNotice: string | null;
  teamTaskTransitionError: string | null;
  onOpenQueue: () => void;
  onOpenAgents: () => void;
  onOpenAgentDetail: (agentId: string) => void;
  onOpenAgentSession: (agentId: string) => void;
  onOpenAudit: (options?: AuditOpenOptions) => void;
  onOpenMemoryActionTarget: (target: string) => void;
  selectedTeamLaneId: string;
  selectedTeamFocus: TeamFocus;
  onSelectTeamTask: (task: TeamTaskSelection) => void;
  onTransitionTeamTaskState: (state: QueueTaskState, note?: string) => void;
  onSelectTeamLane: (agentId: string) => void;
  onSelectTeamFocus: (focus: TeamFocus) => void;
};

type TeamLaneState = {
  tone: Tone;
  label: string;
  blockedReason: string;
  nextAction: string;
  recentHandoffTitle: string;
  recentHandoffBody: string;
  recentHandoffMeta: string;
  score: number;
  isBlocked: boolean;
};

type TeamFocusTab = {
  key: TeamFocus;
  label: string;
  copy: string;
};

function truncate(text: string, limit = 56) {
  const normalized = text.replace(/\s+/g, " ").trim();

  if (normalized.length <= limit) {
    return normalized;
  }

  return `${normalized.slice(0, limit - 1)}…`;
}

function latestSessionForAgent(agentId: string, sessions: SessionRecord[]) {
  return (
    [...sessions]
      .filter((session) => session.agentId === agentId)
      .sort((left, right) => right.updatedAtMs - left.updatedAtMs)[0] ?? null
  );
}

function latestAuditForAgent(
  agent: AgentRecord,
  session: SessionRecord | null,
  audits: AuditEvent[]
) {
  return (
    [...audits].find(
      (event) =>
        event.agentId === agent.id ||
        event.sessionId === session?.id ||
        event.target === agent.id ||
        event.target === session?.id
    ) ?? null
  );
}

function buildLaneState(agent: AgentRecord, session: SessionRecord | null): TeamLaneState {
  const approval = session ? getSessionApprovalState(session) : null;
  const baseMeta = statusMeta[agent.status];

  if (approval?.status === "blocked") {
    return {
      tone: "amber",
      label: "审批阻塞",
      blockedReason: approval.reason,
      nextAction: "先去待办台处理审批，再回到会话继续。",
      recentHandoffTitle: session?.title ?? agent.name,
      recentHandoffBody: session?.summary ?? agent.summary,
      recentHandoffMeta: session?.statusLabel ?? agent.releaseStage,
      score: 100,
      isBlocked: true
    };
  }

  switch (agent.status) {
    case "config-error":
      return {
        tone: "rust",
        label: "配置错误",
        blockedReason: agent.riskNote,
        nextAction: "先修草稿和校验，再决定是否应用。",
        recentHandoffTitle: session?.title ?? agent.name,
        recentHandoffBody: agent.summary,
        recentHandoffMeta: agent.draftState,
        score: 96,
        isBlocked: true
      };
    case "disconnected":
      return {
        tone: "rust",
        label: "断连",
        blockedReason: agent.riskNote,
        nextAction: "先恢复实时信号，再看会话和审计。",
        recentHandoffTitle: session?.title ?? agent.name,
        recentHandoffBody: agent.summary,
        recentHandoffMeta: agent.lastSeen,
        score: 94,
        isBlocked: true
      };
    case "restarting":
      return {
        tone: "amber",
        label: "重启验证中",
        blockedReason: agent.restartPlan,
        nextAction: "先确认重启后的验证消息是否到达。",
        recentHandoffTitle: session?.title ?? agent.name,
        recentHandoffBody: agent.summary,
        recentHandoffMeta: agent.releaseStage,
        score: 90,
        isBlocked: true
      };
    case "pending-apply":
      return {
        tone: "amber",
        label: "待应用",
        blockedReason: agent.releaseStage,
        nextAction: "先完成应用窗口，再安排重启验证。",
        recentHandoffTitle: session?.title ?? agent.name,
        recentHandoffBody: agent.summary,
        recentHandoffMeta: agent.draftState,
        score: 84,
        isBlocked: true
      };
    case "degraded":
      return {
        tone: "amber",
        label: "降级观察",
        blockedReason: agent.riskNote,
        nextAction: "先看风险和最近信号，再继续推进。",
        recentHandoffTitle: session?.title ?? agent.name,
        recentHandoffBody: agent.summary,
        recentHandoffMeta: agent.releaseStage,
        score: 72,
        isBlocked: true
      };
    case "online-running":
      return {
        tone: baseMeta.tone,
        label: "执行中",
        blockedReason: agent.observedState,
        nextAction: "继续看活跃会话和最近交接。",
        recentHandoffTitle: session?.title ?? agent.name,
        recentHandoffBody: session?.summary ?? agent.summary,
        recentHandoffMeta: session?.statusLabel ?? agent.lastSeen,
        score: 44,
        isBlocked: false
      };
    case "online-idle":
    default:
      return {
        tone: baseMeta.tone,
        label: "可观察",
        blockedReason: agent.summary,
        nextAction: "先看详情，确认是否有新变更。",
        recentHandoffTitle: session?.title ?? agent.name,
        recentHandoffBody: session?.summary ?? agent.summary,
        recentHandoffMeta: session?.statusLabel ?? agent.lastSeen,
        score: 32,
        isBlocked: false
      };
  }
}

function formatAuditHandoff(event: AuditEvent) {
  return {
    title: event.title,
    body: `${event.actor} · ${event.result}`,
    meta: formatDateTimeLabel(event.occurredAt ?? event.time)
  };
}

function getComparableTimestamp(value?: string | null) {
  if (!value) {
    return 0;
  }

  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

function promotionMatchesLane(
  item: MemoryPromotionItem,
  agent: AgentRecord,
  session: SessionRecord | null
) {
  const knownTargets = new Set(
    [agent.id, session?.id, session?.sessionKey].filter(
      (value): value is string => Boolean(value)
    )
  );

  return (
    knownTargets.has(item.targetId) ||
    (item.canonicalId ? knownTargets.has(item.canonicalId) : false)
  );
}

function auditMatchesLane(
  event: AuditEvent,
  agent: AgentRecord,
  session: SessionRecord | null
) {
  return (
    event.agentId === agent.id ||
    event.sessionId === session?.id ||
    event.target === agent.id ||
    event.target === session?.id
  );
}

function buildLaneReviewTitle(item: MemoryPromotionItem) {
  const canonicalLabel = item.canonicalTarget ?? item.canonicalId ?? item.targetId;

  return `${item.promotionKey} · ${item.targetType} · ${canonicalLabel}`;
}

function getWorkflowTone(state: TeamWorkflowLane["workflowState"]): Tone {
  switch (state) {
    case "blocked":
      return "amber";
    case "review":
      return "teal";
    case "done":
      return "mint";
    case "inbox":
      return "dark";
    case "doing":
    default:
      return "teal";
  }
}

function getTeamSmokeTone(status: TeamSmokeLatestReport["status"]): Tone {
  switch (status) {
    case "failed":
      return "rust";
    case "running":
      return "amber";
    case "passed":
    default:
      return "mint";
  }
}

function getTeamSmokeLabel(status: TeamSmokeLatestReport["status"]) {
  switch (status) {
    case "failed":
      return "失败";
    case "running":
      return "进行中";
    case "passed":
    default:
      return "通过";
  }
}

function getTaskStateTone(state: string): Tone {
  switch (state) {
    case "blocked":
      return "amber";
    case "review":
      return "teal";
    case "done":
      return "mint";
    case "doing":
      return "teal";
    case "inbox":
      return "dark";
    default:
      return "dark";
  }
}

function getTaskSourceLabel(source: TeamTaskSelection["source"]) {
  switch (source) {
    case "backlog":
      return "待处理任务入口";
    case "handoff":
      return "交接入口";
    default:
      return "lane 入口";
  }
}

function getTaskStateLabel(state: QueueTaskState | string) {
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
}

function getTaskTransitionActions(state: QueueTaskState) {
  switch (state) {
    case "inbox":
      return [
        { state: "doing" as const, label: "接手执行" },
        { state: "blocked" as const, label: "标记阻塞" },
        { state: "done" as const, label: "直接收口" }
      ];
    case "doing":
      return [
        { state: "review" as const, label: "提交复核" },
        { state: "blocked" as const, label: "转为阻塞" },
        { state: "done" as const, label: "完成收口" }
      ];
    case "blocked":
      return [
        { state: "doing" as const, label: "恢复执行" },
        { state: "review" as const, label: "解除后复核" },
        { state: "done" as const, label: "阻塞收口" }
      ];
    case "review":
      return [
        { state: "doing" as const, label: "退回执行" },
        { state: "blocked" as const, label: "复核阻塞" },
        { state: "done" as const, label: "复核通过" }
      ];
    case "done":
      return [
        { state: "review" as const, label: "重新复核" },
        { state: "doing" as const, label: "重新打开" }
      ];
    default:
      return [];
  }
}

function getHandoffKindLabel(kind: string) {
  switch (kind) {
    case "task":
      return "任务文件";
    case "audit":
      return "审计记录";
    case "operation":
      return "操作流水";
    case "session":
      return "会话轨迹";
    default:
      return "未知来源";
  }
}

function getTaskStateRank(state: string) {
  switch (state) {
    case "doing":
      return 0;
    case "blocked":
      return 1;
    case "review":
      return 2;
    case "inbox":
      return 3;
    case "done":
      return 4;
    default:
      return 5;
  }
}

export function TeamConsoleView({
  agents,
  sessions,
  previewAuditEvents,
  memoryOverview,
  isLoadingMemoryOverview,
  memoryOverviewError,
  memoryHealth,
  isLoadingMemoryHealth,
  memoryHealthError,
  pendingPromotions,
  isLoadingPendingPromotions,
  pendingPromotionsError,
  reviewedPromotions,
  isLoadingReviewedPromotions,
  reviewedPromotionsError,
  teamWorkflow,
  isLoadingTeamWorkflow,
  teamWorkflowError,
  latestTeamSmokeResult,
  isLoadingLatestTeamSmokeResult,
  latestTeamSmokeResultError,
  recentTeamSmokeReports,
  isLoadingRecentTeamSmokeReports,
  recentTeamSmokeReportsError,
  selectedTeamLaneDetail,
  isLoadingTeamLaneDetail,
  teamLaneDetailError,
  selectedTeamTask,
  selectedTeamTaskDetail,
  isLoadingTeamTaskDetail,
  teamTaskDetailError,
  isTransitioningTeamTask,
  teamTaskTransitionTargetState,
  teamTaskTransitionNotice,
  teamTaskTransitionError,
  onOpenQueue,
  onOpenAgents,
  onOpenAgentDetail,
  onOpenAgentSession,
  onOpenAudit,
  onOpenMemoryActionTarget,
  selectedTeamLaneId,
  selectedTeamFocus,
  onSelectTeamTask,
  onTransitionTeamTaskState,
  onSelectTeamLane,
  onSelectTeamFocus
}: TeamConsoleViewProps) {
  const teamWorkflowLaneMap = useMemo(
    () => new Map((teamWorkflow?.lanes ?? []).map((lane) => [lane.agentId, lane] as const)),
    [teamWorkflow]
  );

  const lanes = useMemo(() => {
    return [...agents]
      .map((agent) => {
        const session = latestSessionForAgent(agent.id, sessions);
        const workflowLane = teamWorkflowLaneMap.get(agent.id) ?? null;
        const fallbackLaneState = buildLaneState(agent, session);
        const activeTask = workflowLane?.activeTask ?? null;
        const audit = latestAuditForAgent(agent, session, previewAuditEvents);
        const handoff = workflowLane?.recentHandoff
          ? {
              title: workflowLane.recentHandoff.title,
              body: workflowLane.recentHandoff.body,
              meta: workflowLane.recentHandoff.meta
            }
          : audit
            ? formatAuditHandoff(audit)
            : null;
        const laneState = workflowLane
          ? {
              tone: getWorkflowTone(workflowLane.workflowState),
              label: workflowLane.workflowLabel,
              blockedReason: workflowLane.blockedReason ?? "当前没有明确阻塞。",
              nextAction: workflowLane.nextAction,
              recentHandoffTitle:
                handoff?.title ?? activeTask?.title ?? `${agent.name} · ${workflowLane.workflowLabel}`,
              recentHandoffBody:
                handoff?.body ?? activeTask?.nextAction ?? workflowLane.nextAction,
              recentHandoffMeta: handoff?.meta ?? workflowLane.workflowLabel,
              score: workflowLane.priorityScore,
              isBlocked: workflowLane.workflowState === "blocked"
            }
          : fallbackLaneState;

        return {
          agent,
          session,
          laneState,
          handoff,
          workflowLane
        };
      })
      .sort((left, right) => {
        if (right.laneState.score !== left.laneState.score) {
          return right.laneState.score - left.laneState.score;
        }

        return left.agent.name.localeCompare(right.agent.name);
      });
  }, [agents, sessions, previewAuditEvents, teamWorkflowLaneMap]);

  const selectedLane =
    lanes.find((lane) => lane.agent.id === selectedTeamLaneId) ?? lanes[0] ?? null;
  const selectedWorkflowLane =
    selectedTeamLaneDetail && selectedTeamLaneDetail.agentId === selectedLane?.agent.id
      ? selectedTeamLaneDetail
      : selectedLane
        ? teamWorkflowLaneMap.get(selectedLane.agent.id) ?? null
        : null;
  const selectedActiveTask = selectedWorkflowLane?.activeTask ?? null;
  const selectedActiveTaskSelection = selectedActiveTask
    ? {
        taskId: selectedActiveTask.id,
        taskPath: selectedActiveTask.path,
        taskTitle: selectedActiveTask.title,
        agentId: selectedLane?.agent.id ?? selectedActiveTask.owner ?? "",
        source: "lane" as const
      }
    : null;
  const selectedHandoffTaskSelection = selectedActiveTask
    ? {
        taskId: selectedActiveTask.id,
        taskPath: selectedActiveTask.path,
        taskTitle: selectedActiveTask.title,
        agentId: selectedLane?.agent.id ?? selectedActiveTask.owner ?? "",
        source: "handoff" as const
      }
    : null;
  const selectedLaneQueueTasks = useMemo(() => {
    if (
      selectedTeamLaneDetail &&
      selectedLane &&
      selectedTeamLaneDetail.agentId === selectedLane.agent.id
    ) {
      return [...selectedTeamLaneDetail.queueTasks];
    }

    return selectedActiveTask ? [selectedActiveTask] : [];
  }, [selectedActiveTask, selectedLane, selectedTeamLaneDetail]);
  const selectedLaneOpenQueueTasks = useMemo(() => {
    return [...selectedLaneQueueTasks]
      .filter((task) => task.state !== "done")
      .sort((left, right) => {
        const leftIsActive = left.id === selectedActiveTask?.id ? 1 : 0;
        const rightIsActive = right.id === selectedActiveTask?.id ? 1 : 0;

        if (rightIsActive !== leftIsActive) {
          return rightIsActive - leftIsActive;
        }

        const stateRankDiff = getTaskStateRank(left.state) - getTaskStateRank(right.state);
        if (stateRankDiff !== 0) {
          return stateRankDiff;
        }

        return getComparableTimestamp(right.updatedAt) - getComparableTimestamp(left.updatedAt);
      });
  }, [selectedActiveTask?.id, selectedLaneQueueTasks]);
  const selectedSession = selectedLane?.session ?? null;
  const selectedApproval = selectedSession
    ? getSessionApprovalState(selectedSession)
    : null;
  const selectedLaneAuditTrail = useMemo(() => {
    if (!selectedLane) {
      return [] as AuditEvent[];
    }

    return [...previewAuditEvents]
      .filter((event) => auditMatchesLane(event, selectedLane.agent, selectedLane.session))
      .sort(
        (left, right) =>
          getComparableTimestamp(right.occurredAt ?? right.time) -
          getComparableTimestamp(left.occurredAt ?? left.time)
      );
  }, [previewAuditEvents, selectedLane]);
  const selectedLanePendingPromotions = useMemo(() => {
    if (!selectedLane) {
      return [] as MemoryPromotionItem[];
    }

    return (pendingPromotions?.items ?? []).filter((item) =>
      promotionMatchesLane(item, selectedLane.agent, selectedLane.session)
    );
  }, [pendingPromotions?.items, selectedLane]);
  const selectedLaneReviewedPromotions = useMemo(() => {
    if (!selectedLane) {
      return [] as MemoryPromotionItem[];
    }

    return (reviewedPromotions?.items ?? []).filter((item) =>
      promotionMatchesLane(item, selectedLane.agent, selectedLane.session)
    );
  }, [reviewedPromotions?.items, selectedLane]);
  const selectedLaneReviewItems = useMemo(() => {
    return [...selectedLanePendingPromotions, ...selectedLaneReviewedPromotions].sort(
      (left, right) =>
        getComparableTimestamp(right.decidedAt ?? right.createdAt) -
        getComparableTimestamp(left.decidedAt ?? left.createdAt)
    );
  }, [selectedLanePendingPromotions, selectedLaneReviewedPromotions]);
  const [taskTransitionNoteDraft, setTaskTransitionNoteDraft] = useState("");
  const taskTransitionNote = taskTransitionNoteDraft.trim();

  useEffect(() => {
    setTaskTransitionNoteDraft("");
  }, [selectedTeamTaskDetail?.taskId, teamTaskTransitionNotice]);

  const focusTabs: TeamFocusTab[] = [
    {
      key: "owner",
      label: "负责人",
      copy: "看负责人、职责和当前执行态。"
    },
    {
      key: "blocked",
      label: "阻塞",
      copy: "看阻塞原因和下一步解除动作。"
    },
    {
      key: "handoff",
      label: "交接",
      copy: "看最近交接和审计轨迹。"
    },
    {
      key: "review",
      label: "复核",
      copy: "看待审和已审的 memory promotion。"
    }
  ];
  const issueLanes = lanes.filter((lane) => lane.laneState.isBlocked).slice(0, 4);
  const handoffTrail = [...previewAuditEvents].slice(0, 4);
  const memoryStatusMeta = getDataSourceStatusMeta(
    memoryOverview?.status ?? memoryHealth?.status ?? "partial"
  );
  const memoryProviderMeta = getMemoryProviderModeMeta(
    memoryOverview?.providerMode ?? memoryHealth?.providerMode ?? null
  );
  const sourceHealthItems = memoryOverview?.sourceHealth ?? [];
  const memoryHighlights = memoryOverview?.highlights ?? [];
  const pendingItems = pendingPromotions?.items ?? [];
  const reviewedItems = reviewedPromotions?.items ?? [];
  const blockedCount = teamWorkflow?.summary.blockedLanes ?? issueLanes.length;
  const approvalCount = sessions.filter(
    (session) => getSessionApprovalState(session)?.status === "blocked"
  ).length;
  const laneCount = teamWorkflow?.summary.totalLanes ?? lanes.length;
  const reviewBacklogCount = teamWorkflow?.summary.reviewBacklogCount ?? pendingItems.length;
  const recentHandoffCount = teamWorkflow?.summary.recentHandoffs ?? handoffTrail.length;
  const latestSmokeFinishedAt = latestTeamSmokeResult?.finishedAt ?? latestTeamSmokeResult?.startedAt;
  const latestSmokeLaneResults = latestTeamSmokeResult?.laneResults ?? [];
  const recentSmokeReports = recentTeamSmokeReports.slice(0, 5);
  const laneIdSet = useMemo(() => {
    return new Set(lanes.map((lane) => lane.agent.id));
  }, [lanes]);
  const laneIdByAgentName = useMemo(() => {
    return new Map(lanes.map((lane) => [lane.agent.name, lane.agent.id] as const));
  }, [lanes]);
  const failedSmokeLaneResult =
    latestSmokeLaneResults.find((result) => result.status === "failed") ?? null;
  const failedSmokeAgentName = failedSmokeLaneResult?.observation?.agentName ?? null;
  const failedSmokeLaneId = failedSmokeLaneResult
    ? laneIdSet.has(failedSmokeLaneResult.lane)
      ? failedSmokeLaneResult.lane
      : failedSmokeAgentName
        ? laneIdByAgentName.get(failedSmokeAgentName) ?? null
        : null
    : null;

  return (
    <div className="view-stack">
      <section className="panel-card emphasis-card command-hero">
        <div className="panel-header">
          <div>
            <p className="eyebrow">值班团队</p>
            <h2 className="command-hero-title">
              先看负责人、状态、阻塞原因和最近交接，再决定先处理哪条工作流。
            </h2>
            <p className="panel-copy">
              这个页面只讲团队运行态，不把记忆治理和工作流异常混在一块。
            </p>
          </div>
          <div className="inline-group">
            <ToneChip tone="teal" label={`${laneCount} 条车道`} />
            <ToneChip tone={blockedCount > 0 ? "amber" : "mint"} label={`${blockedCount} 条阻塞`} />
            <ToneChip tone="amber" label={`${approvalCount} 条审批待处理`} />
            <ToneChip tone={memoryStatusMeta.tone} label={memoryStatusMeta.label} />
          </div>
        </div>
        <div className="metric-grid">
            <div className="metric-card">
              <div className="metric-topline">
                <span className="metric-label">工作流车道</span>
                <ToneChip tone="teal" label={`${laneCount} 个对象`} />
              </div>
              <p className="metric-note">先看每条车道的负责人、状态和最近交接，再决定要不要进详情。</p>
            </div>
          <div className="metric-card">
            <div className="metric-topline">
              <span className="metric-label">工作流问题</span>
              <ToneChip tone={blockedCount > 0 ? "amber" : "mint"} label={`${blockedCount} 条`} />
            </div>
            <p className="metric-note">审批、配置错误、断连和重启验证都放在这里处理。</p>
          </div>
          <div className="metric-card">
            <div className="metric-topline">
              <span className="metric-label">记忆治理</span>
              <ToneChip tone={memoryProviderMeta.tone} label={memoryProviderMeta.label} />
            </div>
            <p className="metric-note">promotion、复核和数据源健康只属于治理，不是工作流异常。</p>
          </div>
            <div className="metric-card">
              <div className="metric-topline">
                <span className="metric-label">最近交接</span>
                <ToneChip tone="teal" label={`${recentHandoffCount} 条`} />
              </div>
              <p className="metric-note">看最近一批 audit / session 交接，确认谁刚做过什么。</p>
            </div>
            <div className="metric-card">
              <div className="metric-topline">
                <span className="metric-label">复核积压</span>
                <ToneChip tone={reviewBacklogCount > 0 ? "amber" : "mint"} label={`${reviewBacklogCount} 条`} />
              </div>
              <p className="metric-note">
                {teamWorkflowError
                  ? teamWorkflowError
                  : teamWorkflow
                    ? teamWorkflow.sourceNote
                    : isLoadingTeamWorkflow
                      ? "团队工作流视图读取中"
                      : "当前仍使用本地推导作为兜底。"}
              </p>
            </div>
            <div className="metric-card">
              <div className="metric-topline">
                <span className="metric-label">最近 Smoke</span>
                <ToneChip
                  tone={
                    latestTeamSmokeResult
                      ? getTeamSmokeTone(latestTeamSmokeResult.status)
                      : latestTeamSmokeResultError
                        ? "rust"
                        : "dark"
                  }
                  label={
                    latestTeamSmokeResult
                      ? getTeamSmokeLabel(latestTeamSmokeResult.status)
                      : latestTeamSmokeResultError
                        ? "读取失败"
                        : "暂无结果"
                  }
                />
              </div>
              <p className="metric-note">
                {latestTeamSmokeResultError
                  ? latestTeamSmokeResultError
                  : isLoadingLatestTeamSmokeResult
                    ? "最新 multi-lane smoke 结果读取中。"
                    : latestTeamSmokeResult
                      ? `最近完成于 ${formatDateTimeLabel(latestSmokeFinishedAt)}，覆盖 ${latestTeamSmokeResult.lanes.join("、")}。`
                      : "还没有可展示的 multi-lane smoke 报告。"}
              </p>
              {latestTeamSmokeResult?.failure ? (
                <div className="team-smoke-alert">
                  <p>
                    最近失败：{latestTeamSmokeResult.failure.step}
                    {latestTeamSmokeResult.failure.lane
                      ? ` · ${latestTeamSmokeResult.failure.lane}`
                      : ""}
                    {` · ${latestTeamSmokeResult.failure.message}`}
                  </p>
                  <div className="panel-actions compact-actions">
                    <button
                      className="action-button secondary small"
                      disabled={!failedSmokeLaneId}
                      onClick={() => {
                        if (!failedSmokeLaneId) {
                          return;
                        }

                        onSelectTeamLane(failedSmokeLaneId);
                        onSelectTeamFocus("blocked");
                      }}
                      type="button"
                    >
                      {failedSmokeLaneId ? "打开失败车道" : "失败车道未匹配"}
                    </button>
                    <button
                      className="action-button ghost small"
                      onClick={() =>
                        onOpenAudit({
                          auditResult: "failed",
                          operationStatus: "failed",
                          query:
                            failedSmokeAgentName ??
                            latestTeamSmokeResult.failure?.lane ??
                            latestTeamSmokeResult.failure?.step ??
                            "smoke"
                        })
                      }
                      type="button"
                    >
                      看失败审计
                    </button>
                  </div>
                </div>
              ) : null}
              {latestTeamSmokeResult ? (
                <div className="summary-list">
                  {latestSmokeLaneResults.map((result) => {
                    const smokeLaneId = laneIdSet.has(result.lane)
                      ? result.lane
                      : result.observation?.agentName
                        ? laneIdByAgentName.get(result.observation.agentName) ?? null
                        : null;

                    return (
                      <div className="summary-item team-smoke-summary-item" key={result.lane}>
                        <div className="metric-topline">
                          <span className="metric-label">{result.lane}</span>
                          <ToneChip
                            tone={
                              result.status === "passed"
                                ? "mint"
                                : result.status === "failed"
                                  ? "rust"
                                  : "amber"
                            }
                            label={getTeamSmokeLabel(result.status)}
                          />
                        </div>
                        <p className="metric-note">
                          {result.observation
                            ? `${result.observation.agentName} · ${result.observation.workflowLabel} · ${result.observation.hasActiveTask ? "有开放任务" : "无开放任务"}`
                            : result.message}
                        </p>
                        <div className="summary-item-actions">
                          <button
                            className="action-button ghost small"
                            disabled={!smokeLaneId}
                            onClick={() => {
                              if (!smokeLaneId) {
                                return;
                              }

                              onSelectTeamLane(smokeLaneId);
                              onSelectTeamFocus(result.status === "failed" ? "blocked" : "owner");
                            }}
                            type="button"
                          >
                            {smokeLaneId ? "打开车道" : "未匹配车道"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {latestTeamSmokeResult.failure ? (
                    <div className="summary-item team-smoke-summary-item">
                      <div className="metric-topline">
                        <span className="metric-label">失败位置</span>
                        <ToneChip tone="rust" label={latestTeamSmokeResult.failure.step} />
                      </div>
                      <p className="metric-note">
                        {latestTeamSmokeResult.failure.lane
                          ? `${latestTeamSmokeResult.failure.lane} · ${latestTeamSmokeResult.failure.message}`
                          : latestTeamSmokeResult.failure.message}
                      </p>
                    </div>
                  ) : null}
                </div>
              ) : null}
              <div className="team-smoke-history">
                <div className="metric-topline">
                  <span className="metric-label">近期记录</span>
                  <ToneChip
                    tone="dark"
                    label={`${recentSmokeReports.length} 次`}
                  />
                </div>
                {recentTeamSmokeReportsError ? (
                  <div className="composer-banner error">{recentTeamSmokeReportsError}</div>
                ) : null}
                {isLoadingRecentTeamSmokeReports && recentSmokeReports.length === 0 ? (
                  <p className="metric-note">近期 smoke 记录读取中。</p>
                ) : null}
                {!isLoadingRecentTeamSmokeReports && recentSmokeReports.length === 0 ? (
                  <p className="metric-note">还没有可回看的 smoke 历史记录。</p>
                ) : null}
                {recentSmokeReports.length > 0 ? (
                  <div className="summary-list">
                    {recentSmokeReports.map((report) => {
                      const failedLaneId =
                        report.failure?.lane && laneIdSet.has(report.failure.lane)
                          ? report.failure.lane
                          : null;
                      const fallbackLaneId =
                        report.lanes.find((lane) => laneIdSet.has(lane)) ?? null;
                      const targetLaneId = failedLaneId ?? fallbackLaneId;
                      const reportAuditQuery =
                        report.failure?.lane ??
                        report.failure?.step ??
                        report.lanes[0] ??
                        "smoke";

                      return (
                        <div
                          className="summary-item team-smoke-summary-item"
                          key={`${report.reportPath}:${report.finishedAt}`}
                        >
                          <div className="metric-topline">
                            <span className="metric-label">
                              {formatDateTimeLabel(report.finishedAt)}
                            </span>
                            <ToneChip
                              tone={getTeamSmokeTone(report.status)}
                              label={getTeamSmokeLabel(report.status)}
                            />
                          </div>
                          <p className="metric-note">
                            覆盖 {report.lanes.join("、")}
                            {report.failure
                              ? ` · 失败：${report.failure.step}`
                              : " · 无失败步骤"}
                          </p>
                          <div className="summary-item-actions">
                            <button
                              className="action-button ghost small"
                              disabled={!targetLaneId}
                              onClick={() => {
                                if (!targetLaneId) {
                                  return;
                                }

                                onSelectTeamLane(targetLaneId);
                                onSelectTeamFocus(failedLaneId ? "blocked" : "owner");
                              }}
                              type="button"
                            >
                              {targetLaneId
                                ? failedLaneId
                                  ? "打开失败车道"
                                  : "打开首条车道"
                                : "未匹配车道"}
                            </button>
                            <button
                              className="action-button ghost small"
                              onClick={() =>
                                onOpenAudit({
                                  ...(report.status === "failed"
                                    ? {
                                        auditResult: "failed" as const,
                                        operationStatus: "failed" as const
                                      }
                                    : {}),
                                  query: reportAuditQuery
                                })
                              }
                              type="button"
                            >
                              看对应审计
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        <div className="panel-actions">
          <button className="action-button primary" onClick={onOpenQueue} type="button">
            打开待办台
          </button>
          <button className="action-button secondary" onClick={onOpenAgents} type="button">
            回到智能体列表
          </button>
          <button
            className="action-button secondary"
            onClick={() => onOpenAudit({ query: "handoff" })}
            type="button"
          >
            看最近交接
          </button>
        </div>
      </section>

      <section className="card-grid two team-console-layout">
        <article className="panel-card team-lane-rail">
          <div className="panel-header">
            <div>
              <p className="panel-title">工作流车道</p>
              <p className="panel-copy">先选一条车道，再从负责人、阻塞、交接或复核进入深挖。</p>
            </div>
            <ToneChip tone="teal" label={`${laneCount} 条`} />
          </div>
          <div className="team-lane-list">
            {lanes.map(({ agent, laneState, handoff, session, workflowLane }) => {
              const isSelected = selectedLane?.agent.id === agent.id;
              const activeTask = workflowLane?.activeTask ?? null;
              const activeTaskSelection = activeTask
                ? {
                    taskId: activeTask.id,
                    taskPath: activeTask.path,
                    taskTitle: activeTask.title,
                    agentId: agent.id,
                    source: "lane" as const
                  }
                : null;

              return (
                <article
                  key={agent.id}
                  className={`agent-card team-lane-card${isSelected ? " selected" : ""}`}
                >
                  <div className="agent-card-head">
                    <div>
                      <h3>{agent.name}</h3>
                      <p>{agent.role}</p>
                    </div>
                    <div className="inline-group">
                      <StatusChip status={agent.status} />
                      <ToneChip tone={laneState.tone} label={laneState.label} />
                    </div>
                  </div>
                  <div className="detail-pairs compact">
                    <div>
                      <span>负责人</span>
                      <strong>{workflowLane?.owner ?? agent.owner}</strong>
                    </div>
                    <div>
                      <span>状态</span>
                      <strong>{workflowLane?.workflowLabel ?? statusMeta[agent.status].label}</strong>
                    </div>
                    <div>
                      <span>阻塞原因</span>
                      <strong>{truncate(laneState.blockedReason)}</strong>
                    </div>
                    <div>
                      <span>当前任务</span>
                      <strong>{truncate(activeTask?.title ?? "暂无开放任务")}</strong>
                    </div>
                    <div>
                      <span>最近交接</span>
                      <strong>{truncate(handoff?.title ?? agent.summary)}</strong>
                    </div>
                  </div>
                  <p className="agent-summary">
                    {truncate(
                      activeTask
                        ? `${activeTask.title} · ${
                            activeTask.nextAction ?? laneState.nextAction
                          }`
                        : handoff?.body ?? agent.summary
                    )}
                    。{laneState.nextAction}
                  </p>
                  <div className="agent-meta">
                    {activeTask ? <span>{getTaskStateLabel(activeTask.state)}</span> : null}
                    {activeTask ? <span>{activeTask.path}</span> : null}
                    {workflowLane?.recentHandoff ? (
                      <span>{getHandoffKindLabel(workflowLane.recentHandoff.kind)}</span>
                    ) : null}
                    <span>{handoff?.meta ?? laneState.recentHandoffMeta}</span>
                    <span>{laneState.recentHandoffMeta}</span>
                    {session ? <span>{session.statusLabel}</span> : null}
                  </div>
                  <div className="team-lane-actions">
                    <button
                      className="action-button secondary small"
                      onClick={() => {
                        onSelectTeamLane(agent.id);
                        onSelectTeamFocus("owner");
                      }}
                      type="button"
                    >
                      看负责人
                    </button>
                    <button
                      className="action-button secondary small"
                      onClick={() => {
                        onSelectTeamLane(agent.id);
                        onSelectTeamFocus("blocked");
                      }}
                      type="button"
                    >
                      看阻塞
                    </button>
                    <button
                      className="action-button secondary small"
                      onClick={() => {
                        onSelectTeamLane(agent.id);
                        onSelectTeamFocus("handoff");
                      }}
                      type="button"
                    >
                      看交接
                    </button>
                    <button
                      className="action-button primary small"
                      onClick={() => {
                        onSelectTeamLane(agent.id);
                        onSelectTeamFocus("review");
                      }}
                      type="button"
                    >
                      看复核
                    </button>
                    {activeTask ? (
                      <button
                        className="action-button primary small"
                        onClick={() => {
                          onSelectTeamLane(agent.id);
                          if (activeTaskSelection) {
                            onSelectTeamTask(activeTaskSelection);
                          }
                        }}
                        type="button"
                      >
                        打开当前任务
                      </button>
                    ) : null}
                  </div>
                  <div className="agent-actions">
                    <button
                      className="action-button ghost small"
                      onClick={() => onOpenAgentDetail(agent.id)}
                      type="button"
                    >
                      打开详情
                    </button>
                    <button
                      className="action-button secondary small"
                      onClick={() => onOpenAgentSession(agent.id)}
                      type="button"
                    >
                      打开会话
                    </button>
                    <button
                      className="action-button secondary small"
                      onClick={() => onOpenAudit({ agentId: agent.id, query: agent.id })}
                      type="button"
                    >
                      看审计
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </article>

        <article className="panel-card team-drilldown-panel">
          <div className="panel-header">
            <div>
              <p className="panel-title">分层下钻</p>
              <p className="panel-copy">
                {selectedLane
                  ? `${selectedLane.agent.name} · ${selectedWorkflowLane?.workflowLabel ?? selectedLane.laneState.label}`
                  : "先从左侧选一条 lane。"}
              </p>
            </div>
            <div className="inline-group">
              <ToneChip tone={selectedLane?.laneState.tone ?? "dark"} label={selectedWorkflowLane?.workflowLabel ?? selectedLane?.laneState.label ?? "未选中"} />
              <ToneChip tone={selectedLaneAuditTrail.length > 0 ? "teal" : "dark"} label={`${selectedWorkflowLane?.reviewBacklogCount ?? selectedLaneAuditTrail.length} 条线索`} />
            </div>
          </div>
          {selectedLane ? (
            <>
              <div className="task-detail-shell">
                <div className="panel-header">
                  <div>
                    <p className="panel-title">任务详情</p>
                    <p className="panel-copy">
                      {selectedTeamTask
                        ? `${selectedTeamTask.taskTitle} · ${getTaskSourceLabel(selectedTeamTask.source)}`
                        : "从 lane、当前任务或待处理入口打开具体任务。"}
                    </p>
                  </div>
                  <div className="inline-group">
                    {selectedTeamTaskDetail ? (
                      <>
                        <ToneChip
                          tone={getTaskStateTone(selectedTeamTaskDetail.state)}
                          label={getTaskStateLabel(selectedTeamTaskDetail.state)}
                        />
                        <ToneChip
                          tone="teal"
                          label={
                            selectedTeamTaskDetail.sourceLabel ??
                            (selectedTeamTask
                              ? getTaskSourceLabel(selectedTeamTask.source)
                              : "任务")
                          }
                        />
                      </>
                    ) : null}
                  </div>
                </div>
                <div className="task-rail-shell">
                  <div className="task-detail-block-head">
                    <strong>车道任务轨</strong>
                    <ToneChip
                      tone={selectedLaneOpenQueueTasks.length > 0 ? "teal" : "dark"}
                      label={`${selectedLaneOpenQueueTasks.length} 条开放任务`}
                    />
                  </div>
                  {isLoadingTeamLaneDetail && !selectedTeamLaneDetail ? (
                    <div className="composer-banner">车道任务轨读取中。</div>
                  ) : selectedLaneOpenQueueTasks.length > 0 ? (
                    <div className="task-rail-list">
                      {selectedLaneOpenQueueTasks.map((task) => {
                        const isSelectedTask =
                          selectedTeamTask?.taskId === task.id ||
                          selectedTeamTaskDetail?.taskId === task.id;
                        const isActiveTask = selectedActiveTask?.id === task.id;

                        return (
                          <article
                            key={task.id}
                            className={`task-rail-item${isSelectedTask ? " selected" : ""}`}
                          >
                            <div className="task-rail-head">
                              <div>
                                <strong>{task.title}</strong>
                                <p>{task.path}</p>
                              </div>
                              <div className="inline-group">
                                {isActiveTask ? (
                                  <ToneChip tone="teal" label="当前任务" />
                                ) : null}
                                <ToneChip
                                  tone={getTaskStateTone(task.state)}
                                  label={getTaskStateLabel(task.state)}
                                />
                              </div>
                            </div>
                            <p className="task-rail-copy">
                              {task.nextAction
                                ? task.nextAction
                                : task.blocker
                                  ? `阻塞说明：${task.blocker}`
                                  : "当前还没有明确下一步。"}
                            </p>
                            <div className="task-rail-meta">
                              {task.owner ? <span>{task.owner}</span> : null}
                              <span>{formatDateTimeLabel(task.updatedAt)}</span>
                              {task.blocker ? <span>{truncate(task.blocker, 40)}</span> : null}
                            </div>
                            <div className="panel-actions">
                              <button
                                className="action-button primary small"
                                onClick={() => {
                                  onSelectTeamLane(selectedLane.agent.id);
                                  onSelectTeamTask({
                                    taskId: task.id,
                                    taskPath: task.path,
                                    taskTitle: task.title,
                                    agentId: selectedLane.agent.id,
                                    source: "lane"
                                  });
                                }}
                                type="button"
                              >
                                打开任务详情
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="empty-note">
                      当前 lane 还没有开放任务。
                    </div>
                  )}
                </div>
                {teamTaskDetailError ? (
                  <div className="composer-banner error">{teamTaskDetailError}</div>
                ) : null}
                {isLoadingTeamTaskDetail ? (
                  <div className="composer-banner">队列任务详情读取中。</div>
                ) : selectedTeamTaskDetail ? (
                  <div className="task-detail-stack">
                    <div className="task-detail-grid">
                      <div className="team-detail-field">
                        <span>任务</span>
                        <strong>{selectedTeamTaskDetail.title}</strong>
                      </div>
                      <div className="team-detail-field">
                        <span>状态</span>
                        <strong>{getTaskStateLabel(selectedTeamTaskDetail.state)}</strong>
                      </div>
                      <div className="team-detail-field">
                        <span>负责人</span>
                        <strong>{selectedTeamTaskDetail.owner ?? "未指定"}</strong>
                      </div>
                      <div className="team-detail-field">
                        <span>更新时间</span>
                        <strong>{formatDateTimeLabel(selectedTeamTaskDetail.updatedAt)}</strong>
                      </div>
                      <div className="team-detail-field">
                        <span>任务路径</span>
                        <strong>{selectedTeamTaskDetail.taskPath}</strong>
                      </div>
                      <div className="team-detail-field">
                        <span>详情接口</span>
                        <strong>{selectedTeamTaskDetail.detailPath}</strong>
                      </div>
                      <div className="team-detail-field">
                        <span>下一步</span>
                        <strong>{selectedTeamTaskDetail.nextAction ?? "未提供"}</strong>
                      </div>
                    </div>
                    <div className="task-detail-block">
                      <div className="task-detail-block-head">
                        <strong>状态推进</strong>
                        <ToneChip
                          tone={isTransitioningTeamTask ? "amber" : "teal"}
                          label={isTransitioningTeamTask ? "执行中" : "可操作"}
                        />
                      </div>
                      <label className="field-label">
                        状态备注（转阻塞时必填）
                        <input
                          className="text-input"
                          disabled={isTransitioningTeamTask}
                          onChange={(event) => setTaskTransitionNoteDraft(event.target.value)}
                          placeholder="例如：等待 data-export 审批或依赖服务恢复"
                          type="text"
                          value={taskTransitionNoteDraft}
                        />
                      </label>
                      <div className="panel-actions">
                        {getTaskTransitionActions(selectedTeamTaskDetail.state).map((action) => (
                          <button
                            key={action.state}
                            className={`action-button small${
                              action.state === "done" ? " primary" : " secondary"
                            }`}
                            disabled={
                              isTransitioningTeamTask ||
                              (action.state === "blocked" && !taskTransitionNote)
                            }
                            onClick={() =>
                              onTransitionTeamTaskState(
                                action.state,
                                taskTransitionNote || undefined
                              )
                            }
                            type="button"
                          >
                            {isTransitioningTeamTask &&
                            teamTaskTransitionTargetState === action.state
                              ? `${action.label}中...`
                              : action.label}
                          </button>
                        ))}
                      </div>
                      {!taskTransitionNote ? (
                        <div className="empty-note">转为阻塞前请先填写阻塞说明。</div>
                      ) : null}
                      {teamTaskTransitionNotice ? (
                        <div className="composer-banner">{teamTaskTransitionNotice}</div>
                      ) : null}
                      {teamTaskTransitionError ? (
                        <div className="composer-banner error">{teamTaskTransitionError}</div>
                      ) : null}
                    </div>
                    <div className="memory-callout">
                      <strong>任务摘要</strong>
                      <p>{selectedTeamTaskDetail.summary}</p>
                    </div>
                    <div className="team-task-detail-columns">
                      <div className="task-detail-block">
                        <div className="task-detail-block-head">
                          <strong>状态历史</strong>
                          <ToneChip
                            tone={selectedTeamTaskDetail.stateHistory.length > 0 ? "teal" : "dark"}
                            label={`${selectedTeamTaskDetail.stateHistory.length} 条`}
                          />
                        </div>
                        {selectedTeamTaskDetail.stateHistory.length > 0 ? (
                          <div className="task-history-list">
                            {selectedTeamTaskDetail.stateHistory.map((entry, index) => (
                              <div key={`${entry.state}-${entry.at ?? index}`} className="task-history-item">
                                <div className="task-history-head">
                                  <strong>{entry.label}</strong>
                                  <ToneChip
                                    tone={getTaskStateTone(entry.state)}
                                    label={getTaskStateLabel(entry.state)}
                                  />
                                </div>
                                <p>
                                  {entry.note ?? "暂无说明"}
                                  {entry.actor ? ` · ${entry.actor}` : ""}
                                </p>
                                <span>{entry.at ? formatDateTimeLabel(entry.at) : "时间未知"}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="empty-note">当前没有状态历史。</div>
                        )}
                      </div>
                      <div className="task-detail-block">
                        <div className="task-detail-block-head">
                          <strong>阻塞信息</strong>
                          <ToneChip
                            tone={selectedTeamTaskDetail.blocker ? "amber" : "mint"}
                            label={selectedTeamTaskDetail.blocker ? "有阻塞" : "无阻塞"}
                          />
                        </div>
                        <div className="memory-callout">
                          <strong>{selectedTeamTaskDetail.blocker ? "当前阻塞" : "暂无阻塞"}</strong>
                          <p>{selectedTeamTaskDetail.blocker ?? "这条任务当前没有显式阻塞。"} </p>
                        </div>
                        <div className="memory-callout">
                          <strong>交接摘要</strong>
                          <p>
                            {selectedTeamTaskDetail.handoff
                              ? selectedTeamTaskDetail.handoff.body
                              : "当前没有交接细节。"}
                          </p>
                          {selectedTeamTaskDetail.handoff?.meta ? (
                            <p>{selectedTeamTaskDetail.handoff.meta}</p>
                          ) : null}
                        </div>
                      </div>
                    </div>
                    <div className="task-detail-block">
                      <div className="task-detail-block-head">
                        <strong>复核记录</strong>
                        <ToneChip
                          tone={selectedTeamTaskDetail.reviewNotes.length > 0 ? "teal" : "dark"}
                          label={`${selectedTeamTaskDetail.reviewNotes.length} 条`}
                        />
                      </div>
                      {selectedTeamTaskDetail.reviewNotes.length > 0 ? (
                        <div className="task-note-list">
                          {selectedTeamTaskDetail.reviewNotes.map((note, index) => (
                            <div key={`${note.at ?? index}-${note.note}`} className="task-note-item">
                              <strong>{note.author ?? "复核"}</strong>
                              <p>{note.note}</p>
                              <div className="task-note-meta">
                                {note.decision ? <span>{note.decision}</span> : null}
                                <span>{note.at ? formatDateTimeLabel(note.at) : "时间未知"}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="empty-note">当前没有复核记录。</div>
                      )}
                    </div>
                    <div className="memory-callout">
                      <strong>收口摘要</strong>
                      {selectedTeamTaskDetail.closeoutSummary ? (
                        <>
                          <p>{selectedTeamTaskDetail.closeoutSummary.summary}</p>
                          {selectedTeamTaskDetail.closeoutSummary.outcome ? (
                            <p>结果：{selectedTeamTaskDetail.closeoutSummary.outcome}</p>
                          ) : null}
                          {selectedTeamTaskDetail.closeoutSummary.nextStep ? (
                            <p>下一步：{selectedTeamTaskDetail.closeoutSummary.nextStep}</p>
                          ) : null}
                          {selectedTeamTaskDetail.closeoutSummary.note ? (
                            <p>{selectedTeamTaskDetail.closeoutSummary.note}</p>
                          ) : null}
                        </>
                      ) : (
                        <p>当前没有收口摘要。</p>
                      )}
                    </div>
                    <div className="team-detail-actions">
                      <button
                        className="action-button primary small"
                        onClick={() => onOpenQueue()}
                        type="button"
                      >
                        打开待办台
                      </button>
                      <button
                        className="action-button secondary small"
                        onClick={() =>
                          onSelectTeamLane(
                            selectedTeamTask?.agentId ?? selectedTeamTaskDetail.laneAgentId ?? selectedLane.agent.id
                          )
                        }
                        type="button"
                      >
                        回到 lane
                      </button>
                      <button
                        className="action-button secondary small"
                        onClick={() =>
                          onOpenAudit({
                            ...(selectedTeamTask?.agentId
                              ? { agentId: selectedTeamTask.agentId }
                              : selectedTeamTaskDetail.laneAgentId
                                ? { agentId: selectedTeamTaskDetail.laneAgentId }
                                : {}),
                            query: selectedTeamTaskDetail.taskId
                          })
                        }
                        type="button"
                      >
                        看任务审计
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="empty-note">
                    先从当前 lane 的当前任务、待处理入口或最近交接打开具体任务。
                  </div>
                )}
              </div>
              <div className="team-focus-tabs">
                {focusTabs.map((tab) => (
                  <button
                    key={tab.key}
                    className={`team-focus-tab${selectedTeamFocus === tab.key ? " active" : ""}`}
                    onClick={() => onSelectTeamFocus(tab.key)}
                    type="button"
                  >
                    <strong>{tab.label}</strong>
                    <span>{tab.copy}</span>
                  </button>
                ))}
              </div>
              <div className="team-focus-copy">
                {selectedTeamFocus === "owner"
                  ? "沿着负责人、职责和当前状态继续往下钻。"
                  : selectedTeamFocus === "blocked"
                    ? "沿着阻塞原因、解除条件和审批边界继续往下钻。"
                    : selectedTeamFocus === "handoff"
                      ? "沿着最近交接、审计轨迹和会话摘要继续往下钻。"
                      : "沿着待审与已审 promotion 继续往下钻。"}
              </div>
              {selectedTeamFocus === "owner" ? (
                <div className="team-detail-stack">
                  <div className="team-detail-grid">
                    <div className="team-detail-field">
                      <span>负责人</span>
                      <strong>{selectedWorkflowLane?.owner ?? selectedLane.agent.owner}</strong>
                    </div>
                    <div className="team-detail-field">
                      <span>状态</span>
                      <strong>{selectedWorkflowLane?.workflowLabel ?? statusMeta[selectedLane.agent.status].label}</strong>
                    </div>
                    <div className="team-detail-field">
                      <span>工作区</span>
                      <strong>{selectedWorkflowLane?.workspace ?? selectedLane.agent.workspace}</strong>
                    </div>
                    <div className="team-detail-field">
                      <span>角色</span>
                      <strong>{selectedWorkflowLane?.role ?? selectedLane.agent.role}</strong>
                    </div>
                    <div className="team-detail-field">
                      <span>当前任务</span>
                      <strong>{selectedWorkflowLane?.activeTask?.title ?? "暂无 queue 任务"}</strong>
                    </div>
                    <div className="team-detail-field">
                      <span>任务状态</span>
                      <strong>
                        {selectedWorkflowLane?.activeTask
                          ? getTaskStateLabel(selectedWorkflowLane.activeTask.state)
                          : "未命中"}
                      </strong>
                    </div>
                  </div>
                  <div className="memory-callout">
                    <strong>当前概述</strong>
                    <p>{selectedLane.agent.summary}</p>
                  </div>
                  {selectedActiveTask ? (
                    <div className="memory-callout">
                      <strong>任务路径</strong>
                      <p>{selectedActiveTask.path}</p>
                    </div>
                  ) : null}
                  <div className="team-detail-actions">
                    <button
                      className="action-button primary small"
                      onClick={() => onOpenAgentDetail(selectedLane.agent.id)}
                      type="button"
                    >
                      打开对象详情
                    </button>
                    <button
                      className="action-button secondary small"
                      onClick={() => onOpenAgentSession(selectedLane.agent.id)}
                      type="button"
                    >
                      打开最近会话
                    </button>
                    <button
                      className="action-button secondary small"
                      onClick={() =>
                        onOpenAudit({ agentId: selectedLane.agent.id, query: selectedLane.agent.name })
                      }
                      type="button"
                    >
                      看负责人审计
                    </button>
                    {selectedActiveTask ? (
                      <button
                        className="action-button secondary small"
                        onClick={() => {
                          onSelectTeamLane(selectedLane.agent.id);
                          if (selectedActiveTaskSelection) {
                            onSelectTeamTask(selectedActiveTaskSelection);
                          }
                        }}
                        type="button"
                      >
                        打开当前任务
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {selectedTeamFocus === "blocked" ? (
                <div className="team-detail-stack">
                  <div className="team-detail-grid">
                    <div className="team-detail-field">
                      <span>阻塞原因</span>
                      <strong>{selectedWorkflowLane?.blockedReason ?? selectedLane.laneState.blockedReason}</strong>
                    </div>
                    <div className="team-detail-field">
                      <span>下一步</span>
                      <strong>{selectedWorkflowLane?.nextAction ?? selectedLane.laneState.nextAction}</strong>
                    </div>
                    <div className="team-detail-field">
                      <span>会话审批</span>
                      <strong>
                        {selectedApproval?.status === "blocked"
                          ? selectedApproval.reason
                          : selectedApproval?.decision === "approved"
                            ? "已批准"
                            : selectedApproval?.decision === "rejected"
                              ? "已驳回"
                              : "未命中审批"}
                      </strong>
                    </div>
                    <div className="team-detail-field">
                      <span>当前状态</span>
                      <strong>{selectedWorkflowLane?.workflowLabel ?? selectedLane.agent.observedState}</strong>
                    </div>
                    <div className="team-detail-field">
                      <span>任务对象</span>
                      <strong>{selectedWorkflowLane?.activeTask?.title ?? "暂无 queue 任务"}</strong>
                    </div>
                    <div className="team-detail-field">
                      <span>任务路径</span>
                      <strong>{selectedWorkflowLane?.activeTask?.path ?? "未命中"}</strong>
                    </div>
                  </div>
                  <div className="memory-callout">
                    <strong>解除提示</strong>
                    <p>{selectedWorkflowLane?.activeTask?.nextAction ?? (selectedLane.session
                        ? `${selectedLane.session.title} · ${selectedLane.session.statusLabel}`
                        : "当前 lane 还没有可追踪会话，先补输入或解除依赖。")}</p>
                  </div>
                  <div className="team-detail-actions">
                    <button
                      className="action-button primary small"
                      onClick={() => onOpenQueue()}
                      type="button"
                    >
                      打开待办台
                    </button>
                    <button
                      className="action-button secondary small"
                      onClick={() => onOpenAudit({ agentId: selectedLane.agent.id, query: "blocked" })}
                      type="button"
                    >
                      看阻塞审计
                    </button>
                    {selectedLane.session ? (
                      <button
                        className="action-button secondary small"
                        onClick={() => onOpenAgentSession(selectedLane.agent.id)}
                        type="button"
                      >
                        打开会话上下文
                      </button>
                    ) : null}
                    {selectedActiveTask ? (
                      <button
                        className="action-button secondary small"
                        onClick={() => {
                          onSelectTeamLane(selectedLane.agent.id);
                          if (selectedActiveTaskSelection) {
                            onSelectTeamTask(selectedActiveTaskSelection);
                          }
                        }}
                        type="button"
                      >
                        打开任务详情
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {selectedTeamFocus === "handoff" ? (
                <div className="team-detail-stack">
                  <div className="team-detail-grid">
                    <div className="team-detail-field">
                      <span>最近交接</span>
                      <strong>{selectedWorkflowLane?.recentHandoff?.title ?? selectedLane.laneState.recentHandoffTitle}</strong>
                    </div>
                    <div className="team-detail-field">
                      <span>交接标签</span>
                      <strong>{selectedWorkflowLane?.recentHandoff?.meta ?? selectedLane.laneState.recentHandoffMeta}</strong>
                    </div>
                    <div className="team-detail-field">
                      <span>审计轨迹</span>
                      <strong>{selectedTeamLaneDetail?.recentAudits.length ?? selectedLaneAuditTrail.length} 条</strong>
                    </div>
                    <div className="team-detail-field">
                      <span>会话</span>
                      <strong>{selectedLane.session?.statusLabel ?? "暂无会话"}</strong>
                    </div>
                    <div className="team-detail-field">
                      <span>交接来源</span>
                      <strong>
                        {selectedWorkflowLane?.recentHandoff
                          ? getHandoffKindLabel(selectedWorkflowLane.recentHandoff.kind)
                          : "未命中"}
                      </strong>
                    </div>
                  </div>
                  {selectedWorkflowLane?.recentHandoff?.kind === "task" && selectedActiveTask ? (
                    <div className="team-detail-actions">
                      <button
                        className="action-button primary small"
                        onClick={() => {
                          onSelectTeamLane(selectedLane.agent.id);
                          if (selectedHandoffTaskSelection) {
                            onSelectTeamTask(selectedHandoffTaskSelection);
                          }
                        }}
                        type="button"
                      >
                        打开交接任务
                      </button>
                    </div>
                  ) : null}
                  <div className="note-list">
                    {(selectedTeamLaneDetail?.recentAudits ?? selectedLaneAuditTrail).length > 0 ? (
                      (selectedTeamLaneDetail?.recentAudits ?? selectedLaneAuditTrail).slice(0, 3).map((event) => {
                        const handoff = formatAuditHandoff(event);

                        return (
                          <div key={event.id ?? event.operationId ?? `${event.time}-${event.title}`} className="note-item">
                            <strong>{handoff.title}</strong>
                            <p>{handoff.body}</p>
                            <p>{event.detail}</p>
                            <div className="panel-actions">
                              <button
                                className="action-button secondary small"
                                onClick={() =>
                                  onOpenAudit({
                                    ...(event.agentId ? { agentId: event.agentId } : {}),
                                    ...(event.operationId ? { operationId: event.operationId } : {}),
                                    query: event.title
                                  })
                                }
                                type="button"
                              >
                                打开审计
                              </button>
                              {event.agentId ? (
                                <button
                                  className="action-button primary small"
                                  onClick={() => onOpenAgentDetail(event.agentId!)}
                                  type="button"
                                >
                                  打开对象
                                </button>
                              ) : null}
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="empty-note">当前还没有这条 lane 的交接轨迹。</div>
                    )}
                  </div>
                </div>
              ) : null}

              {selectedTeamFocus === "review" ? (
                <div className="team-detail-stack">
                  <div className="team-detail-grid">
                    <div className="team-detail-field">
                      <span>Pending review</span>
                      <strong>{selectedTeamLaneDetail?.reviewBacklog.filter((item) => item.state === "review").length ?? selectedLanePendingPromotions.length} 条</strong>
                    </div>
                    <div className="team-detail-field">
                      <span>Reviewed history</span>
                      <strong>{selectedLaneReviewedPromotions.length} 条</strong>
                    </div>
                    <div className="team-detail-field">
                      <span>Memory mode</span>
                      <strong>{memoryProviderMeta.label}</strong>
                    </div>
                    <div className="team-detail-field">
                      <span>Review source</span>
                      <strong>{selectedLane.session?.operator ?? selectedLane.agent.name}</strong>
                    </div>
                  </div>
                  {teamLaneDetailError ? (
                    <div className="composer-banner error">{teamLaneDetailError}</div>
                  ) : null}
                  {isLoadingTeamLaneDetail ? (
                    <div className="composer-banner">团队 lane 详情读取中。</div>
                  ) : null}
                  <div className="review-list">
                    {selectedTeamLaneDetail?.reviewBacklog.length ? (
                      selectedTeamLaneDetail.reviewBacklog.slice(0, 4).map((item) => (
                        <div key={item.id} className="review-item">
                          <strong>{item.title}</strong>
                          <p>
                            {item.state} · {item.owner}
                            {item.promotionKey ? ` · ${item.promotionKey}` : ""}
                          </p>
                          <p>{item.reason}</p>
                          <div className="panel-actions">
                            {item.refs.map((ref) => {
                              const actionTarget =
                                ref.kind === "agent"
                                  ? `/agents/${ref.id}`
                                  : ref.kind === "session"
                                    ? `/chat?sessionId=${ref.id}`
                                    : null;

                              return (
                                <button
                                  key={`${item.id}-${ref.kind}-${ref.id}`}
                                  className="action-button secondary small"
                                  onClick={() => {
                                    if (ref.kind === "task") {
                                      onSelectTeamLane(selectedLane.agent.id);
                                      onSelectTeamTask({
                                        taskId: ref.id,
                                        taskPath: ref.id,
                                        taskTitle: item.title,
                                        agentId: selectedLane.agent.id,
                                        source: "backlog"
                                      });
                                      return;
                                    }

                                    if (!actionTarget) {
                                      return;
                                    }

                                    onOpenMemoryActionTarget(actionTarget);
                                  }}
                                  type="button"
                                >
                                  {ref.kind === "task" ? "打开任务详情" : `打开${ref.label}`}
                                </button>
                              );
                            })}
                            <button
                              className="action-button primary small"
                              onClick={() =>
                                onOpenAudit({
                                  ...(selectedLane ? { agentId: selectedLane.agent.id } : {}),
                                  query: item.title
                                })
                              }
                              type="button"
                            >
                              看审计
                            </button>
                          </div>
                        </div>
                      ))
                    ) : selectedLaneReviewItems.length > 0 ? (
                      selectedLaneReviewItems.slice(0, 4).map((item) => {
                        const actionTarget =
                          item.targetType === "agent"
                            ? `/agents/${item.canonicalId ?? item.targetId}`
                            : item.targetType === "session"
                              ? `/chat?sessionId=${item.canonicalId ?? item.targetId}`
                              : null;

                        return (
                          <div key={item.promotionKey} className="review-item">
                            <strong>{buildLaneReviewTitle(item)}</strong>
                            <p>
                              {item.decision}
                              {item.decidedBy ? ` · ${item.decidedBy}` : ""}
                              {item.reviewSource ? ` · ${item.reviewSource}` : ""}
                            </p>
                            <p>{item.comment ?? item.originalSource ?? "暂无评论"}</p>
                            <div className="panel-actions">
                              {actionTarget ? (
                                <button
                                  className="action-button secondary small"
                                  onClick={() => onOpenMemoryActionTarget(actionTarget)}
                                  type="button"
                                >
                                  打开对象
                                </button>
                              ) : null}
                              <button
                                className="action-button primary small"
                                onClick={() => onOpenAudit({ query: item.promotionKey })}
                                type="button"
                              >
                                看审计
                              </button>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="empty-note">这条 lane 还没有关联的 promotion review。</div>
                    )}
                  </div>
                </div>
              ) : null}
            </>
          ) : (
            <div className="empty-note">当前没有可 drill-down 的 lane。</div>
          )}
        </article>
      </section>

      <section className="card-grid two">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">最近交接</p>
              <p className="panel-copy">从最近的 audit 和会话里抽出交接轨迹，避免传全文。</p>
            </div>
            <ToneChip tone={handoffTrail.length > 0 ? "teal" : "dark"} label={`${handoffTrail.length} 条`} />
          </div>
          {handoffTrail.length > 0 ? (
            <div className="note-list">
              {handoffTrail.map((event) => (
                <div key={event.id ?? event.operationId ?? `${event.time}-${event.title}`} className="note-item">
                  <strong>{event.title}</strong>
                  <p>
                    {event.actor} · {event.target} · {event.result}
                  </p>
                  <p>{event.detail}</p>
                  <div className="panel-actions">
                    <button
                      className="action-button secondary small"
                      onClick={() =>
                        onOpenAudit({
                          ...(event.agentId ? { agentId: event.agentId } : {}),
                          ...(event.operationId ? { operationId: event.operationId } : {}),
                          query: event.title
                        })
                      }
                      type="button"
                    >
                      打开审计
                    </button>
                    {event.agentId ? (
                      <button
                        className="action-button primary small"
                        onClick={() => onOpenAgentDetail(event.agentId!)}
                        type="button"
                      >
                        打开对象
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-note">当前没有可解释的最近交接，先跑一次真实动作。</div>
          )}
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">记忆治理</p>
              <p className="panel-copy">这一块只看 memory plane，不把它当工作流异常。</p>
            </div>
            <ToneChip tone={memoryProviderMeta.tone} label={memoryProviderMeta.label} />
          </div>
          <div className="metric-grid">
            <div className="metric-card">
              <div className="metric-topline">
                <span className="metric-label">记忆总览</span>
                <ToneChip tone={memoryStatusMeta.tone} label={memoryStatusMeta.label} />
              </div>
              <p className="metric-note">
                {memoryOverviewError
                  ? memoryOverviewError
                  : memoryOverview
                    ? `episodes ${memoryOverview.counts.episodes} · facts ${memoryOverview.counts.facts} · loops ${memoryOverview.counts.openLoops} · recalls ${memoryOverview.counts.recalls}`
                    : isLoadingMemoryOverview
                      ? "记忆总览读取中"
                      : "尚未读取记忆总览"}
              </p>
            </div>
            <div className="metric-card">
              <div className="metric-topline">
                <span className="metric-label">健康探针</span>
                <ToneChip tone="teal" label={memoryHealth?.probes.length ? "已接通" : "等待"} />
              </div>
              <p className="metric-note">
                {memoryHealthError
                  ? memoryHealthError
                  : memoryHealth
                    ? memoryHealth.note
                    : isLoadingMemoryHealth
                      ? "健康探针读取中"
                      : "尚未读取健康探针"}
              </p>
            </div>
          </div>

          <div className="panel-header" style={{ marginTop: "16px" }}>
            <div>
              <p className="panel-title">数据源健康</p>
              <p className="panel-copy">哪些层已接通、哪些仍在桥接，状态要明说。</p>
            </div>
          </div>
          <div className="note-list">
            {sourceHealthItems.length > 0 ? (
              sourceHealthItems.map((item) => {
                const meta = getDataSourceStatusMeta(item.status);

                return (
                  <div key={item.sourceId} className="note-item">
                    <strong>
                      {getMemoryLayerLabel(item.layer)} · {item.label}
                    </strong>
                    <p>{item.note}</p>
                    <div className="inline-group">
                      <ToneChip tone={meta.tone} label={meta.label} />
                      <span className="sync-copy">{item.lastUpdatedAt ?? "尚未更新"}</span>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="empty-note">当前没有 source health 记录。</div>
            )}
          </div>

          <div className="panel-header" style={{ marginTop: "16px" }}>
            <div>
              <p className="panel-title">记忆高亮</p>
              <p className="panel-copy">高信号记忆项仍然归到 memory plane，不属于工作流异常。</p>
            </div>
          </div>
          <div className="note-list">
            {memoryHighlights.length > 0 ? (
              memoryHighlights.slice(0, 3).map((item) => (
                <div key={item.id} className="note-item">
                  <strong>{item.title}</strong>
                  <p>{item.detail}</p>
                  {item.actionTarget ? (
                    <div className="panel-actions">
                      <button
                        className="action-button secondary small"
                        onClick={() => onOpenMemoryActionTarget(item.actionTarget!)}
                        type="button"
                      >
                        {item.actionLabel ?? "打开对象"}
                      </button>
                    </div>
                  ) : null}
                </div>
              ))
            ) : (
              <div className="empty-note">当前没有 memory highlight。</div>
            )}
          </div>

          <div className="card-grid two" style={{ marginTop: "16px" }}>
            <div className="summary-card">
              <div className="summary-header">
                <div>
                  <div className="progress-kicker">待审 promotion</div>
                  <div className="progress-title">{pendingItems.length} 条</div>
                </div>
                <ToneChip tone={pendingItems.length > 0 ? "amber" : "dark"} label={pendingItems.length > 0 ? "待处理" : "空"} />
              </div>
              {pendingPromotionsError ? (
                <div className="empty-note">{pendingPromotionsError}</div>
              ) : isLoadingPendingPromotions && pendingItems.length === 0 ? (
                <div className="empty-note">待审 promotion 读取中。</div>
              ) : pendingItems.length > 0 ? (
                <div className="progress-list compact">
                  {pendingItems.slice(0, 3).map((item) => {
                    const actionTarget =
                      item.targetType === "agent"
                        ? `/agents/${item.canonicalId ?? item.targetId}`
                        : item.targetType === "session"
                          ? `/chat?sessionId=${item.canonicalId ?? item.targetId}`
                          : null;

                    return (
                      <div key={item.promotionKey} className="progress-item compact">
                        <div className="progress-kicker">{item.promotionKey}</div>
                        <div className="progress-title">
                          {item.targetType} · {item.targetId}
                        </div>
                        <div className="progress-copy">
                          {item.originalEventType ?? "unknown"} · {item.originalSource ?? "unknown"}
                        </div>
                        <div className="panel-actions">
                          {actionTarget ? (
                            <button
                              className="action-button secondary small"
                              onClick={() => onOpenMemoryActionTarget(actionTarget)}
                              type="button"
                            >
                              打开对象
                            </button>
                          ) : (
                            <button
                              className="action-button secondary small"
                              onClick={() => onOpenAudit({ query: item.promotionKey })}
                              type="button"
                            >
                              看审计
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="empty-note">当前没有待审 promotion。</div>
              )}
            </div>

            <div className="summary-card">
              <div className="summary-header">
                <div>
                  <div className="progress-kicker">已审历史</div>
                  <div className="progress-title">{reviewedItems.length} 条</div>
                </div>
                <ToneChip tone={reviewedItems.length > 0 ? "teal" : "dark"} label={reviewedItems.length > 0 ? "已审" : "空"} />
              </div>
              {reviewedPromotionsError ? (
                <div className="empty-note">{reviewedPromotionsError}</div>
              ) : isLoadingReviewedPromotions && reviewedItems.length === 0 ? (
                <div className="empty-note">已审 promotion 读取中。</div>
              ) : reviewedItems.length > 0 ? (
                <div className="progress-list compact">
                  {reviewedItems.slice(0, 3).map((item) => (
                    <div key={item.promotionKey} className="progress-item compact">
                      <div className="progress-kicker">{item.promotionKey}</div>
                      <div className="progress-title">
                        {item.targetType} · {item.targetId}
                      </div>
                      <div className="progress-copy">
                        {item.decision === "approved" ? "已批准" : "已驳回"}
                        {item.decidedBy ? ` · ${item.decidedBy}` : ""}
                      </div>
                      <div className="panel-actions">
                        <button
                          className="action-button secondary small"
                          onClick={() => onOpenAudit({ query: item.promotionKey })}
                          type="button"
                        >
                          看审计
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-note">当前没有已审 promotion。</div>
              )}
            </div>
          </div>
        </article>
      </section>
    </div>
  );
}
