import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import {
  AuditEventSchema,
  type AuditEvent
} from "@openclaw-mission-control/shared";
import { openControlPlaneDb } from "../db.js";
import type { ControlPlaneDbOptions } from "./types.js";

function resolveLegacyAuditLogPath() {
  return (
    process.env.MISSION_CONTROL_AUDIT_LOG_PATH ??
    path.join(
      process.env.HOME ?? homedir(),
      ".openclaw",
      "mission-control",
      "audit.jsonl"
    )
  );
}

function parseAuditEvent(raw: unknown) {
  const parsed = AuditEventSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

function upsertAuditEvent(db: ReturnType<typeof openControlPlaneDb>, event: AuditEvent) {
  db.prepare(
    `
      insert into audit_events (id, occurred_at, payload_json)
      values (?, ?, ?)
      on conflict(id) do update set
        occurred_at = excluded.occurred_at,
        payload_json = excluded.payload_json
    `
  ).run(
    event.id ?? event.operationId ?? event.time,
    event.occurredAt ?? event.time,
    JSON.stringify(event)
  );
}

async function loadLegacyAuditEvents() {
  const logPath = resolveLegacyAuditLogPath();

  try {
    const raw = await readFile(logPath, "utf8");
    return raw
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .flatMap((line) => {
        try {
          const parsed = parseAuditEvent(JSON.parse(line) as unknown);
          return parsed ? [parsed] : [];
        } catch {
          return [];
        }
      });
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error ? String(error.code) : null;

    if (code === "ENOENT") {
      return null;
    }

    throw error;
  }
}

async function hydrateFromLegacyIfNeeded(db: ReturnType<typeof openControlPlaneDb>) {
  const row = db.prepare("select count(*) as count from audit_events").get() as {
    count?: number;
  };

  if ((row.count ?? 0) > 0) {
    return;
  }

  const legacyEvents = await loadLegacyAuditEvents();

  if (!legacyEvents || legacyEvents.length === 0) {
    return;
  }

  db.transaction((events: AuditEvent[]) => {
    for (const event of events) {
      upsertAuditEvent(db, event);
    }
  })(legacyEvents);
}

export function createAuditRepository(input?: ControlPlaneDbOptions) {
  const db = openControlPlaneDb(input);

  return {
    async append(event: AuditEvent): Promise<AuditEvent> {
      await hydrateFromLegacyIfNeeded(db);
      const parsedEvent = AuditEventSchema.parse(event);
      upsertAuditEvent(db, parsedEvent);
      return parsedEvent;
    },
    async list(limit: number): Promise<AuditEvent[]> {
      await hydrateFromLegacyIfNeeded(db);
      const rows = db
        .prepare(
          `
            select payload_json
            from audit_events
            order by occurred_at desc, id desc
            limit ?
          `
        )
        .all(Math.max(0, limit)) as Array<{ payload_json: string }>;

      return rows.flatMap((row) => {
        try {
          const parsed = parseAuditEvent(JSON.parse(row.payload_json) as unknown);
          return parsed ? [parsed] : [];
        } catch {
          return [];
        }
      });
    }
  };
}
