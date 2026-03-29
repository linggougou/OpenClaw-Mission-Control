import { randomUUID } from "node:crypto";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import type { AgentRecord } from "@openclaw-mission-control/shared";
import { callGatewayJson } from "./openclaw-gateway-call.js";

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

type AgentChangeStore = {
  drafts: Record<string, AgentDraft>;
  revisions: Record<string, AgentRevision[]>;
};

type AgentValidationIssue = {
  path: string;
  severity: "error" | "warn";
  message: string;
};

const CHANGE_STORE_PATH = path.join(
  homedir(),
  ".openclaw",
  "mission-control",
  "agent-change-store.json"
);

function createRevisionId() {
  return `rev_${randomUUID()}`;
}

function createDraftId() {
  return `draft_${randomUUID()}`;
}

function snapshotFromAgent(agent: AgentRecord): AgentSnapshot {
  return {
    model: agent.model,
    workspace: agent.workspace
  };
}

function sanitizeOptionalText(input: string | undefined) {
  if (typeof input !== "string") {
    return undefined;
  }

  const normalized = input.trim();
  return normalized.length > 0 ? normalized : undefined;
}

function sanitizeDraftChanges(changes: AgentDraftChanges): AgentDraftChanges {
  const sanitizedModel = sanitizeOptionalText(changes.model);
  const sanitizedWorkspace = sanitizeOptionalText(changes.workspace);

  return {
    ...(sanitizedModel ? { model: sanitizedModel } : {}),
    ...(sanitizedWorkspace ? { workspace: sanitizedWorkspace } : {})
  };
}

function snapshotEquals(left: AgentSnapshot, right: AgentSnapshot) {
  return left.model === right.model && left.workspace === right.workspace;
}

