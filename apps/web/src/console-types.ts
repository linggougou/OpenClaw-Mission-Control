import type {
  AgentStatus,
  DailyDigestArchiveDetail as DailyDigestArchiveDetailContract,
  DailyDigestArchiveListItem as DailyDigestArchiveListItemContract,
  QueueTaskDetail as QueueTaskDetailContract,
  QueueTaskHandoff,
  QueueTaskState
} from "@openclaw-mission-control/shared";

export type ProductViewKey = "today" | "archive" | "search" | "system";

export type ViewKey =
  | "today"
  | "archive"
  | "search"
  | "system"
  | "command-deck"
  | "digest"
  | "queue"
  | "agents"
  | "team"
  | "agent-detail"
  | "docs-memory"
  | "sessions"
  | "audit"
  | "settings";

export type Tone = "teal" | "amber" | "rust" | "mint" | "dark";
export type StatusFilter = AgentStatus | "all";
export type TeamFocus = "owner" | "blocked" | "handoff" | "review";
export type TeamWorkflowState = "inbox" | "doing" | "blocked" | "review" | "done";
export type QueueTaskDetail = QueueTaskDetailContract;
export type DailyDigestArchiveListItem = DailyDigestArchiveListItemContract;
export type DailyDigestArchiveDetail = DailyDigestArchiveDetailContract;

export type TeamTaskSelection = {
  taskId: string;
  taskPath: string | null;
  taskTitle: string;
  agentId: string;
  source: "lane" | "backlog" | "handoff";
};

export type AgentRecord = {
  id: string;
  name: string;
  role: string;
  model: string;
  workspace: string;
  status: AgentStatus;
  draftState: string;
  summary: string;
  lastSeen: string;
  owner: string;
  desiredState: string;
  observedState: string;
  releaseStage: string;
  restartPlan: string;
  riskNote: string;
  recentSignals: string[];
  pendingDiff?: string[] | undefined;
};

export type SessionMessage = {
  id: string;
  speaker: "operator" | "assistant" | "tool";
  label: string;
  body: string;
  meta: string;
};

export type SessionRecord = {
  id: string;
  sessionKey: string;
  agentId: string;
  title: string;
  statusLabel: string;
  tone: Tone;
  startedAt: string;
  updatedAtMs: number;
  operator: string;
  summary: string;
  messages: SessionMessage[];
  toolEvents: {
    name: string;
    result: string;
    tone: Tone;
    detail: string;
  }[];
  guidance: string[];
};

export type SessionApprovalDecision = "approved" | "rejected";

export type SessionApprovalDraftOverrides = {
  scope?: string;
  note?: string;
};

export type SessionApprovalState = {
  status: "blocked" | "resolved";
  decision: SessionApprovalDecision | null;
  scope: string | null;
  reason: string;
  recommendation: string;
};

export type PendingSessionRun = {
  runId: string;
  sessionId: string;
  sessionKey: string;
  sentMessage: string;
  baselineUpdatedAtMs: number;
  startedAtMs: number;
};

export type SessionStreamState = "connecting" | "live" | "fallback" | "offline";
export type OperationStreamState = SessionStreamState;

export type LiveSessionOutput = {
  runId: string;
  state: "delta" | "final" | "aborted" | "error";
  text: string;
  errorMessage?: string;
  stopReason?: string;
};

export type AgentDraftChanges = {
  model?: string | undefined;
  workspace?: string | undefined;
};

export type AgentDraftState = {
  draftId: string;
  baseRevisionId: string;
  updatedAt: string;
  changes: AgentDraftChanges;
};

export type AgentRevisionSummary = {
  revisionId: string;
  label: string;
  source: "seed" | "sync" | "apply" | "rollback";
  createdAt: string;
};

export type AgentSnapshot = {
  model: string;
  workspace: string;
};

export type AgentRevisionDetail = {
  agentId: string;
  revision: AgentRevisionSummary & {
    snapshot: AgentSnapshot;
  };
  previousRevision: AgentRevisionSummary | null;
  currentRevisionId: string;
  isCurrent: boolean;
  summary: {
    changed: number;
  };
  changes: Array<{
    path: string;
    kind: "changed";
    before: string;
    after: string;
  }>;
};

export type AgentRevisionCompareMode = "previous" | "current";

export type AgentChangeState = {
  agentId: string;
  draft: AgentDraftState | null;
  revisions: AgentRevisionSummary[];
};

