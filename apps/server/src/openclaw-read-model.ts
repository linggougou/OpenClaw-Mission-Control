import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import {
  AgentRecordSchema,
  AuditEventSchema,
  SettingGroupSchema,
  SessionRecordSchema,
  SystemSummarySchema,
  type AgentRecord,
  type AgentStatus,
  type AuditEvent,
  type SessionMessage,
  type SessionRecord,
  type SessionToolEvent,
  type SettingGroup,
  type SystemSummary,
  type Tone
} from "@openclaw-mission-control/shared";
import {
  buildOpenClawExecEnv,
  inspectOpenClawBin,
  resolveOpenClawBin
} from "./openclaw-bin.js";

const execFileAsync = promisify(execFile);
const CACHE_TTL_MS = 2_000;

type CliAgent = {
  id: string;
  name?: string;
  identityName?: string;
  workspace: string;
  agentDir: string;
  model: string;
  isDefault?: boolean;
};

type CliSessionMeta = {
  key: string;
  sessionId: string;
  updatedAt: number;
  ageMs: number;
  abortedLastRun?: boolean;
  totalTokens?: number | null;
  model?: string;
  modelProvider?: string;
  contextTokens?: number | null;
  agentId: string;
  kind?: string;
  systemSent?: boolean;
};

type CliSessionsOutput = {
  stores: Array<{
    agentId: string;
    path: string;
  }>;
  count: number;
  sessions: CliSessionMeta[];
};

type CliHealthAgent = {
  agentId: string;
  isDefault?: boolean;
  heartbeat: {
    enabled: boolean;
    every: string;
    everyMs: number | null;
  };
  sessions: {
    path: string;
    count: number;
    recent: Array<{
      key: string;
      updatedAt: number;
      age: number;
    }>;
  };
};

type CliHealth = {
  ok: boolean;
  ts: number;
  heartbeatSeconds?: number;
  defaultAgentId?: string;
  agents: CliHealthAgent[];
};

type CliGatewayStatus = {
  runtimeVersion?: string;
  heartbeat?: {
    defaultAgentId?: string;
    agents?: Array<{
      agentId: string;
      enabled: boolean;
      every: string;
      everyMs: number | null;
    }>;
  };
  sessions?: {
    count?: number;
    defaults?: {
      model?: string;
      contextTokens?: number;
    };
    recent?: Array<{
      agentId: string;
      sessionId: string;
      updatedAt: number;
      age: number;
      abortedLastRun?: boolean;
      totalTokens?: number | null;
      totalTokensFresh?: boolean;
      model?: string;
      contextTokens?: number | null;
    }>;
    byAgent?: Array<{
      agentId: string;
      path: string;
      count: number;
      recent: Array<{
        sessionId: string;
        updatedAt: number;
        age: number;
      }>;
    }>;
  };
};

type SessionStoreEntry = {
  sessionId: string;
  updatedAt: number;
  systemSent?: boolean;
  sessionFile?: string;
  origin?: {
    label?: string;
  };
  deliveryContext?: {
    to?: string;
  };
  lastTo?: string;
  model?: string;
  modelProvider?: string;
  contextTokens?: number | null;
};

type SessionFileLine = {
  type: string;
  timestamp?: string;
  message?: {
    role?: string;
    toolName?: string;
    content?: Array<Record<string, unknown>>;
    details?: {
      exitCode?: number;
      durationMs?: number;
      aggregated?: string;
    };
    isError?: boolean;
  };
};

type ReadModel = {
  summary: SystemSummary;
  agents: AgentRecord[];
  sessions: SessionRecord[];
  auditEvents: AuditEvent[];
  settingGroups: SettingGroup[];
};

function normalizeErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

let cachedReadModel: ReadModel | null = null;
let cachedAt = 0;
let inflightReadModel: Promise<ReadModel> | null = null;

function formatAge(ageMs?: number | null) {
  if (ageMs == null) {
    return "未知";
  }

  const minutes = Math.max(1, Math.floor(ageMs / 60_000));

  if (minutes < 60) {
    return `${minutes} 分钟前`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `${hours} 小时前`;
  }

  const days = Math.floor(hours / 24);
  return `${days} 天前`;
}

