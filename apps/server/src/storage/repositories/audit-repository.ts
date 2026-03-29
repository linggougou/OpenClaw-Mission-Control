import { openControlPlaneDb } from "../db.js";
import type { ControlPlaneDbOptions } from "./types.js";

export function createAuditRepository(input?: ControlPlaneDbOptions) {
  const db = openControlPlaneDb(input);

  return {
    async append(event: any): Promise<any> {
      const persistedEvent = JSON.parse(JSON.stringify(event));
      const id =
        persistedEvent.id ??
        persistedEvent.operationId ??
        `${persistedEvent.time ?? persistedEvent.occurredAt ?? Date.now()}`;

      db.prepare(
        `
          insert into audit_events (id, occurred_at, payload_json)
          values (?, ?, ?)
          on conflict(id) do update set
            occurred_at = excluded.occurred_at,
            payload_json = excluded.payload_json
        `
      ).run(
        id,
        persistedEvent.occurredAt ?? persistedEvent.time ?? new Date().toISOString(),
        JSON.stringify(persistedEvent)
      );

      return persistedEvent;
    },
    async list(limit: number): Promise<any[]> {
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
          return [JSON.parse(row.payload_json) as any];
        } catch {
          return [];
        }
      });
    }
  };
}
