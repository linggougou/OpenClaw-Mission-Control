import {
  AgentMemoryViewSchema,
  EntityMemoryViewSchema,
  MemoryEpisodeListDataSchema,
  MemoryOverviewSchema,
  MemoryRecallDetailSchema,
  MemorySearchDataSchema,
  type AgentRecord,
  type AuditEvent,
  type MemoryEpisode,
  type MemoryFact,
  type MemoryOpenLoop,
  type MemoryReference,
  type MemoryScopeType,
  type MemorySearchItem,
  type SessionRecord,
  type Tone
} from "@openclaw-mission-control/shared";
import { loadReadModel } from "./openclaw-read-model.js";

const MEMORY_STATUS = "partial" as const;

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

function createId(prefix: string, value: string) {
  return `${prefix}_${value.replace(/[^a-zA-Z0-9_-]+/g, "_")}`;
}

function toneForLoop(agent: AgentRecord): Tone {
  switch (agent.status) {
    case "disconnected":
    case "config-error":
      return "rust";
    case "pending-apply":
    case "restarting":
      return "amber";
    default:
      return "teal";
  }
}

function statusForLoop(agent: AgentRecord): "open" | "watch" | "blocked" {
  switch (agent.status) {
    case "disconnected":
    case "config-error":
      return "blocked";
    case "restarting":
      return "watch";
    default:
      return "open";
  }
}

function buildAgentReference(agent: AgentRecord): MemoryReference {
  return {
    entityType: "agent",
    entityId: agent.id,
    label: agent.name
  };
}

function buildSessionReference(session: SessionRecord): MemoryReference {
  return {
    entityType: "session",
    entityId: session.id,
    label: session.title
  };
}

function buildSourceHealth(lastUpdatedAt: string | null) {
  return [
    {
      sourceId: "workspace-files",
      label: "Workspace file bridge",
      layer: "archive" as const,
      status: "connected" as const,
      lastUpdatedAt,
      note: "当前通过工作区文件、会话投影和审计记录提供只读记忆视图。"
    },
    {
      sourceId: "episodic-projection",
      label: "Episodic projection",
      layer: "episodic" as const,
      status: "connected" as const,
      lastUpdatedAt,
      note: "基于会话与审计事件生成近期 episode，但尚未写入独立温记忆存储。"
    },
    {
      sourceId: "working-memory",
      label: "Working memory cache",
      layer: "working" as const,
      status: "partial" as const,
      lastUpdatedAt: null,
      note: "当前使用派生 working summary，占位 Redis 热记忆设计。"
    },
    {
      sourceId: "semantic-memory",
      label: "Semantic memory hub",
      layer: "semantic" as const,
      status: "not_connected" as const,
      lastUpdatedAt: null,
      note: "长期事实与关系图仍处于 contract-first 阶段，尚未连接真实 Memory Hub。"
    }
  ];
}

function latestIndexedAt(sessions: SessionRecord[], audits: AuditEvent[]) {
  const timestamps = [
    ...sessions.map((session) => session.updatedAtMs),
    ...audits
      .map((audit) => audit.occurredAt ?? audit.time)
      .map((value) => Date.parse(value))
      .filter((value) => !Number.isNaN(value))
  ];

  if (timestamps.length === 0) {
    return null;
  }

  return new Date(Math.max(...timestamps)).toISOString();
}