function formatTime(timestampMs?: number | null) {
  if (timestampMs == null) {
    return "未知";
  }

  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(new Date(timestampMs));
}

function summarizeText(input: string, limit = 36) {
  const normalized = input.replace(/\s+/g, " ").trim();

  if (normalized.length <= limit) {
    return normalized;
  }

  return `${normalized.slice(0, limit - 1)}…`;
}

function mapToneForStatus(status: AgentStatus): Tone {
  switch (status) {
    case "online-idle":
      return "mint";
    case "online-running":
      return "teal";
    case "disconnected":
    case "config-error":
      return "rust";
    default:
      return "amber";
  }
}

function extractTextContent(content?: Array<Record<string, unknown>>) {
  if (!content) {
    return "";
  }

  const parts = content
    .map((item) => {
      if (item.type === "text" && typeof item.text === "string") {
        return item.text;
      }

      return "";
    })
    .filter(Boolean);

  return parts.join("\n").trim();
}

function extractToolCalls(content?: Array<Record<string, unknown>>) {
  if (!content) {
    return [];
  }

  return content
    .filter(
      (item) =>
        item.type === "toolCall" &&
        typeof item.name === "string" &&
        typeof item.arguments === "object"
    )
    .map((item) => ({
      name: String(item.name),
      arguments:
        item.arguments && typeof item.arguments === "object"
          ? JSON.stringify(item.arguments)
          : "{}"
    }));
}

function deriveAgentStatus(args: {
  recentAgeMs: number | null;
  heartbeatEnabled: boolean;
  sessionCount: number;
}): AgentStatus {
  const { recentAgeMs, heartbeatEnabled, sessionCount } = args;

  if (recentAgeMs != null && recentAgeMs <= 30 * 60_000) {
    return "online-running";
  }

  if (recentAgeMs != null && recentAgeMs > 24 * 60 * 60_000) {
    return "degraded";
  }

  if (sessionCount > 0 && recentAgeMs != null && recentAgeMs > 6 * 60 * 60_000) {
    return "degraded";
  }

  if (!heartbeatEnabled && sessionCount === 0) {
    return "online-idle";
  }

  return "online-idle";
}

function deriveSessionStatus(args: {
  ageMs: number;
  abortedLastRun?: boolean | undefined;
  hasError: boolean;
}): { label: string; tone: Tone } {
  if (args.abortedLastRun) {
    return {
      label: "已中断",
      tone: "rust"
    };
  }

  if (args.hasError) {
    return {
      label: "需关注",
      tone: "rust"
    };
  }

  if (args.ageMs <= 30 * 60_000) {
    return {
      label: "进行中",
      tone: "teal"
    };
  }

  if (args.ageMs <= 6 * 60 * 60_000) {
    return {
      label: "近期活跃",
      tone: "mint"
    };
  }

  return {
    label: "近期会话",
    tone: "amber"
  };
}

async function runOpenClawJson<T>(args: string[]) {
  const openclawBin = await resolveOpenClawBin();
  const { stdout } = await execFileAsync(openclawBin, args, {
    env: buildOpenClawExecEnv(openclawBin),
    timeout: 10_000,
    maxBuffer: 8 * 1024 * 1024
  });

  return JSON.parse(stdout) as T;
}

async function readSessionStoreEntries(storePath: string) {
  const raw = await readFile(storePath, "utf8");
  const parsed = JSON.parse(raw) as Record<string, SessionStoreEntry>;
  return parsed;
}

