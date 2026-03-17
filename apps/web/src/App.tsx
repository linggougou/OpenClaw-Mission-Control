import { useEffect, useState } from "react";
import {
  agentStatuses,
  type AgentStatus,
  SessionStreamEventSchema,
  type SystemSummary as SystemSummaryData
} from "@openclaw-mission-control/shared";
import {
  applyAgentDraft as requestApplyAgentDraft,
  abortSessionRun as requestAbortSessionRun,
  getAgents,
  getAgentChangeState as requestGetAgentChangeState,
  getAgentDraftDiff as requestGetAgentDraftDiff,
  getAuditEvents,
  getOperationDetail as requestGetOperationDetail,
  getRestartStrategy as requestGetRestartStrategy,
  getSessions,
  getSettingsConnectivity,
  getSystemSummary,
  patchAgentDraft as requestPatchAgentDraft,
  restartAgent as requestRestartAgent,
  rollbackAgentRevision as requestRollbackAgentRevision,
  sendSessionMessage as requestSendSessionMessage,
  startNewSession as requestStartNewSession,
  updateRestartStrategy as requestUpdateRestartStrategy,
  validateAgentDraft as requestValidateAgentDraft
} from "./api";

type ViewKey =
  | "command-deck"
  | "agents"
  | "agent-detail"
  | "sessions"
  | "audit"
  | "settings";
type Tone = "teal" | "amber" | "rust" | "mint" | "dark";
type StatusFilter = AgentStatus | "all";

