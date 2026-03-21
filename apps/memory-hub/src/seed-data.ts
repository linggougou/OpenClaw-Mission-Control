import type {
  MemoryContextPackSummary,
  MemoryEpisode,
  MemoryFact,
  MemoryOpenLoop,
  MemoryRecallDetail,
  MemoryRecallPreview,
  MemoryReference,
  MemorySearchItem,
  MemorySourceHealth,
  Tone
} from "@openclaw-mission-control/shared";
import { MemoryRecallDetailSchema } from "@openclaw-mission-control/shared";

export type SeedSession = {
  id: string;
  title: string;
  summary: string;
  updatedAt: string;
};

export type SeedArtifact = {
  key: string;
  title: string;
  summary: string;
  storageUri: string;
  mediaType: string;
  updatedAt: string;
  relatedEntities: MemoryReference[];
};

export type SeedAgent = {
  agentId: string;
  name: string;
  session: SeedSession;
  workingSummary: string;
  openLoops: MemoryOpenLoop[];
  recentEpisodes: MemoryEpisode[];
  stableFacts: MemoryFact[];
  artifacts: SeedArtifact[];
};

function nowIso() {
  return new Date().toISOString();
}

export function buildSeedSourceHealth(lastUpdatedAt: string | null): MemorySourceHealth[] {
  return [
    {
      sourceId: "seed-working-memory",
      label: "Seed working memory",
      layer: "working",
      status: "connected",
      lastUpdatedAt,
      note: "当前使用 Memory Hub 内建 seed provider 模拟热记忆状态和任务摘要。"
    },
    {
      sourceId: "seed-episodic-store",
      label: "Seed episodic store",
      layer: "episodic",
      status: "connected",
      lastUpdatedAt,
      note: "近期 episode 来自 Memory Hub 种子数据，可用于验证远端读链路与召回解释。"
    },
    {
      sourceId: "seed-semantic-store",
      label: "Seed semantic store",
      layer: "semantic",
      status: "partial",
      lastUpdatedAt,
      note: "稳定事实已可读取，但仍是 seed provider，尚未接入真实 PG/pgvector。"
    },
    {
      sourceId: "archive-artifacts",
      label: "Archive artifacts",
      layer: "archive",
      status: "connected",
      lastUpdatedAt,
      note: "当前冷记忆仅返回 artifact 指针，不做原始长文直接回灌。"
    }
  ];
}

export function agentRef(agentId: string, label: string): MemoryReference {
  return {
    entityType: "agent",
    entityId: agentId,
    label
  };
}

export function sessionRef(session: SeedSession): MemoryReference {
  return {
    entityType: "session",
    entityId: session.id,
    label: session.title
  };
}

function createSearchItem(
  item: MemoryOpenLoop | MemoryEpisode | MemoryFact,
  agent: SeedAgent
): MemorySearchItem {
  if ("nextAction" in item) {
    return {
      itemId: item.id,
      itemType: "open_loop",
      title: item.title,
      summary: item.nextAction,
      score: 0.9,
      layer: "working",
      sourceLabel: "Seed working memory",
      updatedAt: item.updatedAt,
      relatedEntities: item.relatedEntities,
      actionTarget: `/agents/${agent.agentId}#memory`
    };
  }

  if ("occurredAt" in item) {
    const sessionReference = item.relatedEntities.find((entity) => entity.entityType === "session");

    return {
      itemId: item.id,
      itemType: "episode",
      title: item.title,
      summary: item.summary,
      score: item.kind === "incident" ? 0.86 : 0.8,
      layer: item.sourceLayer,
      sourceLabel: "Seed episodic store",
      updatedAt: item.occurredAt,
      relatedEntities: item.relatedEntities,
      actionTarget: sessionReference
        ? `/chat?sessionId=${sessionReference.entityId}`
        : `/agents/${agent.agentId}#memory`
    };
  }

  return {
    itemId: item.id,
    itemType: "fact",
    title: item.title,
    summary: item.summary,
    score: item.confidence,
    layer: item.sourceLayer,
    sourceLabel: "Seed semantic store",
    updatedAt: item.updatedAt,
    relatedEntities: item.relatedEntities,
    actionTarget: `/agents/${agent.agentId}#memory`
  };
}