function buildOpenLoops(agent: AgentRecord, sessions: SessionRecord[]): MemoryOpenLoop[] {
  const loops: MemoryOpenLoop[] = [];
  const baseTone = toneForLoop(agent);
  const baseStatus = statusForLoop(agent);
  const updatedAt = new Date().toISOString();
  const relatedEntities = [buildAgentReference(agent)];

  if (agent.draftState !== "无草稿") {
    loops.push({
      id: createId("loop", `${agent.id}_draft`),
      title: "收口当前草稿变更",
      status: agent.status === "config-error" ? "blocked" : "open",
      tone: agent.status === "config-error" ? "rust" : "amber",
      owner: agent.owner,
      updatedAt,
      nextAction:
        agent.status === "config-error"
          ? "先修复校验失败字段，再重新运行 validate 和 diff。"
          : "先完成 validate 与 diff，再决定应用窗口与重启策略。",
      relatedEntities
    });
  }

  if (agent.status === "pending-apply") {
    loops.push({
      id: createId("loop", `${agent.id}_apply`),
      title: "完成待发布配置应用",
      status: "open",
      tone: "amber",
      owner: agent.owner,
      updatedAt,
      nextAction: "在低风险窗口执行 apply，并立刻安排重启后验证。",
      relatedEntities
    });
  }

  if (agent.status === "restarting") {
    loops.push({
      id: createId("loop", `${agent.id}_restart_verify`),
      title: "执行重启后验证",
      status: "watch",
      tone: "amber",
      owner: agent.owner,
      updatedAt,
      nextAction: "发送一条最小验证会话，确认模型、工具与工作区均已切换到新状态。",
      relatedEntities
    });
  }

  if (agent.status === "disconnected") {
    loops.push({
      id: createId("loop", `${agent.id}_recover_signal`),
      title: "恢复实时心跳与会话采样",
      status: "blocked",
      tone: "rust",
      owner: agent.owner,
      updatedAt,
      nextAction: "优先检查进程、网关连接与自动重启策略，再确认是否需要人工恢复。",
      relatedEntities
    });
  }

  if (agent.status === "config-error") {
    loops.push({
      id: createId("loop", `${agent.id}_fix_config`),
      title: "修复阻塞应用的配置错误",
      status: "blocked",
      tone: "rust",
      owner: agent.owner,
      updatedAt,
      nextAction: "补齐缺失字段并重新生成可读的校验摘要，避免重复发布失败。",
      relatedEntities
    });
  }

  if (loops.length === 0 && sessions[0]) {
    loops.push({
      id: createId("loop", `${agent.id}_session_followup`),
      title: "整理当前会话的下一步动作",
      status: baseStatus,
      tone: baseTone,
      owner: agent.owner,
      updatedAt,
      nextAction: "从最近一条活跃会话中提炼交付物、风险和待确认事项。",
      relatedEntities: [...relatedEntities, buildSessionReference(sessions[0])]
    });
  }

  return loops.slice(0, 4);
}

function episodeKindFromTone(tone: Tone): MemoryEpisode["kind"] {
  if (tone === "rust") {
    return "incident";
  }

  if (tone === "mint") {
    return "fix";
  }

  return "decision";
}

function buildEpisodes(
  agent: AgentRecord,
  sessions: SessionRecord[],
  audits: AuditEvent[]
): MemoryEpisode[] {
  const sessionEpisodes = sessions.slice(0, 2).map((session) => ({
    id: createId("episode", session.id),
    kind: "session" as const,
    title: session.title,
    summary: session.summary,
    tone: session.tone,
    occurredAt: toIso(session.updatedAtMs),
    sourceLayer: "episodic" as const,
    relatedEntities: [buildAgentReference(agent), buildSessionReference(session)]
  }));

  const auditEpisodes = audits.slice(0, 2).map((audit, index) => ({
    id: createId("episode", `${agent.id}_audit_${index}`),
    kind: episodeKindFromTone(audit.tone),
    title: audit.title,
    summary: audit.detail,
    tone: audit.tone,
    occurredAt: toIso(audit.occurredAt ?? audit.time),
    sourceLayer: "episodic" as const,
    relatedEntities: [buildAgentReference(agent)]
  }));

  return [...sessionEpisodes, ...auditEpisodes]
    .sort((left, right) => Date.parse(right.occurredAt) - Date.parse(left.occurredAt))
    .slice(0, 5);
}

function buildFacts(agent: AgentRecord): MemoryFact[] {
  const updatedAt = new Date().toISOString();
  const relatedEntities = [buildAgentReference(agent)];

  const fixedFacts: MemoryFact[] = [
    {
      id: createId("fact", `${agent.id}_release_stage`),
      title: "当前发布阶段",
      summary: agent.releaseStage,
      confidence: 0.9,
      sourceLayer: "semantic",
      updatedAt,
      relatedEntities
    },
    {
      id: createId("fact", `${agent.id}_restart_plan`),
      title: "重启策略提示",
      summary: agent.restartPlan,
      confidence: 0.78,
      sourceLayer: "semantic",
      updatedAt,
      relatedEntities
    },
    {
      id: createId("fact", `${agent.id}_risk_note`),
      title: "当前风险提示",
      summary: agent.riskNote,
      confidence: 0.82,
      sourceLayer: "semantic",
      updatedAt,
      relatedEntities
    }
  ];

  const signalFacts = agent.recentSignals.slice(0, 3).map((signal, index) => ({
    id: createId("fact", `${agent.id}_signal_${index}`),
    title: `近期信号 ${index + 1}`,
    summary: signal,
    confidence: 0.72,
    sourceLayer: "semantic" as const,
    updatedAt,
    relatedEntities
  }));

  return [...fixedFacts, ...signalFacts];
}