async function readSessionFileProjection(sessionFile: string, agentName: string) {
  const raw = await readFile(sessionFile, "utf8");
  const lines = raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line) as SessionFileLine);

  const messages: SessionMessage[] = [];
  const toolEvents: SessionToolEvent[] = [];
  let lastAssistantText = "";
  let firstUserText = "";

  for (const line of lines) {
    if (line.type !== "message" || !line.message?.role) {
      continue;
    }

    const meta = formatTime(line.timestamp ? Date.parse(line.timestamp) : null);
    const body = extractTextContent(line.message.content);

    if (line.message.role === "user") {
      if (!firstUserText && body) {
        firstUserText = body;
      }

      if (body) {
        messages.push({
          id: `${line.type}-${messages.length}`,
          speaker: "operator",
          label: "操作人",
          body,
          meta
        });
      }

      continue;
    }

    if (line.message.role === "assistant") {
      const toolCalls = extractToolCalls(line.message.content);

      for (const toolCall of toolCalls) {
        toolEvents.push({
          name: toolCall.name,
          result: "已调用",
          tone: "teal",
          detail: summarizeText(toolCall.arguments, 80)
        });
      }

      if (body) {
        lastAssistantText = body;
        messages.push({
          id: `${line.type}-${messages.length}`,
          speaker: "assistant",
          label: agentName,
          body,
          meta
        });
      }

      continue;
    }

    if (line.message.role === "toolResult") {
      const toolName = line.message.toolName ?? "unknown";
      const aggregated = line.message.details?.aggregated?.trim() ?? body;
      const toolBody =
        aggregated ||
        (line.message.isError ? "工具执行失败。" : "工具执行完成，但没有返回文本。");

      toolEvents.push({
        name: toolName,
        result: line.message.isError ? "失败" : "完成",
        tone: line.message.isError ? "rust" : "mint",
        detail: summarizeText(toolBody, 120)
      });
      messages.push({
        id: `${line.type}-${messages.length}`,
        speaker: "tool",
        label: `tool: ${toolName}`,
        body: toolBody,
        meta
      });
    }
  }

  return {
    title: firstUserText ? summarizeText(firstUserText, 18) : `${agentName} 会话`,
    summary: lastAssistantText
      ? summarizeText(lastAssistantText, 60)
      : firstUserText
        ? summarizeText(firstUserText, 60)
        : `${agentName} 最近一次会话。`,
    messages: messages.slice(-10),
    toolEvents: toolEvents.slice(-6)
  };
}