type AgentRecord = {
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

type SessionMessage = {
  id: string;
  speaker: "operator" | "assistant" | "tool";
  label: string;
  body: string;
  meta: string;
};

type SessionRecord = {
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

type PendingSessionRun = {
  runId: string;
  sessionId: string;
  sessionKey: string;
  sentMessage: string;
  baselineUpdatedAtMs: number;
  startedAtMs: number;
};

type SessionStreamState = "connecting" | "live" | "fallback" | "offline";

type LiveSessionOutput = {
  runId: string;
  state: "delta" | "final" | "aborted" | "error";
  text: string;
  errorMessage?: string;
  stopReason?: string;
};

type AgentDraftChanges = {
  model?: string | undefined;
  workspace?: string | undefined;
};

type AgentDraftState = {
  draftId: string;
  baseRevisionId: string;
  updatedAt: string;
  changes: AgentDraftChanges;
};

type AgentRevisionSummary = {
  revisionId: string;
  label: string;
  source: "seed" | "sync" | "apply" | "rollback";
  createdAt: string;
};

type AgentChangeState = {
  agentId: string;
  draft: AgentDraftState | null;
  revisions: AgentRevisionSummary[];
};

type AgentValidationIssue = {
  path: string;
  severity: "error" | "warn";
  message: string;
};

type AgentValidateResult = {
  valid: boolean;
  draftId: string | null;
  baseRevisionId: string | null;
  issues: AgentValidationIssue[];
  warnings: AgentValidationIssue[];
};

type AgentDiffResult = {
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

type AuditEvent = {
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

type OperationStepStatus = "queued" | "running" | "succeeded" | "failed" | "cancelled";

type OperationDetail = {
  operationId: string;
  type:
    | "draft.patch"
    | "validate"
    | "apply"
    | "restart"
    | "rollback"
    | "chat.send"
    | "chat.abort"
    | "session.new";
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

type AuditKindFilter = "all" | "config" | "session" | "system";
type AuditResultFilter = "all" | "succeeded" | "attention" | "failed";

type RestartStrategyType = "manual" | "systemd" | "custom_command";

type RestartStrategy = {
  type: RestartStrategyType;
  serviceName?: string | undefined;
  command?: string | undefined;
  healthCheckTimeoutMs: number;
  updatedAt: string;
};

type IncidentItem = {
  id: string;
  level: string;
  tone: Tone;
  title: string;
  target: string;
  owner: string;
  age: string;
  nextAction: string;
};

type WatchItem = {
  agentId: string;
  focus: string;
  tone: Tone;
  heartbeat: string;
  owner: string;
};

type SettingGroup = {
  title: string;
  copy: string;
  items: {
    label: string;
    value: string;
    tone: Tone;
    detail: string;
  }[];
};

const statusMeta: Record<
  AgentStatus,
  {
    label: string;
    tone: Tone;
    description: string;
  }
> = {
  "online-idle": {
    label: "在线 / 空闲",
    tone: "mint",
    description: "连接正常，等待下一条操作命令。"
  },
  "online-running": {
    label: "在线 / 运行中",
    tone: "teal",
    description: "正在处理会话、工具调用或后台任务。"
  },
  degraded: {
    label: "降级",
    tone: "amber",
    description: "仍可访问，但运行态或策略边界需要关注。"
  },
  disconnected: {
    label: "断开连接",
    tone: "rust",
    description: "当前没有可信的实时信号。"
  },
  restarting: {
    label: "重启中",
    tone: "amber",
    description: "服务刚刚发布或重启，等待恢复确认。"
  },
  "pending-apply": {
    label: "待应用",
    tone: "amber",
    description: "期望配置已经改变，但运行态尚未跟上。"
  },
  "config-error": {
    label: "配置错误",
    tone: "rust",
    description: "草稿或当前配置未通过校验。"
  }
};

const viewMeta: Record<
  ViewKey,
  {
    eyebrow: string;
    title: string;
    description: string;
  }
> = {
  "command-deck": {
    eyebrow: "控制台总览",
    title: "指挥台",
    description: "先看系统健康度、待处理动作和当前会话。"
  },
  agents: {
    eyebrow: "智能体运营",
    title: "智能体",
    description: "按状态筛选智能体，并进入详情和关联会话。"
  },
  "agent-detail": {
    eyebrow: "单体钻取",
    title: "智能体详情",
    description: "聚焦单个智能体的配置、风险和当前动作。"
  },
  sessions: {
    eyebrow: "会话与运行态",
    title: "聊天与会话",
    description: "在运营工作流内查看对话、工具事件和人工干预点。"
  },
  audit: {
    eyebrow: "可追溯性",
    title: "审计时间线",
    description: "查看最近操作、重启结果和阻塞链路。"
  },
  settings: {
    eyebrow: "环境与护栏",
    title: "设置",
    description: "确认接线状态、护栏与恢复策略。"
  }
};

const navItems: Array<{
  id: ViewKey;
  short: string;
  label: string;
}> = [
  {
    id: "command-deck",
    short: "指",
    label: "指挥台"
  },
  {
    id: "agents",
    short: "智",
    label: "智能体"
  },
  {
    id: "sessions",
    short: "会",
    label: "聊天与会话"
  },
  {
    id: "audit",
    short: "审",
    label: "审计"
  },
  {
    id: "settings",
    short: "设",
    label: "设置"
  }
];

const agents: AgentRecord[] = [
  {
    id: "research-chief",
    name: "研究总控",
    role: "跨团队研究编排",
    model: "gpt-5.4",
    workspace: "/srv/openclaw/research",
    status: "pending-apply",
    draftState: "已验证，待应用",
    summary: "模型升级和工具扩容都已准备完成，等待发布窗口执行应用与重启。",
    lastSeen: "12 秒前",
    owner: "策略平台主管",
    desiredState: "目标配置已切换到 `gpt-5.4`，并新增 image 工具与更严格的审批边界。",
    observedState: "运行态仍停留在旧模型和旧工具集，尚未完成重启后的恢复确认。",
    releaseStage: "校验通过，等待应用",
    restartPlan: "需要重启，建议在低峰期执行并立刻发送验证会话。",
    riskNote: "应用后需要立刻做多工具验证，避免旧运行态继续承接任务。",
    recentSignals: [
      "最近一次草稿校验通过，无 schema 错误。",
      "存在 1 个待处理发布动作和 1 条待跟进验证项。",
      "关联会话仍在使用旧运行态，说明前后状态尚未对齐。"
    ],
    pendingDiff: [
      "  model: gpt-5.3",
      "- tools: [web, shell]",
      "+ tools: [web, shell, image]",
      "- approval_mode: manual",
      "+ approval_mode: policy-gated",
      "- max_context_tokens: 64000",
      "+ max_context_tokens: 96000"
    ]
  },
  {
    id: "ops-watch",
    name: "运维观察员",
    role: "系统健康巡检",
    model: "gpt-5.3-mini",
    workspace: "/srv/openclaw/ops",
    status: "online-running",
    draftState: "无草稿",
    summary: "正在汇总周度运维复盘，工具调用与会话流都处于健康状态。",
    lastSeen: "实时",
    owner: "平台值班",
    desiredState: "保持当前模型与工具集，优先保证稳定性。",
    observedState: "运行状态稳定，最近 24 小时无异常重启。",
    releaseStage: "无需操作",
    restartPlan: "无需重启。",
    riskNote: "把它作为健康基线，异常时优先对比网关、工具和会话延迟。",
    recentSignals: [
      "网关事件连续，延迟稳定在 40ms 左右。",
      "最近 3 个工具调用均成功返回。",
      "当前存在 1 个进行中的运营会话。"
    ]
  },
  {
    id: "support-scout",
    name: "支持侦察员",
    role: "工单预分类",
    model: "gpt-5.3-mini",
    workspace: "/srv/openclaw/support",
    status: "online-idle",
    draftState: "仅草稿，未校验",
    summary: "工作区调整已保存，但还没有进入验证步骤。",
    lastSeen: "39 秒前",
    owner: "客户成功团队",
    desiredState: "把资料索引切换到新的支持知识库目录。",
    observedState: "线上仍运行旧工作区，没有读到最新目录配置。",
    releaseStage: "草稿阶段",
    restartPlan: "可能需要重启，取决于知识库装载方式。",
    riskNote: "切换知识库前先确认目录权限和索引是否已经准备完成。",
    recentSignals: [
      "草稿存在，但未触发校验。",
      "最近一次会话结束于 4 分钟前。",
      "当前无待审批工具动作。"
    ],
    pendingDiff: [
      "  workspace: /srv/openclaw/support",
      "- docs_root: /srv/kb/support-v1",
      "+ docs_root: /srv/kb/support-v2"
    ]
  },
  {
    id: "pandas-lab",
    name: "数据实验室",
    role: "数据导出与分析",
    model: "gpt-5.4",
    workspace: "/srv/openclaw/data",
    status: "degraded",
    draftState: "无草稿",
    summary: "导出工具调用被审批策略阻塞，当前需要人工确认后继续。",
    lastSeen: "8 秒前",
    owner: "数据分析组",
    desiredState: "保持当前配置，但需要放通本次审批中的导出动作。",
    observedState: "运行态可用，单次任务被工具边界拦截。",
    releaseStage: "等待人工审批",
    restartPlan: "无需重启。",
    riskNote: "审批未放行前不要重复导出，避免生成多份不一致文件。",
    recentSignals: [
      "会话 `sess_pd_881` 停在审批边界。",
      "最近 1 次导出动作被策略阻断。",
      "模型和上下文窗口均保持正常。"
    ]
  },
  {
    id: "design-desk",
    name: "设计台",
    role: "视觉产出协调",
    model: "gpt-5.4",
    workspace: "/srv/openclaw/design",
    status: "restarting",
    draftState: "已应用，待验证",
    summary: "服务刚完成重启，目前等待首轮自检消息来确认恢复。",
    lastSeen: "2 分钟前",
    owner: "品牌设计组",
    desiredState: "启用新的样式模板和图像工具配额。",
    observedState: "进程已拉起，但尚未收到重启后的首条运行信号。",
    releaseStage: "重启后验证",
    restartPlan: "重启已发出，等待会话验证。",
    riskNote: "首条验证信号未到达前，不宜继续下发依赖图像工具的任务。",
    recentSignals: [
      "systemd 已回报重启成功。",
      "尚未发送重启后的验证会话。",
      "审计中缺少最终验收结论。"
    ]
  },
  {
    id: "finance-sentry",
    name: "财务哨兵",
    role: "成本与预算巡检",
    model: "gpt-5.3-mini",
    workspace: "/srv/openclaw/finance",
    status: "disconnected",
    draftState: "无草稿",
    summary: "最近一次可信信号中断，当前需要确认服务是否仍在线。",
    lastSeen: "17 分钟前",
    owner: "财务运营",
    desiredState: "维持稳定巡检，无配置变化。",
    observedState: "实时信号缺失，无法确认会话与成本采集是否仍正常。",
    releaseStage: "等待恢复连接",
    restartPlan: "若服务已停止，需要手动恢复或补上自动重启策略。",
    riskNote: "心跳中断超过 15 分钟，先确认进程、网关和采集链路。",
    recentSignals: [
      "最近 3 次心跳采样为空。",
      "当前没有可用的实时会话列表。",
      "最后一次成功同步发生在 17 分钟前。"
    ]
  },
  {
    id: "workflow-gate",
    name: "流程守门员",
    role: "审批与策略路由",
    model: "gpt-5.4",
    workspace: "/srv/openclaw/policy",
    status: "config-error",
    draftState: "校验失败",
    summary: "当前草稿缺少必填策略字段，无法进入应用流程。",
    lastSeen: "1 分钟前",
    owner: "流程平台",
    desiredState: "增加新审批规则并按 workspace 维度细分。",
    observedState: "草稿在校验阶段被拦截，线上运行态未受影响。",
    releaseStage: "需要修复配置",
    restartPlan: "修复前不应重启。",
    riskNote: "缺少 `default_owner` 时审批规则不会生效，必须先补齐字段。",
    recentSignals: [
      "缺失字段：`approval.policy.default_owner`。",
      "错误发生在草稿层，没有污染线上配置。",
      "需要补一份更可读的校验摘要。"
    ],
    pendingDiff: [
      "  approval:",
      "    policy:",
      "-     default_owner: \"\"",
      "+     default_owner: \"platform-oncall\""
    ]
  }
];

const releaseQueue: Array<{
  title: string;
  tone: Tone;
  badge: string;
  detail: string;
}> = [
  {
    title: "研究总控",
    tone: "amber",
    badge: "待应用",
    detail: "模型升级到 `gpt-5.4`，并新增 image 工具，预计发布后需要重启。"
  },
  {
    title: "支持侦察员",
    tone: "dark",
    badge: "仅草稿",
    detail: "工作区目录切换已保存，但还未完成校验与 diff 预览。"
  },
  {
    title: "设计台",
    tone: "amber",
    badge: "待验证",
    detail: "重启已经成功发出，但还没有收到首轮会话自检结果。"
  }
];

const systemSignals: Array<{
  label: string;
  value: string;
  tone: Tone;
  note: string;
}> = [
  {
    label: "Gateway",
    value: "已连接",
    tone: "mint",
    note: "最近一次网关心跳正常。"
  },
  {
    label: "服务健康",
    value: "稳定",
    tone: "mint",
    note: "当前只有 1 个重启后验证尚未闭合。"
  },
  {
    label: "配置状态",
    value: "2 个待处理",
    tone: "amber",
    note: "研究总控待应用，支持侦察员停留在草稿阶段。"
  },
  {
    label: "恢复策略",
    value: "systemd + 手动回退",
    tone: "teal",
    note: "systemd 为默认策略，异常时切回人工恢复。"
  }
];

const sessions: SessionRecord[] = [
  {
    id: "sess_ops_204",
    sessionKey: "agent:ops-watch:main",
    agentId: "ops-watch",
    title: "周度运维复盘",
    statusLabel: "进行中",
    tone: "teal",
    startedAt: "今天 10:12",
    updatedAtMs: 1760004720000,
    operator: "平台值班",
    summary: "正在汇总本周告警、重启记录与发布结果，适合作为班次交接依据。",
    messages: [
      {
        id: "ops_1",
        speaker: "operator",
        label: "值班工程师",
        body: "请整理过去 7 天的服务异常、重启动作和待跟进事项，输出给今天的例会。",
        meta: "10:12 · 人工输入"
      },
      {
        id: "ops_2",
        speaker: "assistant",
        label: "运维观察员",
        body: "我先汇总健康度、重启结果和仍未关闭的跟进项，然后补充需要人工确认的风险点。",
        meta: "10:12 · 流式响应"
      },
      {
        id: "ops_3",
        speaker: "tool",
        label: "tool: log_search",
        body: "检索到 2 次异常重启、1 次配置应用、3 条待关闭告警。",
        meta: "10:13 · 工具事件"
      },
      {
        id: "ops_4",
        speaker: "assistant",
        label: "运维观察员",
        body: "初步结论：设计台重启成功但未做重启后验证；财务哨兵断连超过 15 分钟，需要优先恢复实时信号。",
        meta: "10:13 · 汇总完成"
      }
    ],
    toolEvents: [
      {
        name: "log_search",
        result: "成功",
        tone: "mint",
        detail: "读取过去 7 天日志摘要，并按环境聚合异常事件。"
      },
      {
        name: "service_status",
        result: "成功",
        tone: "mint",
        detail: "确认设计台已重启成功，仍缺少验证会话。"
      }
    ],
    guidance: [
      "优先补发设计台的验证会话，闭合重启链路。",
      "把财务哨兵的断连升级到指挥台首页的高风险卡片。",
      "交接前确认复盘摘要已经同步给平台值班。"
    ]
  },
  {
    id: "sess_pd_881",
    sessionKey: "agent:pandas-lab:main",
    agentId: "pandas-lab",
    title: "导出审批阻塞",
    statusLabel: "等待审批",
    tone: "rust",
    startedAt: "今天 09:55",
    updatedAtMs: 1760003700000,
    operator: "数据分析组",
    summary: "这条会话停在工具策略边界，需要值班人员决定是否放行。",
    messages: [
      {
        id: "pd_1",
        speaker: "operator",
        label: "数据分析师",
        body: "请导出上周订单漏斗和退款数据，准备下午的复盘材料。",
        meta: "09:55 · 人工输入"
      },
      {
        id: "pd_2",
        speaker: "assistant",
        label: "数据实验室",
        body: "我已准备生成导出文件，但当前策略要求人工审批后才能访问对应目录。",
        meta: "09:55 · 阻塞提示"
      },
      {
        id: "pd_3",
        speaker: "tool",
        label: "tool: export_csv",
        body: "动作被策略拦截：需要 `data-export` 范围的人工批准。",
        meta: "09:55 · 策略边界"
      }
    ],
    toolEvents: [
      {
        name: "export_csv",
        result: "被阻塞",
        tone: "rust",
        detail: "当前策略要求人工批准后才能访问导出目录。"
      }
    ],
    guidance: [
      "先确认导出范围与审批责任人，再决定是否放行。",
      "如果驳回，补充阻塞原因并通知数据分析组。",
      "审批完成后回到会话确认导出结果与文件落点。"
    ]
  },
  {
    id: "sess_rc_120",
    sessionKey: "agent:research-chief:main",
    agentId: "research-chief",
    title: "发布前验证草稿",
    statusLabel: "待应用",
    tone: "amber",
    startedAt: "今天 10:28",
    updatedAtMs: 1760005680000,
    operator: "策略平台主管",
    summary: "围绕研究总控的升级草稿做发布前验证，当前结论是可以进入应用窗口。",
    messages: [
      {
        id: "rc_1",
        speaker: "operator",
        label: "策略平台主管",
        body: "请确认这次模型升级是否会影响当前周报编排任务，并给出发布后验证建议。",
        meta: "10:28 · 人工输入"
      },
      {
        id: "rc_2",
        speaker: "assistant",
        label: "研究总控",
        body: "升级主要影响图像工具和上下文窗口。建议应用后立即执行一次多工具联动的验证任务，检查输出质量和审批策略。",
        meta: "10:29 · 验证建议"
      }
    ],
    toolEvents: [
      {
        name: "config_diff_preview",
        result: "成功",
        tone: "mint",
        detail: "已对比模型、工具和上下文窗口配置差异。"
      }
    ],
    guidance: [
      "发布动作与验证动作最好共用一个操作编号。",
      "需要在应用完成后补一个重启后验证步骤。",
      "发布窗口结束前确认新模型和工具集都已生效。"
    ]
  }
];

const auditEvents: AuditEvent[] = [
  {
    time: "10:42",
    title: "研究总控草稿完成验证",
    actor: "策略平台主管",
    target: "research-chief",
    result: "待应用",
    tone: "amber",
    detail: "diff 预览和校验均通过，已进入发布窗口待执行状态。"
  },
  {
    time: "10:18",
    title: "设计台发起重启",
    actor: "系统",
    target: "design-desk",
    result: "等待验证",
    tone: "amber",
    detail: "systemd 返回成功，但还没有收到重启后的首条验证会话。"
  },
  {
    time: "09:55",
    title: "数据导出动作触发审批阻塞",
    actor: "数据实验室",
    target: "sess_pd_881",
    result: "需人工处理",
    tone: "rust",
    detail: "导出工具访问目录时被策略拦截，需要人工批准。"
  },
  {
    time: "09:40",
    title: "财务哨兵实时心跳中断",
    actor: "Gateway",
    target: "finance-sentry",
    result: "断连",
    tone: "rust",
    detail: "连续三次采样未命中，当前无法确认会话和成本巡检状态。"
  },
  {
    time: "09:12",
    title: "流程守门员草稿校验失败",
    actor: "配置校验器",
    target: "workflow-gate",
    result: "阻塞",
    tone: "rust",
    detail: "缺少 `approval.policy.default_owner`，因此不能创建 revision。"
  }
];

const incidentQueue: IncidentItem[] = [
  {
    id: "inc_001",
    level: "P1",
    tone: "rust",
    title: "财务哨兵实时断连",
    target: "finance-sentry",
    owner: "平台值班",
    age: "17 分钟",
    nextAction: "确认进程状态并恢复心跳"
  },
  {
    id: "inc_002",
    level: "P1",
    tone: "rust",
    title: "数据实验室导出被审批阻塞",
    target: "sess_pd_881",
    owner: "数据分析组",
    age: "49 分钟",
    nextAction: "决定是否批准导出动作"
  },
  {
    id: "inc_003",
    level: "P2",
    tone: "amber",
    title: "设计台重启后缺少验证会话",
    target: "design-desk",
    owner: "品牌设计组",
    age: "24 分钟",
    nextAction: "补发 post-restart 验证"
  },
  {
    id: "inc_004",
    level: "P2",
    tone: "amber",
    title: "研究总控待应用窗口未处理",
    target: "research-chief",
    owner: "策略平台主管",
    age: "18 分钟",
    nextAction: "确认窗口后执行应用"
  }
];

const watchList: WatchItem[] = [
  {
    agentId: "research-chief",
    focus: "待应用配置与重启验证",
    tone: "amber",
    heartbeat: "12 秒前",
    owner: "策略平台主管"
  },
  {
    agentId: "pandas-lab",
    focus: "审批阻塞中的导出动作",
    tone: "rust",
    heartbeat: "8 秒前",
    owner: "数据分析组"
  },
  {
    agentId: "design-desk",
    focus: "重启后未完成恢复验证",
    tone: "amber",
    heartbeat: "2 分钟前",
    owner: "品牌设计组"
  },
  {
    agentId: "workflow-gate",
    focus: "草稿校验失败需修复字段",
    tone: "rust",
    heartbeat: "1 分钟前",
    owner: "流程平台"
  }
];

const settingGroups: SettingGroup[] = [
  {
    title: "环境接线",
    copy: "保持入口、环境标识和读取链路可见，排障时先看这组。",
    items: [
      {
        label: "Gateway 地址",
        value: "ws://127.0.0.1:18789",
        tone: "amber",
        detail: "当前通过网关汇总心跳；异常时先检查连接和认证。"
      },
      {
        label: "环境标识",
        value: "local-primary",
        tone: "mint",
        detail: "当前值班对象为本地主环境，跨环境操作前先确认目标。"
      },
      {
        label: "会话读路径",
        value: "只读",
        tone: "dark",
        detail: "当前只用于查看会话记录和状态，不在这里直接执行写入动作。"
      }
    ]
  },
  {
    title: "安全护栏",
    copy: "高风险动作默认保守处理，先确认边界再执行。",
    items: [
      {
        label: "草稿校验",
        value: "人工复核",
        tone: "amber",
        detail: "修改审批规则或模型前，先检查必填字段、责任人和范围。"
      },
      {
        label: "审批边界",
        value: "按策略阻塞",
        tone: "mint",
        detail: "导出、写文件等高风险动作默认需要人工确认。"
      },
      {
        label: "高风险写操作",
        value: "默认关闭",
        tone: "dark",
        detail: "应用、重启和批量改写不在会话里直接执行。"
      }
    ]
  },
  {
    title: "重启与恢复",
    copy: "所有恢复动作都要有默认策略、人工兜底和验证闭环。",
    items: [
      {
        label: "推荐策略",
        value: "systemd",
        tone: "mint",
        detail: "常规恢复优先走 `systemd`，失败后再转人工。"
      },
      {
        label: "手动回退",
        value: "已要求",
        tone: "amber",
        detail: "异常时需要明确命令、顺序和责任人。"
      },
      {
        label: "恢复验证",
        value: "必须补齐",
        tone: "amber",
        detail: "每次重启后都要补一条验证会话与结果记录。"
      }
    ]
  }
];

const healthyStatuses: AgentStatus[] = ["online-idle", "online-running"];

function toneClassName(tone: Tone) {
  return `tone-chip ${tone}`;
}

function diffLineClassName(line: string) {
  if (line.startsWith("+")) {
    return "diff-line add";
  }

  if (line.startsWith("-")) {
    return "diff-line remove";
  }

  return "diff-line context";
}

function StatusChip({ status }: { status: AgentStatus }) {
  const meta = statusMeta[status];

  return <span className={toneClassName(meta.tone)}>{meta.label}</span>;
}

function ToneChip({ tone, label }: { tone: Tone; label: string }) {
  return <span className={toneClassName(tone)}>{label}</span>;
}

function getSessionStreamMeta(state: SessionStreamState) {
  switch (state) {
    case "live":
      return {
        tone: "mint" as const,
        label: "增量流在线",
        shortLabel: "在线"
      };
    case "fallback":
      return {
        tone: "amber" as const,
        label: "轮询同步",
        shortLabel: "轮询"
      };
    case "connecting":
      return {
        tone: "amber" as const,
        label: "增量流连接中",
        shortLabel: "连接中"
      };
    default:
      return {
        tone: "dark" as const,
        label: "会话流离线",
        shortLabel: "离线"
      };
  }
}

function getLiveOutputMeta(output: LiveSessionOutput) {
  switch (output.state) {
    case "delta":
      return {
        title: "智能体正在输出",
        note: "增量流"
      };
    case "final":
      return {
        title: "智能体已完成本轮输出",
        note: output.stopReason ? `结束原因：${output.stopReason}` : "等待正式记录同步"
      };
    case "aborted":
      return {
        title: "当前回合已停止",
        note: output.stopReason ? `结束原因：${output.stopReason}` : "运行已中止"
      };
    default:
      return {
        title: "当前回合返回错误",
        note: output.errorMessage ?? "请稍后查看审计和会话正式记录"
      };
  }
}

function getAuditEventKey(event: AuditEvent) {
  return (
    event.id ??
    event.operationId ??
    [event.time, event.title, event.target, event.result].join("|")
  );
}

function classifyAuditKind(kind?: string): Exclude<AuditKindFilter, "all"> {
  if (!kind) {
    return "system";
  }

  if (kind.startsWith("agent.")) {
    return "config";
  }

  if (kind.startsWith("chat.") || kind.startsWith("session.")) {
    return "session";
  }

  return "system";
}

function classifyAuditResult(event: AuditEvent): Exclude<AuditResultFilter, "all"> {
  const normalizedResult = event.result.toLowerCase();

  if (event.tone === "rust" || normalizedResult.includes("失败")) {
    return "failed";
  }

  if (
    event.tone === "amber" ||
    normalizedResult.includes("未通过") ||
    normalizedResult.includes("待")
  ) {
    return "attention";
  }

  return "succeeded";
}

function getOperationStatusMeta(status: OperationStepStatus) {
  switch (status) {
    case "queued":
      return {
        tone: "dark" as const,
        label: "排队中"
      };
    case "running":
      return {
        tone: "teal" as const,
        label: "运行中"
      };
    case "failed":
      return {
        tone: "rust" as const,
        label: "失败"
      };
    case "cancelled":
      return {
        tone: "amber" as const,
        label: "已取消"
      };
    default:
      return {
        tone: "mint" as const,
        label: "成功"
      };
  }
}

function getRestartStrategyLabel(type: RestartStrategyType) {
  switch (type) {
    case "systemd":
      return "systemd";
    case "custom_command":
      return "自定义命令";
    default:
      return "人工重启";
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<ViewKey>("command-deck");
  const [selectedAgentId, setSelectedAgentId] = useState<string>("research-chief");
  const [selectedSessionId, setSelectedSessionId] = useState<string>("sess_ops_204");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [summaryData, setSummaryData] = useState<SystemSummaryData | null>(null);
  const [agentData, setAgentData] = useState<AgentRecord[]>([]);
  const [sessionData, setSessionData] = useState<SessionRecord[]>([]);
  const [auditData, setAuditData] = useState<AuditEvent[]>([]);
  const [settingData, setSettingData] = useState<SettingGroup[]>([]);
  const [restartStrategy, setRestartStrategy] = useState<RestartStrategy | null>(null);
  const [restartTypeInput, setRestartTypeInput] =
    useState<RestartStrategyType>("manual");
  const [restartServiceInput, setRestartServiceInput] = useState("");
  const [restartCommandInput, setRestartCommandInput] = useState("");
  const [restartTimeoutInput, setRestartTimeoutInput] = useState("45");
  const [isSavingRestartStrategy, setIsSavingRestartStrategy] = useState(false);
  const [restartStrategyError, setRestartStrategyError] = useState<string | null>(null);
  const [restartStrategyNotice, setRestartStrategyNotice] = useState<string | null>(null);
  const [isRestartingAgent, setIsRestartingAgent] = useState(false);
  const [restartActionError, setRestartActionError] = useState<string | null>(null);
  const [restartActionNotice, setRestartActionNotice] = useState<string | null>(null);
  const [auditKindFilter, setAuditKindFilter] = useState<AuditKindFilter>("all");
  const [auditResultFilter, setAuditResultFilter] =
    useState<AuditResultFilter>("all");
  const [auditTargetQuery, setAuditTargetQuery] = useState("");
  const [selectedAuditEventKey, setSelectedAuditEventKey] = useState<string | null>(
    null
  );
  const [selectedOperationDetail, setSelectedOperationDetail] =
    useState<OperationDetail | null>(null);
  const [isLoadingOperationDetail, setIsLoadingOperationDetail] = useState(false);
  const [operationDetailError, setOperationDetailError] = useState<string | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [composerMessage, setComposerMessage] = useState("");
  const [composerError, setComposerError] = useState<string | null>(null);
  const [composerNotice, setComposerNotice] = useState<string | null>(null);
  const [isSubmittingMessage, setIsSubmittingMessage] = useState(false);
  const [isAbortingRun, setIsAbortingRun] = useState(false);
  const [isCreatingSession, setIsCreatingSession] = useState(false);
  const [sessionStreamState, setSessionStreamState] =
    useState<SessionStreamState>("offline");
  const [liveSessionOutputs, setLiveSessionOutputs] = useState<
    Record<string, LiveSessionOutput>
  >({});
  const [agentChangeState, setAgentChangeState] = useState<AgentChangeState | null>(null);
  const [agentDraftModel, setAgentDraftModel] = useState("");
  const [agentDraftWorkspace, setAgentDraftWorkspace] = useState("");
  const [agentDraftNotice, setAgentDraftNotice] = useState<string | null>(null);
  const [agentDraftError, setAgentDraftError] = useState<string | null>(null);
  const [agentValidateResult, setAgentValidateResult] =
    useState<AgentValidateResult | null>(null);
  const [agentDiffResult, setAgentDiffResult] = useState<AgentDiffResult | null>(null);
  const [latestOperationId, setLatestOperationId] = useState<string | null>(null);
  const [isLoadingAgentChangeState, setIsLoadingAgentChangeState] = useState(false);
  const [isSavingAgentDraft, setIsSavingAgentDraft] = useState(false);
  const [isValidatingAgentDraft, setIsValidatingAgentDraft] = useState(false);
  const [isDiffingAgentDraft, setIsDiffingAgentDraft] = useState(false);
  const [isApplyingAgentDraft, setIsApplyingAgentDraft] = useState(false);
  const [isRollingBackAgentDraft, setIsRollingBackAgentDraft] = useState(false);
  const [pendingSessionRuns, setPendingSessionRuns] = useState<
    Record<string, PendingSessionRun>
  >({});

  async function loadConsoleData(options?: { refresh?: boolean }) {
    const isManualRefresh = options?.refresh ?? false;

    if (isManualRefresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }

    try {
      setLoadError(null);

      const [
        nextSummary,
        nextAgents,
        nextSessions,
        nextAudit,
        nextSettings,
        nextRestartStrategy
      ] =
        await Promise.all([
          getSystemSummary(),
          getAgents(),
          getSessions(),
          getAuditEvents(),
          getSettingsConnectivity(),
          requestGetRestartStrategy()
        ]);

      setSummaryData(nextSummary);
      setAgentData(nextAgents);
      setSessionData(nextSessions);
      setAuditData(nextAudit);
      setSettingData(nextSettings);
      setRestartStrategy(nextRestartStrategy);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "控制台数据同步失败。");
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }

  async function loadAgentChangeWorkflow(
    agentId: string,
    options?: { silent?: boolean }
  ) {
    if (!options?.silent) {
      setIsLoadingAgentChangeState(true);
    }

    try {
      const state = await requestGetAgentChangeState(agentId);
      setAgentChangeState(state);
      return state;
    } finally {
      if (!options?.silent) {
        setIsLoadingAgentChangeState(false);
      }
    }
  }

  useEffect(() => {
    void loadConsoleData();
  }, []);

  useEffect(() => {
    if (agentData.length === 0) {
      return;
    }

    if (!agentData.some((agent) => agent.id === selectedAgentId)) {
      setSelectedAgentId(agentData[0]!.id);
    }
  }, [agentData, selectedAgentId]);

  useEffect(() => {
    if (sessionData.length === 0) {
      return;
    }

    if (!sessionData.some((session) => session.id === selectedSessionId)) {
      const firstSession = sessionData[0]!;
      setSelectedSessionId(firstSession.id);
      setSelectedAgentId(firstSession.agentId);
    }
  }, [sessionData, selectedSessionId]);

  useEffect(() => {
    setComposerMessage("");
    setComposerError(null);
    setComposerNotice(null);
  }, [selectedSessionId]);

  useEffect(() => {
    if (!selectedAgentId) {
      return;
    }

    setLatestOperationId(null);
    setRestartActionError(null);
    setRestartActionNotice(null);
    setAgentDraftError(null);
    setAgentDraftNotice(null);
    setAgentValidateResult(null);
    setAgentDiffResult(null);

    void loadAgentChangeWorkflow(selectedAgentId).catch((error) => {
      setAgentDraftError(
        error instanceof Error ? error.message : "读取智能体草稿状态失败。"
      );
    });
  }, [selectedAgentId]);

  const agents = agentData;
  const sessions = sessionData;
  const auditEvents = auditData;
  const settingGroups = settingData;
  const systemSignals = summaryData?.systemSignals ?? [];
  const incidentQueue = summaryData?.incidentQueue ?? [];
  const watchList = summaryData?.watchList ?? [];
  const releaseQueue = summaryData?.releaseQueue ?? [];
  const isBootstrapping = isLoading && !summaryData;

  const defaultAgent = agents[0] ?? null;
  const defaultSession = sessions[0] ?? null;
  const selectedAgent =
    agents.find((agent) => agent.id === selectedAgentId) ?? defaultAgent;
  const selectedSession =
    sessions.find((session) => session.id === selectedSessionId) ?? defaultSession;
  const filteredAgents =
    statusFilter === "all"
      ? agents
      : agents.filter((agent) => agent.status === statusFilter);

  const statusCounts = {
    all: agents.length,
    ...Object.fromEntries(
      agentStatuses.map((status) => [
        status,
        agents.filter((agent) => agent.status === status).length
      ])
    )
  } as Record<StatusFilter, number>;

  const healthyCount = agents.filter((agent) =>
    healthyStatuses.includes(agent.status)
  ).length;
  const attentionCount = agents.length - healthyCount;
  const firstSession = sessions[0] ?? null;
  const firstAttentionAgent =
    agents.find((agent) => !healthyStatuses.includes(agent.status)) ?? agents[0] ?? null;
  const firstIncident = incidentQueue[0] ?? null;
  const currentPendingRun = selectedSession
    ? pendingSessionRuns[selectedSession.id] ?? null
    : null;
  const activeLiveOutput = selectedSession
    ? liveSessionOutputs[selectedSession.id] ?? null
    : null;
  const selectedAgentChangeState =
    selectedAgent && agentChangeState?.agentId === selectedAgent.id
      ? agentChangeState
      : null;
  const normalizedAuditQuery = auditTargetQuery.trim().toLowerCase();
  const filteredAuditEvents = auditEvents.filter((event) => {
    const kindMatch =
      auditKindFilter === "all" ||
      classifyAuditKind(event.kind) === auditKindFilter;

    if (!kindMatch) {
      return false;
    }

    const resultMatch =
      auditResultFilter === "all" ||
      classifyAuditResult(event) === auditResultFilter;

    if (!resultMatch) {
      return false;
    }

    if (!normalizedAuditQuery) {
      return true;
    }

    const haystack = [
      event.title,
      event.target,
      event.actor,
      event.detail,
      event.operationId ?? "",
      event.kind ?? ""
    ]
      .join(" ")
      .toLowerCase();

    return haystack.includes(normalizedAuditQuery);
  });
  const selectedAuditEvent =
    filteredAuditEvents.find((event) => getAuditEventKey(event) === selectedAuditEventKey) ??
    filteredAuditEvents[0] ??
    null;

  const topbarMeta = viewMeta[activeView];
  const topbarTitle =
    activeView === "agent-detail" && selectedAgent
      ? `${selectedAgent.name} · ${topbarMeta.title}`
      : topbarMeta.title;
  const topbarDescription =
    activeView === "agent-detail" && selectedAgent
      ? `当前选中 ${selectedAgent.id}，优先核对期望态、观察态和待处理动作。`
      : topbarMeta.description;

  useEffect(() => {
    if (!selectedAgent) {
      return;
    }

    const draftChanges = selectedAgentChangeState?.draft?.changes;
    setAgentDraftModel(draftChanges?.model ?? selectedAgent.model);
    setAgentDraftWorkspace(draftChanges?.workspace ?? selectedAgent.workspace);
  }, [
    selectedAgent?.id,
    selectedAgent?.model,
    selectedAgent?.workspace,
    selectedAgentChangeState?.draft?.draftId,
    selectedAgentChangeState?.draft?.updatedAt
  ]);

  useEffect(() => {
    if (!restartStrategy) {
      return;
    }

    setRestartTypeInput(restartStrategy.type);
    setRestartServiceInput(restartStrategy.serviceName ?? "");
    setRestartCommandInput(restartStrategy.command ?? "");
    setRestartTimeoutInput(
      `${Math.max(5, Math.floor(restartStrategy.healthCheckTimeoutMs / 1000))}`
    );
  }, [restartStrategy?.updatedAt]);

  useEffect(() => {
    if (filteredAuditEvents.length === 0) {
      setSelectedAuditEventKey(null);
      setSelectedOperationDetail(null);
      setOperationDetailError(null);
      return;
    }

    const hasSelected = filteredAuditEvents.some(
      (event) => getAuditEventKey(event) === selectedAuditEventKey
    );

    if (!hasSelected) {
      setSelectedAuditEventKey(getAuditEventKey(filteredAuditEvents[0]!));
    }
  }, [filteredAuditEvents, selectedAuditEventKey]);

  useEffect(() => {
    const operationId = selectedAuditEvent?.operationId;

    if (!operationId) {
      setSelectedOperationDetail(null);
      setOperationDetailError(null);
      setIsLoadingOperationDetail(false);
      return;
    }

    let isCancelled = false;
    setIsLoadingOperationDetail(true);
    setOperationDetailError(null);

    void requestGetOperationDetail(operationId)
      .then((detail) => {
        if (isCancelled) {
          return;
        }

        setSelectedOperationDetail(detail);
      })
      .catch((error) => {
        if (isCancelled) {
          return;
        }

        setSelectedOperationDetail(null);
        setOperationDetailError(
          error instanceof Error ? error.message : "读取操作流水失败。"
        );
      })
      .finally(() => {
        if (!isCancelled) {
          setIsLoadingOperationDetail(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [selectedAuditEvent?.operationId]);

  const openTarget = (target: string) => {
    const relatedAgent = agents.find((agent) => agent.id === target);

    if (relatedAgent) {
      setSelectedAgentId(relatedAgent.id);
      setActiveView("agent-detail");
      return;
    }

    const relatedSession = sessions.find((session) => session.id === target);

    if (relatedSession) {
      setSelectedSessionId(relatedSession.id);
      setSelectedAgentId(relatedSession.agentId);
      setActiveView("sessions");
    }
  };

  useEffect(() => {
    if (!selectedSession) {
      setSessionStreamState("offline");
      return;
    }

    setSessionStreamState("connecting");

    const stream = new EventSource(`/api/sessions/${selectedSession.id}/stream`);

    stream.onopen = () => {
      setSessionStreamState("connecting");
    };

    stream.onmessage = (event) => {
      try {
        const parsed = SessionStreamEventSchema.safeParse(JSON.parse(event.data));

        if (!parsed.success) {
          setSessionStreamState("fallback");
          return;
        }

        const payload = parsed.data;

        if (payload.type === "stream-status") {
          setSessionStreamState(payload.state);
          return;
        }

        if (payload.type === "chat" && payload.sessionId === selectedSession.id) {
          setLiveSessionOutputs((current) => ({
            ...current,
            [payload.sessionId]: {
              runId: payload.runId,
              state: payload.state,
              text:
                payload.text ??
                current[payload.sessionId]?.text ??
                (payload.state === "error"
                  ? payload.errorMessage ?? ""
                  : payload.state === "aborted"
                    ? "当前回合已中止。"
                    : ""),
              ...(payload.errorMessage ? { errorMessage: payload.errorMessage } : {}),
              ...(payload.stopReason ? { stopReason: payload.stopReason } : {})
            }
          }));

          if (payload.state === "error") {
            setComposerError(payload.errorMessage ?? "当前回合执行失败。");
          } else if (payload.state === "aborted") {
            setComposerNotice("当前回合已经停止，正在同步正式记录。");
          } else if (payload.state === "final") {
            setComposerNotice("当前回合已完成，正在同步正式记录。");
          }

          return;
        }

        if (payload.type === "session" && payload.sessionId === selectedSession.id) {
          void loadConsoleData({ refresh: true }).finally(() => {
            setLiveSessionOutputs((current) => {
              if (!current[payload.sessionId]) {
                return current;
              }

              const nextOutputs = { ...current };
              delete nextOutputs[payload.sessionId];
              return nextOutputs;
            });
          });
          return;
        }

        if (payload.type === "removed") {
          setSessionStreamState("offline");
          setLiveSessionOutputs((current) => {
            if (!current[payload.sessionId]) {
              return current;
            }

            const nextOutputs = { ...current };
            delete nextOutputs[payload.sessionId];
            return nextOutputs;
          });
          return;
        }

        if (payload.type === "error") {
          setSessionStreamState("fallback");
          setComposerError(payload.message);
        }
      } catch {
        setSessionStreamState("fallback");
      }
    };

    stream.onerror = () => {
      setSessionStreamState("connecting");
    };

    return () => {
      stream.close();
      setSessionStreamState("offline");
    };
  }, [selectedSession?.id]);

  useEffect(() => {
    const nextPendingRuns = { ...pendingSessionRuns };
    let hasChanges = false;
    let nextNotice: string | null = null;

    for (const [sessionId, pendingRun] of Object.entries(pendingSessionRuns)) {
      const session = sessionData.find((item) => item.id === sessionId);

      if (!session) {
        delete nextPendingRuns[sessionId];
        hasChanges = true;
        continue;
      }

      const lastMessage = session.messages[session.messages.length - 1];
      const hasFreshOutput =
        session.updatedAtMs > pendingRun.baselineUpdatedAtMs &&
        (lastMessage
          ? lastMessage.speaker !== "operator" ||
            lastMessage.body.trim() !== pendingRun.sentMessage.trim()
          : false);

      if (hasFreshOutput || session.statusLabel === "已中断") {
        delete nextPendingRuns[sessionId];
        hasChanges = true;

        if (sessionId === selectedSessionId) {
          nextNotice = hasFreshOutput
            ? "当前会话已收到新的智能体输出。"
            : "当前回合已经停止。";
        }
      }
    }

    if (hasChanges) {
      setPendingSessionRuns(nextPendingRuns);
    }

    if (nextNotice) {
      setComposerNotice(nextNotice);
    }
  }, [pendingSessionRuns, selectedSessionId, sessionData]);

  const handleSendMessage = async () => {
    if (!selectedSession) {
      return;
    }

    const message = composerMessage.trim();

    if (!message) {
      setComposerError("请输入要发送到当前会话的内容。");
      return;
    }

    setIsSubmittingMessage(true);
    setComposerError(null);
    setComposerNotice(null);

    try {
      const result = await requestSendSessionMessage(selectedSession.id, {
        message
      });

      setPendingSessionRuns((current) => ({
        ...current,
        [selectedSession.id]: {
          runId: result.runId,
          sessionId: selectedSession.id,
          sessionKey: result.sessionKey,
          sentMessage: message,
          baselineUpdatedAtMs: selectedSession.updatedAtMs,
          startedAtMs: Date.now()
        }
      }));
      setComposerMessage("");
      setComposerNotice(
        result.operationId
          ? `消息已提交，已写入审计：${result.operationId}`
          : "消息已提交，控制台会继续刷新当前会话。"
      );
      await loadConsoleData({ refresh: true });
    } catch (error) {
      setComposerError(error instanceof Error ? error.message : "发送会话消息失败。");
    } finally {
      setIsSubmittingMessage(false);
    }
  };

  const handleAbortRun = async () => {
    if (!selectedSession || !currentPendingRun) {
      setComposerError("当前没有可中止的运行。");
      return;
    }

    setIsAbortingRun(true);
    setComposerError(null);
    setComposerNotice(null);

    try {
      const result = await requestAbortSessionRun(
        selectedSession.id,
        currentPendingRun.runId
      );

      setPendingSessionRuns((current) => {
        const nextRuns = { ...current };
        delete nextRuns[selectedSession.id];
        return nextRuns;
      });
      setComposerNotice(
        result.operationId
          ? `已记录中止操作：${result.operationId}`
          : result.aborted
            ? "已向 Gateway 发出中止请求。"
            : "当前回合已经结束，无需中止。"
      );
      await loadConsoleData({ refresh: true });
    } catch (error) {
      setComposerError(error instanceof Error ? error.message : "中止会话失败。");
    } finally {
      setIsAbortingRun(false);
    }
  };

  const handleStartNewSession = async () => {
    if (!selectedSession) {
      return;
    }

    setIsCreatingSession(true);
    setComposerError(null);
    setComposerNotice(null);

    try {
      const result = await requestStartNewSession(selectedSession.id);
      setPendingSessionRuns((current) => {
        const nextRuns = { ...current };
        delete nextRuns[selectedSession.id];
        return nextRuns;
      });
      await loadConsoleData({ refresh: true });
      setSelectedSessionId(result.sessionId);
      setComposerMessage("");
      setComposerNotice(
        result.operationId
          ? `已经开始新会话，已写入审计：${result.operationId}`
          : "已经开始新会话，当前上下文已切到新的 session。"
      );
    } catch (error) {
      setComposerError(error instanceof Error ? error.message : "开始新会话失败。");
    } finally {
      setIsCreatingSession(false);
    }
  };

  const openAgentSession = (agentId: string) => {
    const relatedSession = sessions.find((session) => session.agentId === agentId);

    if (relatedSession) {
      setSelectedSessionId(relatedSession.id);
    }

    setSelectedAgentId(agentId);
    setActiveView("sessions");
  };

  const buildDraftChangesFromForm = () => {
    if (!selectedAgent) {
      return null;
    }

    const normalizedModel = agentDraftModel.trim();
    const normalizedWorkspace = agentDraftWorkspace.trim();

    return {
      ...(normalizedModel !== selectedAgent.model ? { model: normalizedModel } : {}),
      ...(normalizedWorkspace !== selectedAgent.workspace
        ? { workspace: normalizedWorkspace }
        : {})
    } satisfies AgentDraftChanges;
  };

  const persistDraftFromForm = async () => {
    if (!selectedAgent) {
      return null;
    }

    const changes = buildDraftChangesFromForm();

    if (!changes || Object.keys(changes).length === 0) {
      setAgentDraftNotice("当前草稿与运行态一致，无需保存。");
      setAgentDraftError(null);
      return selectedAgentChangeState;
    }

    const baseRevisionId =
      selectedAgentChangeState?.draft?.baseRevisionId ??
      selectedAgentChangeState?.revisions[selectedAgentChangeState.revisions.length - 1]
        ?.revisionId;

    const updatedState = await requestPatchAgentDraft(selectedAgent.id, {
      ...(baseRevisionId ? { baseRevisionId } : {}),
      changes
    });

    setAgentChangeState(updatedState);
    setAgentDraftNotice(
      updatedState.draft
        ? `草稿已保存：${updatedState.draft.draftId}`
        : "草稿已清空，当前状态已与基线一致。"
    );
    setAgentDraftError(null);
    return updatedState;
  };

  const handleSaveAgentDraft = async () => {
    if (!selectedAgent) {
      return;
    }

    setIsSavingAgentDraft(true);
    setAgentDraftError(null);

    try {
      await persistDraftFromForm();
    } catch (error) {
      setAgentDraftError(error instanceof Error ? error.message : "保存草稿失败。");
    } finally {
      setIsSavingAgentDraft(false);
    }
  };

  const handleValidateAgentDraft = async () => {
    if (!selectedAgent) {
      return;
    }

    setIsValidatingAgentDraft(true);
    setAgentDraftError(null);

    try {
      const result = await requestValidateAgentDraft(selectedAgent.id);
      setAgentValidateResult(result);
      setAgentDraftNotice(
        result.valid
          ? "草稿校验通过，可以继续预览差异或执行应用。"
          : "草稿校验未通过，请先处理错误项。"
      );
    } catch (error) {
      setAgentDraftError(error instanceof Error ? error.message : "草稿校验失败。");
    } finally {
      setIsValidatingAgentDraft(false);
    }
  };

  const handleDiffAgentDraft = async () => {
    if (!selectedAgent) {
      return;
    }

    setIsDiffingAgentDraft(true);
    setAgentDraftError(null);

    try {
      const result = await requestGetAgentDraftDiff(selectedAgent.id);
      setAgentDiffResult(result);
      setAgentDraftNotice(
        result.changes.length > 0
          ? `已生成差异预览，变更字段 ${result.summary.changed} 项。`
          : "当前没有待应用差异。"
      );
    } catch (error) {
      setAgentDraftError(error instanceof Error ? error.message : "差异预览失败。");
    } finally {
      setIsDiffingAgentDraft(false);
    }
  };

  const handleApplyAgentDraft = async () => {
    if (!selectedAgent) {
      return;
    }

    setIsApplyingAgentDraft(true);
    setAgentDraftError(null);

    try {
      const latestState = await persistDraftFromForm();
      const draftId = latestState?.draft?.draftId;

      if (!draftId) {
        throw new Error("当前没有可应用的草稿。");
      }

      const result = await requestApplyAgentDraft(selectedAgent.id, {
        draftId,
        label: `值班台应用 ${selectedAgent.name}`,
        restartMode: "auto"
      });

      await loadConsoleData({ refresh: true });
      await loadAgentChangeWorkflow(selectedAgent.id, { silent: true });

      setAgentValidateResult(null);
      setAgentDiffResult(null);
      setLatestOperationId(result.operationId);
      setAgentDraftNotice(
        `应用成功：${result.operationId}${
          result.restartRequired ? "（建议立即做重启后验证）" : ""
        }`
      );
    } catch (error) {
      setAgentDraftError(error instanceof Error ? error.message : "应用草稿失败。");
    } finally {
      setIsApplyingAgentDraft(false);
    }
  };

  const handleRollbackAgent = async () => {
    if (!selectedAgent || !selectedAgentChangeState) {
      return;
    }

    const revisions = selectedAgentChangeState.revisions;

    if (revisions.length < 2) {
      setAgentDraftError("当前没有可回滚的历史修订。");
      return;
    }

    const targetRevision = revisions[revisions.length - 2];

    if (!targetRevision) {
      setAgentDraftError("当前没有可回滚的历史修订。");
      return;
    }

    setIsRollingBackAgentDraft(true);
    setAgentDraftError(null);

    try {
      const result = await requestRollbackAgentRevision(selectedAgent.id, {
        targetRevisionId: targetRevision.revisionId,
        reason: "值班台一键回滚"
      });

      await loadConsoleData({ refresh: true });
      await loadAgentChangeWorkflow(selectedAgent.id, { silent: true });

      setAgentValidateResult(null);
      setAgentDiffResult(null);
      setLatestOperationId(result.operationId);
      setAgentDraftNotice(`回滚成功：${result.operationId}`);
    } catch (error) {
      setAgentDraftError(error instanceof Error ? error.message : "执行回滚失败。");
    } finally {
      setIsRollingBackAgentDraft(false);
    }
  };

  const handleSaveRestartStrategy = async () => {
    const timeoutSeconds = Number.parseInt(restartTimeoutInput.trim(), 10);

    if (!Number.isFinite(timeoutSeconds) || timeoutSeconds < 5) {
      setRestartStrategyError("健康检查超时至少为 5 秒。");
      return;
    }

    if (restartTypeInput === "systemd" && !restartServiceInput.trim()) {
      setRestartStrategyError("systemd 策略必须填写服务名。");
      return;
    }

    if (restartTypeInput === "custom_command" && !restartCommandInput.trim()) {
      setRestartStrategyError("自定义策略必须填写命令。");
      return;
    }

    setIsSavingRestartStrategy(true);
    setRestartStrategyError(null);
    setRestartStrategyNotice(null);

    try {
      const updated = await requestUpdateRestartStrategy({
        type: restartTypeInput,
        ...(restartServiceInput.trim()
          ? { serviceName: restartServiceInput.trim() }
          : {}),
        ...(restartCommandInput.trim() ? { command: restartCommandInput.trim() } : {}),
        healthCheckTimeoutMs: timeoutSeconds * 1000
      });

      setRestartStrategy(updated);
      setRestartStrategyNotice(`重启策略已更新为 ${getRestartStrategyLabel(updated.type)}。`);
      await loadConsoleData({ refresh: true });
    } catch (error) {
      setRestartStrategyError(error instanceof Error ? error.message : "更新重启策略失败。");
    } finally {
      setIsSavingRestartStrategy(false);
    }
  };

  const handleRestartAgent = async (mode: "auto" | "manual") => {
    if (!selectedAgent) {
      return;
    }

    setIsRestartingAgent(true);
    setRestartActionError(null);
    setRestartActionNotice(null);

    try {
      const result = await requestRestartAgent(selectedAgent.id, {
        mode,
        reason: "值班台执行重启"
      });
      setLatestOperationId(result.operationId);

      if (result.status === "failed") {
        setRestartActionError(`${result.message}（${result.operationId}）`);
      } else {
        setRestartActionNotice(`${result.message}（${result.operationId}）`);
      }

      await loadConsoleData({ refresh: true });
    } catch (error) {
      setRestartActionError(error instanceof Error ? error.message : "执行重启失败。");
    } finally {
      setIsRestartingAgent(false);
    }
  };

  const renderDataState = (title: string, copy: string, actionLabel?: string) => (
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

  const renderCommandDeck = () => (
    <div className="view-stack">
      <section className="panel-card emphasis-card command-hero">
        <div className="panel-header">
          <div>
            <p className="eyebrow">指挥台</p>
            <h2 className="command-hero-title">现在优先处理什么，一屏内先看清楚。</h2>
            <p className="panel-copy">
              先处理告警，再推进发布和恢复。首页只保留当班最先需要的状态、动作和入口。
            </p>
          </div>
          <div className="inline-group">
            <ToneChip tone="rust" label={`${incidentQueue.length} 条待处理`} />
            <ToneChip tone="amber" label={`${releaseQueue.length} 个发布/恢复事项`} />
          </div>
        </div>
        <div className="metric-grid">
          {systemSignals.map((signal) => (
            <div key={signal.label} className="metric-card">
              <div className="metric-topline">
                <span className="metric-label">{signal.label}</span>
                <ToneChip tone={signal.tone} label={signal.value} />
              </div>
              <p className="metric-note">{signal.note}</p>
            </div>
          ))}
        </div>
        <div className="panel-actions">
          <button
            className="action-button primary"
            onClick={() => setActiveView("agents")}
            type="button"
          >
            查看异常智能体
          </button>
          <button
            className="action-button secondary"
            onClick={() => {
              if (firstSession) {
                openTarget(firstSession.id);
              }
            }}
            type="button"
          >
            打开活跃会话
          </button>
          <button
            className="action-button secondary"
            onClick={() => setActiveView("audit")}
            type="button"
          >
            查看操作流
          </button>
        </div>
      </section>

      <section className="stat-band">
        <div className="stat-card">
          <div className="stat-label">智能体总数</div>
          <div className="stat-value">{agents.length}</div>
          <div className="stat-note">当前值班视角内可见的智能体名册</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">健康智能体</div>
          <div className="stat-value">{healthyCount}</div>
          <div className="stat-note">在线并可直接处理工作</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">需关注智能体</div>
          <div className="stat-value">{attentionCount}</div>
          <div className="stat-note">包含待应用、断连、错误与重启中</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">进行中 / 待处理会话</div>
          <div className="stat-value">{sessions.length}</div>
          <div className="stat-note">当前从 OpenClaw 读到的会话列表</div>
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-header">
          <div>
            <p className="panel-title">值班告警队列</p>
            <p className="panel-copy">按优先级看当前最需要人工处理的对象，点击可直接跳转。</p>
          </div>
          <ToneChip tone="rust" label={`${incidentQueue.length} 条待处理`} />
        </div>
        <div className="ops-list">
          {incidentQueue.map((incident) => (
            <button
              key={incident.id}
              className="ops-row"
              onClick={() => openTarget(incident.target)}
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
      </section>

      <section className="panel-card">
        <div className="panel-header">
          <div>
            <p className="panel-title">在线会话监控</p>
            <p className="panel-copy">立刻看到谁在运行、谁阻塞、谁值得继续跟进。</p>
          </div>
          <ToneChip tone="teal" label={`${sessions.length} 条会话`} />
        </div>
        <div className="ops-list">
          {sessions.map((session) => {
            const agent = agents.find((item) => item.id === session.agentId);

            return (
              <button
                key={session.id}
                className="ops-row session"
                onClick={() => {
                  setSelectedSessionId(session.id);
                  setSelectedAgentId(session.agentId);
                  setActiveView("sessions");
                }}
                type="button"
              >
                <div className="ops-row-side">
                  <ToneChip tone={session.tone} label={session.statusLabel} />
                  <span>{session.startedAt}</span>
                </div>
                <div className="ops-row-main">
                  <div className="ops-row-title">{session.title}</div>
                  <div className="ops-row-meta">
                    <span>{agent?.name ?? session.agentId}</span>
                    <span>{session.operator}</span>
                    <span>{session.id}</span>
                  </div>
                </div>
                <div className="ops-row-next">
                  <span>当前摘要</span>
                  <strong>{session.summary}</strong>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="card-grid three compact-grid">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">值班观察名单</p>
              <p className="panel-copy">把需要持续盯着的对象单独拎出来，而不是埋在列表里。</p>
            </div>
          </div>
          <div className="watch-list">
            {watchList.map((item) => {
              const agent = agents.find((entry) => entry.id === item.agentId);

              return (
                <button
                  key={item.agentId}
                  className="watch-item"
                  onClick={() => {
                    setSelectedAgentId(item.agentId);
                    setActiveView("agent-detail");
                  }}
                  type="button"
                >
                  <div className="list-head">
                    <div className="list-title">{agent?.name ?? item.agentId}</div>
                    <ToneChip tone={item.tone} label={statusMeta[agent?.status ?? "degraded"].label} />
                  </div>
                  <div className="watch-meta">
                    <span>{item.owner}</span>
                    <span>心跳 {item.heartbeat}</span>
                  </div>
                  <div className="list-copy">{item.focus}</div>
                </button>
              );
            })}
          </div>
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">恢复与复核对象</p>
              <p className="panel-copy">把近期活跃或需要人工复核的对象单独拎出来。</p>
            </div>
          </div>
          {releaseQueue.length > 0 ? (
            <div className="list dense">
              {releaseQueue.map((item) => (
                <button
                  key={item.title}
                  className="list-item clickable"
                  onClick={() => {
                    const related = agents.find((agent) => agent.name === item.title);

                    if (related) {
                      setSelectedAgentId(related.id);
                      setActiveView("agent-detail");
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
              ))}
            </div>
          ) : (
            <div className="empty-note">当前没有需要单独复核的对象。</div>
          )}
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">快捷动作</p>
              <p className="panel-copy">把高频动作收在一处，减少来回切页。</p>
            </div>
          </div>
          <div className="quick-actions">
            {firstIncident ? (
              <button
                className="quick-action"
                onClick={() => openTarget(firstIncident.target)}
                type="button"
              >
                <strong>{firstIncident.title}</strong>
                <span>{firstIncident.nextAction}</span>
              </button>
            ) : null}
            {firstSession ? (
              <button
                className="quick-action"
                onClick={() => openTarget(firstSession.id)}
                type="button"
              >
                <strong>打开最近会话</strong>
                <span>{firstSession.summary}</span>
              </button>
            ) : null}
            {firstAttentionAgent ? (
              <button
                className="quick-action"
                onClick={() => {
                  setSelectedAgentId(firstAttentionAgent.id);
                  setActiveView("agent-detail");
                }}
                type="button"
              >
                <strong>检查 {firstAttentionAgent.name}</strong>
                <span>{firstAttentionAgent.riskNote}</span>
              </button>
            ) : null}
            <button
              className="quick-action"
              onClick={() => setActiveView("settings")}
              type="button"
            >
              <strong>检查重启策略</strong>
              <span>快速确认 `systemd` 与人工回退路径是否一致。</span>
            </button>
          </div>
        </article>
      </section>

      <section className="card-grid two">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">最近操作流</p>
              <p className="panel-copy">值班台需要看到最近发生了什么，而不是只看静态状态。</p>
            </div>
          </div>
          <div className="list dense">
            {auditEvents.slice(0, 4).map((event) => (
              <button
                key={`${event.time}-${event.title}`}
                className="list-item clickable"
                onClick={() => setActiveView("audit")}
                type="button"
              >
                <div className="list-head">
                  <div className="list-title">
                    {event.time} · {event.title}
                  </div>
                  <ToneChip tone={event.tone} label={event.result} />
                </div>
                <div className="list-copy">
                  {event.actor} · {event.target} · {event.detail}
                </div>
              </button>
            ))}
          </div>
        </article>
      </section>
    </div>
  );

  const renderAgents = () => (
    <div className="view-stack">
      <section className="panel-card emphasis-card">
        <div className="panel-header">
          <div>
            <p className="panel-title">智能体名册</p>
            <p className="panel-copy">按状态筛选对象，先定位责任人，再进入详情或会话。</p>
          </div>
          <ToneChip tone="mint" label={`${filteredAgents.length} / ${agents.length} 可见`} />
        </div>
        <div className="filter-row">
          <button
            className={`filter-button ${statusFilter === "all" ? "active" : ""}`}
            onClick={() => setStatusFilter("all")}
            type="button"
          >
            全部 <span>{statusCounts.all}</span>
          </button>
          {agentStatuses.map((status) => (
            <button
              key={status}
              className={`filter-button ${statusFilter === status ? "active" : ""}`}
              onClick={() => setStatusFilter(status)}
              type="button"
            >
              {statusMeta[status].label} <span>{statusCounts[status]}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="card-grid two">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">智能体名册</p>
              <p className="panel-copy">点击卡片即可切换到详情页或会话页。</p>
            </div>
          </div>
          <div className="agent-grid">
            {filteredAgents.map((agent) => (
              <div
                key={agent.id}
                className={`agent-card ${selectedAgentId === agent.id ? "selected" : ""}`}
              >
                <div className="agent-card-head">
                  <div>
                    <h3>{agent.name}</h3>
                    <p>{agent.id}</p>
                  </div>
                  <StatusChip status={agent.status} />
                </div>
                <div className="agent-meta">
                  <span>{agent.role}</span>
                  <span>{agent.model}</span>
                  <span>{agent.lastSeen}</span>
                </div>
                <p className="agent-summary">{agent.summary}</p>
                <div className="detail-pairs compact">
                  <div>
                    <span>工作区</span>
                    <strong>{agent.workspace}</strong>
                  </div>
                  <div>
                    <span>草稿状态</span>
                    <strong>{agent.draftState}</strong>
                  </div>
                </div>
                <div className="agent-actions">
                  <button
                    className="action-button secondary small"
                    onClick={() => {
                      setSelectedAgentId(agent.id);
                      setActiveView("agent-detail");
                    }}
                    type="button"
                  >
                    查看详情
                  </button>
                  <button
                    className="action-button secondary small"
                    onClick={() => openAgentSession(agent.id)}
                    type="button"
                  >
                    查看会话
                  </button>
                </div>
              </div>
            ))}
          </div>
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">当前选中智能体</p>
              <p className="panel-copy">从这里继续查看详情、关联会话和状态摘要。</p>
            </div>
          </div>
          {selectedAgent ? (
            <div className="focus-card">
              <div className="agent-card-head">
                <div>
                  <h3>{selectedAgent.name}</h3>
                  <p>{selectedAgent.id}</p>
                </div>
                <StatusChip status={selectedAgent.status} />
              </div>
              <p>{selectedAgent.summary}</p>
              <div className="detail-pairs compact">
                <div>
                  <span>角色</span>
                  <strong>{selectedAgent.role}</strong>
                </div>
                <div>
                  <span>工作区</span>
                  <strong>{selectedAgent.workspace}</strong>
                </div>
                <div>
                  <span>草稿状态</span>
                  <strong>{selectedAgent.draftState}</strong>
                </div>
              </div>
              <div className="agent-actions">
                <button
                  className="action-button primary small"
                  onClick={() => setActiveView("agent-detail")}
                  type="button"
                >
                  打开详情页
                </button>
                <button
                  className="action-button secondary small"
                  onClick={() => openAgentSession(selectedAgent.id)}
                  type="button"
                >
                  打开关联会话
                </button>
              </div>
            </div>
          ) : (
            <div className="empty-note">当前没有可展示的智能体对象。</div>
          )}
          <div className="legend-list">
            {agentStatuses.map((status) => (
              <div key={status} className="legend-item">
                <StatusChip status={status} />
                <p>{statusMeta[status].description}</p>
              </div>
            ))}
          </div>
        </article>
      </section>
    </div>
  );

  const renderAgentDetail = () => {
    if (!selectedAgent) {
      return renderDataState("智能体详情暂不可用", "还没有同步到可查看的智能体数据。");
    }

    const effectiveDiffLines =
      agentDiffResult && agentDiffResult.changes.length > 0
        ? agentDiffResult.changes.map(
            (change) => `~ ${change.path}: ${change.before} -> ${change.after}`
          )
        : selectedAgent.pendingDiff ?? [];
    const restartLikelyRequired = agentDiffResult
      ? agentDiffResult.restartRequired
      : selectedAgent.restartPlan.includes("重启");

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
              onClick={() => openAgentSession(selectedAgent.id)}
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
              onClick={() => void handleRollbackAgent()}
              type="button"
            >
              {isRollingBackAgentDraft ? "回滚中..." : "回滚到上一修订"}
            </button>
            <button
              className="action-button secondary small"
              onClick={() => setActiveView("audit")}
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
              <p className="panel-title">草稿发布台</p>
              <p className="panel-copy">在这里完成草稿保存、校验、差异预览和应用。</p>
            </div>
          </div>
          {agentDraftError ? <div className="composer-banner error">{agentDraftError}</div> : null}
          {agentDraftNotice ? <div className="composer-banner">{agentDraftNotice}</div> : null}
          {latestOperationId ? (
            <div className="panel-actions">
              <button
                className="action-button secondary small"
                onClick={() => {
                  setAuditKindFilter("all");
                  setAuditResultFilter("all");
                  setAuditTargetQuery(latestOperationId);
                  setSelectedAuditEventKey(null);
                  setActiveView("audit");
                }}
                type="button"
              >
                在审计中查看最近操作
              </button>
            </div>
          ) : null}
          {isLoadingAgentChangeState ? (
            <div className="empty-note">正在同步草稿和修订状态...</div>
          ) : (
            <div className="draft-editor">
              <label className="draft-field">
                <span>模型</span>
                <input
                  className="draft-input"
                  onChange={(event) => setAgentDraftModel(event.target.value)}
                  value={agentDraftModel}
                />
              </label>
              <label className="draft-field">
                <span>工作区</span>
                <input
                  className="draft-input"
                  onChange={(event) => setAgentDraftWorkspace(event.target.value)}
                  value={agentDraftWorkspace}
                />
              </label>
              <div className="panel-actions">
                <button
                  className="action-button secondary small"
                  disabled={isSavingAgentDraft}
                  onClick={() => void handleSaveAgentDraft()}
                  type="button"
                >
                  {isSavingAgentDraft ? "保存中..." : "保存草稿"}
                </button>
                <button
                  className="action-button secondary small"
                  disabled={isValidatingAgentDraft}
                  onClick={() => void handleValidateAgentDraft()}
                  type="button"
                >
                  {isValidatingAgentDraft ? "校验中..." : "校验草稿"}
                </button>
                <button
                  className="action-button secondary small"
                  disabled={isDiffingAgentDraft}
                  onClick={() => void handleDiffAgentDraft()}
                  type="button"
                >
                  {isDiffingAgentDraft ? "生成中..." : "预览差异"}
                </button>
                <button
                  className="action-button primary small"
                  disabled={isApplyingAgentDraft}
                  onClick={() => void handleApplyAgentDraft()}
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
              <p className="panel-copy">应用前先确认字段变化和重启影响。</p>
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
            <div className="empty-note">当前没有待展示的配置差异。</div>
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
              <p className="panel-copy">应用后若需要重启，在这里执行自动或人工重启流程。</p>
            </div>
            <ToneChip
              tone={restartLikelyRequired ? "amber" : "mint"}
              label={restartLikelyRequired ? "建议执行重启流程" : "可继续观察"}
            />
          </div>
          {restartActionError ? <div className="composer-banner error">{restartActionError}</div> : null}
          {restartActionNotice ? <div className="composer-banner">{restartActionNotice}</div> : null}
          <div className="detail-pairs compact">
            <div>
              <span>当前策略</span>
              <strong>
                {restartStrategy
                  ? getRestartStrategyLabel(restartStrategy.type)
                  : "读取中..."}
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
              onClick={() => void handleRestartAgent("auto")}
              type="button"
            >
              {isRestartingAgent ? "执行中..." : "按当前策略执行重启"}
            </button>
            <button
              className="action-button secondary small"
              disabled={isRestartingAgent}
              onClick={() => void handleRestartAgent("manual")}
              type="button"
            >
              生成人工重启指令
            </button>
          </div>
          {latestOperationId ? (
            <div className="panel-actions">
              <button
                className="action-button secondary small"
                onClick={() => {
                  setAuditKindFilter("all");
                  setAuditResultFilter("all");
                  setAuditTargetQuery(latestOperationId);
                  setSelectedAuditEventKey(null);
                  setActiveView("audit");
                }}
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
  };

  const renderSessions = () => {
    if (!selectedSession) {
      return renderDataState("会话中心暂不可用", "还没有同步到可查看的会话数据。");
    }

    const streamMeta = getSessionStreamMeta(sessionStreamState);
    const liveOutputMeta = activeLiveOutput ? getLiveOutputMeta(activeLiveOutput) : null;

    return (
      <div className="view-stack">
      <section className="card-grid session-layout">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">会话列表</p>
              <p className="panel-copy">按最近活跃程度查看当前会话。</p>
            </div>
          </div>
          <div className="session-list">
            {sessions.map((session) => {
              const agent = agents.find((item) => item.id === session.agentId);

              return (
                <button
                  key={session.id}
                  className={`session-item ${
                    selectedSession.id === session.id ? "active" : ""
                  }`}
                  onClick={() => {
                    setSelectedSessionId(session.id);
                    setSelectedAgentId(session.agentId);
                  }}
                  type="button"
                >
                  <div className="session-item-head">
                    <div>
                      <strong>{session.title}</strong>
                      <p>{session.id}</p>
                    </div>
                    <ToneChip tone={session.tone} label={session.statusLabel} />
                  </div>
                  <div className="session-item-meta">
                    <span>{agent?.name ?? session.agentId}</span>
                    <span>{session.startedAt}</span>
                  </div>
                  <div className="session-item-copy">{session.summary}</div>
                </button>
              );
            })}
          </div>
        </article>

        <article className="panel-card conversation-card">
          <div className="conversation-header">
            <div>
              <p className="panel-title">{selectedSession.title}</p>
              <p className="panel-copy">
                {selectedSession.operator} · {selectedSession.startedAt} ·{" "}
                {selectedSession.summary}
              </p>
            </div>
            <div className="conversation-actions">
              <ToneChip tone={selectedSession.tone} label={selectedSession.statusLabel} />
              <ToneChip
                tone={streamMeta.tone}
                label={streamMeta.label}
              />
              <button
                className="action-button secondary small"
                onClick={() => void loadConsoleData({ refresh: true })}
                type="button"
              >
                刷新会话
              </button>
              <button
                className="action-button secondary small"
                disabled={isCreatingSession || isSubmittingMessage || isAbortingRun}
                onClick={() => void handleStartNewSession()}
                type="button"
              >
                {isCreatingSession ? "创建中..." : "开始新会话"}
              </button>
              <button
                className="action-button secondary small"
                onClick={() => setActiveView("audit")}
                type="button"
              >
                查看审计
              </button>
            </div>
          </div>
          <div className="conversation-stream">
            {selectedSession.messages.length > 0 ? (
              selectedSession.messages.map((message) => (
                <div key={message.id} className={`message-card ${message.speaker}`}>
                  <div className="message-head">
                    <strong>{message.label}</strong>
                    <span>{message.meta}</span>
                  </div>
                  <p>{message.body}</p>
                </div>
              ))
            ) : (
              <div className="empty-note">当前会话还没有可展示的消息内容。</div>
            )}
            {activeLiveOutput && liveOutputMeta ? (
              <div
                className={`message-card assistant live ${activeLiveOutput.state}`}
              >
                <div className="message-head">
                  <strong>{liveOutputMeta.title}</strong>
                  <span>{liveOutputMeta.note}</span>
                </div>
                <p>
                  {activeLiveOutput.text.trim()
                    ? activeLiveOutput.text
                    : activeLiveOutput.state === "error"
                      ? activeLiveOutput.errorMessage ?? "当前回合执行失败。"
                      : activeLiveOutput.state === "aborted"
                        ? "当前回合已中止。"
                        : "正在等待会话增量输出。"}
                </p>
              </div>
            ) : null}
          </div>
          <div className="composer-card">
            <div className="composer-head">
              <div>
                <div className="composer-title">发送消息</div>
                <p>直接向当前会话补充指令，必要时中止本轮运行。</p>
              </div>
              <ToneChip
                tone={currentPendingRun ? "teal" : "dark"}
                label={currentPendingRun ? "运行中" : "待命"}
              />
            </div>
            {composerError ? <div className="composer-banner error">{composerError}</div> : null}
            {composerNotice ? <div className="composer-banner">{composerNotice}</div> : null}
            <label className="composer-field">
              <span>消息内容</span>
              <textarea
                className="composer-input"
                onChange={(event) => setComposerMessage(event.target.value)}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                    event.preventDefault();
                    void handleSendMessage();
                  }
                }}
                placeholder="给当前会话补充指令、追问或确认信息。"
                rows={4}
                value={composerMessage}
              />
            </label>
            <div className="composer-meta">
              <span>发送目标：{selectedSession.sessionKey}</span>
              <span>快捷键：Ctrl / Cmd + Enter</span>
              <span>
                同步模式：{streamMeta.shortLabel}
              </span>
              {currentPendingRun ? <span>RunId：{currentPendingRun.runId}</span> : null}
            </div>
            <div className="panel-actions">
              <button
                className="action-button primary small"
                disabled={
                  isCreatingSession ||
                  isSubmittingMessage ||
                  isAbortingRun ||
                  !composerMessage.trim()
                }
                onClick={() => void handleSendMessage()}
                type="button"
              >
                {isSubmittingMessage ? "发送中..." : "发送到当前会话"}
              </button>
              <button
                className="action-button secondary small"
                disabled={
                  isCreatingSession ||
                  !currentPendingRun ||
                  isSubmittingMessage ||
                  isAbortingRun
                }
                onClick={() => void handleAbortRun()}
                type="button"
              >
                {isAbortingRun ? "中止中..." : "中止当前回合"}
              </button>
              <button
                className="action-button secondary small"
                onClick={() => {
                  setSelectedAgentId(selectedSession.agentId);
                  setActiveView("agent-detail");
                }}
                type="button"
              >
                查看关联智能体
              </button>
            </div>
          </div>
        </article>
      </section>

      <section className="card-grid two">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">工具事件</p>
              <p className="panel-copy">本次会话触发的工具动作与执行结果。</p>
            </div>
          </div>
          <div className="tool-list">
            {selectedSession.toolEvents.map((event) => (
              <div key={event.name} className="tool-item">
                <div className="list-head">
                  <div className="list-title">{event.name}</div>
                  <ToneChip tone={event.tone} label={event.result} />
                </div>
                <div className="list-copy">{event.detail}</div>
              </div>
            ))}
          </div>
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">处置建议</p>
              <p className="panel-copy">围绕当前会话，下一步通常先做这些事。</p>
            </div>
          </div>
          <div className="note-list">
            {selectedSession.guidance.map((guide) => (
              <div key={guide} className="note-item">
                {guide}
              </div>
            ))}
          </div>
        </article>
      </section>
      </div>
    );
  };

  const renderAudit = () => (
    <div className="view-stack">
      <section className="panel-card emphasis-card">
        <div className="panel-header">
          <div>
            <p className="panel-title">按时间回看最近操作与结果</p>
            <p className="panel-copy">先过滤出目标事件，再打开右侧流水确认步骤是否闭合。</p>
          </div>
          <ToneChip
            tone="amber"
            label={`${filteredAuditEvents.length} / ${auditEvents.length} 条事件`}
          />
        </div>
        <div className="filter-row">
          <button
            className={`filter-button ${auditKindFilter === "all" ? "active" : ""}`}
            onClick={() => setAuditKindFilter("all")}
            type="button"
          >
            全部事件
          </button>
          <button
            className={`filter-button ${auditKindFilter === "config" ? "active" : ""}`}
            onClick={() => setAuditKindFilter("config")}
            type="button"
          >
            配置变更
          </button>
          <button
            className={`filter-button ${auditKindFilter === "session" ? "active" : ""}`}
            onClick={() => setAuditKindFilter("session")}
            type="button"
          >
            会话动作
          </button>
          <button
            className={`filter-button ${auditKindFilter === "system" ? "active" : ""}`}
            onClick={() => setAuditKindFilter("system")}
            type="button"
          >
            系统事件
          </button>
        </div>
        <div className="filter-row">
          <button
            className={`filter-button ${auditResultFilter === "all" ? "active" : ""}`}
            onClick={() => setAuditResultFilter("all")}
            type="button"
          >
            全部结果
          </button>
          <button
            className={`filter-button ${auditResultFilter === "succeeded" ? "active" : ""}`}
            onClick={() => setAuditResultFilter("succeeded")}
            type="button"
          >
            成功
          </button>
          <button
            className={`filter-button ${auditResultFilter === "attention" ? "active" : ""}`}
            onClick={() => setAuditResultFilter("attention")}
            type="button"
          >
            需关注
          </button>
          <button
            className={`filter-button ${auditResultFilter === "failed" ? "active" : ""}`}
            onClick={() => setAuditResultFilter("failed")}
            type="button"
          >
            失败
          </button>
          <input
            className="audit-filter-input"
            onChange={(event) => setAuditTargetQuery(event.target.value)}
            placeholder="筛选对象 / 标题 / operationId"
            value={auditTargetQuery}
          />
        </div>
      </section>

      <section className="card-grid two">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">事件时间线</p>
              <p className="panel-copy">点击一条事件，右侧会显示对应的操作步骤。</p>
            </div>
          </div>
          <div className="timeline">
            {filteredAuditEvents.length === 0 ? (
              <div className="empty-note">当前筛选条件下没有审计事件。</div>
            ) : (
              filteredAuditEvents.map((event) => {
                const eventKey = getAuditEventKey(event);
                return (
                  <button
                    key={eventKey}
                    className={`timeline-item-button ${
                      selectedAuditEvent && getAuditEventKey(selectedAuditEvent) === eventKey
                        ? "active"
                        : ""
                    }`}
                    onClick={() => setSelectedAuditEventKey(eventKey)}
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
              <p className="panel-title">操作流水详情</p>
              <p className="panel-copy">确认每一步的状态、耗时和下一动作。</p>
            </div>
          </div>
          {!selectedAuditEvent ? (
            <div className="empty-note">请选择一条审计事件查看详情。</div>
          ) : (
            <>
              <div className="detail-pairs compact">
                <div>
                  <span>事件对象</span>
                  <strong>{selectedAuditEvent.target}</strong>
                </div>
                <div>
                  <span>事件类型</span>
                  <strong>{selectedAuditEvent.kind ?? "未标注"}</strong>
                </div>
                <div>
                  <span>执行人</span>
                  <strong>{selectedAuditEvent.actor}</strong>
                </div>
              </div>

              {!selectedAuditEvent.operationId ? (
                <div className="empty-note">当前事件没有关联 operationId，无法展示步骤。</div>
              ) : isLoadingOperationDetail ? (
                <div className="empty-note">正在读取操作步骤...</div>
              ) : operationDetailError ? (
                <div className="composer-banner error">{operationDetailError}</div>
              ) : selectedOperationDetail ? (
                <>
                  <div className="detail-pairs compact">
                    <div>
                      <span>操作号</span>
                      <strong>{selectedOperationDetail.operationId}</strong>
                    </div>
                    <div>
                      <span>类型 / 状态</span>
                      <strong>
                        {selectedOperationDetail.type} ·{" "}
                        {getOperationStatusMeta(selectedOperationDetail.status).label}
                      </strong>
                    </div>
                    <div>
                      <span>下一动作</span>
                      <strong>{selectedOperationDetail.nextStep ?? "observe"}</strong>
                    </div>
                  </div>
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
                    <div className="composer-banner error">{selectedOperationDetail.error}</div>
                  ) : null}
                </>
              ) : (
                <div className="empty-note">当前 operationId 暂无可读步骤记录。</div>
              )}
            </>
          )}
        </article>
      </section>
    </div>
  );

  const renderSettings = () => (
    <div className="view-stack">
      <section className="hero-panel compact">
        <div className="hero-copy">
          <p className="eyebrow">环境与护栏</p>
          <h1 className="hero-title">让接线状态、安全边界和恢复策略始终可见。</h1>
          <p className="lede">
            这里集中放环境接线、风险护栏和恢复规则，值班时不用到处找信息。
          </p>
        </div>
        <div className="summary-card">
          <div className="summary-header">
            <div>
              <p className="panel-title">当前策略</p>
              <p className="panel-copy">高风险动作默认保守处理，恢复后必须补验证记录。</p>
            </div>
          </div>
          <div className="summary-list">
            <div className="summary-item">
              <span className="summary-dot" />
              <span>导出、写入等高风险工具默认需要人工确认。</span>
            </div>
            <div className="summary-item">
              <span className="summary-dot" />
              <span>重启优先走 `systemd`，失败后切回人工恢复。</span>
            </div>
            <div className="summary-item">
              <span className="summary-dot" />
              <span>每次恢复完成后都要补一条验证会话和结果记录。</span>
            </div>
          </div>
        </div>
      </section>

      <section className="card-grid two">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">重启策略控制</p>
              <p className="panel-copy">这里决定控制台如何执行重启，失败时如何兜底。</p>
            </div>
            <ToneChip
              tone={restartTypeInput === "systemd" ? "mint" : "amber"}
              label={getRestartStrategyLabel(restartTypeInput)}
            />
          </div>
          {restartStrategyError ? (
            <div className="composer-banner error">{restartStrategyError}</div>
          ) : null}
          {restartStrategyNotice ? (
            <div className="composer-banner">{restartStrategyNotice}</div>
          ) : null}
          <div className="draft-editor">
            <label className="draft-field">
              <span>策略类型</span>
              <select
                className="draft-input"
                onChange={(event) =>
                  setRestartTypeInput(event.target.value as RestartStrategyType)
                }
                value={restartTypeInput}
              >
                <option value="manual">manual（人工）</option>
                <option value="systemd">systemd</option>
                <option value="custom_command">custom_command</option>
              </select>
            </label>
            {restartTypeInput === "systemd" ? (
              <label className="draft-field">
                <span>serviceName</span>
                <input
                  className="draft-input"
                  onChange={(event) => setRestartServiceInput(event.target.value)}
                  placeholder="例如：openclaw.service"
                  value={restartServiceInput}
                />
              </label>
            ) : null}
            {restartTypeInput === "custom_command" ? (
              <label className="draft-field">
                <span>command</span>
                <input
                  className="draft-input"
                  onChange={(event) => setRestartCommandInput(event.target.value)}
                  placeholder="例如：sudo systemctl restart openclaw.service"
                  value={restartCommandInput}
                />
              </label>
            ) : null}
            <label className="draft-field">
              <span>健康检查超时（秒）</span>
              <input
                className="draft-input"
                onChange={(event) => setRestartTimeoutInput(event.target.value)}
                value={restartTimeoutInput}
              />
            </label>
            <div className="panel-actions">
              <button
                className="action-button primary small"
                disabled={isSavingRestartStrategy}
                onClick={() => void handleSaveRestartStrategy()}
                type="button"
              >
                {isSavingRestartStrategy ? "保存中..." : "保存重启策略"}
              </button>
            </div>
            {restartStrategy ? (
              <div className="composer-meta">
                <span>已生效：{getRestartStrategyLabel(restartStrategy.type)}</span>
                <span>更新时间：{restartStrategy.updatedAt}</span>
              </div>
            ) : null}
          </div>
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">值班时怎么选</p>
              <p className="panel-copy">不同环境下选择不同策略，避免“改了但不敢重启”。</p>
            </div>
          </div>
          <div className="note-list">
            <div className="note-item">生产环境优先 `systemd`，可追踪且易审计。</div>
            <div className="note-item">没有统一托管器时，先用 `manual` 保证可控。</div>
            <div className="note-item">`custom_command` 仅用于明确审核过的固定命令。</div>
            <div className="note-item">每次重启后都要补一条验证会话，确认链路闭合。</div>
          </div>
        </article>
      </section>

      <section className="card-grid two">
        {settingGroups.map((group) => (
          <article key={group.title} className="panel-card">
            <div className="panel-header">
              <div>
                <p className="panel-title">{group.title}</p>
                <p className="panel-copy">{group.copy}</p>
              </div>
            </div>
            <div className="setting-list">
              {group.items.map((item) => (
                <div key={item.label} className="setting-item">
                  <div className="list-head">
                    <div className="list-title">{item.label}</div>
                    <ToneChip tone={item.tone} label={item.value} />
                  </div>
                  <div className="list-copy">{item.detail}</div>
                </div>
              ))}
            </div>
          </article>
        ))}
      </section>

      <section className="card-grid two">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">值班前检查</p>
              <p className="panel-copy">进入班次前，先把这几项确认清楚。</p>
            </div>
          </div>
          <div className="note-list">
            <div className="note-item">确认 Gateway 心跳、环境标识和读取链路正常。</div>
            <div className="note-item">确认高风险写操作仍处于默认关闭状态。</div>
            <div className="note-item">确认 `systemd` 与人工回退责任人没有变更。</div>
            <div className="note-item">确认重启后验证要求已同步给当班人员。</div>
          </div>
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">异常时先看哪里</p>
              <p className="panel-copy">不同问题先回到不同区块，减少排障绕路。</p>
            </div>
          </div>
          <div className="note-list">
            <div className="note-item">断连或无信号：先看环境接线与 Gateway。</div>
            <div className="note-item">审批阻塞：先看安全护栏与责任人设置。</div>
            <div className="note-item">重启后无响应：先看恢复策略和验证闭环。</div>
          </div>
        </article>
      </section>
    </div>
  );

  const renderActiveView = () => {
    switch (activeView) {
      case "command-deck":
        return renderCommandDeck();
      case "agents":
        return renderAgents();
      case "agent-detail":
        return renderAgentDetail();
      case "sessions":
        return renderSessions();
      case "audit":
        return renderAudit();
      case "settings":
        return renderSettings();
      default:
        return renderCommandDeck();
    }
  };

  return (
    <div className="app-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />

      <div className="console-shell">
        <aside className="shell-panel sidebar">
          <div className="brand-block">
            <div className="brand-badge">控</div>
            <div className="brand-copy">
              <p className="eyebrow">OpenClaw 指挥台</p>
              <h2>运营指挥台</h2>
            </div>
          </div>

          <nav className="nav-list" aria-label="主导航">
            {navItems.map((item) => (
              <button
                key={item.id}
                className={`nav-button ${activeView === item.id ? "active" : ""}`}
                onClick={() => setActiveView(item.id)}
                type="button"
              >
                <span className="nav-icon">{item.short}</span>
                <span className="nav-copy">
                  <span className="nav-label">{item.label}</span>
                </span>
              </button>
            ))}
          </nav>

          <section className="sidebar-section">
            <div className="sidebar-title">当班摘要</div>
            <div className="mini-list">
              <div className="mini-item">
                <strong>{incidentQueue.length} 条待处理</strong>
                <p>优先关注断连、审批阻塞和待验证项。</p>
              </div>
              <div className="mini-item">
                <strong>{releaseQueue.length} 个复核 / 恢复对象</strong>
                <p>近期活跃或需要人工复核的对象会集中出现在这里。</p>
              </div>
              <div className="mini-item">
                <strong>{healthyCount} 个健康智能体</strong>
                <p>当前可以直接承接工作的在线对象。</p>
              </div>
            </div>
          </section>
        </aside>

        <main className="shell-main">
          <header className="shell-panel topbar">
            <div className="topbar-copy">
              <p className="eyebrow">{topbarMeta.eyebrow}</p>
              <h1>{topbarTitle}</h1>
              <p>{topbarDescription}</p>
            </div>
            <div className="topbar-actions">
              <button
                className="action-button secondary"
                disabled={isLoading || isRefreshing}
                onClick={() => void loadConsoleData({ refresh: true })}
                type="button"
              >
                {isRefreshing ? "同步中..." : "刷新数据"}
              </button>
              {activeView === "agent-detail" && selectedAgent ? (
                <>
                  <button
                    className="action-button secondary"
                    onClick={() => setActiveView("agents")}
                    type="button"
                  >
                    返回智能体
                  </button>
                  <button
                    className="action-button secondary"
                    onClick={() => openAgentSession(selectedAgent.id)}
                    type="button"
                  >
                    打开关联会话
                  </button>
                  <button
                    className="action-button primary"
                    onClick={() => setActiveView("audit")}
                    type="button"
                  >
                    查看审计
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="action-button secondary"
                    onClick={() => setActiveView("command-deck")}
                    type="button"
                  >
                    回到指挥台
                  </button>
                  <button
                    className="action-button secondary"
                    onClick={() => setActiveView("agents")}
                    type="button"
                  >
                    智能体
                  </button>
                  <button
                    className="action-button primary"
                    onClick={() => setActiveView("sessions")}
                    type="button"
                  >
                    会话中心
                  </button>
                </>
              )}
            </div>
          </header>

          <section className="shell-panel stage">
            {loadError ? (
              <section className="panel-card notice-card error">
                <div className="panel-header">
                  <div>
                    <p className="panel-title">控制台数据同步失败</p>
                    <p className="panel-copy">{loadError}</p>
                  </div>
                  <button
                    className="action-button secondary small"
                    onClick={() => void loadConsoleData({ refresh: true })}
                    type="button"
                  >
                    重试
                  </button>
                </div>
              </section>
            ) : null}
            {isBootstrapping
              ? renderDataState(
                  "正在同步控制台数据",
                  "正在从服务端读取系统、智能体、会话、审计和设置状态。",
                  "同步中"
                )
              : renderActiveView()}
          </section>
        </main>

      </div>
    </div>
  );
}