export function scoreSeedSearchItem(item: MemorySearchItem, query: string) {
  const normalizedQuery = query.trim().toLowerCase();

  if (!normalizedQuery) {
    return item.score;
  }

  const haystack = `${item.title} ${item.summary} ${item.relatedEntities
    .map((entity) => `${entity.entityType} ${entity.entityId} ${entity.label}`)
    .join(" ")}`.toLowerCase();

  if (haystack.includes(normalizedQuery)) {
    return Math.min(0.99, item.score + 0.1);
  }

  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  const matches = tokens.filter((token) => haystack.includes(token)).length;

  if (matches === 0) {
    return 0;
  }

  return Math.min(0.95, item.score * 0.72 + (matches / tokens.length) * 0.24);
}

function buildRecallContextPack(agent: SeedAgent): MemoryContextPackSummary {
  return {
    budgetTokens: 6800,
    includedSections: ["working_summary", "top_open_loops", "latest_episode", "stable_facts"],
    omittedNotes: [
      "原始 transcript 不直接回灌，只保留会话摘要与实体指针。",
      "低相关 artifact 已被省略，保留后续按需深读路径。"
    ],
    guidance: `${agent.name} 先围绕当前 open loops 和最近一次 episode 推进，再用稳定事实校正边界。`
  };
}

export function buildRecall(agent: SeedAgent): {
  preview: MemoryRecallPreview;
  detail: MemoryRecallDetail;
} {
  const selectedItems = [
    ...agent.openLoops.slice(0, 2).map((item) => createSearchItem(item, agent)),
    ...agent.recentEpisodes.slice(0, 1).map((item) => createSearchItem(item, agent)),
    ...agent.stableFacts.slice(0, 2).map((item) => createSearchItem(item, agent))
  ];

  return {
    preview: {
      recallId: `recall_agent_${agent.agentId}`,
      title: `${agent.name} 当前优先召回`,
      summary: `优先召回 ${Math.min(2, agent.openLoops.length)} 条 open loops、1 条近期 episode 和 2 条稳定事实。`,
      selectedCount: selectedItems.length,
      createdAt: agent.session.updatedAt
    },
    detail: MemoryRecallDetailSchema.parse({
      recallId: `recall_agent_${agent.agentId}`,
      query: `${agent.name} 当前任务收口`,
      scope: agentRef(agent.agentId, agent.name),
      status: "connected",
      createdAt: agent.session.updatedAt,
      rankingFactors: [
        {
          label: "Open loops first",
          weight: 0.4,
          reason: "当前阻塞和待推进事项优先级最高。"
        },
        {
          label: "Recent episode",
          weight: 0.3,
          reason: "优先保留最近一次情景记忆，避免重放整段 transcript。"
        },
        {
          label: "Stable facts",
          weight: 0.3,
          reason: "用稳定规则和风险提示校正当前动作边界。"
        }
      ],
      selectedItems,
      suppressedItems: agent.recentEpisodes.slice(1).map((item) => createSearchItem(item, agent)),
      finalContextPack: buildRecallContextPack(agent)
    })
  };
}

export function buildSeedSearchItems(agent: SeedAgent): MemorySearchItem[] {
  return [
    ...agent.openLoops.map((item) => createSearchItem(item, agent)),
    ...agent.recentEpisodes.map((item) => createSearchItem(item, agent)),
    ...agent.stableFacts.map((item) => createSearchItem(item, agent))
  ];
}

function fact(
  id: string,
  title: string,
  summary: string,
  confidence: number,
  updatedAt: string,
  relatedEntities: MemoryReference[]
): MemoryFact {
  return {
    id,
    title,
    summary,
    confidence,
    sourceLayer: "semantic",
    updatedAt,
    relatedEntities
  };
}

function episode(
  id: string,
  kind: MemoryEpisode["kind"],
  title: string,
  summary: string,
  tone: Tone,
  occurredAt: string,
  relatedEntities: MemoryReference[]
): MemoryEpisode {
  return {
    id,
    kind,
    title,
    summary,
    tone,
    occurredAt,
    sourceLayer: "episodic",
    relatedEntities
  };
}

function loop(
  id: string,
  title: string,
  status: MemoryOpenLoop["status"],
  tone: Tone,
  owner: string,
  updatedAt: string,
  nextAction: string,
  relatedEntities: MemoryReference[]
): MemoryOpenLoop {
  return {
    id,
    title,
    status,
    tone,
    owner,
    updatedAt,
    nextAction,
    relatedEntities
  };
}

