import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { openControlPlaneDb } from "../db.js";
import type { ControlPlaneDbOptions } from "./types.js";

type AgentSnapshot = {
  model: string;
  workspace: string;
};

type AgentDraftChanges = {
  model?: string;
  workspace?: string;
};

type AgentRevision = {
  revisionId: string;
  label: string;
  source: "seed" | "sync" | "apply" | "rollback";
  createdAt: string;
  snapshot: AgentSnapshot;
};

type AgentDraft = {
  draftId: string;
  baseRevisionId: string;
  updatedAt: string;
  changes: AgentDraftChanges;
};

export type AgentChangeStore = {
  drafts: Record<string, AgentDraft>;
  revisions: Record<string, AgentRevision[]>;
};

type AgentChangeRow = {
  draft: AgentDraft | null;
  revisions: AgentRevision[];
};

function resolveLegacyChangeStorePath() {
  return path.join(
    process.env.HOME ?? homedir(),
    ".openclaw",
    "mission-control",
    "agent-change-store.json"
  );
}

function createEmptyStore(): AgentChangeStore {
  return {
    drafts: {},
    revisions: {}
  };
}

function parseAgentChangeRow(raw: string | undefined): AgentChangeRow {
  if (!raw) {
    return { draft: null, revisions: [] };
  }

  try {
    const parsed = JSON.parse(raw) as Partial<AgentChangeRow>;
    return {
      draft: parsed.draft ?? null,
      revisions: Array.isArray(parsed.revisions) ? parsed.revisions : []
    };
  } catch {
    return { draft: null, revisions: [] };
  }
}

function loadStoreFromDb(db: ReturnType<typeof openControlPlaneDb>): AgentChangeStore {
  const store = createEmptyStore();
  const rows = db
    .prepare("select agent_id, payload_json from agent_drafts order by agent_id asc")
    .all() as Array<{ agent_id: string; payload_json: string }>;

  for (const row of rows) {
    const payload = parseAgentChangeRow(row.payload_json);

    if (payload.draft) {
      store.drafts[row.agent_id] = payload.draft;
    }

    if (payload.revisions.length > 0) {
      store.revisions[row.agent_id] = payload.revisions;
    }
  }

  return store;
}

function persistStore(db: ReturnType<typeof openControlPlaneDb>, store: AgentChangeStore) {
  db.transaction((value: AgentChangeStore) => {
    db.prepare("delete from agent_drafts").run();

    const agentIds = new Set([...Object.keys(value.drafts), ...Object.keys(value.revisions)]);

    for (const agentId of agentIds) {
      const draft = value.drafts[agentId] ?? null;
      const revisions = value.revisions[agentId] ?? [];

      if (!draft && revisions.length === 0) {
        continue;
      }

      const updatedAt =
        draft?.updatedAt ?? revisions[revisions.length - 1]?.createdAt ?? new Date().toISOString();

      db.prepare(
        `
          insert into agent_drafts (agent_id, payload_json, updated_at)
          values (?, ?, ?)
          on conflict(agent_id) do update set
            payload_json = excluded.payload_json,
            updated_at = excluded.updated_at
        `
      ).run(
        agentId,
        JSON.stringify({
          draft,
          revisions
        }),
        updatedAt
      );
    }
  })(store);
}

async function loadLegacyStore() {
  try {
    const raw = await readFile(resolveLegacyChangeStorePath(), "utf8");
    const parsed = JSON.parse(raw) as Partial<AgentChangeStore>;
    return {
      drafts:
        parsed.drafts && typeof parsed.drafts === "object" ? parsed.drafts : {},
      revisions:
        parsed.revisions && typeof parsed.revisions === "object" ? parsed.revisions : {}
    } satisfies AgentChangeStore;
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
  const row = db.prepare("select count(*) as count from agent_drafts").get() as {
    count?: number;
  };

  if ((row.count ?? 0) > 0) {
    return;
  }

  const legacyStore = await loadLegacyStore();

  if (!legacyStore) {
    return;
  }

  persistStore(db, legacyStore);
}

export function createAgentChangeRepository(input?: ControlPlaneDbOptions) {
  const db = openControlPlaneDb(input);

  return {
    async mutate<T>(handler: (store: AgentChangeStore) => Promise<T> | T): Promise<T> {
      await hydrateFromLegacyIfNeeded(db);
      const store = loadStoreFromDb(db);
      const result = await handler(store);
      persistStore(db, store);
      return result;
    }
  };
}