async function buildLiveReadModel(): Promise<ReadModel> {
  const [cliAgents, cliSessions, cliHealth, cliGatewayStatus] = await Promise.all([
    runOpenClawJson<CliAgent[]>(["agents", "list", "--json"]),
    runOpenClawJson<CliSessionsOutput>(["sessions", "--all-agents", "--json"]),
    runOpenClawJson<CliHealth>(["health", "--json"]),
    runOpenClawJson<CliGatewayStatus>(["gateway", "call", "status", "--json"])
  ]);

  const storeEntriesBySessionId = new Map<string, SessionStoreEntry>();

  for (const store of cliSessions.stores) {
    try {
      const entries = await readSessionStoreEntries(store.path);

      for (const entry of Object.values(entries)) {
        storeEntriesBySessionId.set(entry.sessionId, entry);
      }
    } catch {
      // Ignore broken stores; remaining sources may still be usable.
    }
  }

  const healthAgentsById = new Map(cliHealth.agents.map((agent) => [agent.agentId, agent]));
  const sessionsByAgent = new Map<string, CliSessionMeta[]>();

  for (const session of cliSessions.sessions) {
    const bucket = sessionsByAgent.get(session.agentId) ?? [];
    bucket.push(session);
    sessionsByAgent.set(session.agentId, bucket);
  }

  const projectedAgents = cliAgents.map((agent) => {
    const healthAgent = healthAgentsById.get(agent.id);
    const recentSessions = sessionsByAgent.get(agent.id) ?? [];
    const latestSession = [...recentSessions].sort((left, right) => left.ageMs - right.ageMs)[0];
    const recentAgeMs = latestSession?.ageMs ?? null;
    const heartbeatEnabled = healthAgent?.heartbeat.enabled ?? false;
    const sessionCount = healthAgent?.sessions.count ?? recentSessions.length;
    const derivedStatus = deriveAgentStatus({
      recentAgeMs,
      heartbeatEnabled,
      sessionCount
    });

    return AgentRecordSchema.parse({
      id: agent.id,
      name: agent.identityName ?? agent.name ?? agent.id,
      role: heartbeatEnabled ? "启用 heartbeat 巡检" : "常规工作区智能体",
      model: agent.model,
      workspace: agent.workspace,
      status: derivedStatus,
      draftState: "未检测到草稿",
      summary:
        recentAgeMs != null
          ? `最近会话更新于 ${formatAge(recentAgeMs)}，当前共记录 ${sessionCount} 条会话。`
          : "当前没有可见的近期会话记录。",
      lastSeen: formatAge(recentAgeMs),
      owner: agent.isDefault ? "默认主智能体" : "已配置智能体",
      desiredState: `模型 ${agent.model} · 工作区 ${agent.workspace}`,
      observedState:
        latestSession != null
          ? `最近会话 ${latestSession.sessionId} 于 ${formatAge(latestSession.ageMs)} 更新。`
          : "未发现近期会话或活跃运行信号。",
      releaseStage:
        derivedStatus === "online-running"
          ? "近期活跃"
          : derivedStatus === "degraded"
            ? "需要人工复核"
            : "稳定待命",
      restartPlan: "当前没有通过只读路径观察到重启动作。",
      riskNote:
        derivedStatus === "degraded"
          ? "最近会话距离当前较久，建议人工确认工作区和 heartbeat 是否仍符合预期。"
          : "当前运行态来自 OpenClaw CLI 与会话存储投影。",
      recentSignals: [
        `模型：${agent.model}`,
        `工作区：${agent.workspace}`,
        `heartbeat：${heartbeatEnabled ? healthAgent?.heartbeat.every ?? "已启用" : "未启用"}`,
        `会话数：${sessionCount}`
      ]
    });
  });

  const projectedSessions: SessionRecord[] = [];

  for (const session of cliSessions.sessions) {
    const agent = projectedAgents.find((item) => item.id === session.agentId);
    const storeEntry = storeEntriesBySessionId.get(session.sessionId);
    const sessionFile =
      storeEntry?.sessionFile ??
      path.join(
        path.dirname(
          cliSessions.stores.find((store) => store.agentId === session.agentId)?.path ??
            process.cwd()
        ),
        `${session.sessionId}.jsonl`
      );

    let title = `${agent?.name ?? session.agentId} 会话`;
    let summary = `${agent?.name ?? session.agentId} 的最近一次会话。`;
    let messages: SessionMessage[] = [];
    let toolEvents: SessionToolEvent[] = [];

    try {
      const projection = await readSessionFileProjection(
        sessionFile,
        agent?.name ?? session.agentId
      );
      title =
        storeEntry?.origin?.label && storeEntry.origin.label !== "heartbeat"
          ? `${agent?.name ?? session.agentId} · ${storeEntry.origin.label}`
          : projection.title;
      summary = projection.summary;
      messages = projection.messages;
      toolEvents = projection.toolEvents;
    } catch {
      // Keep fallback copy if the session file is unavailable.
    }

    const hasError = toolEvents.some((event) => event.tone === "rust");
    const presentation = deriveSessionStatus({
      ageMs: session.ageMs,
      abortedLastRun: session.abortedLastRun,
      hasError
    });

    projectedSessions.push(
      SessionRecordSchema.parse({
        id: session.sessionId,
        sessionKey: session.key,
        agentId: session.agentId,
        title,
        statusLabel: presentation.label,
        tone: presentation.tone,
        startedAt: formatAge(session.ageMs),
        updatedAtMs: session.updatedAt,
        operator: storeEntry?.origin?.label ?? "本地会话",
        summary,
        messages,
        toolEvents,
        guidance: [
          `最近更新时间：${formatAge(session.ageMs)}。`,
          `模型：${session.modelProvider ?? "unknown"}/${session.model ?? "unknown"}。`,
          hasError ? "最近工具事件里存在错误，建议人工复核。" : "当前未发现明显的工具错误信号。"
        ]
      })
    );
  }

  projectedSessions.sort((left, right) => {
    const leftTime = cliSessions.sessions.find((item) => item.sessionId === left.id)?.updatedAt ?? 0;
    const rightTime =
      cliSessions.sessions.find((item) => item.sessionId === right.id)?.updatedAt ?? 0;
    return rightTime - leftTime;
  });

  const healthyCount = projectedAgents.filter((agent) =>
    ["online-idle", "online-running"].includes(agent.status)
  ).length;
  const attentionAgents = projectedAgents.filter(
    (agent) => !["online-idle", "online-running"].includes(agent.status)
  );

  const summary = SystemSummarySchema.parse({
    gateway: {
      status: cliHealth.ok ? "connected" : "not_connected",
      url: process.env.OPENCLAW_GATEWAY_URL ?? "ws://127.0.0.1:18789",
      lastHeartbeatAt: new Date(cliHealth.ts).toISOString(),
      latencyMs: 0
    },
    openclawService: {
      status: cliHealth.ok ? "healthy" : "degraded",
      restartStrategy: "systemd",
      lastRestartAt: null
    },
    environment: {
      id: "local-primary",
      version: cliGatewayStatus.runtimeVersion ?? "unknown"
    },
    counts: {
      agentsTotal: projectedAgents.length,
      agentsHealthy: healthyCount,
      agentsAttention: attentionAgents.length,
      sessionsRunning: projectedSessions.length,
      operationsPending: attentionAgents.length
    },
    systemSignals: [
      {
        label: "Gateway",
        value: cliHealth.ok ? "已连接" : "未连接",
        tone: cliHealth.ok ? "mint" : "rust",
        note: `最近一次官方健康检查：${formatTime(cliHealth.ts)}`
      },
      {
        label: "默认智能体",
        value: cliHealth.defaultAgentId ?? "未配置",
        tone: "teal",
        note: `已读取 ${projectedAgents.length} 个已配置智能体。`
      },
      {
        label: "会话总数",
        value: `${cliSessions.count} 条`,
        tone: cliSessions.count > 0 ? "mint" : "amber",
        note: `最近活跃会话：${projectedSessions[0]?.title ?? "暂无"}`.trim()
      },
      {
        label: "Heartbeat",
        value: `${
          cliHealth.agents.filter((agent) => agent.heartbeat.enabled).length
        } 个启用`,
        tone:
          cliHealth.agents.filter((agent) => agent.heartbeat.enabled).length > 0
            ? "teal"
            : "amber",
        note: "来自 OpenClaw Gateway 的 heartbeat 配置。"
      }
    ],
    incidentQueue: attentionAgents.slice(0, 4).map((agent, index) => ({
      id: `inc_live_${index + 1}`,
      level: agent.status === "degraded" ? "P2" : "P1",
      tone: mapToneForStatus(agent.status),
      title: `${agent.name} 需要人工复核`,
      target: agent.id,
      owner: agent.owner,
      age: agent.lastSeen,
      nextAction:
        agent.status === "degraded"
          ? "检查最近会话和 heartbeat 设定"
          : "确认运行态和连接状态"
    })),
    watchList: [...attentionAgents, ...projectedAgents.filter((agent) => agent.id === cliHealth.defaultAgentId)]
      .slice(0, 4)
      .map((agent) => ({
        agentId: agent.id,
        focus:
          agent.status === "online-running"
            ? "近期活跃，需要继续观察"
            : agent.status === "degraded"
              ? "最近信号偏旧，建议人工复核"
              : "保持关注当前运行态",
        tone: mapToneForStatus(agent.status),
        heartbeat: agent.lastSeen,
        owner: agent.owner
      })),
    releaseQueue: projectedAgents.slice(0, 3).map((agent) => ({
      title: agent.name,
      tone: mapToneForStatus(agent.status),
      badge:
        agent.status === "online-running"
          ? "近期活跃"
          : agent.status === "degraded"
            ? "待复核"
            : "稳定",
      detail: agent.summary
    }))
  });

  const auditEvents = AuditEventSchema.array().parse([
    {
      id: "derived_gateway_health",
      kind: "system.health",
      occurredAt: new Date(cliHealth.ts).toISOString(),
      time: formatTime(cliHealth.ts),
      title: "Gateway 健康检查成功",
      actor: "OpenClaw CLI",
      target: cliHealth.defaultAgentId ?? "system",
      result: cliHealth.ok ? "已同步" : "降级",
      tone: cliHealth.ok ? "mint" : "rust",
      detail: `读取到 ${projectedAgents.length} 个智能体和 ${projectedSessions.length} 条会话。`
    },
    ...projectedSessions.slice(0, 4).map((session) => ({
      id: `derived_session_${session.id}`,
      kind: "session.activity",
      occurredAt: new Date(
        cliSessions.sessions.find((item) => item.sessionId === session.id)?.updatedAt ?? Date.now()
      ).toISOString(),
      time: formatTime(
        cliSessions.sessions.find((item) => item.sessionId === session.id)?.updatedAt ?? null
      ),
      title: `${session.title} 最近更新`,
      actor: session.operator,
      target: session.agentId,
      result: session.statusLabel,
      tone: session.tone,
      detail: session.summary,
      sessionId: session.id,
      sessionKey: session.sessionKey,
      agentId: session.agentId
    }))
  ]);

  const settingGroups = SettingGroupSchema.array().parse([
    {
      title: "环境接线",
      copy: "这些值来自 OpenClaw CLI 和 Gateway，只读展示当前接线状态。",
      items: [
        {
          label: "Gateway 地址",
          value: process.env.OPENCLAW_GATEWAY_URL ?? "ws://127.0.0.1:18789",
          tone: cliHealth.ok ? "mint" : "rust",
          detail: `最近健康检查时间：${formatTime(cliHealth.ts)}。`
        },
        {
          label: "默认智能体",
          value: cliHealth.defaultAgentId ?? "未配置",
          tone: "teal",
          detail: "来自 `openclaw health --json`。"
        },
        {
          label: "会话存储",
          value: `${cliSessions.stores.length} 个`,
          tone: "mint",
          detail: "来自 `openclaw sessions --all-agents --json`。"
        }
      ]
    },
    {
      title: "运行状态",
      copy: "实时运行信号优先来自官方 health/status 命令。",
      items: [
        {
          label: "已配置智能体",
          value: `${projectedAgents.length} 个`,
          tone: "mint",
          detail: "官方 agents list 当前返回的全部工作区。"
        },
        {
          label: "近期会话",
          value: `${projectedSessions.length} 条`,
          tone: projectedSessions.length > 0 ? "teal" : "amber",
          detail: "按最近更新时间聚合最近会话。"
        },
        {
          label: "启用 heartbeat",
          value: `${cliHealth.agents.filter((agent) => agent.heartbeat.enabled).length} 个`,
          tone: "teal",
          detail: "只读展示 heartbeat 开关和频率。"
        }
      ]
    },
    {
      title: "模型与上下文",
      copy: "这组信息来自最近会话和 Gateway status 的默认值。",
      items: [
        {
          label: "默认模型",
          value: cliGatewayStatus.sessions?.defaults?.model ?? "unknown",
          tone: "dark",
          detail: "来自 Gateway status 的 sessions.defaults.model。"
        },
        {
          label: "默认上下文",
          value: `${cliGatewayStatus.sessions?.defaults?.contextTokens ?? "unknown"}`,
          tone: "dark",
          detail: "来自 Gateway status 的 sessions.defaults.contextTokens。"
        },
        {
          label: "CLI 读路径",
          value: "已启用",
          tone: "mint",
          detail: "当前通过自动探测解析 openclaw CLI，并读取真实运行态。"
        }
      ]
    }
  ]);

  return {
    summary,
    agents: projectedAgents,
    sessions: SessionRecordSchema.array().parse(projectedSessions),
    auditEvents,
    settingGroups
  };
}

