import { randomUUID } from "node:crypto";
import {
  AuditEventSchema,
  type AuditEvent,
  type Tone
} from "@openclaw-mission-control/shared";
import { createAuditRepository } from "./storage/repositories/audit-repository.js";

const auditRepositoryCache = new Map<string, ReturnType<typeof createAuditRepository>>();

function getAuditRepository() {
  const filename = process.env.MISSION_CONTROL_DB_PATH ?? "__default__";
  const existing = auditRepositoryCache.get(filename);

  if (existing) {
    return existing;
  }

  const repo = createAuditRepository(
    process.env.MISSION_CONTROL_DB_PATH ? { filename: process.env.MISSION_CONTROL_DB_PATH } : undefined
  );
  auditRepositoryCache.set(filename, repo);
  return repo;
}

function summarizeText(input?: string, limit = 88) {
  const normalized = input?.replace(/\s+/g, " ").trim() ?? "";

  if (!normalized) {
    return undefined;
  }

  if (normalized.length <= limit) {
    return normalized;
  }

  return `${normalized.slice(0, limit - 1)}…`;
}

function formatAuditTime(occurredAt: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(new Date(occurredAt));
}

function createAuditId(prefix: string) {
  return `${prefix}_${randomUUID()}`;
}

export function createOperationId() {
  return createAuditId("op");
}

export async function appendAuditEvent(input: {
  operationId?: string;
  kind: string;
  title: string;
  actor: string;
  target: string;
  result: string;
  tone: Tone;
  detail: string;
  sessionId?: string;
  sessionKey?: string;
  agentId?: string;
  runId?: string;
  messagePreview?: string;
  time?: string;
}) {
  const occurredAt = input.time ?? new Date().toISOString();
  const messagePreview = summarizeText(input.messagePreview);
  const auditEvent = AuditEventSchema.parse({
    id: createAuditId("audit"),
    operationId: input.operationId ?? createOperationId(),
    kind: input.kind,
    occurredAt,
    time: formatAuditTime(occurredAt),
    title: input.title,
    actor: input.actor,
    target: input.target,
    result: input.result,
    tone: input.tone,
    detail: input.detail,
    ...(input.sessionId ? { sessionId: input.sessionId } : {}),
    ...(input.sessionKey ? { sessionKey: input.sessionKey } : {}),
    ...(input.agentId ? { agentId: input.agentId } : {}),
    ...(input.runId ? { runId: input.runId } : {}),
    ...(messagePreview ? { messagePreview } : {})
  });
  return getAuditRepository().append(auditEvent);
}

export async function readPersistedAuditEvents(limit = 60) {
  return getAuditRepository().list(limit);
}

export function mergeAuditEvents(params: {
  persisted: AuditEvent[];
  derived: AuditEvent[];
  limit?: number;
}) {
  const limit = params.limit ?? 60;
  const seen = new Set<string>();
  const merged: AuditEvent[] = [];

  for (const event of [...params.persisted, ...params.derived]) {
    const key =
      event.id ??
      event.operationId ??
      [event.time, event.title, event.target, event.result].join("|");

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    merged.push(event);
  }

  merged.sort((left, right) =>
    (right.occurredAt ?? right.time).localeCompare(left.occurredAt ?? left.time)
  );
  return merged.slice(0, limit);
}
