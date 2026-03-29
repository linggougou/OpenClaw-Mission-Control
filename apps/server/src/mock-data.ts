import {
  AgentRecordSchema,
  AuditEventSchema,
  SettingGroupSchema,
  SessionRecordSchema,
  SystemSummarySchema,
  type AgentRecord,
  type AgentStatus,
  type AuditEvent,
  type ReleaseQueueItem,
  type SessionRecord,
  type SettingGroup,
  type SystemSignal,
  type SystemSummary,
  type WatchItem,
  type IncidentItem,
  appVersion,
  defaultEnvironmentId
} from "@openclaw-mission-control/shared";

const healthyStatuses: AgentStatus[] = ["online-idle", "online-running"];

export const agents: AgentRecord[] = AgentRecordSchema.array().parse([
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
]);

export const sessions: SessionRecord[] = SessionRecordSchema.array().parse([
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
]);

export const auditEvents: AuditEvent[] = AuditEventSchema.array().parse([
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
]);

export const settingGroups: SettingGroup[] = SettingGroupSchema.array().parse([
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
]);

export const releaseQueue: ReleaseQueueItem[] = [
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

export const incidentQueue: IncidentItem[] = [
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

export const watchList: WatchItem[] = [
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

export const systemSignals: SystemSignal[] = [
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

export function buildSystemSummary(): SystemSummary {
  const agentsHealthy = agents.filter((agent) => healthyStatuses.includes(agent.status)).length;
  const agentsAttention = agents.length - agentsHealthy;
  const sessionsRunning = sessions.filter((session) =>
    ["进行中", "等待审批", "待应用"].includes(session.statusLabel)
  ).length;

  return SystemSummarySchema.parse({
    gateway: {
      status: "connected",
      url: process.env.OPENCLAW_GATEWAY_URL ?? "ws://127.0.0.1:18789",
      lastHeartbeatAt: "2026-03-16T10:13:14.000Z",
      latencyMs: 44
    },
    openclawService: {
      status: "healthy",
      restartStrategy: "systemd",
      lastRestartAt: "2026-03-15T20:12:09.000Z"
    },
    environment: {
      id: defaultEnvironmentId,
      version: appVersion
    },
    counts: {
      agentsTotal: agents.length,
      agentsHealthy,
      agentsAttention,
      sessionsRunning,
      operationsPending: incidentQueue.length
    },
    systemSignals,
    incidentQueue,
    watchList,
    releaseQueue
  });
}
