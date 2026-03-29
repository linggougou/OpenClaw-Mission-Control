import type {
  AgentRecord,
  AuditEvent,
  MemoryPromotionListData,
  SessionRecord
} from "@openclaw-mission-control/shared";
import { loadReadModel } from "./openclaw-read-model.js";
import { getMemoryClient, type MemoryClientMode } from "./memory-client.js";
import { readPersistedOperations } from "./operation-log.js";
import {
  findOpenTasksForOwner,
  findTasksForOwner,
  loadQueueTasks,
  selectPrimaryTask,
  type QueueTaskRecord
} from "./queue-task-read-model.js";

export type TeamWorkflowState = "inbox" | "doing" | "blocked" | "review" | "done";

export type TeamWorkflowRecentHandoff = {
  id: string;
  kind: "audit" | "operation" | "session" | "task";
  title: string;
  body: string;
  meta: string;
  occurredAt: string;
  agentId: string;
  sessionId: string | null;
};

export type TeamWorkflowBacklogItem = {
  id: string;
  kind: "session" | "promotion" | "task";
  state: "blocked" | "review";
  title: string;
  owner: string;
  reason: string;
  updatedAt: string;
  agentId: string | null;
  sessionId: string | null;
  promotionKey?: string | undefined;
  refs: Array<{
    kind: "agent" | "session" | "promotion" | "task";
    id: string;
    label: string;
  }>;
};

export type TeamWorkflowTask = {
  id: string;
  title: string;
  path: string;
  detailPath: string;
  state: TeamWorkflowState;
  owner: string | null;
  blocker: string | null;
  nextAction: string | null;
  updatedAt: string;
};

export type TeamWorkflowLane = {
  agentId: string;
  agentName: string;
  role: string;
  owner: string;
  model: string;
  workspace: string;
  status: AgentRecord["status"];
  workflowState: TeamWorkflowState;
  workflowLabel: string;
  blockedReason: string | null;
  nextAction: string;
  recentHandoff: TeamWorkflowRecentHandoff | null;
  activeTask: TeamWorkflowTask | null;
  queueTasks: TeamWorkflowTask[];
  session: {
    id: string;
    title: string;
    statusLabel: string;
    summary: string;
    updatedAtMs: number;
    operator: string;
  } | null;
  reviewBacklogCount: number;
  reviewBacklogRefs: string[];
  priorityScore: number;
};

export type TeamWorkflowReadModel = {
  generatedAt: string;
  sourceMode: MemoryClientMode;
  sourceStatus: "connected" | "partial";
  sourceNote: string;
  summary: {
    totalLanes: number;
    inboxLanes: number;
    doingLanes: number;
    blockedLanes: number;
    reviewLanes: number;
    doneLanes: number;
    reviewBacklogCount: number;
    recentHandoffs: number;
  };
  lanes: TeamWorkflowLane[];
  reviewBacklog: TeamWorkflowBacklogItem[];
  recentHandoffs: TeamWorkflowRecentHandoff[];
};

export type TeamWorkflowLaneDetail = TeamWorkflowLane & {
  queueTasks: TeamWorkflowTask[];
  reviewBacklog: TeamWorkflowBacklogItem[];
  recentAudits: AuditEvent[];
  recentOperations: Awaited<ReturnType<typeof readPersistedOperations>>;
};

type SessionApprovalState = {
  status: "blocked" | "resolved";
  decision: "approved" | "rejected" | null;
  scope: string | null;
  reason: string;
  recommendation: string;
};

const SESSION_FRESH_WINDOW_MS = 24 * 60 * 60 * 1000;

function normalizeText(input: string) {
  return input.replace(/\s+/g, " ").trim();
}

function summarizeText(input: string, limit = 72) {
  const normalized = normalizeText(input);

  if (normalized.length <= limit) {
    return normalized;
  }

  return `${normalized.slice(0, limit - 1)}…`;
}

