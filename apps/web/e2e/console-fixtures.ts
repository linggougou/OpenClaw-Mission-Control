import type { Page } from "@playwright/test";
import type {
  AgentChangeState,
  AgentDiffResult,
  AgentMemoryView,
  AgentRecord,
  AgentRevisionDetail,
  AgentRevisionSummary,
  AgentValidateResult,
  ApprovalHistoryEntry,
  ApprovalRule,
  ApprovalSettings,
  ApprovalTemplate,
  AuditEvent,
  CliPathSettings,
  MemoryHealth,
  MemoryOverview,
  MemoryPromotionDetail,
  MemoryPromotionListData,
  OperationDetail,
  OperatorProfile,
  QueueTaskDetail,
  QueueTaskState,
  RestartStrategy,
  SessionApprovalDecision,
  SessionRecord,
  SettingGroup,
  SystemSummary,
  TeamSmokeLatestReport,
  TeamSmokeReportSummary
} from "@openclaw-mission-control/shared";
import type {
  TeamWorkflowLaneDetail,
  TeamWorkflowReadModel
} from "../src/console-types";
import {
  agents as seedAgents,
  auditEvents as seedAuditEvents,
  buildSystemSummary,
  sessions as seedSessions,
  settingGroups as seedSettingGroups
} from "../../server/src/mock-data";

function clone<T>(input: T): T {
  return JSON.parse(JSON.stringify(input)) as T;
}

function ok<T>(requestId: string, data: T) {
  return {
    ok: true as const,
    requestId,
    data
  };
}

function paginate<T>(items: T[], page: number, pageSize: number) {
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * pageSize;

  return {
    items: items.slice(startIndex, startIndex + pageSize),
    pagination: {
      page: currentPage,
      pageSize,
      totalItems,
      totalPages
    }
  };
}

function eventStream(events: unknown[]) {
  return events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("");
}

function buildApprovalTemplateLabel(scope: string, note: string) {
  if (scope && note) {
    return `${scope} · ${note.slice(0, 16)}`;
  }

  if (scope) {
    return scope;
  }

  if (note) {
    return note.slice(0, 24);
  }

  return "审批模板";
}

function buildApprovalHistorySummary(
  decision: SessionApprovalDecision,
  scope: string,
  note: string
) {
  const decisionLabel = decision === "approved" ? "已批准" : "已驳回";

  return [decisionLabel, scope ? `范围：${scope}` : null, note ? `说明：${note}` : null]
    .filter(Boolean)
    .join("，");
}

function normalizeApprovalText(input?: string | null) {
  return input?.trim() ?? "";
}

function upsertApprovalTemplate(templates: ApprovalTemplate[], template: ApprovalTemplate) {
  const existingIndex = templates.findIndex(
    (item) => item.scope === template.scope && item.note === template.note
  );

  if (existingIndex >= 0) {
    const existing = templates[existingIndex]!;
    const refreshedTemplate: ApprovalTemplate = {
      ...existing,
      label: template.label,
      usageCount: existing.usageCount + 1,
      updatedAt: template.updatedAt
    };

    return [
      refreshedTemplate,
      ...templates.slice(0, existingIndex),
      ...templates.slice(existingIndex + 1)
    ].slice(0, 8);
  }

  return [template, ...templates].slice(0, 8);
}

function appendApprovalHistory(history: ApprovalHistoryEntry[], entry: ApprovalHistoryEntry) {
  return [entry, ...history].slice(0, 20);
}

function seedApprovalRules(): ApprovalRule[] {
  return [
    {
      id: "approval_rule_export_ok",
      label: "导出范围确认后放行",
      topic: "export_permission",
      decision: "approved",
      scope: "导出任务",
      note: "已确认导出范围，允许继续执行。",
      usageCount: 3,
      lastMatchedAt: "2026-03-22T09:18:00.000Z",
      updatedAt: "2026-03-20T10:19:00.000Z"
    },
    {
      id: "approval_rule_restart_reject",
      label: "恢复条件不足先驳回",
      topic: "restart_verify",
      decision: "rejected",
      scope: "恢复验证",
      note: "请先补齐验证前提，再继续执行。",
      usageCount: 1,
      lastMatchedAt: "2026-03-21T08:45:00.000Z",
      updatedAt: "2026-03-20T10:19:00.000Z"
    },
    {
      id: "approval_rule_cleanup_general",
      label: "通用阻塞兜底清理",
      topic: "general",
      decision: "rejected",
      scope: "通用阻塞",
      note: "默认先补充上下文，再决定是否继续。",
      usageCount: 0,
      lastMatchedAt: null,
      updatedAt: "2026-03-20T10:19:00.000Z"
    }
  ];
}

function buildRevisionDetail(
  agentId: string,
  revisions: AgentRevisionSummary[],
  snapshots: Map<string, { model: string; workspace: string }>,
  revisionId: string
): AgentRevisionDetail {
  const revisionIndex = revisions.findIndex((revision) => revision.revisionId === revisionId);
  const revision = revisions[revisionIndex]!;
  const previousRevision = revisionIndex > 0 ? revisions[revisionIndex - 1]! : null;
  const currentRevisionId = revisions[revisions.length - 1]!.revisionId;
  const currentSnapshot = snapshots.get(currentRevisionId)!;
  const revisionSnapshot = snapshots.get(revisionId)!;
  const changes =
    !previousRevision
      ? []
      : (["model", "workspace"] as const)
          .filter(
            (field) =>
              snapshots.get(previousRevision.revisionId)?.[field] !== revisionSnapshot[field]
          )
          .map((field) => ({
            path: field,
            kind: "changed" as const,
            before: snapshots.get(previousRevision.revisionId)?.[field] ?? "",
            after: revisionSnapshot[field]
          }));

  return {
    agentId,
    revision: {
      ...revision,
      snapshot: revisionSnapshot
    },
    previousRevision,
    currentRevisionId,
    isCurrent: revisionId === currentRevisionId,
    summary: {
      changed: changes.length
    },
    changes
  };
}

function createOperation(input: {
  operationId: string;
  type: OperationDetail["type"];
  status: OperationDetail["status"];
  summary: string;
  nextStep?: string;
  agentId?: string | null;
  sessionId?: string | null;
  revisionId?: string | null;
}): OperationDetail {
  const startedAt = "2026-03-20T10:30:00.000Z";

  return {
    operationId: input.operationId,
    type: input.type,
    status: input.status,
    triggeredBy: "Ling",
    agentId: input.agentId ?? null,
    sessionId: input.sessionId ?? null,
    revisionId: input.revisionId ?? null,
    startedAt,
    finishedAt: input.status === "running" ? null : startedAt,
    summary: input.summary,
    nextStep: input.nextStep,
    steps: [
      {
        stepId: `${input.operationId}_step_1`,
        key: "done",
        label: input.summary,
        status: input.status,
        startedAt,
        finishedAt: input.status === "running" ? null : startedAt,
        detail: input.nextStep
      }
    ]
  };
}

function buildEmptyTeamWorkflow(): TeamWorkflowReadModel {
  return {
    generatedAt: "2026-03-27T15:20:00.000Z",
    sourceMode: "local_projection",
    sourceStatus: "partial",
    sourceNote: "未启用 Team Workflow 专项 fixture。",
    summary: {
      totalLanes: 0,
      inboxLanes: 0,
      doingLanes: 0,
      blockedLanes: 0,
      reviewLanes: 0,
      doneLanes: 0,
      reviewBacklogCount: 0,
      recentHandoffs: 0
    },
    lanes: [],
    reviewBacklog: [],
    recentHandoffs: []
  };
}

function getBuilderTaskTimestamp(state: QueueTaskState) {
  switch (state) {
    case "doing":
      return "2026-03-27T15:08:00.000Z";
    case "blocked":
      return "2026-03-27T15:12:00.000Z";
    case "done":
      return "2026-03-27T15:36:00.000Z";
    case "review":
      return "2026-03-27T15:22:00.000Z";
    case "inbox":
    default:
      return "2026-03-27T15:00:00.000Z";
  }
}

function getBuilderWorkflowLabel(state: QueueTaskState) {
  switch (state) {
    case "doing":
      return "进行中";
    case "blocked":
      return "阻塞";
    case "done":
      return "已完成";
    case "review":
      return "待复核";
    case "inbox":
    default:
      return "待接收";
  }
}

function getBuilderNextAction(state: QueueTaskState) {
  switch (state) {
    case "doing":
      return "继续补 builder lane 的 transition 自动化，并准备提交复核。";
    case "blocked":
      return "先解除阻塞，再继续 builder lane 的自动化回归。";
    case "done":
      return "这条任务已完成收口，继续下一条 transition 自动化。";
    case "review":
      return "确认 builder lane 的当前任务、详情下钻和 promotion 可见性。";
    case "inbox":
    default:
      return "builder 接手任务后，先补 Team Workflow mock 和 queue task fixture。";
  }
}

function getBuilderBlocker(state: QueueTaskState, note?: string | null) {
  if (state !== "blocked") {
    return null;
  }

  return note?.trim() || "待办台标记阻塞：请补充阻塞详情。";
}