function openLoopToSearchItem(loop: MemoryOpenLoop): MemorySearchItem {
  return {
    itemId: loop.id,
    itemType: "open_loop",
    title: loop.title,
    summary: loop.nextAction,
    score: 0.88,
    layer: "working",
    sourceLabel: "Derived working memory",
    updatedAt: loop.updatedAt,
    relatedEntities: loop.relatedEntities,
    actionTarget: `/agents/${loop.relatedEntities[0]?.entityId ?? ""}#memory`
  };
}

function episodeToSearchItem(episode: MemoryEpisode): MemorySearchItem {
  return {
    itemId: episode.id,
    itemType: "episode",
    title: episode.title,
    summary: episode.summary,
    score: 0.81,
    layer: episode.sourceLayer,
    sourceLabel: "Episodic projection",
    updatedAt: episode.occurredAt,
    relatedEntities: episode.relatedEntities,
    actionTarget: episode.relatedEntities.find((item) => item.entityType === "session")
      ? `/chat?sessionId=${episode.relatedEntities.find((item) => item.entityType === "session")?.entityId}`
      : `/agents/${episode.relatedEntities[0]?.entityId ?? ""}#memory`
  };
}

function factToSearchItem(fact: MemoryFact): MemorySearchItem {
  return {
    itemId: fact.id,
    itemType: "fact",
    title: fact.title,
    summary: fact.summary,
    score: fact.confidence,
    layer: fact.sourceLayer,
    sourceLabel: "Semantic draft projection",
    updatedAt: fact.updatedAt,
    relatedEntities: fact.relatedEntities,
    actionTarget: `/agents/${fact.relatedEntities[0]?.entityId ?? ""}#memory`
  };
}

function buildRecallPreview(
  agent: AgentRecord,
  loops: MemoryOpenLoop[],
  episodes: MemoryEpisode[],
  facts: MemoryFact[],
  createdAt: string
) {
  const selectedCount = Math.min(2, loops.length) + Math.min(1, episodes.length) + Math.min(2, facts.length);
  return {
    recallId: `recall_agent_${agent.id}`,
    title: "当前优先级召回",
    summary: `优先召回 ${Math.min(2, loops.length)} 条 open loops、${Math.min(1, episodes.length)} 条近期 episode 和 ${Math.min(2, facts.length)} 条稳定事实。`,
    selectedCount,
    createdAt
  };
}

function buildWorkingSummary(agent: AgentRecord, sessions: SessionRecord[]) {
  const activeSession = sessions[0];

  if (!activeSession) {
    return `${agent.name} 当前没有活跃会话，应该优先围绕“${agent.releaseStage}”和“${agent.riskNote}”推进下一步。`;
  }

  return `${agent.name} 当前聚焦于“${activeSession.title}”。运行摘要是：${activeSession.summary} 当前最值得注意的是 ${agent.riskNote}`;
}

function buildAgentMemoryFromReadModel(
  agent: AgentRecord,
  sessions: SessionRecord[],
  audits: AuditEvent[]
) {
  const agentSessions = sessions
    .filter((session) => session.agentId === agent.id)
    .sort((left, right) => right.updatedAtMs - left.updatedAtMs);
  const agentAudits = audits
    .filter((audit) => audit.agentId === agent.id || audit.target === agent.id)
    .slice(0, 4);
  const lastIndexedAt = latestIndexedAt(agentSessions, agentAudits);
  const openLoops = buildOpenLoops(agent, agentSessions);
  const recentEpisodes = buildEpisodes(agent, agentSessions, agentAudits);
  const stableFacts = buildFacts(agent);
  const createdAt = lastIndexedAt ?? new Date().toISOString();

  return AgentMemoryViewSchema.parse({
    agentId: agent.id,
    name: agent.name,
    sourceStatus: MEMORY_STATUS,
    workingSummary: buildWorkingSummary(agent, agentSessions),
    lastIndexedAt,
    openLoops,
    recentEpisodes,
    stableFacts,
    recentRecalls: [
      buildRecallPreview(agent, openLoops, recentEpisodes, stableFacts, createdAt)
    ],
    sourceHealth: buildSourceHealth(lastIndexedAt)
  });
}