function artifact(
  key: string,
  title: string,
  summary: string,
  storageUri: string,
  mediaType: string,
  updatedAt: string,
  relatedEntities: MemoryReference[]
): SeedArtifact {
  return {
    key,
    title,
    summary,
    storageUri,
    mediaType,
    updatedAt,
    relatedEntities
  };
}

export function buildSeedAgents(): SeedAgent[] {
  const generatedAt = nowIso();

  const researchSession: SeedSession = {
    id: "sess_rc_120",
    title: "发布前验证草稿",
    summary: "围绕研究总控的升级草稿做发布前验证，当前结论是可以进入 apply window。",
    updatedAt: generatedAt
  };
  const opsSession: SeedSession = {
    id: "sess_ops_204",
    title: "周度运维复盘",
    summary: "正在汇总本周告警、重启记录与发布结果，适合作为班次交接依据。",
    updatedAt: generatedAt
  };
  const financeSession: SeedSession = {
    id: "sess_fin_301",
    title: "成本巡检补采样",
    summary: "正在恢复财务哨兵的实时心跳与成本采集，优先确认断连根因。",
    updatedAt: generatedAt
  };

  const researchRef = agentRef("research-chief", "研究总控");
  const opsRef = agentRef("ops-watch", "运维观察员");
  const financeRef = agentRef("finance-sentry", "财务哨兵");

  const research: SeedAgent = {
    agentId: "research-chief",
    name: "研究总控",
    session: researchSession,
    workingSummary:
      "研究总控当前正准备切换新模型与工具集，最关键的是在 apply window 后立刻补上 post-restart 验证。",
    openLoops: [
      loop(
        "loop_research_apply",
        "完成待发布配置应用",
        "open",
        "amber",
        "策略平台主管",
        generatedAt,
        "在低风险窗口执行 apply，并把验证动作和 operationId 绑定在同一条操作流水里。",
        [researchRef]
      ),
      loop(
        "loop_research_verify",
        "执行重启后验证",
        "watch",
        "amber",
        "策略平台主管",
        generatedAt,
        "发送一条多工具最小验证任务，确认模型、工具和上下文窗口都已切换成功。",
        [researchRef, sessionRef(researchSession)]
      )
    ],
    recentEpisodes: [
      episode(
        "episode_research_apply_window",
        "decision",
        "升级草稿已进入发布窗口",
        "diff 预览与校验均已通过，当前可以进入 apply 与 restart verify 阶段。",
        "amber",
        generatedAt,
        [researchRef, sessionRef(researchSession)]
      ),
      episode(
        "episode_research_validation",
        "fix",
        "验证建议已收敛",
        "建议使用一条多工具联动任务验证模型、审批策略和图像工具边界。",
        "mint",
        generatedAt,
        [researchRef]
      )
    ],
    stableFacts: [
      fact(
        "fact_research_release_stage",
        "当前发布阶段",
        "待应用，且应用后必须补一条 restart verify。",
        0.92,
        generatedAt,
        [researchRef]
      ),
      fact(
        "fact_research_boundary",
        "当前风险边界",
        "发布窗口内只能做受控验证，不应叠加新的高风险配置改动。",
        0.84,
        generatedAt,
        [researchRef]
      ),
      fact(
        "fact_research_owner",
        "当前 owner",
        "策略平台主管对 apply window 和验收结论负责。",
        0.79,
        generatedAt,
        [researchRef]
      )
    ],
    artifacts: [
      artifact(
        "artifact_research_release_checklist",
        "发布验证清单",
        "记录 apply window、restart verify 和验收结论的操作清单。",
        "workspace://operations/release-checklist.md",
        "text/markdown",
        generatedAt,
        [researchRef, sessionRef(researchSession)]
      )
    ]
  };

  const ops: SeedAgent = {
    agentId: "ops-watch",
    name: "运维观察员",
    session: opsSession,
    workingSummary:
      "运维观察员当前聚焦于复盘最近 7 天告警、重启记录和未闭环事项，重点是补齐验证链路和断连恢复。",
    openLoops: [
      loop(
        "loop_ops_design_verify",
        "补齐设计台的重启后验证",
        "watch",
        "amber",
        "平台值班",
        generatedAt,
        "补发 post-restart 验证会话，确认设计台的新模板和图像配额已真正生效。",
        [opsRef]
      ),
      loop(
        "loop_ops_finance_signal",
        "恢复财务哨兵实时信号",
        "blocked",
        "rust",
        "平台值班",
        generatedAt,
        "优先检查进程状态、网关采样和自动重启策略，再决定是否需要人工恢复。",
        [opsRef, financeRef]
      )
    ],
    recentEpisodes: [
      episode(
        "episode_ops_weekly_review",
        "session",
        "周度运维复盘正在进行",
        "本周已有 2 次异常重启、1 次配置应用和 3 条待关闭告警进入复盘。",
        "teal",
        generatedAt,
        [opsRef, sessionRef(opsSession)]
      ),
      episode(
        "episode_ops_design_restart",
        "incident",
        "设计台重启后缺少验证信号",
        "systemd 已返回成功，但当前还没有拿到首条 post-restart 会话结果。",
        "amber",
        generatedAt,
        [opsRef]
      )
    ],
    stableFacts: [
      fact(
        "fact_ops_restart_rule",
        "恢复策略约束",
        "所有重启动作都必须有 post-restart 验证，否则不能判定闭环成功。",
        0.91,
        generatedAt,
        [opsRef]
      ),
      fact(
        "fact_ops_priority",
        "当前最高优先级",
        "断连恢复优先于例行复盘，尤其是影响财务与成本采集的链路。",
        0.82,
        generatedAt,
        [opsRef, financeRef]
      )
    ],
    artifacts: [
      artifact(
        "artifact_ops_weekly_review",
        "运维周报草稿",
        "汇总本周异常重启、验证缺口和待关闭告警。",
        "workspace://ops/weekly-review.md",
        "text/markdown",
        generatedAt,
        [opsRef, sessionRef(opsSession)]
      )
    ]
  };

  const finance: SeedAgent = {
    agentId: "finance-sentry",
    name: "财务哨兵",
    session: financeSession,
    workingSummary:
      "财务哨兵目前处于恢复期，最重要的是重新拿到实时心跳、补齐成本采集缺口，并确认巡检不会重复记账。",
    openLoops: [
      loop(
        "loop_finance_recover",
        "恢复实时心跳与成本采样",
        "blocked",
        "rust",
        "财务运营",
        generatedAt,
        "先检查 openclaw service、gateway 连接和采样脚本，再决定是否需要人工重启。",
        [financeRef, sessionRef(financeSession)]
      ),
      loop(
        "loop_finance_reconcile",
        "补做断连窗口的成本对账",
        "open",
        "amber",
        "财务运营",
        generatedAt,
        "恢复信号后先做时间窗对账，确认没有重复采集或漏采样。",
        [financeRef]
      )
    ],
    recentEpisodes: [
      episode(
        "episode_finance_disconnect",
        "incident",
        "连续三次采样未命中",
        "最近 15 分钟没有可信心跳，当前无法确认会话与成本巡检是否仍在运行。",
        "rust",
        generatedAt,
        [financeRef, sessionRef(financeSession)]
      ),
      episode(
        "episode_finance_recovery_plan",
        "decision",
        "恢复顺序已经明确",
        "先确认进程与网关，再补时间窗对账，最后恢复自动巡检。",
        "teal",
        generatedAt,
        [financeRef]
      )
    ],
    stableFacts: [
      fact(
        "fact_finance_guardrail",
        "恢复期护栏",
        "未完成对账前，不应恢复自动出数和外部预算告警。",
        0.9,
        generatedAt,
        [financeRef]
      ),
      fact(
        "fact_finance_owner",
        "责任边界",
        "财务运营负责确认对账结果，平台值班负责恢复信号链路。",
        0.78,
        generatedAt,
        [financeRef, opsRef]
      )
    ],
    artifacts: [
      artifact(
        "artifact_finance_reconcile_window",
        "断连窗口对账说明",
        "记录断连时间窗、补采样范围和重复记账护栏。",
        "workspace://finance/reconcile-window.md",
        "text/markdown",
        generatedAt,
        [financeRef, sessionRef(financeSession)]
      )
    ]
  };

  return [research, ops, finance];
}