function buildBuilderHandoff(
  taskTitle: string,
  state: QueueTaskState,
  updatedAt: string
) {
  const body =
    state === "blocked"
      ? "当前任务已被标记阻塞，等待补充阻塞详情并重新推进。"
      : state === "done"
        ? "当前任务已完成收口，builder lane 的当前状态已同步刷新。"
        : state === "doing"
          ? "当前任务正在推进中，下一步准备进入复核。"
          : "当前任务已进入 review，等待确认 current task、task detail 和 promotion surface 都可稳定回归。";

  return {
    title: "Builder lane handoff",
    body,
    meta: `任务文件 · ${updatedAt.slice(5, 10).replace("-", "/")} ${updatedAt.slice(11, 16)}`
  };
}

function buildBuilderReviewBacklog(
  state: QueueTaskState,
  taskTitle: string,
  sessionId: string,
  taskId: string,
  promotionKey: string
) {
  if (state !== "review") {
    return [];
  }

  return [
    {
      id: "review_builder_queue_truth",
      kind: "promotion" as const,
      state: "review" as const,
      title: taskTitle,
      owner: "main",
      reason: "确认 builder lane 的 task detail、handoff 和 promotion surface 已稳定。",
      updatedAt: "2026-03-27T15:18:00.000Z",
      agentId: "builder",
      sessionId,
      promotionKey,
      refs: [
        {
          kind: "task" as const,
          id: taskId,
          label: "builder 任务"
        },
        {
          kind: "agent" as const,
          id: "builder",
          label: "Builder"
        }
      ]
    }
  ];
}

function summarizeBuilderTaskStateChange(state: QueueTaskState, note?: string | null) {
  switch (state) {
    case "doing":
      return "builder 从队列重新接手任务，继续推进 transition 自动化。";
    case "blocked":
      return `builder 将任务标记为阻塞：${note?.trim() || "待补充阻塞说明。"}`;
    case "done":
      return "builder 已完成收口，当前任务不再作为开放队列任务展示。";
    case "review":
      return "builder 已提交复核，等待 main 复核自动化覆盖范围。";
    case "inbox":
    default:
      return "任务已回到待接收状态。";
  }
}

function buildBuilderStateHistoryEntry(
  fromState: QueueTaskState,
  toState: QueueTaskState,
  note?: string | null
) {
  const summary = summarizeBuilderTaskStateChange(toState, note);
  return `${fromState} -> ${toState} · Builder · ${summary}`;
}

function replaceBuilderTaskPathState(taskPath: string, nextState: QueueTaskState) {
  return taskPath.replace(
    /\/(inbox|doing|blocked|review|done)\//,
    `/${nextState}/`
  );
}

function getBuilderTaskUrgencyScore(state: QueueTaskState) {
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
}

function toLaneQueueTask(task: QueueTaskDetail): TeamWorkflowLaneDetail["queueTasks"][number] {
  return {
    id: task.id,
    title: task.title,
    path: task.path,
    detailPath: task.detailPath,
    state: task.state,
    owner: task.owner,
    blocker: task.blocker,
    nextAction: task.nextAction,
    updatedAt: task.updatedAt
  };
}

function selectBuilderPrimaryTask(tasks: TeamWorkflowLaneDetail["queueTasks"]) {
  return tasks
    .filter((task) => task.state !== "done")
    .slice()
    .sort((left, right) => {
      const urgencyDelta =
        getBuilderTaskUrgencyScore(right.state) - getBuilderTaskUrgencyScore(left.state);

      if (urgencyDelta !== 0) {
        return urgencyDelta;
      }

      return right.updatedAt.localeCompare(left.updatedAt);
    })[0] ?? null;
}

function getBuilderLaneWorkflowState(tasks: TeamWorkflowLaneDetail["queueTasks"]): QueueTaskState {
  return selectBuilderPrimaryTask(tasks)?.state ?? "inbox";
}

function updateBuilderScenarioTaskState(
  state: ConsoleMockState,
  taskId: string,
  nextState: QueueTaskState,
  note?: string | null
) {
  const task = state.queueTaskDetails.get(taskId);
  const laneDetail = state.teamWorkflowLaneDetails.get("builder");

  if (!task || !laneDetail) {
    return null;
  }

  const updatedAt = getBuilderTaskTimestamp(nextState);
  const blocker = getBuilderBlocker(nextState, note);
  const handoff = buildBuilderHandoff(task.title, nextState, updatedAt);
  const nextTaskPath = replaceBuilderTaskPathState(task.path, nextState);
  const queueTask: QueueTaskDetail = {
    ...task,
    path: nextTaskPath,
    state: nextState,
    blocker,
    nextAction: getBuilderNextAction(nextState),
    handoff,
    updatedAt,
    stateHistory: [
      ...task.stateHistory,
      {
        entry: buildBuilderStateHistoryEntry(task.state, nextState, note)
      }
    ],
    closeoutSummary:
      nextState === "done"
        ? {
            summary: "builder lane 的状态推进自动化已经完成一次真实收口。",
            nextStep: "继续补更复杂的 transition 路径。",
            notes: ["done 后当前任务应从开放队列任务中移除。"]
          }
        : null
  };

  const laneDetailQueueTasks = [
    ...laneDetail.queueTasks.filter((entry) => entry.id !== taskId),
    toLaneQueueTask(queueTask)
  ].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  const openQueueTasks = laneDetailQueueTasks
    .filter((entry) => entry.state !== "done")
    .sort((left, right) => {
      const urgencyDelta =
        getBuilderTaskUrgencyScore(right.state) - getBuilderTaskUrgencyScore(left.state);

      if (urgencyDelta !== 0) {
        return urgencyDelta;
      }

      return right.updatedAt.localeCompare(left.updatedAt);
    });
  const activeTask = selectBuilderPrimaryTask(openQueueTasks);
  const laneWorkflowState = getBuilderLaneWorkflowState(openQueueTasks);
  const laneBlocker =
    laneWorkflowState === "blocked" ? activeTask?.blocker ?? blocker : null;
  const reviewBacklog = buildBuilderReviewBacklog(
    laneWorkflowState,
    activeTask?.title ?? queueTask.title,
    laneDetail.session?.id ?? "sess_builder_lane_001",
    activeTask?.id ?? queueTask.id,
    "promotion_builder_queue_truth"
  );
  const recentHandoff = {
    id: `handoff_builder_${nextState}`,
    kind: "task" as const,
    title: queueTask.title,
    body: handoff.body,
    meta: handoff.meta,
    occurredAt: updatedAt,
    agentId: "builder",
    sessionId: laneDetail.session?.id ?? null
  };
  const updatedLaneDetail: TeamWorkflowLaneDetail = {
    ...laneDetail,
    workflowState: laneWorkflowState,
    workflowLabel: getBuilderWorkflowLabel(laneWorkflowState),
    blockedReason: laneBlocker,
    nextAction: activeTask?.nextAction ?? getBuilderNextAction(laneWorkflowState),
    activeTask,
    recentHandoff,
    reviewBacklogCount: reviewBacklog.length,
    reviewBacklogRefs: reviewBacklog.map((item) => item.promotionKey ?? item.id),
    queueTasks: laneDetailQueueTasks,
    reviewBacklog,
    recentAudits: [
      {
        id: `audit_builder_${nextState}`,
        time: updatedAt.slice(11, 16),
        occurredAt: updatedAt,
        title: `builder lane 状态更新为 ${getBuilderWorkflowLabel(nextState)}`,
        actor: "Builder",
        target: queueTask.id,
        result: getBuilderWorkflowLabel(nextState),
        tone: nextState === "blocked" ? "amber" : nextState === "done" ? "mint" : "teal",
        detail: summarizeBuilderTaskStateChange(nextState, note),
        kind: "task.transition",
        agentId: "builder",
        sessionId: laneDetail.session?.id ?? undefined
      },
      ...laneDetail.recentAudits
    ].slice(0, 4),
    recentOperations: laneDetail.recentOperations
  };

  state.queueTaskDetails.set(taskId, queueTask);
  state.teamWorkflowLaneDetails.set("builder", updatedLaneDetail);
  state.auditEvents = updatedLaneDetail.recentAudits;
  state.teamWorkflow = {
    ...state.teamWorkflow,
    generatedAt: updatedAt,
    sourceNote: "builder lane 的 queue truth 已随状态推进实时刷新。",
    lanes: [
      {
        ...updatedLaneDetail,
        queueTasks: openQueueTasks
      }
    ],
    reviewBacklog,
    recentHandoffs: [recentHandoff],
    summary: {
      totalLanes: 1,
      inboxLanes: laneWorkflowState === "inbox" ? 1 : 0,
      doingLanes: laneWorkflowState === "doing" ? 1 : 0,
      blockedLanes: laneWorkflowState === "blocked" ? 1 : 0,
      reviewLanes: laneWorkflowState === "review" ? 1 : 0,
      doneLanes: laneWorkflowState === "done" ? 1 : 0,
      reviewBacklogCount: reviewBacklog.length,
      recentHandoffs: 1
    }
  };

  return queueTask;
}

export type ConsoleMockState = ReturnType<typeof createConsoleMockState>;