function isTaskTemplateText(text: string) {
  const normalized = text.toLowerCase();

  return (
    normalized.includes("任务 brief 模板") ||
    (normalized.includes("definition of done") &&
      normalized.includes("approval needed") &&
      normalized.includes("goal"))
  );
}

function isWorkflowSignalText(text: string) {
  return !isTaskTemplateText(text);
}

function toIso(value?: string | number | null) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return new Date(value).toISOString();
  }

  if (typeof value === "string" && value.trim()) {
    const timestamp = Date.parse(value);

    if (!Number.isNaN(timestamp)) {
      return new Date(timestamp).toISOString();
    }
  }

  return new Date().toISOString();
}

function formatShortTime(value: string) {
  const timestamp = Date.parse(value);

  if (Number.isNaN(timestamp)) {
    return value;
  }

  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(new Date(timestamp));
}

function extractApprovalScope(text: string) {
  const codeMatch = text.match(/`([^`]+)`/);
  if (codeMatch?.[1]) {
    return codeMatch[1].trim();
  }

  const quoteMatch = text.match(/[“"]([^”"]+)[”"]/);
  if (quoteMatch?.[1]) {
    return quoteMatch[1].trim();
  }

  return null;
}

function isApprovalSignal(text: string) {
  const normalized = text.toLowerCase();

  return (
    text.includes("审批") ||
    text.includes("批准") ||
    text.includes("驳回") ||
    text.includes("放行") ||
    text.includes("阻塞") ||
    text.includes("拦截") ||
    normalized.includes("approval")
  );
}

function isSessionFresh(session: SessionRecord | null, now = Date.now()) {
  if (!session) {
    return false;
  }

  return now - session.updatedAtMs <= SESSION_FRESH_WINDOW_MS;
}

function hasActionableDraft(agent: AgentRecord) {
  const draftState = agent.draftState.trim();
  return draftState !== "无草稿" && draftState !== "未检测到草稿";
}

function parseApprovalDecision(text: string): "approved" | "rejected" | null {
  if (text.includes("【值班审批】")) {
    if (text.includes("驳回") || text.includes("未获批准")) {
      return "rejected";
    }

    if (text.includes("批准") || text.includes("放行")) {
      return "approved";
    }
  }

  return null;
}

function getSessionApprovalState(session: SessionRecord): SessionApprovalState | null {
  const resolvedMessage = [...session.messages]
    .reverse()
    .find(
      (message) =>
        message.speaker === "operator" &&
        isWorkflowSignalText(message.body) &&
        parseApprovalDecision(message.body) !== null
    );

  const evidencePool = [
    session.statusLabel,
    session.summary,
    ...session.guidance,
    ...session.toolEvents.flatMap((event) => [event.result, event.detail]),
    ...session.messages.map((message) => message.body)
  ].filter(isWorkflowSignalText);

  const scope =
    evidencePool.map((entry) => extractApprovalScope(entry)).find(Boolean) ?? null;
  const recommendation =
    session.guidance.find((guide) => isApprovalSignal(guide)) ??
    "确认动作范围后，决定放行还是要求会话改走替代方案。";

  if (resolvedMessage) {
    return {
      status: "resolved",
      decision: parseApprovalDecision(resolvedMessage.body),
      scope,
      reason: resolvedMessage.body,
      recommendation
    };
  }

  const blockedReason =
    session.toolEvents
      .map((event) => event.detail)
      .find((detail) => isApprovalSignal(detail)) ??
    [...session.messages]
      .reverse()
      .map((message) => message.body)
      .find((body) => isApprovalSignal(body)) ??
    [session.summary, ...session.guidance].find((entry) => isApprovalSignal(entry)) ??
    null;

  if (!blockedReason) {
    return null;
  }

  return {
    status: "blocked",
    decision: null,
    scope,
    reason: blockedReason,
    recommendation
  };
}

function latestSessionForAgent(agentId: string, sessions: SessionRecord[]) {
  return (
    [...sessions]
      .filter((session) => session.agentId === agentId)
      .sort((left, right) => right.updatedAtMs - left.updatedAtMs)[0] ?? null
  );
}

function latestAuditForAgent(
  agentId: string,
  session: SessionRecord | null,
  audits: AuditEvent[],
  operations: Awaited<ReturnType<typeof readPersistedOperations>>
) {
  const latestOperation =
    [...operations]
      .filter(
        (operation) => operation.agentId === agentId || operation.sessionId === session?.id
      )
      .sort((left, right) => right.startedAt.localeCompare(left.startedAt))[0] ?? null;

  const latestAudit =
    [...audits].find(
      (event) =>
        event.agentId === agentId ||
        event.sessionId === session?.id ||
        event.target === agentId ||
        event.target === session?.id
    ) ?? null;

  if (!latestOperation && !latestAudit) {
    return null;
  }

  if (!latestAudit) {
    return {
      id: latestOperation!.operationId,
      kind: "operation" as const,
      title: latestOperation!.type,
      body: summarizeText(latestOperation!.summary),
      meta: formatShortTime(latestOperation!.finishedAt ?? latestOperation!.startedAt),
      occurredAt: latestOperation!.finishedAt ?? latestOperation!.startedAt,
      agentId,
      sessionId: latestOperation!.sessionId
    };
  }

  if (!latestOperation) {
    return {
      id: latestAudit.id ?? latestAudit.operationId ?? `${agentId}_${latestAudit.time}`,
      kind: "audit" as const,
      title: latestAudit.title,
      body: summarizeText(`${latestAudit.actor} · ${latestAudit.result}`),
      meta: summarizeText(latestAudit.detail),
      occurredAt: latestAudit.occurredAt ?? latestAudit.time,
      agentId,
      sessionId: latestAudit.sessionId ?? null
    };
  }

  const auditRank = Date.parse(latestAudit.occurredAt ?? latestAudit.time);
  const operationRank = Date.parse(latestOperation.finishedAt ?? latestOperation.startedAt);

  if (operationRank >= auditRank) {
    return {
      id: latestOperation.operationId,
      kind: "operation" as const,
      title: latestOperation.type,
      body: summarizeText(latestOperation.summary),
      meta: formatShortTime(latestOperation.finishedAt ?? latestOperation.startedAt),
      occurredAt: latestOperation.finishedAt ?? latestOperation.startedAt,
      agentId,
      sessionId: latestOperation.sessionId
    };
  }

  return {
    id: latestAudit.id ?? latestAudit.operationId ?? `${agentId}_${latestAudit.time}`,
    kind: "audit" as const,
    title: latestAudit.title,
    body: summarizeText(`${latestAudit.actor} · ${latestAudit.result}`),
    meta: summarizeText(latestAudit.detail),
    occurredAt: latestAudit.occurredAt ?? latestAudit.time,
    agentId,
    sessionId: latestAudit.sessionId ?? null
  };
}

function latestTaskHandoff(agentId: string, task: QueueTaskRecord | null) {
  if (!task?.handoff) {
    return null;
  }

  return {
    id: `task_handoff:${task.id}`,
    kind: "task" as const,
    title: task.handoff.title,
    body: summarizeText(task.handoff.body, 120),
    meta: task.handoff.meta,
    occurredAt: task.updatedAt,
    agentId,
    sessionId: null
  };
}

function selectRecentHandoff(
  auditHandoff: TeamWorkflowRecentHandoff | null,
  taskHandoff: TeamWorkflowRecentHandoff | null
) {
  const isUsefulHandoff = (handoff: TeamWorkflowRecentHandoff | null) => {
    if (!handoff) {
      return false;
    }

    if (
      isTaskTemplateText(handoff.title) ||
      isTaskTemplateText(handoff.body) ||
      isTaskTemplateText(handoff.meta)
    ) {
      return false;
    }

    const occurredAt = Date.parse(handoff.occurredAt);
    return !Number.isNaN(occurredAt) && Date.now() - occurredAt <= SESSION_FRESH_WINDOW_MS;
  };

  if (isUsefulHandoff(taskHandoff)) {
    return taskHandoff;
  }

  return isUsefulHandoff(auditHandoff) ? auditHandoff : null;
}

function getWorkflowState(
  agent: AgentRecord,
  session: SessionRecord | null,
  approvalState: SessionApprovalState | null,
  activeTask: QueueTaskRecord | null
): TeamWorkflowState {
  if (activeTask && activeTask.state !== "done") {
    return activeTask.state;
  }

  if (approvalState?.status === "blocked") {
    return "blocked";
  }

  if (agent.status === "config-error" || agent.status === "disconnected") {
    return "blocked";
  }

  if (
    agent.status === "pending-apply" ||
    agent.status === "restarting"
  ) {
    return "review";
  }

  if (hasActionableDraft(agent)) {
    return "review";
  }

  if (agent.status === "online-running" || session?.statusLabel === "进行中") {
    return "doing";
  }

  if (agent.status === "online-idle") {
    return session ? "doing" : "inbox";
  }

  return "done";
}

function getWorkflowLabel(state: TeamWorkflowState) {
  switch (state) {
    case "blocked":
      return "阻塞";
    case "review":
      return "待复核";
    case "doing":
      return "进行中";
    case "inbox":
      return "待接收";
    default:
      return "已收口";
  }
}

function getNextAction(
  agent: AgentRecord,
  session: SessionRecord | null,
  state: TeamWorkflowState,
  approvalState: SessionApprovalState | null,
  activeTask: QueueTaskRecord | null
) {
  if (activeTask?.nextAction) {
    return activeTask.nextAction;
  }

  if (state === "blocked") {
    if (approvalState?.status === "blocked") {
      return "先处理审批阻塞，再回到会话继续推进。";
    }

    if (agent.status === "config-error") {
      return "先修复配置校验问题，再回到 review。";
    }

    if (agent.status === "disconnected") {
      return "先恢复实时信号，再看当前会话和审计。";
    }

    return "先解除阻塞，再继续推进当前任务。";
  }

  if (state === "review") {
    if (agent.status === "pending-apply") {
      return "先完成应用窗口，再进入重启验证。";
    }

    if (agent.status === "restarting") {
      return "先补发重启后验证，会话确认后再收口。";
    }

    if (agent.status === "degraded") {
      return "先查看风险和最近信号，再决定是否继续。";
    }

  if (hasActionableDraft(agent)) {
    return "先完成草稿校验与 diff，再决定是否进入应用窗口。";
  }

    return "先做复核，确认产物和风险后再收口。";
  }

  if (state === "doing") {
    return session
      ? "继续推进当前会话，并记录最新交接。"
      : "继续推进当前任务并保留最小上下文。";
  }

  if (state === "inbox") {
    return "等待新任务分派或下一轮接手。";
  }

  return "可收口，等待下一轮任务。";
}

function buildBlockedReason(
  agent: AgentRecord,
  approvalState: SessionApprovalState | null,
  activeTask: QueueTaskRecord | null,
  state: TeamWorkflowState
) {
  if (state !== "blocked" && state !== "review") {
    return null;
  }

  if (activeTask?.state === "blocked" && activeTask.blocker) {
    return activeTask.blocker;
  }

  if (approvalState?.status === "blocked") {
    return approvalState.reason;
  }

  if (agent.status === "config-error") {
    return agent.riskNote;
  }

  if (agent.status === "disconnected") {
    return agent.riskNote;
  }

  if (agent.status === "degraded") {
    return agent.riskNote;
  }

  if (agent.status === "pending-apply" || agent.status === "restarting") {
    return agent.releaseStage;
  }

  if (hasActionableDraft(agent)) {
    return agent.draftState;
  }

  return null;
}

function createBacklogRefs(agentId: string, sessionId: string | null, extra?: string) {
  const refs: TeamWorkflowBacklogItem["refs"] = [
    {
      kind: "agent" as const,
      id: agentId,
      label: agentId
    }
  ];

  if (sessionId) {
    refs.push({
      kind: "session" as const,
      id: sessionId,
      label: sessionId
    });
  }

  if (extra) {
    refs.push({
      kind: "promotion" as const,
      id: extra,
      label: extra
    });
  }

  return refs;
}

function createTaskBacklogRefs(agentId: string, task: QueueTaskRecord) {
  return [
    {
      kind: "agent" as const,
      id: agentId,
      label: agentId
    },
    {
      kind: "task" as const,
      id: task.path,
      label: task.title
    }
  ];
}

function buildPromotionBacklogItems(
  promotions: MemoryPromotionListData["items"]
): TeamWorkflowBacklogItem[] {
  return promotions.map((promotion) => ({
    id: `promotion:${promotion.promotionKey}`,
    kind: "promotion",
    state: "review",
    title: `${promotion.targetType}:${promotion.targetId}`,
    owner: promotion.decidedBy ?? "Memory Hub",
    reason: summarizeText(`等待审核 ${promotion.originalEventType ?? promotion.targetType}。`),
    updatedAt: promotion.createdAt,
    agentId: null,
    sessionId: null,
    promotionKey: promotion.promotionKey,
    refs: [
      {
        kind: "promotion" as const,
        id: promotion.promotionKey,
        label: `${promotion.targetType}:${promotion.targetId}`
      }
    ]
  }));
}

function buildSessionBacklogItem(
  agent: AgentRecord,
  session: SessionRecord | null,
  state: TeamWorkflowState,
  approvalState: SessionApprovalState | null,
  activeTask: QueueTaskRecord | null
): TeamWorkflowBacklogItem | null {
  if (activeTask && (activeTask.state === "blocked" || activeTask.state === "review")) {
    return {
      id: `task:${activeTask.id}`,
      kind: "task",
      state: activeTask.state,
      title: activeTask.title,
      owner: activeTask.owner ?? agent.owner,
      reason: summarizeText(
        activeTask.state === "blocked"
          ? activeTask.blocker ?? "等待 blocker 解除。"
          : activeTask.nextAction ?? "等待复核并确认收口。"
      ),
      updatedAt: activeTask.updatedAt,
      agentId: agent.id,
      sessionId: session?.id ?? null,
      refs: createTaskBacklogRefs(agent.id, activeTask)
    };
  }

  if (!session || (state !== "blocked" && state !== "review")) {
    return null;
  }

  const reason = buildBlockedReason(agent, approvalState, null, state) ?? agent.summary;

  return {
    id: `session:${session.id}`,
    kind: "session",
    state: state === "blocked" ? "blocked" : "review",
    title: session.title,
    owner: session.operator,
    reason: summarizeText(reason),
    updatedAt: toIso(session.updatedAtMs),
    agentId: agent.id,
    sessionId: session.id,
    refs: createBacklogRefs(agent.id, session.id)
  };
}

function buildLane(
  agent: AgentRecord,
  displaySession: SessionRecord | null,
  workflowSession: SessionRecord | null,
  approvalState: SessionApprovalState | null,
  activeTask: QueueTaskRecord | null,
  openQueueTasks: QueueTaskRecord[],
  recentHandoff: TeamWorkflowRecentHandoff | null,
  reviewBacklogRefs: string[]
): TeamWorkflowLane {
  const workflowState = getWorkflowState(agent, workflowSession, approvalState, activeTask);
  const blockedReason = buildBlockedReason(agent, approvalState, activeTask, workflowState);

  return {
    agentId: agent.id,
    agentName: agent.name,
    role: agent.role,
    owner: agent.owner,
    model: agent.model,
    workspace: agent.workspace,
    status: agent.status,
    workflowState,
    workflowLabel: getWorkflowLabel(workflowState),
    blockedReason,
    nextAction: getNextAction(
      agent,
      workflowSession,
      workflowState,
      approvalState,
      activeTask
    ),
    recentHandoff,
    activeTask: activeTask
      ? {
          id: activeTask.id,
          title: activeTask.title,
          path: activeTask.path,
          detailPath: activeTask.detailPath,
          state: activeTask.state,
          owner: activeTask.owner,
          blocker: activeTask.blocker,
          nextAction: activeTask.nextAction,
          updatedAt: activeTask.updatedAt
        }
      : null,
    queueTasks: openQueueTasks
      .map((task) => ({
        id: task.id,
        title: task.title,
        path: task.path,
        detailPath: task.detailPath,
        state: task.state,
        owner: task.owner,
        blocker: task.blocker,
        nextAction: task.nextAction,
        updatedAt: task.updatedAt
      }))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)),
    session: displaySession
      ? {
          id: displaySession.id,
          title: displaySession.title,
          statusLabel: displaySession.statusLabel,
          summary: displaySession.summary,
          updatedAtMs: displaySession.updatedAtMs,
          operator: displaySession.operator
        }
      : null,
    reviewBacklogCount: reviewBacklogRefs.length,
    reviewBacklogRefs,
    priorityScore:
      workflowState === "blocked"
        ? 100
        : workflowState === "review"
          ? 80
          : workflowState === "doing"
            ? 60
            : workflowState === "inbox"
              ? 20
              : 0
  };
}

export async function loadTeamWorkflowReadModel(): Promise<TeamWorkflowReadModel> {
  const readModel = await loadReadModel();
  const memoryClient = getMemoryClient();
  const [pendingPromotions, operations, queueTasks] = await Promise.all([
    memoryClient.listPendingPromotions({ limit: 12 }).catch(() => null),
    readPersistedOperations(24),
    loadQueueTasks().catch(() => [])
  ]);

  const backlogFromPromotions = pendingPromotions
    ? buildPromotionBacklogItems(pendingPromotions.items)
    : [];

  const lanes = [...readModel.agents]
    .map((agent) => {
      const session = latestSessionForAgent(agent.id, readModel.sessions);
      const workflowSession = isSessionFresh(session) ? session : null;
      const approvalState = workflowSession ? getSessionApprovalState(workflowSession) : null;
      const openQueueTasks = findOpenTasksForOwner(queueTasks, agent.id);
      const activeTask = selectPrimaryTask(openQueueTasks);
      const recentHandoff = latestAuditForAgent(
        agent.id,
        session,
        readModel.auditEvents,
        operations
      );
      const queueTaskHandoff = latestTaskHandoff(agent.id, activeTask);
      const workflowState = getWorkflowState(
        agent,
        workflowSession,
        approvalState,
        activeTask
      );
      const laneBacklog = buildSessionBacklogItem(
        agent,
        workflowSession,
        workflowState,
        approvalState,
        activeTask
      );

      return {
        lane: buildLane(
          agent,
          session,
          workflowSession,
          approvalState,
          activeTask,
          openQueueTasks,
          selectRecentHandoff(recentHandoff, queueTaskHandoff),
          laneBacklog ? [laneBacklog.id] : []
        ),
        backlogItem: laneBacklog,
        recentHandoff: selectRecentHandoff(recentHandoff, queueTaskHandoff)
      };
    })
    .sort((left, right) => {
      if (right.lane.priorityScore !== left.lane.priorityScore) {
        return right.lane.priorityScore - left.lane.priorityScore;
      }

      return left.lane.agentName.localeCompare(right.lane.agentName);
    });

  const sessionBacklogItems = lanes
    .flatMap((entry) => (entry.backlogItem ? [entry.backlogItem] : []))
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));

  const recentHandoffs = lanes
    .flatMap((entry) => (entry.recentHandoff ? [entry.recentHandoff] : []))
    .sort((left, right) => right.occurredAt.localeCompare(left.occurredAt))
    .slice(0, 8);

  const reviewBacklog = [...sessionBacklogItems, ...backlogFromPromotions].sort((left, right) =>
    right.updatedAt.localeCompare(left.updatedAt)
  );

  const summary = {
    totalLanes: lanes.length,
    inboxLanes: lanes.filter((entry) => entry.lane.workflowState === "inbox").length,
    doingLanes: lanes.filter((entry) => entry.lane.workflowState === "doing").length,
    blockedLanes: lanes.filter((entry) => entry.lane.workflowState === "blocked").length,
    reviewLanes: lanes.filter((entry) => entry.lane.workflowState === "review").length,
    doneLanes: lanes.filter((entry) => entry.lane.workflowState === "done").length,
    reviewBacklogCount: reviewBacklog.length,
    recentHandoffs: recentHandoffs.length
  };

  return {
    generatedAt: new Date().toISOString(),
    sourceMode: memoryClient.mode,
    sourceStatus: memoryClient.mode === "remote_hub" ? "connected" : "partial",
    sourceNote:
      memoryClient.mode === "remote_hub"
        ? "Team workflow read model is backed by remote Memory Hub backlog reads."
        : "Team workflow read model is backed by local projection and file truth.",
    summary,
    lanes: lanes.map((entry) => entry.lane),
    reviewBacklog,
    recentHandoffs
  };
}

export async function loadTeamWorkflowLane(agentId: string): Promise<TeamWorkflowLaneDetail | null> {
  const readModel = await loadReadModel();
  const memoryClient = getMemoryClient();
  const [pendingPromotions, operations, queueTasks] = await Promise.all([
    memoryClient.listPendingPromotions({ limit: 12 }).catch(() => null),
    readPersistedOperations(24),
    loadQueueTasks().catch(() => [])
  ]);

  const agent = readModel.agents.find((item) => item.id === agentId) ?? null;

  if (!agent) {
    return null;
  }

  const session = latestSessionForAgent(agent.id, readModel.sessions);
  const workflowSession = isSessionFresh(session) ? session : null;
  const approvalState = workflowSession ? getSessionApprovalState(workflowSession) : null;
  const agentQueueTasks = findTasksForOwner(queueTasks, agent.id);
  const openQueueTasks = findOpenTasksForOwner(queueTasks, agent.id);
  const activeTask = selectPrimaryTask(openQueueTasks);
  const recentHandoff = latestAuditForAgent(agent.id, session, readModel.auditEvents, operations);
  const queueTaskHandoff = latestTaskHandoff(agent.id, activeTask);
  const workflowState = getWorkflowState(agent, workflowSession, approvalState, activeTask);
  const laneBacklog = buildSessionBacklogItem(
    agent,
    workflowSession,
    workflowState,
    approvalState,
    activeTask
  );
  const promotionBacklog = pendingPromotions ? buildPromotionBacklogItems(pendingPromotions.items) : [];
  const reviewBacklog = [
    ...(laneBacklog ? [laneBacklog] : []),
    ...promotionBacklog.filter((item) => item.agentId === agent.id)
  ].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));

  const lane = buildLane(
    agent,
    session,
    workflowSession,
    approvalState,
    activeTask,
    openQueueTasks,
    selectRecentHandoff(recentHandoff, queueTaskHandoff),
    reviewBacklog.map((item) => item.id)
  );

  const recentAudits = readModel.auditEvents
    .filter((event) => event.agentId === agent.id || event.target === agent.id || event.sessionId === session?.id)
    .slice(0, 8);

  return {
    ...lane,
    queueTasks: agentQueueTasks
      .map((task) => ({
        id: task.id,
        title: task.title,
        path: task.path,
        detailPath: task.detailPath,
        state: task.state,
        owner: task.owner,
        blocker: task.blocker,
        nextAction: task.nextAction,
        updatedAt: task.updatedAt
      }))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)),
    reviewBacklog,
    recentAudits,
    recentOperations: operations.filter(
      (operation) => operation.agentId === agent.id || operation.sessionId === session?.id
    )
  };
}