export type AgentValidationIssue = {
  path: string;
  severity: "error" | "warn";
  message: string;
};

export type AgentValidateResult = {
  valid: boolean;
  draftId: string | null;
  baseRevisionId: string | null;
  issues: AgentValidationIssue[];
  warnings: AgentValidationIssue[];
};

export type AgentDiffResult = {
  draftId: string | null;
  baseRevisionId: string | null;
  restartRequired: boolean;
  restartReason: string;
  summary: {
    added: number;
    changed: number;
    removed: number;
  };
  changes: Array<{
    path: string;
    kind: "changed";
    before: string;
    after: string;
  }>;
};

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

export type TeamTaskStateHistoryEntry = {
  state: QueueTaskState | string;
  label: string;
  at: string | null;
  note: string | null;
  actor: string | null;
};

export type TeamTaskReviewNote = {
  author: string | null;
  note: string;
  at: string | null;
  decision: string | null;
};

export type TeamTaskCloseoutSummary = {
  summary: string;
  outcome: string | null;
  nextStep: string | null;
  note: string | null;
};

export type TeamTaskDetail = {
  taskId: string;
  taskPath: string;
  detailPath: string;
  title: string;
  state: QueueTaskState;
  owner: string | null;
  blocker: string | null;
  nextAction: string | null;
  updatedAt: string;
  summary: string;
  sourceLabel: string | null;
  laneAgentId: string | null;
  handoff:
    | (QueueTaskHandoff & {
        occurredAt: string | null;
        source: string | null;
      })
    | null;
  stateHistory: TeamTaskStateHistoryEntry[];
  reviewNotes: TeamTaskReviewNote[];
  closeoutSummary: TeamTaskCloseoutSummary | null;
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

export type OperationStepStatus =
  | "queued"
  | "running"
  | "succeeded"
  | "failed"
  | "cancelled";

export type OperationType =
  | "draft.patch"
  | "validate"
  | "apply"
  | "restart"
  | "rollback"
  | "approval.resolve"
  | "chat.send"
  | "chat.abort"
  | "session.new";

export type OperationDetail = {
  operationId: string;
  type: OperationType;
  status: OperationStepStatus;
  triggeredBy: string;
  agentId: string | null;
  sessionId: string | null;
  revisionId: string | null;
  startedAt: string;
  finishedAt: string | null;
  summary: string;
  nextStep?: string | undefined;
  error?: string | undefined;
  steps: Array<{
    stepId: string;
    key: string;
    label: string;
    status: OperationStepStatus;
    startedAt: string;
    finishedAt: string | null;
    detail?: string | undefined;
  }>;
};

export type PaginationMeta = {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
};

export type AuditKindFilter = "all" | "config" | "session" | "system";
export type AuditResultFilter = "all" | "succeeded" | "attention" | "failed";
export type OperationTypeFilter = "all" | OperationType;
export type OperationStatusFilter = "all" | OperationStepStatus;

export type RestartStrategyType = "manual" | "systemd" | "custom_command";

export type RestartStrategy = {
  type: RestartStrategyType;
  serviceName?: string | undefined;
  command?: string | undefined;
  healthCheckTimeoutMs: number;
  updatedAt: string;
};

export type OperatorProfile = {
  name: string;
  updatedAt: string;
};

export type RestartVerificationResult = {
  operationId: string;
  status: "succeeded" | "failed";
  verdict: "pass" | "fail" | "timeout" | "unknown";
  sessionId: string;
  sessionKey: string;
  runId: string | null;
  responsePreview?: string | undefined;
  nextStep: string;
  message: string;
};

export type SessionApprovalResult = {
  sessionId: string;
  sessionKey: string;
  runId: string;
  status: "started" | "in_flight" | "ok" | "error";
  decision: SessionApprovalDecision;
  operationId: string;
  message: string;
};

export type IncidentItem = {
  id: string;
  level: string;
  tone: Tone;
  title: string;
  target: string;
  owner: string;
  age: string;
  nextAction: string;
};

export type WatchItem = {
  agentId: string;
  focus: string;
  tone: Tone;
  heartbeat: string;
  owner: string;
};

export type SettingGroup = {
  title: string;
  copy: string;
  items: Array<{
    label: string;
    value: string;
    tone: Tone;
    detail: string;
  }>;
};