export function createConsoleMockState() {
  const agents = clone(seedAgents) as AgentRecord[];
  const sessions = clone(seedSessions) as SessionRecord[];
  const auditEvents = clone(seedAuditEvents) as AuditEvent[];
  const settingGroups = clone(seedSettingGroups) as SettingGroup[];
  const summary = clone(buildSystemSummary()) as SystemSummary;
  const operatorProfile: OperatorProfile = {
    name: "Ling",
    updatedAt: "2026-03-20 18:20"
  };
  const restartStrategy: RestartStrategy = {
    type: "systemd",
    serviceName: "openclaw.service",
    healthCheckTimeoutMs: 45_000,
    updatedAt: "2026-03-20 18:20"
  };
  const cliPathSettings: CliPathSettings = {
    cliPath: null,
    updatedAt: "2026-03-20 18:20"
  };
  const revisionSnapshots = new Map<string, { model: string; workspace: string }>([
    ["rev_rc_000", { model: "gpt-5.3", workspace: "/srv/openclaw/research-legacy" }],
    ["rev_rc_001", { model: "gpt-5.3", workspace: "/srv/openclaw/research" }],
    ["rev_ops_001", { model: "gpt-5.3-mini", workspace: "/srv/openclaw/ops" }],
    ["rev_pd_001", { model: "gpt-5.4", workspace: "/srv/openclaw/data" }]
  ]);
  const changeStates = new Map<string, AgentChangeState>([
    [
      "research-chief",
      {
        agentId: "research-chief",
        draft: {
          draftId: "draft_rc_001",
          baseRevisionId: "rev_rc_001",
          updatedAt: "2026-03-20T10:20:00.000Z",
          changes: {
            model: "gpt-5.4",
            workspace: "/srv/openclaw/research"
          }
        },
        revisions: [
          {
            revisionId: "rev_rc_000",
            label: "历史基线",
            source: "seed",
            createdAt: "2026-03-19T18:00:00.000Z"
          },
          {
            revisionId: "rev_rc_001",
            label: "当前线上版",
            source: "seed",
            createdAt: "2026-03-20T09:00:00.000Z"
          }
        ]
      }
    ],
    [
      "ops-watch",
      {
        agentId: "ops-watch",
        draft: null,
        revisions: [
          {
            revisionId: "rev_ops_001",
            label: "线上版本",
            source: "seed",
            createdAt: "2026-03-20T09:00:00.000Z"
          }
        ]
      }
    ],
    [
      "pandas-lab",
      {
        agentId: "pandas-lab",
        draft: null,
        revisions: [
          {
            revisionId: "rev_pd_001",
            label: "线上版本",
            source: "seed",
            createdAt: "2026-03-20T09:00:00.000Z"
          }
        ]
      }
    ]
  ]);
  const operations = new Map<string, OperationDetail>([
    [
      "op_seed_apply",
      createOperation({
        operationId: "op_seed_apply",
        type: "apply",
        status: "succeeded",
        summary: "研究总控的历史发布已经闭环。",
        nextStep: "observe",
        agentId: "research-chief",
        revisionId: "rev_rc_001"
      })
    ],
    [
      "op_failure_001",
      createOperation({
        operationId: "op_failure_001",
        type: "validate",
        status: "failed",
        summary: "流程守门员草稿校验失败。",
        nextStep: "fix-config",
        agentId: "workflow-gate"
      })
    ],
    [
      "op_failure_apply_001",
      createOperation({
        operationId: "op_failure_apply_001",
        type: "apply",
        status: "failed",
        summary: "研究总控配置应用失败。",
        nextStep: "fix-config",
        agentId: "research-chief",
        revisionId: "rev_rc_001"
      })
    ],
    [
      "op_failure_restart_001",
      createOperation({
        operationId: "op_failure_restart_001",
        type: "restart",
        status: "failed",
        summary: "研究总控重启流程失败。",
        nextStep: "manual-intervention",
        agentId: "research-chief"
      })
    ],
    [
      "op_audit_approval_001",
      createOperation({
        operationId: "op_audit_approval_001",
        type: "approval.resolve",
        status: "succeeded",
        summary: "数据实验室审批回写已完成。",
        nextStep: "observe",
        agentId: "pandas-lab",
        sessionId: "sess_pd_881"
      })
    ]
  ]);
  const agentMemoryById = new Map<string, AgentMemoryView>(
    agents.map((agent) => [
      agent.id,
      {
        agentId: agent.id,
        name: agent.name,
        sourceStatus: "partial",
        workingSummary: `${agent.name} 当前以值班闭环为主，重点是状态确认与后续动作。`,
        lastIndexedAt: "2026-03-20T10:18:00.000Z",
        openLoops: [],
        recentEpisodes: [],
        stableFacts: [],
        recentRecalls: [],
        sourceHealth: []
      }
    ])
  );
  const memoryOverview: MemoryOverview = {
    providerMode: "local_projection",
    status: "partial",
    counts: {
      agentsWithMemory: agents.length,
      openLoops: 3,
      episodes: 6,
      facts: 8,
      recalls: 2
    },
    sourceHealth: [],
    highlights: []
  };
  const memoryHealth: MemoryHealth = {
    providerMode: "local_projection",
    status: "partial",
    checkedAt: "2026-03-20T10:18:00.000Z",
    endpoint: null,
    note: "浏览器 E2E 使用 API mock，不接真实 Memory Hub。",
    probes: []
  };
  const pendingPromotions: MemoryPromotionListData = {
    providerMode: "local_projection",
    status: "partial",
    note: "浏览器 E2E 默认不接真实 promotion 列表。",
    items: []
  };
  const reviewedPromotions: MemoryPromotionListData = {
    providerMode: "local_projection",
    status: "partial",
    note: "浏览器 E2E 默认不接真实 reviewed promotion。",
    items: []
  };
  const promotionDetails = new Map<string, MemoryPromotionDetail>();
  const teamWorkflow = buildEmptyTeamWorkflow();
  const teamWorkflowLaneDetails = new Map<string, TeamWorkflowLaneDetail>();
  const queueTaskDetails = new Map<string, QueueTaskDetail>();
  const latestTeamSmokeResult: TeamSmokeLatestReport | null = null;
  const recentTeamSmokeReports: TeamSmokeReportSummary[] = [];
  const approvalSettings: ApprovalSettings = {
    updatedAt: "2026-03-20T10:19:00.000Z",
    templates: [
      {
        id: "approval_tpl_export_ok",
        label: "导出任务 · 已确认导出范围",
        scope: "导出任务",
        note: "已确认导出范围，允许继续执行。",
        usageCount: 3,
        updatedAt: "2026-03-20T10:19:00.000Z"
      },
      {
        id: "approval_tpl_restart_ok",
        label: "重启窗口 · 已确认恢复窗口",
        scope: "重启窗口",
        note: "已确认恢复窗口，允许继续执行。",
        usageCount: 2,
        updatedAt: "2026-03-20T10:19:00.000Z"
      }
    ],
    history: [
      {
        id: "approval_hist_seed_001",
        operationId: "op_seed_apply",
        sessionId: "sess_rc_120",
        sessionKey: "agent:research-chief:main",
        sessionTitle: "发布前验证草稿",
        agentId: "research-chief",
        agentName: "研究总控",
        actor: "Ling",
        decision: "approved",
        scope: "重启窗口",
        note: "已确认恢复窗口，允许继续执行。",
        summary: "已批准，范围：重启窗口，说明：已确认恢复窗口，允许继续执行。",
        createdAt: "2026-03-20T10:19:00.000Z"
      },
      {
        id: "approval_hist_seed_002",
        operationId: "op_seed_release_001",
        sessionId: "sess_ops_release_001",
        sessionKey: "agent:ops:release",
        sessionTitle: "发布前验证草稿",
        agentId: "ops",
        agentName: "流程守门员",
        actor: "Ling",
        decision: "rejected",
        scope: "发布窗口",
        note: "请先补齐回退方案，再继续执行。",
        summary: "已驳回，范围：发布窗口，说明：请先补齐回退方案，再继续执行。",
        createdAt: "2026-03-21T09:20:00.000Z"
      },
      {
        id: "approval_hist_seed_003",
        operationId: "op_seed_release_002",
        sessionId: "sess_ops_release_002",
        sessionKey: "agent:ops:release",
        sessionTitle: "灰度发布复核",
        agentId: "ops",
        agentName: "流程守门员",
        actor: "Ling",
        decision: "rejected",
        scope: "发布窗口",
        note: "请先补齐回退方案，再继续执行。",
        summary: "已驳回，范围：发布窗口，说明：请先补齐回退方案，再继续执行。",
        createdAt: "2026-03-22T09:20:00.000Z"
      },
      {
        id: "approval_hist_seed_004",
        operationId: "op_seed_cleanup_001",
        sessionId: "sess_pd_881",
        sessionKey: "agent:pandas-lab:main",
        sessionTitle: "导出审批阻塞",
        agentId: "pandas-lab",
        agentName: "数据实验室",
        actor: "Ling",
        decision: "rejected",
        scope: "通用阻塞",
        note: "默认先补充上下文，再决定是否继续。",
        summary: "已驳回，范围：通用阻塞，说明：默认先补充上下文，再决定是否继续。",
        createdAt: "2026-03-23T09:20:00.000Z"
      }
    ],
    rules: seedApprovalRules(),
    archivedRules: []
  };
  const consoleStreamMode: "live" | "fallback" = "live";

  const workflowGateFailureEvent = auditEvents.find(
    (event) => event.target === "workflow-gate" && event.result === "阻塞"
  );

  if (workflowGateFailureEvent) {
    workflowGateFailureEvent.operationId = "op_failure_001";
    workflowGateFailureEvent.kind = "agent.validate";
    workflowGateFailureEvent.agentId = "workflow-gate";
  }

  const approvalAuditEvent = auditEvents.find(
    (event) => event.target === "sess_pd_881" && event.result === "需人工处理"
  );

  if (approvalAuditEvent) {
    approvalAuditEvent.operationId = "op_audit_approval_001";
    approvalAuditEvent.kind = "session.approval";
    approvalAuditEvent.agentId = "pandas-lab";
    approvalAuditEvent.sessionId = "sess_pd_881";
    auditEvents.unshift({
      time: "09:56",
      title: "数据实验室审批回写",
      actor: "值班控制台",
      target: "sess_pd_881",
      result: "已处理",
      tone: "mint",
      detail: "审批已回写，等待会话继续执行。",
      operationId: "op_audit_approval_001",
      kind: "session.approval",
      agentId: "pandas-lab",
      sessionId: "sess_pd_881"
    });
  }

  return {
    agents,
    sessions,
    auditEvents,
    settingGroups,
    summary,
    operatorProfile,
    restartStrategy,
    cliPathSettings,
    revisionSnapshots,
    changeStates,
    operations,
    agentMemoryById,
    memoryOverview,
    memoryHealth,
    pendingPromotions,
    reviewedPromotions,
    promotionDetails,
    teamWorkflow,
    teamWorkflowLaneDetails,
    queueTaskDetails,
    latestTeamSmokeResult,
    recentTeamSmokeReports,
    approvalSettings,
    consoleStreamMode
  };
}