async function readStore() {
  try {
    const raw = await readFile(CHANGE_STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<AgentChangeStore>;
    return {
      drafts: parsed.drafts ?? {},
      revisions: parsed.revisions ?? {}
    } satisfies AgentChangeStore;
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error ? String(error.code) : null;

    if (code === "ENOENT") {
      return {
        drafts: {},
        revisions: {}
      } satisfies AgentChangeStore;
    }

    throw error;
  }
}

async function writeStore(store: AgentChangeStore) {
  await mkdir(path.dirname(CHANGE_STORE_PATH), { recursive: true });
  await writeFile(CHANGE_STORE_PATH, JSON.stringify(store, null, 2), "utf8");
}

async function mutateStore<T>(
  handler: (store: AgentChangeStore) => Promise<T> | T
): Promise<T> {
  const current = await readStore();
  const result = await handler(current);
  await writeStore(current);
  return result;
}

function ensureRevisionHistory(store: AgentChangeStore, agent: AgentRecord) {
  const now = new Date().toISOString();
  const currentSnapshot = snapshotFromAgent(agent);
  const history = store.revisions[agent.id] ?? [];

  if (history.length === 0) {
    const seeded: AgentRevision = {
      revisionId: createRevisionId(),
      label: "初始化快照",
      source: "seed",
      createdAt: now,
      snapshot: currentSnapshot
    };
    store.revisions[agent.id] = [seeded];
    return [seeded];
  }

  const latest = history[history.length - 1];

  if (!latest) {
    store.revisions[agent.id] = [];
    return ensureRevisionHistory(store, agent);
  }

  if (!snapshotEquals(latest.snapshot, currentSnapshot)) {
    history.push({
      revisionId: createRevisionId(),
      label: "外部配置同步",
      source: "sync",
      createdAt: now,
      snapshot: currentSnapshot
    });
    store.revisions[agent.id] = history;
  }

  return store.revisions[agent.id] ?? [];
}

function findRevisionById(revisions: AgentRevision[], revisionId: string) {
  return revisions.find((revision) => revision.revisionId === revisionId) ?? null;
}

function toRevisionSummary(revision: AgentRevision) {
  return {
    revisionId: revision.revisionId,
    label: revision.label,
    source: revision.source,
    createdAt: revision.createdAt
  };
}

function buildAppliedSnapshot(base: AgentSnapshot, changes: AgentDraftChanges): AgentSnapshot {
  return {
    model: changes.model ?? base.model,
    workspace: changes.workspace ?? base.workspace
  };
}

function buildDiffChanges(before: AgentSnapshot, after: AgentSnapshot) {
  const keys: Array<keyof AgentSnapshot> = ["model", "workspace"];
  return keys
    .filter((key) => before[key] !== after[key])
    .map((key) => ({
      path: key,
      kind: "changed" as const,
      before: before[key],
      after: after[key]
    }));
}

async function runAgentUpdate(agentId: string, changes: AgentDraftChanges) {
  const payload: Record<string, unknown> = {
    agentId
  };

  if (changes.model) {
    payload.model = changes.model;
  }

  if (changes.workspace) {
    payload.workspace = changes.workspace;
  }

  if (Object.keys(payload).length === 1) {
    return {
      ok: true,
      agentId
    };
  }

  return callGatewayJson<{ ok: boolean; agentId: string }>({
    method: "agents.update",
    payload
  });
}

export async function getAgentChangeState(agent: AgentRecord) {
  return mutateStore(async (store) => {
    const revisions = ensureRevisionHistory(store, agent);
    const draft = store.drafts[agent.id] ?? null;

    return {
      agentId: agent.id,
      draft: draft
        ? {
            draftId: draft.draftId,
            baseRevisionId: draft.baseRevisionId,
            updatedAt: draft.updatedAt,
            changes: draft.changes
          }
        : null,
      revisions: revisions.map((revision) => toRevisionSummary(revision))
    };
  });
}

export async function getAgentRevisionDetail(agent: AgentRecord, revisionId: string) {
  return mutateStore(async (store) => {
    const revisions = ensureRevisionHistory(store, agent);
    const latestRevision = revisions[revisions.length - 1];
    const revisionIndex = revisions.findIndex(
      (candidate) => candidate.revisionId === revisionId
    );

    if (!latestRevision || revisionIndex < 0) {
      throw new Error("目标修订不存在。");
    }

    const revision = revisions[revisionIndex]!;
    const previousRevision = revisionIndex > 0 ? revisions[revisionIndex - 1]! : null;
    const changes = previousRevision
      ? buildDiffChanges(previousRevision.snapshot, revision.snapshot)
      : [];

    return {
      agentId: agent.id,
      revision: {
        ...toRevisionSummary(revision),
        snapshot: revision.snapshot
      },
      previousRevision: previousRevision ? toRevisionSummary(previousRevision) : null,
      currentRevisionId: latestRevision.revisionId,
      isCurrent: latestRevision.revisionId === revision.revisionId,
      summary: {
        changed: changes.length
      },
      changes
    };
  });
}

export async function patchAgentDraft(args: {
  agent: AgentRecord;
  baseRevisionId?: string;
  changes: AgentDraftChanges;
}) {
  return mutateStore(async (store) => {
    const revisions = ensureRevisionHistory(store, args.agent);
    const latestRevision = revisions[revisions.length - 1];

    if (!latestRevision) {
      throw new Error("找不到可用的基线修订。");
    }

    const baseRevisionId = args.baseRevisionId ?? latestRevision.revisionId;
    const baseRevision = findRevisionById(revisions, baseRevisionId);

    if (!baseRevision) {
      throw new Error("草稿基线已过期，请刷新后重试。");
    }

    const existingDraft = store.drafts[args.agent.id] ?? null;
    const sanitizedChanges = sanitizeDraftChanges(args.changes);
    const nextSnapshot = buildAppliedSnapshot(baseRevision.snapshot, sanitizedChanges);
    const noChange = snapshotEquals(baseRevision.snapshot, nextSnapshot);

    if (noChange) {
      delete store.drafts[args.agent.id];
      return {
        draft: null,
        baseRevisionId
      };
    }

    const draft: AgentDraft = {
      draftId: existingDraft?.draftId ?? createDraftId(),
      baseRevisionId,
      updatedAt: new Date().toISOString(),
      changes: sanitizedChanges
    };

    store.drafts[args.agent.id] = draft;

    return {
      draft: {
        draftId: draft.draftId,
        baseRevisionId: draft.baseRevisionId,
        updatedAt: draft.updatedAt,
        changes: draft.changes
      },
      baseRevisionId
    };
  });
}

export async function validateAgentDraft(agent: AgentRecord) {
  return mutateStore(async (store) => {
    const revisions = ensureRevisionHistory(store, agent);
    const latestRevision = revisions[revisions.length - 1];
    const draft = store.drafts[agent.id] ?? null;

    if (!latestRevision || !draft) {
      return {
        valid: true,
        draftId: null,
        baseRevisionId: latestRevision?.revisionId ?? null,
        issues: [] as AgentValidationIssue[],
        warnings: [] as AgentValidationIssue[]
      };
    }

    const effectiveSnapshot = buildAppliedSnapshot(latestRevision.snapshot, draft.changes);
    const issues: AgentValidationIssue[] = [];
    const warnings: AgentValidationIssue[] = [];

    if (effectiveSnapshot.workspace.length < 2) {
      issues.push({
        path: "workspace",
        severity: "error",
        message: "工作区路径不能为空。"
      });
    } else if (!path.isAbsolute(effectiveSnapshot.workspace)) {
      issues.push({
        path: "workspace",
        severity: "error",
        message: "工作区路径必须是绝对路径。"
      });
    } else {
      try {
        await access(effectiveSnapshot.workspace, fsConstants.R_OK);
      } catch {
        warnings.push({
          path: "workspace",
          severity: "warn",
          message: "服务端暂时无法读取这个工作区，应用后可能触发启动失败。"
        });
      }
    }

    if (effectiveSnapshot.model.length < 3) {
      issues.push({
        path: "model",
        severity: "error",
        message: "模型标识过短，请使用完整 model id。"
      });
    }

    if (
      draft.changes.model &&
      draft.changes.model.toLowerCase().includes("free")
    ) {
      warnings.push({
        path: "model",
        severity: "warn",
        message: "当前草稿使用 free 模型，建议确认稳定性和速率限制。"
      });
    }

    return {
      valid: issues.length === 0,
      draftId: draft.draftId,
      baseRevisionId: draft.baseRevisionId,
      issues,
      warnings
    };
  });
}

export async function diffAgentDraft(agent: AgentRecord) {
  return mutateStore(async (store) => {
    const revisions = ensureRevisionHistory(store, agent);
    const latestRevision = revisions[revisions.length - 1];
    const draft = store.drafts[agent.id] ?? null;

    if (!latestRevision || !draft) {
      return {
        draftId: null,
        baseRevisionId: latestRevision?.revisionId ?? null,
        restartRequired: false,
        restartReason: "当前没有待应用草稿。",
        summary: {
          added: 0,
          changed: 0,
          removed: 0
        },
        changes: []
      };
    }

    const baseRevision = findRevisionById(revisions, draft.baseRevisionId);

    if (!baseRevision) {
      throw new Error("草稿基线不存在，请重新保存草稿。");
    }

    const nextSnapshot = buildAppliedSnapshot(baseRevision.snapshot, draft.changes);
    const changes = buildDiffChanges(baseRevision.snapshot, nextSnapshot);
    const restartRequired = changes.some(
      (change) => change.path === "model" || change.path === "workspace"
    );

    return {
      draftId: draft.draftId,
      baseRevisionId: draft.baseRevisionId,
      restartRequired,
      restartReason: restartRequired
        ? "模型或工作区发生变化，建议执行重启后验证。"
        : "当前变更可热更新，不强制重启。",
      summary: {
        added: 0,
        changed: changes.length,
        removed: 0
      },
      changes
    };
  });
}

export async function applyAgentDraft(args: {
  agent: AgentRecord;
  draftId?: string;
  label?: string;
}) {
  return mutateStore(async (store) => {
    const revisions = ensureRevisionHistory(store, args.agent);
    const latestRevision = revisions[revisions.length - 1];
    const draft = store.drafts[args.agent.id] ?? null;

    if (!latestRevision || !draft) {
      throw new Error("当前没有可应用的草稿。");
    }

    if (args.draftId && draft.draftId !== args.draftId) {
      throw new Error("草稿已变化，请刷新后重试。");
    }

    const baseRevision = findRevisionById(revisions, draft.baseRevisionId);

    if (!baseRevision) {
      throw new Error("草稿基线不存在，请重新保存草稿。");
    }

    const targetSnapshot = buildAppliedSnapshot(baseRevision.snapshot, draft.changes);
    const changes = buildDiffChanges(baseRevision.snapshot, targetSnapshot);

    if (changes.length === 0) {
      delete store.drafts[args.agent.id];
      return {
        revisionId: baseRevision.revisionId,
        restartRequired: false,
        changes
      };
    }

    await runAgentUpdate(args.agent.id, draft.changes);

    const revision: AgentRevision = {
      revisionId: createRevisionId(),
      label: args.label?.trim() || "应用草稿",
      source: "apply",
      createdAt: new Date().toISOString(),
      snapshot: targetSnapshot
    };

    revisions.push(revision);
    store.revisions[args.agent.id] = revisions;
    delete store.drafts[args.agent.id];

    return {
      revisionId: revision.revisionId,
      restartRequired: changes.some(
        (change) => change.path === "model" || change.path === "workspace"
      ),
      changes
    };
  });
}

export async function rollbackAgent(args: {
  agent: AgentRecord;
  targetRevisionId: string;
  reason?: string;
}) {
  return mutateStore(async (store) => {
    const revisions = ensureRevisionHistory(store, args.agent);
    const targetRevision = findRevisionById(revisions, args.targetRevisionId);

    if (!targetRevision) {
      throw new Error("目标修订不存在。");
    }

    const liveSnapshot = snapshotFromAgent(args.agent);
    const changes = buildDiffChanges(liveSnapshot, targetRevision.snapshot);

    if (changes.length > 0) {
      await runAgentUpdate(args.agent.id, {
        ...(targetRevision.snapshot.model !== liveSnapshot.model
          ? { model: targetRevision.snapshot.model }
          : {}),
        ...(targetRevision.snapshot.workspace !== liveSnapshot.workspace
          ? { workspace: targetRevision.snapshot.workspace }
          : {})
      });
    }

    const rollbackRevision: AgentRevision = {
      revisionId: createRevisionId(),
      label: args.reason?.trim() ? `回滚：${args.reason.trim()}` : "回滚到历史修订",
      source: "rollback",
      createdAt: new Date().toISOString(),
      snapshot: targetRevision.snapshot
    };

    revisions.push(rollbackRevision);
    store.revisions[args.agent.id] = revisions;
    delete store.drafts[args.agent.id];

    return {
      revisionId: rollbackRevision.revisionId,
      changes
    };
  });
}