function scoreItem(item: MemorySearchItem, query: string) {
  const haystack = `${item.title} ${item.summary} ${item.relatedEntities
    .map((entity) => `${entity.entityType} ${entity.entityId} ${entity.label}`)
    .join(" ")}`.toLowerCase();
  const normalizedQuery = query.trim().toLowerCase();

  if (!normalizedQuery) {
    return item.score;
  }

  if (haystack.includes(normalizedQuery)) {
    return Math.min(0.99, item.score + 0.12);
  }

  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  const matches = tokens.filter((token) => haystack.includes(token)).length;
  if (matches === 0) {
    return 0;
  }

  return Math.min(0.95, item.score * 0.7 + (matches / tokens.length) * 0.25);
}

export async function getMemoryOverview() {
  const readModel = await loadReadModel();
  const memoryViews = readModel.agents.map((agent) =>
    buildAgentMemoryFromReadModel(agent, readModel.sessions, readModel.auditEvents)
  );

  const counts = {
    agentsWithMemory: memoryViews.length,
    openLoops: memoryViews.reduce((sum, item) => sum + item.openLoops.length, 0),
    episodes: memoryViews.reduce((sum, item) => sum + item.recentEpisodes.length, 0),
    facts: memoryViews.reduce((sum, item) => sum + item.stableFacts.length, 0),
    recalls: memoryViews.reduce((sum, item) => sum + item.recentRecalls.length, 0)
  };

  const highlights = readModel.agents
    .filter((agent) =>
      ["pending-apply", "restarting", "disconnected", "config-error"].includes(
        agent.status
      )
    )
    .slice(0, 4)
    .map((agent) => ({
      id: createId("memory_highlight", agent.id),
      tone: toneForLoop(agent),
      title: `${agent.name} 需要记忆驱动的收口`,
      detail: `${agent.releaseStage}。当前建议优先参考其 open loops、近期 episode 和风险提示。`,
      actionLabel: "打开记忆面板",
      actionTarget: `/agents/${agent.id}#memory`
    }));

  return MemoryOverviewSchema.parse({
    providerMode: "local_projection",
    status: MEMORY_STATUS,
    counts,
    sourceHealth: buildSourceHealth(new Date().toISOString()),
    highlights
  });
}

export async function getAgentMemoryView(agentId: string) {
  const readModel = await loadReadModel();
  const agent = readModel.agents.find((item) => item.id === agentId);

  if (!agent) {
    return null;
  }

  return buildAgentMemoryFromReadModel(agent, readModel.sessions, readModel.auditEvents);
}

export async function getAgentMemoryEpisodes(agentId: string) {
  const memory = await getAgentMemoryView(agentId);

  if (!memory) {
    return null;
  }

  return MemoryEpisodeListDataSchema.parse({
    agentId,
    items: memory.recentEpisodes
  });
}

export async function getEntityMemoryView(
  entityType: MemoryScopeType,
  entityId: string
) {
  const readModel = await loadReadModel();

  if (entityType === "agent") {
    const agentMemory = await getAgentMemoryView(entityId);
    if (!agentMemory) {
      return null;
    }

    return EntityMemoryViewSchema.parse({
      entityType,
      entityId,
      title: agentMemory.name,
      summary: agentMemory.workingSummary,
      sourceStatus: agentMemory.sourceStatus,
      lastIndexedAt: agentMemory.lastIndexedAt,
      recentEpisodes: agentMemory.recentEpisodes,
      stableFacts: agentMemory.stableFacts,
      relatedEntities: [{ entityType: "agent", entityId, label: agentMemory.name }],
      sourceHealth: agentMemory.sourceHealth
    });
  }

  if (entityType === "session") {
    const session = readModel.sessions.find((item) => item.id === entityId);
    if (!session) {
      return null;
    }

    const agent = readModel.agents.find((item) => item.id === session.agentId);
    const relatedAgent = agent ? [buildAgentReference(agent)] : [];
    const stableFacts = session.guidance.slice(0, 3).map((guidance, index) => ({
      id: createId("fact", `${session.id}_guidance_${index}`),
      title: `会话导向 ${index + 1}`,
      summary: guidance,
      confidence: 0.68,
      sourceLayer: "semantic" as const,
      updatedAt: toIso(session.updatedAtMs),
      relatedEntities: [
        {
          entityType: "session" as const,
          entityId: session.id,
          label: session.title
        },
        ...relatedAgent
      ]
    }));

    return EntityMemoryViewSchema.parse({
      entityType,
      entityId,
      title: session.title,
      summary: session.summary,
      sourceStatus: MEMORY_STATUS,
      lastIndexedAt: toIso(session.updatedAtMs),
      recentEpisodes: [
        {
          id: createId("episode", session.id),
          kind: "session",
          title: session.title,
          summary: session.summary,
          tone: session.tone,
          occurredAt: toIso(session.updatedAtMs),
          sourceLayer: "episodic",
          relatedEntities: [
            {
              entityType: "session",
              entityId: session.id,
              label: session.title
            },
            ...relatedAgent
          ]
        }
      ],
      stableFacts,
      relatedEntities: [
        {
          entityType: "session",
          entityId: session.id,
          label: session.title
        },
        ...relatedAgent
      ],
      sourceHealth: buildSourceHealth(toIso(session.updatedAtMs))
    });
  }

  const search = await searchMemory(entityId);
  const relatedItems = search.items.slice(0, 4);

  return EntityMemoryViewSchema.parse({
    entityType,
    entityId,
    title: `${entityType}:${entityId}`,
    summary:
      "当前仍处于 contract-first 阶段。这个实体的记忆视图来自跨代理搜索结果，而不是独立的 canonical memory entry。",
    sourceStatus: MEMORY_STATUS,
    lastIndexedAt: new Date().toISOString(),
    recentEpisodes: [],
    stableFacts: [],
    relatedEntities: relatedItems.flatMap((item) => item.relatedEntities).slice(0, 6),
    sourceHealth: buildSourceHealth(new Date().toISOString())
  });
}