export function applyBuilderTeamConsoleScenario(
  state: ConsoleMockState,
  options?: {
    taskState?: QueueTaskState;
    blocker?: string | null;
  }
) {
  const taskState = options?.taskState ?? "review";
  const taskId = "TASK-2026-03-27-008-team-console-builder-e2e-smoke";
  const taskPath =
    `/Users/ling/.openclaw/company/queues/${
      taskState === "doing"
        ? "doing"
        : taskState === "blocked"
          ? "blocked"
          : taskState === "done"
            ? "done"
            : taskState === "inbox"
              ? "inbox"
              : "review"
    }/TASK-2026-03-27-008-team-console-builder-e2e-smoke.md`;
  const taskTitle = "补 Team Console 的 builder e2e smoke";
  const updatedAt = getBuilderTaskTimestamp(taskState);
  const blocker = getBuilderBlocker(taskState, options?.blocker);
  const builderAgent = {
    id: "builder",
    name: "Builder",
    role: "产品与交付",
    model: "gpt-5.4",
    workspace: "/Users/ling/.openclaw/workspaces/builder",
    status: "online-running" as const,
    draftState: "无草稿",
    summary: "当前正在把 Team Console 的 builder lane 关键路径固化成自动化 smoke。",
    lastSeen: "实时",
    owner: "Ling",
    desiredState: "保持 builder lane 的 queue truth、review 和 handoff 可稳定观测。",
    observedState:
      taskState === "blocked"
        ? "运行态稳定，但当前任务已显式进入阻塞。"
        : taskState === "done"
          ? "运行态稳定，当前任务已完成收口。"
          : taskState === "doing"
            ? "运行态稳定，当前任务正在进行中。"
            : "运行态稳定，当前任务已经进入 review。",
    releaseStage: "日常交付",
    restartPlan: "无需重启。",
    riskNote: "优先验证 current task、task detail 和 promotion surface 的联动。",
    recentSignals: [
      `builder lane 当前任务状态：${getBuilderWorkflowLabel(taskState)}。`,
      "Team Console 已接入 queue truth 和 task detail drill-down。",
      "promotion surface 已恢复可见，适合补自动化回归。"
    ]
  };
  const builderSession: SessionRecord = {
    id: "sess_builder_lane_001",
    sessionKey: "agent:builder:main",
    agentId: "builder",
    title: "builder lane 自动化回归",
    statusLabel: taskState === "done" ? "已完成" : "进行中",
    tone: "teal",
    startedAt: "今天 15:00",
    updatedAtMs: Date.parse(updatedAt),
    operator: "Ling",
    summary:
      taskState === "done"
        ? "builder lane 自动化已完成当前轮收口。"
        : "正在把 Team Console 的 builder 关键路径固化为 Playwright smoke。",
    messages: [
      {
        id: "builder_1",
        speaker: "operator",
        label: "值班控制台",
        body: "请把 builder lane 的当前任务、详情下钻和 promotion 可见性补成自动化 smoke。",
        meta: "15:00 · 人工输入"
      },
      {
        id: "builder_2",
        speaker: "assistant",
        label: "Builder",
        body: "我会先补 Team Workflow mock，再用 Playwright 跑 builder lane 关键路径。",
        meta: "15:01 · builder"
      }
    ],
    toolEvents: [
      {
        name: "playwright",
        result: "已准备",
        tone: "mint",
        detail: "浏览器回归脚本准备中，目标是 builder lane 的关键路径。"
      }
    ],
    guidance: [
      "先确认当前任务来自 queue truth，而不是旧模板会话。",
      "把 task detail drill-down 和 promotion surface 一起纳入自动化。",
      "完成后回到 review，再由 main 收口。"
    ]
  };
  const queueTask: QueueTaskDetail = {
    id: taskId,
    title: taskTitle,
    path: taskPath,
    state: taskState,
    owner: "builder",
    blocker,
    nextAction: getBuilderNextAction(taskState),
    detailPath: `/api/queue/tasks/${taskId}`,
    handoff: buildBuilderHandoff(taskTitle, taskState, updatedAt),
    updatedAt,
    stateHistory: [
      {
        entry: "inbox -> doing：builder 接手任务，先补 Team Workflow mock 和 queue task fixture。"
      },
      ...(taskState === "doing"
        ? []
        : [
            {
              entry:
                taskState === "blocked"
                  ? summarizeBuilderTaskStateChange("blocked", blocker)
                  : taskState === "done"
                    ? summarizeBuilderTaskStateChange("done")
                    : "doing -> review：builder smoke 已补齐，等待确认关键路径断言是否足够稳定。"
            }
          ])
    ],
    reviewNotes: [
      {
        entry: "确认 blocked reason 已不再显示旧模板污染，并能从 current task 打开详情。"
      }
    ],
    closeoutSummary:
      taskState === "done"
        ? {
            summary: "builder lane smoke 已完成自动化收口。",
            nextStep: "继续补队列任务状态推进自动化。",
            notes: ["done 状态下当前任务应从开放任务列表中移除。"]
          }
        : null
  };
  const pendingPromotion = {
    promotionKey: "promotion_builder_queue_truth",
    targetType: "agent",
    targetId: "builder",
    decision: "pending" as const,
    createdAt: "2026-03-27T15:16:00.000Z",
    originalEventType: "task_state_change",
    originalSource: "OpenClaw builder closeout",
    canonicalTarget: "Builder lane",
    canonicalId: "builder",
    decidedBy: null,
    decidedAt: null,
    comment: null,
    reviewSource: null
  };
  const reviewedPromotion = {
    promotionKey: "promotion_builder_handoff",
    targetType: "agent",
    targetId: "builder",
    decision: "approved" as const,
    createdAt: "2026-03-27T14:48:00.000Z",
    originalEventType: "handoff",
    originalSource: "Mission Control review",
    canonicalTarget: "Builder lane",
    canonicalId: "builder",
    decidedBy: "Ling",
    decidedAt: "2026-03-27T14:52:00.000Z",
    comment: "handoff 字段和 task detail 已对齐。",
    reviewSource: "team_console"
  };
  const laneDetailQueueTasks = [toLaneQueueTask(queueTask)];
  const openQueueTasks = laneDetailQueueTasks.filter((task) => task.state !== "done");
  const activeTask = selectBuilderPrimaryTask(openQueueTasks);
  const laneWorkflowState = getBuilderLaneWorkflowState(openQueueTasks);
  const laneBlocker =
    laneWorkflowState === "blocked" ? activeTask?.blocker ?? blocker : null;
  const reviewBacklog = buildBuilderReviewBacklog(
    laneWorkflowState,
    activeTask?.title ?? taskTitle,
    builderSession.id,
    activeTask?.id ?? taskId,
    pendingPromotion.promotionKey
  );
  const recentHandoff = {
    id: `handoff_builder_${taskState}`,
    kind: "task" as const,
    title: taskTitle,
    body: queueTask.handoff?.body ?? "当前任务已更新。",
    meta: queueTask.handoff?.meta ?? "任务文件",
    occurredAt: updatedAt,
    agentId: "builder",
    sessionId: builderSession.id
  };
  const auditEvent: AuditEvent = {
    id: `audit_builder_${taskState}`,
    time: updatedAt.slice(11, 16),
    occurredAt: updatedAt,
    title: `builder lane 状态更新为 ${getBuilderWorkflowLabel(taskState)}`,
    actor: "Builder",
    target: taskId,
    result: getBuilderWorkflowLabel(taskState),
    tone: taskState === "blocked" ? "amber" : taskState === "done" ? "mint" : "teal",
    detail: summarizeBuilderTaskStateChange(taskState, blocker),
    kind: "task.transition",
    agentId: "builder",
    sessionId: builderSession.id
  };
  const lane = {
    agentId: "builder",
    agentName: "Builder",
    role: "产品与交付",
    owner: "Ling",
    model: "gpt-5.4",
    workspace: "/Users/ling/.openclaw/workspaces/builder",
    status: "online-running" as const,
    workflowState: laneWorkflowState,
    workflowLabel: getBuilderWorkflowLabel(laneWorkflowState),
    blockedReason: laneBlocker,
    nextAction: activeTask?.nextAction ?? getBuilderNextAction(laneWorkflowState),
    recentHandoff,
    activeTask,
    queueTasks: openQueueTasks,
    session: {
      id: builderSession.id,
      title: builderSession.title,
      statusLabel: builderSession.statusLabel,
      summary: builderSession.summary,
      updatedAtMs: builderSession.updatedAtMs,
      operator: builderSession.operator
    },
    reviewBacklogCount: reviewBacklog.length,
    reviewBacklogRefs: reviewBacklog.map((item) => item.promotionKey ?? item.id),
    priorityScore: 92
  };
  const laneDetail: TeamWorkflowLaneDetail = {
    ...lane,
    queueTasks: laneDetailQueueTasks,
    reviewBacklog,
    recentAudits: [auditEvent],
    recentOperations: []
  };

  state.agents = [builderAgent];
  state.sessions = [builderSession];
  state.auditEvents = [auditEvent];
  state.agentMemoryById = new Map([
    [
      "builder",
      {
        agentId: "builder",
        name: "Builder",
        sourceStatus: "connected",
        workingSummary: "Builder 当前在推进 Team Console builder lane 自动化回归。",
        lastIndexedAt: updatedAt,
        openLoops: [
          {
            id: "builder_loop_001",
            title: "确认 builder lane 的自动化 smoke 覆盖 current task 和 promotion surface",
            status: "open",
            tone: "amber",
            owner: "builder",
            updatedAt,
            nextAction: "跑通 Team Console builder lane 的关键路径断言并确认 promotion 可见。",
            relatedEntities: []
          }
        ],
        recentEpisodes: [],
        stableFacts: [],
        recentRecalls: [],
        sourceHealth: []
      }
    ]
  ]);
  state.memoryOverview = {
    providerMode: "remote_hub",
    status: "connected",
    counts: {
      agentsWithMemory: 1,
      openLoops: 1,
      episodes: 4,
      facts: 5,
      recalls: 2
    },
    sourceHealth: [],
    highlights: [
      {
        id: "highlight_builder_queue_truth",
        tone: "teal",
        title: "Builder lane 当前任务来自 queue truth",
        detail: "当前任务、handoff 和 promotion 已围绕同一条 builder review 任务对齐。",
        actionLabel: "打开 Builder",
        actionTarget: "/agents/builder"
      }
    ]
  };
  state.memoryHealth = {
    providerMode: "remote_hub",
    status: "connected",
    checkedAt: updatedAt,
    endpoint: "http://127.0.0.1:8788",
    note: "浏览器 E2E 使用 mock 的 remote_hub 场景，用来验证 Team Console 关键路径。",
    probes: [
      {
        probeId: "memory_hub",
        label: "Memory Hub",
        status: "connected",
        detail: "mocked remote_hub ready",
        checkedAt: updatedAt,
        latencyMs: 12,
        target: "http://127.0.0.1:8788"
      }
    ]
  };
  state.pendingPromotions = {
    providerMode: "remote_hub",
    status: "connected",
    note: "Builder lane 有 1 条待审 promotion。",
    items: [pendingPromotion]
  };
  state.reviewedPromotions = {
    providerMode: "remote_hub",
    status: "connected",
    note: "Builder lane reviewed history 已同步。",
    items: [reviewedPromotion]
  };
  state.promotionDetails = new Map([
    [
      pendingPromotion.promotionKey,
      {
        ...pendingPromotion,
        provenance: {
          promotion: {
            stableKey: pendingPromotion.promotionKey,
            targetId: "builder"
          },
          trace: {
            sourceRef: taskPath,
            taskRef: taskId,
            artifactRefs: []
          }
        }
      }
    ],
    [
      reviewedPromotion.promotionKey,
      {
        ...reviewedPromotion,
        provenance: {
          promotion: {
            stableKey: reviewedPromotion.promotionKey,
            targetId: "builder"
          }
        }
      }
    ]
  ]);
  state.teamWorkflow = {
    generatedAt: updatedAt,
    sourceMode: "remote_hub",
    sourceStatus: "connected",
    sourceNote: "builder lane 已接入 queue truth、task detail 和 promotion review。",
    summary: {
      totalLanes: 1,
      inboxLanes: laneWorkflowState === "inbox" ? 1 : 0,
      doingLanes: laneWorkflowState === "doing" ? 1 : 0,
      blockedLanes: laneWorkflowState === "blocked" ? 1 : 0,
      reviewLanes: laneWorkflowState === "review" ? 1 : 0,
      doneLanes: laneWorkflowState === "done" ? 1 : 0,
      reviewBacklogCount: reviewBacklog.length,
      recentHandoffs: 1
    },
    lanes: [lane],
    reviewBacklog,
    recentHandoffs: [recentHandoff]
  };
  state.teamWorkflowLaneDetails = new Map([["builder", laneDetail]]);
  state.queueTaskDetails = new Map([[taskId, queueTask]]);
}

