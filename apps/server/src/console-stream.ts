import type {
  AgentRecord,
  AuditEvent,
  ConsoleStreamScope,
  OperationDetail,
  SessionRecord,
  SystemSummary
} from "@openclaw-mission-control/shared";

type ConsoleStreamSnapshot = {
  signature: string;
  parts: Record<ConsoleStreamScope, string>;
};

type BuildConsoleStreamSnapshotInput = {
  summary: SystemSummary;
  agents: AgentRecord[];
  sessions: SessionRecord[];
  auditEvents: AuditEvent[];
  operations: OperationDetail[];
};

function buildSummaryPart(summary: SystemSummary) {
  return JSON.stringify({
    gateway: summary.gateway.status,
    openclawService: summary.openclawService.status,
    restartStrategy: summary.openclawService.restartStrategy,
    counts: summary.counts,
    systemSignals: summary.systemSignals.map((signal) => ({
      label: signal.label,
      value: signal.value,
      tone: signal.tone
    })),
    incidentQueue: summary.incidentQueue.map((item) => ({
      id: item.id,
      target: item.target,
      level: item.level,
      owner: item.owner
    })),
    watchList: summary.watchList.map((item) => ({
      agentId: item.agentId,
      owner: item.owner,
      heartbeat: item.heartbeat
    })),
    releaseQueue: summary.releaseQueue.map((item) => ({
      title: item.title,
      badge: item.badge,
      detail: item.detail
    }))
  });
}

function buildAgentsPart(agents: AgentRecord[]) {
  return JSON.stringify(
    agents.map((agent) => ({
      id: agent.id,
      status: agent.status,
      draftState: agent.draftState,
      releaseStage: agent.releaseStage,
      riskNote: agent.riskNote,
      lastSeen: agent.lastSeen,
      pendingDiff: agent.pendingDiff
    }))
  );
}

function buildSessionsPart(sessions: SessionRecord[]) {
  return JSON.stringify(
    sessions.map((session) => ({
      id: session.id,
      agentId: session.agentId,
      statusLabel: session.statusLabel,
      operator: session.operator,
      summary: session.summary,
      updatedAtMs: session.updatedAtMs,
      lastMessageId: session.messages[session.messages.length - 1]?.id ?? null
    }))
  );
}

function buildAuditPart(auditEvents: AuditEvent[]) {
  return JSON.stringify(
    auditEvents.map((event) => ({
      id: event.id ?? null,
      operationId: event.operationId ?? null,
      time: event.time,
      title: event.title,
      result: event.result,
      target: event.target
    }))
  );
}

function buildOperationsPart(operations: OperationDetail[]) {
  return JSON.stringify(
    operations.map((operation) => ({
      operationId: operation.operationId,
      type: operation.type,
      status: operation.status,
      summary: operation.summary,
      agentId: operation.agentId,
      sessionId: operation.sessionId,
      revisionId: operation.revisionId
    }))
  );
}

export function buildConsoleStreamSnapshot({
  summary,
  agents,
  sessions,
  auditEvents,
  operations
}: BuildConsoleStreamSnapshotInput): ConsoleStreamSnapshot {
  const parts = {
    summary: buildSummaryPart(summary),
    agents: buildAgentsPart(agents),
    sessions: buildSessionsPart(sessions),
    audit: buildAuditPart(auditEvents),
    operations: buildOperationsPart(operations)
  } satisfies Record<ConsoleStreamScope, string>;

  return {
    parts,
    signature: JSON.stringify(parts)
  };
}

export function diffConsoleStreamScopes(
  previous: ConsoleStreamSnapshot,
  next: ConsoleStreamSnapshot
) {
  const scopes = Object.keys(previous.parts).filter((scope) => {
    const key = scope as ConsoleStreamScope;
    return previous.parts[key] !== next.parts[key];
  }) as ConsoleStreamScope[];

  return scopes;
}
