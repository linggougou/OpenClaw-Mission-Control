import type {
  AgentStatus,
  DailyDigestArchiveDetail as DailyDigestArchiveDetailContract,
  DailyDigestArchiveListItem as DailyDigestArchiveListItemContract
} from "@openclaw-mission-control/shared";

export type ProductViewKey = "today" | "archive" | "search" | "system";

export type Tone = "teal" | "amber" | "rust" | "mint" | "dark";
export type DailyDigestArchiveListItem = DailyDigestArchiveListItemContract;
export type DailyDigestArchiveDetail = DailyDigestArchiveDetailContract;
export type TeamWorkflowState = "inbox" | "doing" | "blocked" | "review" | "done";

export type AuditEvent = {
  id?: string | undefined;
  operationId?: string | undefined;
  kind?: string | undefined;
  occurredAt?: string | undefined;
  time: string;
  title: string;
  actor: string;
  target: string;
  result: string;
  tone: Tone;
  detail: string;
  sessionId?: string | undefined;
  sessionKey?: string | undefined;
  agentId?: string | undefined;
  runId?: string | undefined;
  messagePreview?: string | undefined;
};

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
  status: AgentStatus;
  workflowState: TeamWorkflowState;
  workflowLabel: string;
  blockedReason: string | null;
  nextAction: string;
  recentHandoff: TeamWorkflowRecentHandoff | null;
  activeTask: TeamWorkflowTask | null;
  queueTasks?: TeamWorkflowTask[] | undefined;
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
  sourceMode: "local_projection" | "remote_hub";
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
  recentOperations: Array<{
    operationId: string;
    type: string;
    status: string;
    triggeredBy: string;
    agentId: string | null;
    sessionId: string | null;
    revisionId: string | null;
    startedAt: string;
    finishedAt: string | null;
    summary: string;
    nextStep?: string | undefined;
    error?: string | undefined;
  }>;
};