export function addBuilderSecondaryQueueTask(
  state: ConsoleMockState,
  options?: {
    taskState?: QueueTaskState;
  }
) {
  const laneDetail = state.teamWorkflowLaneDetails.get("builder");

  if (!laneDetail) {
    return;
  }

  const taskState = options?.taskState ?? "inbox";
  const taskId = "TASK-2026-03-27-009-builder-queue-followup";
  const updatedAt = "2026-03-27T15:14:30.000Z";
  const blocker = getBuilderBlocker(taskState, null);
  const taskTitle = "补 builder lane 的 queue 追踪补测";
  const queueTask: QueueTaskDetail = {
    id: taskId,
    title: taskTitle,
    path: `/Users/ling/.openclaw/company/queues/${taskState}/${taskId}.md`,
    state: taskState,
    owner: "builder",
    blocker,
    nextAction: getBuilderNextAction(taskState),
    detailPath: `/api/queue/tasks/${taskId}`,
    handoff: buildBuilderHandoff(taskTitle, taskState, updatedAt),
    updatedAt,
    stateHistory: [
      {
        entry: `inbox -> ${taskState} · Builder · 补充队列任务用于待办台快捷推进回归。`
      }
    ],
    reviewNotes: [],
    closeoutSummary: null
  };

  const laneDetailQueueTasks = [
    ...laneDetail.queueTasks.filter((task) => task.id !== taskId),
    toLaneQueueTask(queueTask)
  ].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  const openQueueTasks = laneDetailQueueTasks
    .filter((task) => task.state !== "done")
    .sort((left, right) => {
      const urgencyDelta =
        getBuilderTaskUrgencyScore(right.state) - getBuilderTaskUrgencyScore(left.state);

      if (urgencyDelta !== 0) {
        return urgencyDelta;
      }

      return right.updatedAt.localeCompare(left.updatedAt);
    });

  const activeTask = selectBuilderPrimaryTask(openQueueTasks);
  const laneWorkflowState = getBuilderLaneWorkflowState(openQueueTasks);
  const updatedLaneDetail: TeamWorkflowLaneDetail = {
    ...laneDetail,
    workflowState: laneWorkflowState,
    workflowLabel: getBuilderWorkflowLabel(laneWorkflowState),
    blockedReason:
      laneWorkflowState === "blocked" ? activeTask?.blocker ?? null : null,
    nextAction: activeTask?.nextAction ?? getBuilderNextAction(laneWorkflowState),
    activeTask,
    queueTasks: laneDetailQueueTasks
  };

  const nextLanes = state.teamWorkflow.lanes.some((lane) => lane.agentId === "builder")
    ? state.teamWorkflow.lanes.map((lane) =>
        lane.agentId === "builder"
          ? {
              ...updatedLaneDetail,
              queueTasks: openQueueTasks
            }
          : lane
      )
    : [
        {
          ...updatedLaneDetail,
          queueTasks: openQueueTasks
        }
      ];

  state.queueTaskDetails.set(taskId, queueTask);
  state.teamWorkflowLaneDetails.set("builder", updatedLaneDetail);
  state.teamWorkflow = {
    ...state.teamWorkflow,
    generatedAt: updatedAt,
    lanes: nextLanes,
    summary: {
      totalLanes: nextLanes.length,
      inboxLanes: nextLanes.filter((lane) => lane.workflowState === "inbox").length,
      doingLanes: nextLanes.filter((lane) => lane.workflowState === "doing").length,
      blockedLanes: nextLanes.filter((lane) => lane.workflowState === "blocked").length,
      reviewLanes: nextLanes.filter((lane) => lane.workflowState === "review").length,
      doneLanes: nextLanes.filter((lane) => lane.workflowState === "done").length,
      reviewBacklogCount: state.teamWorkflow.reviewBacklog.length,
      recentHandoffs: state.teamWorkflow.recentHandoffs.length
    }
  };
}