function buildUnavailableReadModel(error: unknown): ReadModel {
  const errorMessage = normalizeErrorMessage(
    error,
    "读取 OpenClaw 实时运行态失败。"
  );

  return {
    summary: SystemSummarySchema.parse({
      gateway: {
        status: "not_connected",
        url: process.env.OPENCLAW_GATEWAY_URL ?? "ws://127.0.0.1:18789",
        lastHeartbeatAt: null,
        latencyMs: null
      },
      openclawService: {
        status: "degraded",
        restartStrategy: "manual",
        lastRestartAt: null
      },
      environment: {
        id: "local-primary",
        version: "unknown"
      },
      counts: {
        agentsTotal: 0,
        agentsHealthy: 0,
        agentsAttention: 0,
        sessionsRunning: 0,
        operationsPending: 0
      },
      systemSignals: [
        {
          label: "Gateway",
          value: "读取失败",
          tone: "rust",
          note: errorMessage
        },
        {
          label: "CLI 路径",
          value: process.env.OPENCLAW_CLI_PATH ?? "openclaw（自动探测）",
          tone: "amber",
          note: "当前未使用展示数据兜底，只展示真实读取结果。"
        },
        {
          label: "智能体",
          value: "0 个",
          tone: "amber",
          note: "读取失败时不会再注入示例智能体。"
        },
        {
          label: "会话",
          value: "0 条",
          tone: "amber",
          note: "读取失败时不会再注入示例会话。"
        }
      ],
      incidentQueue: [],
      watchList: [],
      releaseQueue: []
    }),
    agents: AgentRecordSchema.array().parse([]),
    sessions: SessionRecordSchema.array().parse([]),
    auditEvents: AuditEventSchema.array().parse([]),
    settingGroups: SettingGroupSchema.array().parse([
      {
        title: "读取状态",
        copy: "当前展示的是实时读取失败后的空态，而不是演示数据。",
        items: [
          {
            label: "失败原因",
            value: "OpenClaw 读取失败",
            tone: "rust",
            detail: errorMessage
          },
          {
            label: "CLI 路径",
            value: process.env.OPENCLAW_CLI_PATH ?? "openclaw（自动探测）",
            tone: "amber",
            detail:
              "请确认 openclaw CLI 可执行；如桌面应用启动时拿不到 nvm PATH，可显式设置 OPENCLAW_CLI_PATH。"
          },
          {
            label: "兜底策略",
            value: "空态展示",
            tone: "teal",
            detail: "控制台已禁用 mock/demo 数据兜底。"
          }
        ]
      }
    ])
  };
}

