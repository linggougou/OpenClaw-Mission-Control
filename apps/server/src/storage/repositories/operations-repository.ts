import { openControlPlaneDb } from "../db.js";
import type { ControlPlaneDbOptions } from "./types.js";

export function createOperationsRepository(input?: ControlPlaneDbOptions) {
  const db = openControlPlaneDb(input);

  return {
    async append(operation: any): Promise<any> {
      const persistedOperation = JSON.parse(JSON.stringify(operation));
      db.prepare(
        `
          insert into operations (operation_id, started_at, payload_json)
          values (?, ?, ?)
          on conflict(operation_id) do update set
            started_at = excluded.started_at,
            payload_json = excluded.payload_json
        `
      ).run(
        persistedOperation.operationId,
        persistedOperation.startedAt,
        JSON.stringify(persistedOperation)
      );

      return persistedOperation;
    },
    async list(limit: number): Promise<any[]> {
      const rows = db
        .prepare(
          `
            select payload_json
            from operations
            order by started_at desc, operation_id desc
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
    },
    async getById(operationId: string): Promise<any | null> {
      const row = db
        .prepare("select payload_json from operations where operation_id = ?")
        .get(operationId) as { payload_json?: string } | undefined;

      if (!row?.payload_json) {
        return null;
      }

      try {
        return JSON.parse(row.payload_json) as any;
      } catch {
        return null;
      }
    }
  };
}