export function applyTeamSmokeLatestReportFixture(
  state: ConsoleMockState,
  options?: {
    status?: TeamSmokeLatestReport["status"];
  }
) {
  const reportStatus = options?.status ?? "failed";
  const lanes = state.teamWorkflow.lanes;
  const laneSnapshots =
    lanes.length > 0
      ? lanes
      : [
          {
            agentId: state.agents[0]?.id ?? "research-chief",
            agentName: state.agents[0]?.name ?? "研究总控",
            workflowState: "doing" as QueueTaskState,
            workflowLabel: "执行中",
            hasActiveTask: false,
            queueTaskCount: 0,
            reviewBacklogCount: 0
          }
        ];

  const laneResults = laneSnapshots.map((lane, index) => {
    const isFailedLane = reportStatus === "failed" && index === 0;

    return {
      lane: lane.agentId,
      status:
        reportStatus === "running"
          ? "running"
          : isFailedLane
            ? "failed"
            : "passed",
      step: "assert-lane-health",
      message: isFailedLane
        ? `${lane.agentName} lane 仍有阻塞。`
        : reportStatus === "running"
          ? `${lane.agentName} lane 正在检查中。`
          : `${lane.agentName} lane 检查通过。`,
      observation: {
        agentName: lane.agentName,
        workflowState: lane.workflowState,
        workflowLabel: lane.workflowLabel,
        hasActiveTask: "activeTask" in lane ? Boolean(lane.activeTask) : lane.hasActiveTask,
        queueTaskCount: "queueTasks" in lane ? lane.queueTasks.length : lane.queueTaskCount,
        reviewBacklogCount:
          "reviewBacklogCount" in lane ? lane.reviewBacklogCount : lane.reviewBacklogCount
      },
      observationError: ""
    } as TeamSmokeLatestReport["laneResults"][number];
  });

  const failedLane =
    reportStatus === "failed"
      ? laneResults.find((item) => item.status === "failed") ?? null
      : null;

  state.latestTeamSmokeResult = {
    reportPath:
      "/Users/ling/.openclaw/workspace/runtime/team-console-live-stack/multi-lane-smoke/last-report.json",
    startedAt: "2026-03-28T14:10:00.000Z",
    finishedAt: "2026-03-28T14:12:00.000Z",
    status: reportStatus,
    lanes: laneResults.map((item) => item.lane),
    skipBootstrap: true,
    databaseUrl: "postgresql://localhost:5432/openclaw",
    hubUrl: "http://127.0.0.1:8787",
    serverUrl: "http://127.0.0.1:8788",
    webUrl: "http://127.0.0.1:4173",
    bootstrap: {
      status: "skipped",
      message: "复用现有本地 stack。"
    },
    laneResults,
    failure: failedLane
      ? {
          lane: failedLane.lane,
          step: failedLane.step,
          message: failedLane.message
        }
      : null
  };
  state.recentTeamSmokeReports = [
    {
      reportPath: state.latestTeamSmokeResult.reportPath,
      startedAt: state.latestTeamSmokeResult.startedAt,
      finishedAt: state.latestTeamSmokeResult.finishedAt,
      status: state.latestTeamSmokeResult.status,
      lanes: state.latestTeamSmokeResult.lanes,
      failure: state.latestTeamSmokeResult.failure
    }
  ];
}

