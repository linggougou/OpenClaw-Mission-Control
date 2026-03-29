import { randomUUID } from "node:crypto";
import { mkdir, readFile, appendFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import {
  AuditEventSchema,
  type AuditEvent,
  type Tone
} from "@openclaw-mission-control/shared";

const DEFAULT_AUDIT_LOG_PATH = path.join(
  homedir(),
  ".openclaw",
  "mission-control",
  "audit.jsonl"
);

function resolveAuditLogPath() {
  return process.env.MISSION_CONTROL_AUDIT_LOG_PATH ?? DEFAULT_AUDIT_LOG_PATH;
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

  const logPath = resolveAuditLogPath();
  await mkdir(path.dirname(logPath), { recursive: true });
  await appendFile(logPath, `${JSON.stringify(auditEvent)}\n`, "utf8");
  return auditEvent;
}

export async function readPersistedAuditEvents(limit = 60) {
  const logPath = resolveAuditLogPath();

  try {
    const raw = await readFile(logPath, "utf8");
    const parsedItems = raw
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .flatMap((line) => {
        try {
          const payload = JSON.parse(line) as unknown;
          const parsed = AuditEventSchema.safeParse(payload);
          return parsed.success ? [parsed.data] : [];
        } catch {
          return [];
        }
      })
      .sort((left, right) =>
        (right.occurredAt ?? right.time).localeCompare(left.occurredAt ?? left.time)
      );

    return parsedItems.slice(0, limit);
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error ? String(error.code) : null;

    if (code === "ENOENT") {
      return [];
    }

    throw error;
  }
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