export async function searchMemory(query: string) {
  const readModel = await loadReadModel();
  const memoryViews = readModel.agents.map((agent) =>
    buildAgentMemoryFromReadModel(agent, readModel.sessions, readModel.auditEvents)
  );

  const rawItems = memoryViews.flatMap((view) => [
    ...view.openLoops.map(openLoopToSearchItem),
    ...view.recentEpisodes.map(episodeToSearchItem),
    ...view.stableFacts.map(factToSearchItem)
  ]);

  const items = rawItems
    .map((item) => ({
      ...item,
      score: scoreItem(item, query)
    }))
    .filter((item) => (query.trim() ? item.score > 0 : true))
    .sort((left, right) => right.score - left.score)
    .slice(0, 12);

  return MemorySearchDataSchema.parse({
    query,
    items
  });
}

export async function getRecallDetail(recallId: string) {
  const agentId = recallId.replace(/^recall_agent_/, "");
  const memory = await getAgentMemoryView(agentId);

  if (!memory) {
    return null;
  }

  const selectedItems = [
    ...memory.openLoops.slice(0, 2).map(openLoopToSearchItem),
    ...memory.recentEpisodes.slice(0, 1).map(episodeToSearchItem),
    ...memory.stableFacts.slice(0, 2).map(factToSearchItem)
  ];
  const suppressedItems = [
    ...memory.recentEpisodes.slice(1).map(episodeToSearchItem),
    ...memory.stableFacts.slice(2).map(factToSearchItem)
  ].slice(0, 3);

  return MemoryRecallDetailSchema.parse({
    recallId,
    query: `解释 ${memory.name} 当前优先级、风险和下一步动作`,
    scope: {
      entityType: "agent",
      entityId: memory.agentId,
      label: memory.name
    },
    status: memory.sourceStatus,
    createdAt: memory.recentRecalls[0]?.createdAt ?? new Date().toISOString(),
    rankingFactors: [
      {
        label: "scope_match",
        weight: 0.96,
        reason: "优先使用当前 agent 自身的 open loops、recent episodes 和 stable facts。"
      },
      {
        label: "recency",
        weight: 0.84,
        reason: "近期会话与最近审计事件拥有更高召回权重。"
      },
      {
        label: "risk_signal",
        weight: 0.81,
        reason: "pending-apply、restarting、disconnected、config-error 会提高相关条目的优先级。"
      },
      {
        label: "operator_explainability",
        weight: 0.72,
        reason: "优先选择能被运维界面直接解释和追踪的条目。"
      }
    ],
    selectedItems,
    suppressedItems,
    finalContextPack: {
      budgetTokens: 1600,
      includedSections: [
        "working_summary",
        "top_open_loops",
        "recent_episode",
        "stable_facts"
      ],
      omittedNotes: [
        "raw transcript is omitted by default",
        "tool-level logs stay behind the session drill-down"
      ],
      guidance: "先把当前阶段、阻塞点和风险讲清楚，再决定是否需要继续深读原始会话或文件。"
    }
  });
}