export async function installConsoleApiMocks(page: Page, state: ConsoleMockState) {
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const { pathname, searchParams } = url;
    const method = route.request().method();
    const body = route.request().postDataJSON?.() ?? {};

    if (pathname === "/api/console/stream" && method === "GET") {
      const events =
        state.consoleStreamMode === "fallback"
          ? [
              {
                type: "stream-status",
                state: "fallback"
              }
            ]
          : [
              {
                type: "stream-status",
                state: "live"
              }
            ];

      return route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: eventStream(events)
      });
    }

    if (pathname === "/api/system/summary" && method === "GET") {
      return route.fulfill({ json: ok("system_summary", state.summary) });
    }

    if (pathname === "/api/agents" && method === "GET") {
      return route.fulfill({ json: ok("agents", { items: state.agents }) });
    }

    if (pathname === "/api/sessions" && method === "GET") {
      return route.fulfill({ json: ok("sessions", { items: state.sessions }) });
    }

    if (pathname === "/api/audit" && method === "GET") {
      const page = Number(searchParams.get("page") ?? "1");
      const pageSize = Number(searchParams.get("pageSize") ?? "12");
      const query = (searchParams.get("query") ?? "").toLowerCase();
      const agentId = searchParams.get("agentId");
      const filtered = state.auditEvents.filter((event) => {
        if (agentId && event.agentId !== agentId && event.target !== agentId) {
          return false;
        }
        if (!query) {
          return true;
        }
        return JSON.stringify(event).toLowerCase().includes(query);
      });
      return route.fulfill({ json: ok("audit", paginate(filtered, page, pageSize)) });
    }

    if (pathname === "/api/operations" && method === "GET") {
      const page = Number(searchParams.get("page") ?? "1");
      const pageSize = Number(searchParams.get("pageSize") ?? "10");
      const query = (searchParams.get("query") ?? "").toLowerCase();
      const agentId = searchParams.get("agentId");
      const items = [...state.operations.values()]
        .sort((left, right) => right.operationId.localeCompare(left.operationId))
        .filter((operation) => {
          if (agentId && operation.agentId !== agentId) {
            return false;
          }
          if (!query) {
            return true;
          }
          return JSON.stringify(operation).toLowerCase().includes(query);
        });
      return route.fulfill({ json: ok("operations", paginate(items, page, pageSize)) });
    }

    if (pathname === "/api/settings/connectivity" && method === "GET") {
      return route.fulfill({
        json: ok("settings_connectivity", {
          groups: state.settingGroups
        })
      });
    }

    if (pathname === "/api/settings/restart-strategy" && method === "GET") {
      return route.fulfill({ json: ok("restart_strategy", state.restartStrategy) });
    }

    if (pathname === "/api/settings/restart-strategy" && method === "PATCH") {
      state.restartStrategy.type = body.type;
      state.restartStrategy.serviceName = body.serviceName;
      state.restartStrategy.command = body.command;
      state.restartStrategy.healthCheckTimeoutMs = body.healthCheckTimeoutMs;
      state.restartStrategy.updatedAt = "2026-03-20 18:30";
      return route.fulfill({ json: ok("restart_strategy_patch", state.restartStrategy) });
    }

    if (pathname === "/api/settings/cli-path" && method === "GET") {
      return route.fulfill({ json: ok("cli_path_settings", state.cliPathSettings) });
    }

    if (pathname === "/api/settings/cli-path" && method === "PATCH") {
      state.cliPathSettings.cliPath = body.cliPath;
      state.cliPathSettings.updatedAt = "2026-03-20 18:32";
      return route.fulfill({ json: ok("cli_path_settings_patch", state.cliPathSettings) });
    }

    if (pathname === "/api/settings/operator" && method === "GET") {
      return route.fulfill({ json: ok("operator_profile", state.operatorProfile) });
    }

    if (pathname === "/api/settings/operator" && method === "PATCH") {
      state.operatorProfile.name = body.name;
      state.operatorProfile.updatedAt = "2026-03-20 18:31";
      return route.fulfill({ json: ok("operator_profile_patch", state.operatorProfile) });
    }

    if (pathname === "/api/settings/approval" && method === "GET") {
      return route.fulfill({ json: ok("approval_settings", state.approvalSettings) });
    }

    if (pathname === "/api/settings/approval" && method === "PATCH") {
      const now = "2026-03-20T18:35:00.000Z";
      state.approvalSettings = {
        updatedAt: now,
        templates: (body.templates as Array<{
          id?: string;
          label: string;
          scope: string;
          note: string;
        }>).map((template, index) => ({
          id: template.id ?? `approval_tpl_patch_${index + 1}`,
          label: template.label,
          scope: template.scope,
          note: template.note,
          usageCount:
            state.approvalSettings.templates.find((item) => item.id === template.id)
              ?.usageCount ?? 0,
          updatedAt: now
        })),
        history: state.approvalSettings.history,
        rules: (
          (body.rules as Array<{
            id?: string;
            label: string;
            topic: ApprovalRule["topic"];
            decision: ApprovalRule["decision"];
            scope: string;
            note: string;
            usageCount?: number;
            lastMatchedAt?: string | null;
          }> | undefined) ?? state.approvalSettings.rules
        ).map((rule, index) => ({
          id: rule.id ?? `approval_rule_patch_${index + 1}`,
          label: rule.label,
          topic: rule.topic,
          decision: rule.decision,
          scope: rule.scope,
          note: rule.note,
          usageCount:
            state.approvalSettings.rules.find((item) => item.id === rule.id)?.usageCount ??
            rule.usageCount ??
            0,
          lastMatchedAt:
            state.approvalSettings.rules.find((item) => item.id === rule.id)?.lastMatchedAt ??
            rule.lastMatchedAt ??
            null,
          updatedAt: now
        })),
        archivedRules: (
          (body.archivedRules as Array<{
            id?: string;
            label: string;
            topic: ApprovalRule["topic"];
            decision: ApprovalRule["decision"];
            scope: string;
            note: string;
            usageCount?: number;
            lastMatchedAt?: string | null;
          }> | undefined) ?? state.approvalSettings.archivedRules ?? []
        ).map((rule, index) => ({
          id: rule.id ?? `approval_rule_archived_patch_${index + 1}`,
          label: rule.label,
          topic: rule.topic,
          decision: rule.decision,
          scope: rule.scope,
          note: rule.note,
          usageCount:
            state.approvalSettings.archivedRules?.find((item) => item.id === rule.id)
              ?.usageCount ??
            rule.usageCount ??
            0,
          lastMatchedAt:
            state.approvalSettings.archivedRules?.find((item) => item.id === rule.id)
              ?.lastMatchedAt ??
            rule.lastMatchedAt ??
            null,
          updatedAt: now
        }))
      };
      return route.fulfill({ json: ok("approval_settings_patch", state.approvalSettings) });
    }

    if (pathname === "/api/memory/overview" && method === "GET") {
      return route.fulfill({ json: ok("memory_overview", state.memoryOverview) });
    }

    if (pathname === "/api/memory/health" && method === "GET") {
      return route.fulfill({ json: ok("memory_health", state.memoryHealth) });
    }

    if (pathname === "/api/memory/promotions/pending" && method === "GET") {
      return route.fulfill({
        json: ok("memory_promotions_pending", state.pendingPromotions)
      });
    }

    if (pathname === "/api/memory/promotions/reviewed" && method === "GET") {
      return route.fulfill({
        json: ok("memory_promotions_reviewed", state.reviewedPromotions)
      });
    }

    if (
      pathname.startsWith("/api/memory/promotions/") &&
      pathname.endsWith("/review") &&
      method === "POST"
    ) {
      const promotionKey = decodeURIComponent(pathname.split("/")[4] ?? "");
      const current =
        state.promotionDetails.get(promotionKey) ??
        state.pendingPromotions.items.find((item) => item.promotionKey === promotionKey) ??
        null;

      if (!current) {
        return route.fulfill({
          status: 404,
          json: {
            message: "promotion not found"
          }
        });
      }

      const reviewed = {
        ...current,
        decision: body.decision,
        decidedBy: body.actor ?? "Ling",
        decidedAt: "2026-03-27T15:30:00.000Z",
        comment: typeof body.comment === "string" ? body.comment : current.comment
      };

      state.promotionDetails.set(promotionKey, {
        ...reviewed,
        provenance: state.promotionDetails.get(promotionKey)?.provenance ?? {}
      });
      state.pendingPromotions.items = state.pendingPromotions.items.filter(
        (item) => item.promotionKey !== promotionKey
      );
      state.reviewedPromotions.items = [
        reviewed,
        ...state.reviewedPromotions.items.filter((item) => item.promotionKey !== promotionKey)
      ];

      return route.fulfill({
        json: ok("memory_promotion_review", {
          promotionKey,
          targetType: current.targetType,
          targetId: current.targetId,
          previousDecision: current.decision,
          decision: reviewed.decision,
          outcome: "updated",
          decidedBy: reviewed.decidedBy,
          decidedAt: reviewed.decidedAt,
          comment: reviewed.comment
        })
      });
    }

    if (pathname.startsWith("/api/memory/promotions/") && method === "GET") {
      const promotionKey = decodeURIComponent(pathname.split("/")[4] ?? "");
      const detail =
        state.promotionDetails.get(promotionKey) ??
        state.reviewedPromotions.items.find((item) => item.promotionKey === promotionKey) ??
        state.pendingPromotions.items.find((item) => item.promotionKey === promotionKey) ??
        null;

      if (!detail) {
        return route.fulfill({
          status: 404,
          json: {
            message: "promotion not found"
          }
        });
      }

      return route.fulfill({
        json: ok(
          "memory_promotion_detail",
          "provenance" in detail ? detail : { ...detail, provenance: {} }
        )
      });
    }

    if (pathname === "/api/team/workflow" && method === "GET") {
      return route.fulfill({
        json: ok("team_workflow", state.teamWorkflow)
      });
    }

    if (pathname === "/api/team/smoke/latest" && method === "GET") {
      return route.fulfill({
        json: ok("team_smoke_latest", state.latestTeamSmokeResult)
      });
    }

    if (pathname === "/api/team/smoke/recent" && method === "GET") {
      return route.fulfill({
        json: ok("team_smoke_recent", state.recentTeamSmokeReports)
      });
    }

    if (pathname.startsWith("/api/team/workflow/") && method === "GET") {
      const agentId = decodeURIComponent(pathname.split("/")[4] ?? "");
      const laneDetail = state.teamWorkflowLaneDetails.get(agentId) ?? null;

      if (!laneDetail) {
        return route.fulfill({
          status: 404,
          json: {
            message: "team lane not found"
          }
        });
      }

      return route.fulfill({
        json: ok("team_workflow_lane", laneDetail)
      });
    }

    if (pathname.startsWith("/api/queue/tasks/") && !pathname.endsWith("/state") && method === "GET") {
      const taskId = decodeURIComponent(pathname.split("/")[4] ?? "");
      const task = state.queueTaskDetails.get(taskId) ?? null;

      if (!task) {
        return route.fulfill({
          status: 404,
          json: {
            message: "queue task not found"
          }
        });
      }

      return route.fulfill({
        json: ok("queue_task_detail", task)
      });
    }

    if (pathname.startsWith("/api/queue/tasks/") && pathname.endsWith("/state") && method === "PATCH") {
      const taskId = decodeURIComponent(pathname.split("/")[4] ?? "");
      const nextState = body.state as QueueTaskState | undefined;
      const note = typeof body.note === "string" ? body.note.trim() : "";

      if (!nextState) {
        return route.fulfill({
          status: 400,
          json: {
            message: "state is required"
          }
        });
      }

      if (nextState === "blocked" && !note) {
        return route.fulfill({
          status: 400,
          json: {
            message: "state=blocked 时阻塞备注必填。"
          }
        });
      }

      const task = updateBuilderScenarioTaskState(
        state,
        taskId,
        nextState,
        note || null
      );

      if (!task) {
        return route.fulfill({
          status: 404,
          json: {
            message: "queue task not found"
          }
        });
      }

      return route.fulfill({
        json: ok("queue_task_transition", task)
      });
    }

    if (pathname.startsWith("/api/agents/") && pathname.endsWith("/memory") && method === "GET") {
      const agentId = pathname.split("/")[3]!;
      return route.fulfill({
        json: ok("agent_memory", state.agentMemoryById.get(agentId) ?? null)
      });
    }

    if (pathname.startsWith("/api/memory/recalls/") && method === "GET") {
      return route.fulfill({
        status: 404,
        json: { message: "recall not found" }
      });
    }

    if (pathname.startsWith("/api/memory/search") && method === "GET") {
      return route.fulfill({
        json: ok("memory_search", {
          query: searchParams.get("q") ?? "",
          items: []
        })
      });
    }

    if (pathname.startsWith("/api/agents/") && pathname.endsWith("/change-state") && method === "GET") {
      const agentId = pathname.split("/")[3]!;
      const changeState = state.changeStates.get(agentId) ?? {
        agentId,
        draft: null,
        revisions: []
      };
      return route.fulfill({ json: ok("change_state", changeState) });
    }

    if (pathname.startsWith("/api/agents/") && pathname.includes("/revisions/") && method === "GET") {
      const parts = pathname.split("/");
      const agentId = parts[3]!;
      const revisionId = parts[5]!;
      const changeState = state.changeStates.get(agentId) ?? null;
      if (!changeState || !changeState.revisions.some((revision) => revision.revisionId === revisionId)) {
        return route.fulfill({
          status: 404,
          json: {
            message: "revision not found"
          }
        });
      }
      const detail = buildRevisionDetail(
        agentId,
        changeState.revisions,
        state.revisionSnapshots,
        revisionId
      );
      return route.fulfill({ json: ok("revision_detail", detail) });
    }

    if (pathname.startsWith("/api/agents/") && pathname.endsWith("/draft") && method === "PATCH") {
      const agentId = pathname.split("/")[3]!;
      const changeState = state.changeStates.get(agentId)!;
      changeState.draft = {
        draftId: "draft_rc_002",
        baseRevisionId: changeState.revisions[changeState.revisions.length - 1]!.revisionId,
        updatedAt: "2026-03-20T10:35:00.000Z",
        changes: body.changes
      };
      return route.fulfill({ json: ok("draft_patch", changeState) });
    }

    if (pathname.startsWith("/api/agents/") && pathname.endsWith("/validate") && method === "POST") {
      const agentId = pathname.split("/")[3]!;
      const changeState = state.changeStates.get(agentId) ?? null;
      const operationId =
        agentId === "workflow-gate" ? "op_validate_retry_001" : "op_validate_001";
      const result: AgentValidateResult = {
        operationId,
        valid: true,
        draftId: changeState?.draft?.draftId ?? null,
        baseRevisionId: changeState?.draft?.baseRevisionId ?? null,
        issues: [],
        warnings: []
      };
      state.operations.set(
        operationId,
        createOperation({
          operationId,
          type: "validate",
          status: "succeeded",
          summary: "草稿校验已重新执行。",
          nextStep: "diff",
          agentId
        })
      );
      return route.fulfill({ json: ok("validate", result) });
    }

    if (pathname.startsWith("/api/agents/") && pathname.endsWith("/diff") && method === "GET") {
      const agentId = pathname.split("/")[3]!;
      const changeState = state.changeStates.get(agentId)!;
      const draft = changeState.draft;
      const result: AgentDiffResult = {
        draftId: draft?.draftId ?? null,
        baseRevisionId: draft?.baseRevisionId ?? null,
        restartRequired: true,
        restartReason: "模型升级后建议做一次重启验证。",
        summary: {
          added: 0,
          changed: 2,
          removed: 0
        },
        changes: [
          {
            path: "model",
            kind: "changed",
            before: "gpt-5.3",
            after: draft?.changes.model ?? "gpt-5.4"
          },
          {
            path: "workspace",
            kind: "changed",
            before: "/srv/openclaw/research",
            after: draft?.changes.workspace ?? "/srv/openclaw/research"
          }
        ]
      };
      return route.fulfill({ json: ok("diff", result) });
    }

    if (pathname.startsWith("/api/agents/") && pathname.endsWith("/apply") && method === "POST") {
      const agentId = pathname.split("/")[3]!;
      const agent = state.agents.find((item) => item.id === agentId)!;
      const changeState = state.changeStates.get(agentId)!;
      const nextRevisionId = "rev_rc_002";
      const nextOperationId = "op_apply_002";
      agent.model = changeState.draft?.changes.model ?? agent.model;
      agent.workspace = changeState.draft?.changes.workspace ?? agent.workspace;
      agent.status = "pending-apply";
      agent.draftState = "已应用，待验证";
      agent.releaseStage = "应用完成，等待重启验证";
      agent.summary = "草稿已应用，等待执行重启并补验证。";
      state.revisionSnapshots.set(nextRevisionId, {
        model: agent.model,
        workspace: agent.workspace
      });
      changeState.revisions.push({
        revisionId: nextRevisionId,
        label: "值班台应用",
        source: "apply",
        createdAt: "2026-03-20T10:36:00.000Z"
      });
      changeState.draft = null;
      state.operations.set(
        nextOperationId,
        createOperation({
          operationId: nextOperationId,
          type: "apply",
          status: "succeeded",
          summary: "研究总控配置已应用完成。",
          nextStep: "restart",
          agentId,
          revisionId: nextRevisionId
        })
      );
      return route.fulfill({
        json: ok("apply", {
          operationId: nextOperationId,
          status: "succeeded",
          nextStep: "restart",
          revisionId: nextRevisionId,
          restartRequired: true
        })
      });
    }

    if (pathname.startsWith("/api/agents/") && pathname.endsWith("/restart") && method === "POST") {
      const agentId = pathname.split("/")[3]!;
      const operationId = "op_restart_001";
      state.operations.set(
        operationId,
        createOperation({
          operationId,
          type: "restart",
          status: "succeeded",
          summary: "研究总控重启流程已执行。",
          nextStep: "verify",
          agentId
        })
      );
      return route.fulfill({
        json: ok("restart", {
          operationId,
          status: "succeeded",
          restartType: state.restartStrategy.type,
          nextStep: "verify",
          message: "重启指令已发出"
        })
      });
    }

    if (pathname.startsWith("/api/agents/") && pathname.endsWith("/restart-verify") && method === "POST") {
      const agentId = pathname.split("/")[3]!;
      const operationId = "op_restart_verify_001";
      state.operations.set(
        operationId,
        createOperation({
          operationId,
          type: "restart",
          status: "succeeded",
          summary: "研究总控重启后验证已通过。",
          nextStep: "observe",
          agentId
        })
      );
      return route.fulfill({
        json: ok("restart_verify", {
          operationId,
          status: "succeeded",
          verdict: "pass",
          sessionId: "sess_verify_001",
          sessionKey: "agent:research-chief:verify",
          runId: "run_verify_001",
          responsePreview: "VERDICT: PASS",
          nextStep: "observe",
          message: "重启后验证已完成"
        })
      });
    }

    if (pathname.startsWith("/api/agents/") && pathname.endsWith("/rollback") && method === "POST") {
      const agentId = pathname.split("/")[3]!;
      const agent = state.agents.find((item) => item.id === agentId)!;
      const changeState = state.changeStates.get(agentId)!;
      const targetRevisionId = body.targetRevisionId as string;
      const targetRevision = changeState.revisions.find(
        (revision) => revision.revisionId === targetRevisionId
      )!;
      const targetSnapshot = state.revisionSnapshots.get(targetRevisionId)!;
      const operationId = "op_rollback_001";
      const nextRevisionId = "rev_rc_003";

      agent.model = targetSnapshot.model;
      agent.workspace = targetSnapshot.workspace;
      agent.summary = `已回滚到 ${targetRevisionId}，等待重新观察。`;
      agent.draftState = "回滚生成，待观察";
      agent.releaseStage = "回滚完成，待确认";
      agent.restartPlan = "回滚后建议补一个观察会话。";

      state.revisionSnapshots.set(nextRevisionId, {
        model: targetSnapshot.model,
        workspace: targetSnapshot.workspace
      });
      changeState.revisions.push({
        revisionId: nextRevisionId,
        label: `回滚：${body.reason ?? targetRevision.label}`,
        source: "rollback",
        createdAt: "2026-03-20T10:50:00.000Z"
      });
      changeState.draft = null;

      state.operations.set(
        operationId,
        createOperation({
          operationId,
          type: "rollback",
          status: "succeeded",
          summary: `已回滚到 ${targetRevisionId}。`,
          nextStep: "observe",
          agentId,
          revisionId: nextRevisionId
        })
      );

      state.auditEvents.unshift({
        time: "10:50",
        title: "执行修订回滚",
        actor: "值班控制台",
        target: agent.id,
        result: "已回滚",
        tone: "amber",
        detail: `已回滚到 ${targetRevisionId}，生成修订 ${nextRevisionId}。`,
        operationId,
        kind: "agent.rollback",
        agentId: agent.id
      });

      return route.fulfill({
        json: ok("rollback", {
          operationId,
          status: "succeeded",
          revisionId: nextRevisionId,
          targetRevisionId
        })
      });
    }

    if (pathname.startsWith("/api/sessions/") && pathname.endsWith("/approval") && method === "POST") {
      const sessionId = pathname.split("/")[3]!;
      const session = state.sessions.find((item) => item.id === sessionId)!;
      const decision = body.decision as SessionApprovalDecision;
      const scope = normalizeApprovalText(body.scope as string | undefined);
      const note = normalizeApprovalText(body.note as string | undefined);
      const now = "2026-03-20T10:40:00.000Z";
      session.messages.push({
        id: `approval_${decision}`,
        speaker: "operator",
        label: "值班审批",
        body:
          decision === "approved"
            ? "【值班审批】本次受阻动作已批准继续执行。"
            : "【值班审批】本次受阻动作未获批准，请不要继续执行被阻止的动作。",
        meta: "10:40 · 值班台"
      });
      const approvalTemplate: ApprovalTemplate = {
        id: `approval_tpl_${decision}`,
        label: buildApprovalTemplateLabel(scope, note),
        scope,
        note,
        usageCount: 1,
        updatedAt: now
      };
      const approvalHistoryEntry: ApprovalHistoryEntry = {
        id: `approval_hist_${decision}`,
        operationId: `op_approval_${decision}`,
        sessionId,
        sessionKey: session.sessionKey,
        sessionTitle: session.title,
        agentId: session.agentId,
        agentName:
          state.agents.find((agent) => agent.id === session.agentId)?.name ?? session.agentId,
        actor: "Ling",
        decision,
        scope,
        note,
        summary: buildApprovalHistorySummary(decision, scope, note),
        createdAt: now
      };
      state.approvalSettings = {
        updatedAt: now,
        templates: upsertApprovalTemplate(state.approvalSettings.templates, approvalTemplate),
        history: appendApprovalHistory(state.approvalSettings.history, approvalHistoryEntry),
        rules: state.approvalSettings.rules,
        archivedRules: state.approvalSettings.archivedRules
      };
      const operationId = `op_approval_${decision}`;
      state.operations.set(
        operationId,
        createOperation({
          operationId,
          type: "approval.resolve",
          status: "succeeded",
          summary: `审批已${decision === "approved" ? "批准" : "驳回"}。`,
          nextStep: "observe",
          agentId: session.agentId,
          sessionId
        })
      );
      return route.fulfill({
        json: ok("approval", {
          sessionId,
          sessionKey: session.sessionKey,
          runId: "run_approval_001",
          status: "ok",
          decision,
          operationId,
          message: decision === "approved" ? "审批已批准回写" : "审批已驳回回写"
        })
      });
    }

    if (pathname.startsWith("/api/sessions/") && pathname.endsWith("/stream") && method === "GET") {
      const sessionId = pathname.split("/")[3]!;
      return route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: eventStream([
          {
            type: "stream-status",
            state: "live"
          },
          {
            type: "session",
            sessionId,
            updatedAtMs: Date.now()
          }
        ])
      });
    }

    if (pathname.startsWith("/api/operations/") && method === "GET" && !pathname.endsWith("/stream")) {
      const operationId = pathname.split("/")[3]!;
      const operation =
        state.operations.get(operationId) ??
        createOperation({
          operationId,
          type: "apply",
          status: "succeeded",
          summary: "操作已完成。",
          nextStep: "observe"
        });

      return route.fulfill({
        json: ok("operation", operation)
      });
    }

    if (pathname.startsWith("/api/operations/") && pathname.endsWith("/stream") && method === "GET") {
      const operationId = pathname.split("/")[3]!;
      return route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: eventStream([
          {
            type: "stream-status",
            state: "live"
          },
          {
            type: "operation",
            operation: state.operations.get(operationId) ??
              createOperation({
                operationId,
                type: "apply",
                status: "succeeded",
                summary: "操作已完成。",
                nextStep: "observe"
              })
          }
        ])
      });
    }

    return route.fulfill({
      status: 404,
      json: {
        message: `Unhandled mock route: ${method} ${pathname}`
      }
    });
  });
}