export function invalidateReadModelCache() {
  cachedReadModel = null;
  cachedAt = 0;
}

export async function loadReadModel() {
  if (cachedReadModel && Date.now() - cachedAt < CACHE_TTL_MS) {
    return cachedReadModel;
  }

  if (!inflightReadModel) {
    inflightReadModel = buildLiveReadModel()
      .catch(async (error) => {
        const unavailableModel = buildUnavailableReadModel(error);
        const cliStatus = await inspectOpenClawBin();
        const cliValue = cliStatus.ok ? cliStatus.path : "未找到";
        const cliDetail = cliStatus.ok
          ? "Mission Control 已找到可执行的 openclaw CLI。"
          : "请确认 openclaw CLI 可执行；如桌面应用启动时拿不到 nvm PATH，可显式设置 OPENCLAW_CLI_PATH。";

        unavailableModel.summary.systemSignals[1] = {
          label: "CLI 路径",
          value: cliValue,
          tone: cliStatus.ok ? "teal" : "amber",
          note: "当前未使用展示数据兜底，只展示真实读取结果。"
        };

        const statusGroup = unavailableModel.settingGroups[0];

        if (statusGroup?.items[1]) {
          statusGroup.items[1] = {
            label: "CLI 路径",
            value: cliValue,
            tone: cliStatus.ok ? "teal" : "amber",
            detail: cliDetail
          };
        }

        return unavailableModel;
      })
      .finally(() => {
        inflightReadModel = null;
      });
  }

  const nextModel = await inflightReadModel;
  cachedReadModel = nextModel;
  cachedAt = Date.now();
  return nextModel;
}
