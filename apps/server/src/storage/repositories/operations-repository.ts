import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import {
  OperationDetailSchema,
  type OperationDetail
} from "@openclaw-mission-control/shared";
import { openControlPlaneDb } from "../db.js";
import type { ControlPlaneDbOptions } from "./types.js";

function resolveLegacyOperationLogPath() {
  return (
    process.env.MISSION_CONTROL_OPERATION_LOG_PATH ??
    path.join(
      process.env.HOME ?? homedir(),
      ".openclaw",
      "mission-control",
      "operations.jsonl"
    )
  );
}

function parseOperationDetail(raw: unknown) {
  const parsed = OperationDetailSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

function upsertOperation(db: ReturnType<typeof openControlPlaneDb>, operation: OperationDetail) {
  db.prepare(
    `
      insert into operations (operation_id, started_at, payload_json)
      values (?, ?, ?)
      on conflict(operation_id) do update set
        started_at = excluded.started_at,
        payload_json = excluded.payload_json
    `
  ).run(operation.operationId, operation.startedAt, JSON.stringify(operation));
}

async function loadLegacyOperations() {
  const logPath = resolveLegacyOperationLogPath();

  try {
    const raw = await readFile(logPath, "utf8");
    const byOperationId = new Map<string, OperationDetail>();

    for (const line of raw.split("\n")) {
      const trimmed = line.trim();

      if (!trimmed) {
        continue;
      }

      try {
        const parsed = parseOperationDetail(JSON.parse(trimmed) as unknown);

        if (!parsed) {
          continue;
        }

        const current = byOperationId.get(parsed.operationId);

        if (!current) {
          byOperationId.set(parsed.operationId, parsed);
          continue;
        }

        const currentRank = current.finishedAt ?? current.startedAt;
        const nextRank = parsed.finishedAt ?? parsed.startedAt;

        if (nextRank.localeCompare(currentRank) > 0) {
          byOperationId.set(parsed.operationId, parsed);
        }
      } catch {
        continue;
      }
    }

    return [...byOperationId.values()];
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
  const row = db.prepare("select count(*) as count from operations").get() as {
    count?: number;
  };

  if ((row.count ?? 0) > 0) {
    return;
  }

  const legacyOperations = await loadLegacyOperations();

  if (!legacyOperations || legacyOperations.length === 0) {
    return;
  }

  db.transaction((operations: OperationDetail[]) => {
    for (const operation of operations) {
      upsertOperation(db, operation);
    }
  })(legacyOperations);
}

export function createOperationsRepository(input?: ControlPlaneDbOptions) {
  const db = openControlPlaneDb(input);

  return {
    async append(operation: OperationDetail): Promise<OperationDetail> {
      await hydrateFromLegacyIfNeeded(db);
      const parsedOperation = OperationDetailSchema.parse(operation);
      upsertOperation(db, parsedOperation);
      return parsedOperation;
    },
    async list(limit: number): Promise<OperationDetail[]> {
      await hydrateFromLegacyIfNeeded(db);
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
          const parsed = parseOperationDetail(JSON.parse(row.payload_json) as unknown);
          return parsed ? [parsed] : [];
        } catch {
          return [];
        }
      });
    },
    async getById(operationId: string): Promise<OperationDetail | null> {
      await hydrateFromLegacyIfNeeded(db);
      const row = db
        .prepare("select payload_json from operations where operation_id = ?")
        .get(operationId) as { payload_json?: string } | undefined;

      if (!row?.payload_json) {
        return null;
      }

      try {
        return parseOperationDetail(JSON.parse(row.payload_json) as unknown);
      } catch {
        return null;
      }
    }
  };
}
