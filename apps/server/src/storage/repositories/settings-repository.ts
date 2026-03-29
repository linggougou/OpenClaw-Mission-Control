import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import {
  ApprovalRuleSchema,
  ApprovalSettingsSchema,
  CliPathSettingsSchema,
  OperatorProfileSchema,
  SessionApprovalDecisionSchema,
  RestartStrategySchema,
  type ApprovalSettings,
  type ApprovalRule,
  type CliPathSettings,
  type OperatorProfile,
  type RestartStrategy
} from "@openclaw-mission-control/shared";
import { openControlPlaneDb } from "../db.js";
import type { ControlPlaneDbOptions } from "./types.js";

export type SettingsSnapshot = {
  restartStrategy: RestartStrategy;
  operatorProfile: OperatorProfile;
  cliPathSettings: CliPathSettings;
  approval: ApprovalSettings;
};

type SettingsRowKey = keyof SettingsSnapshot;

function resolveLegacySettingsPath() {
  return (
    process.env.MISSION_CONTROL_SETTINGS_PATH ??
    path.join(
      process.env.HOME ?? homedir(),
      ".openclaw",
      "mission-control",
      "settings.json"
    )
  );
}

function buildDefaultApprovalRules(): ApprovalRule[] {
  const now = new Date().toISOString();

  return [
    {
      id: "approval_rule_export_release",
      label: "导出范围确认后放行",
      topic: "export_permission",
      decision: SessionApprovalDecisionSchema.parse("approved"),
      scope: "本次导出任务",
      note: "已确认导出范围和接收对象，允许继续执行。",
      usageCount: 0,
      lastMatchedAt: null,
      updatedAt: now
    },
    {
      id: "approval_rule_export_reject",
      label: "导出说明不足先驳回",
      topic: "export_permission",
      decision: SessionApprovalDecisionSchema.parse("rejected"),
      scope: "导出任务",
      note: "请先补齐导出范围、接收对象和权限说明，再继续执行。",
      usageCount: 0,
      lastMatchedAt: null,
      updatedAt: now
    },
    {
      id: "approval_rule_restart_verify",
      label: "恢复窗口确认后放行",
      topic: "restart_verify",
      decision: SessionApprovalDecisionSchema.parse("approved"),
      scope: "恢复验证窗口",
      note: "已确认重启窗口和验证要求，允许继续执行。",
      usageCount: 0,
      lastMatchedAt: null,
      updatedAt: now
    },
    {
      id: "approval_rule_release_reject",
      label: "发布条件不足先驳回",
      topic: "config_release",
      decision: SessionApprovalDecisionSchema.parse("rejected"),
      scope: "本次发布窗口",
      note: "请先补齐发布影响范围和回退方案，再继续执行。",
      usageCount: 0,
      lastMatchedAt: null,
      updatedAt: now
    },
    {
      id: "approval_rule_general_release",
      label: "常规边界确认后放行",
      topic: "general",
      decision: SessionApprovalDecisionSchema.parse("approved"),
      scope: "本次请求",
      note: "已确认执行边界，允许继续执行。",
      usageCount: 0,
      lastMatchedAt: null,
      updatedAt: now
    }
  ].map((rule) => ApprovalRuleSchema.parse(rule));
}

function createDefaultSnapshot(): SettingsSnapshot {
  return {
    restartStrategy: RestartStrategySchema.parse({
      type: "manual",
      healthCheckTimeoutMs: 45_000,
      updatedAt: new Date().toISOString()
    }),
    operatorProfile: OperatorProfileSchema.parse({
      name: "值班控制台",
      updatedAt: new Date().toISOString()
    }),
    cliPathSettings: CliPathSettingsSchema.parse({
      cliPath: null,
      updatedAt: new Date().toISOString()
    }),
    approval: ApprovalSettingsSchema.parse({
      updatedAt: new Date().toISOString(),
      templates: [],
      history: [],
      rules: buildDefaultApprovalRules(),
      archivedRules: []
    })
  };
}

function readSettingsRow(db: ReturnType<typeof openControlPlaneDb>, key: SettingsRowKey) {
  const row = db
    .prepare("select value_json from settings where key = ?")
    .get(key) as { value_json?: string } | undefined;

  if (!row?.value_json) {
    return null;
  }

  try {
    return JSON.parse(row.value_json) as unknown;
  } catch {
    return null;
  }
}

function writeSettingsRow(
  db: ReturnType<typeof openControlPlaneDb>,
  key: SettingsRowKey,
  value: unknown,
  updatedAt: string
) {
  db.prepare(
    `
      insert into settings (key, value_json, updated_at)
      values (?, ?, ?)
      on conflict(key) do update set
        value_json = excluded.value_json,
        updated_at = excluded.updated_at
    `
  ).run(key, JSON.stringify(value), updatedAt);
}

async function loadLegacySettingsSnapshot() {
  const settingsPath = resolveLegacySettingsPath();

  try {
    const raw = await readFile(settingsPath, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    const defaults = createDefaultSnapshot();

    if (!parsed || typeof parsed !== "object") {
      return defaults;
    }

    const restartStrategy = RestartStrategySchema.safeParse(
      (parsed as { restartStrategy?: unknown }).restartStrategy
    );
    const operatorProfile = OperatorProfileSchema.safeParse(
      (parsed as { operatorProfile?: unknown }).operatorProfile
    );
    const cliPathSettings = CliPathSettingsSchema.safeParse(
      (parsed as { cliPathSettings?: unknown }).cliPathSettings
    );
    const approval = ApprovalSettingsSchema.safeParse(
      (parsed as { approval?: unknown }).approval
    );

    return {
      restartStrategy: restartStrategy.success
        ? restartStrategy.data
        : defaults.restartStrategy,
      operatorProfile: operatorProfile.success
        ? operatorProfile.data
        : defaults.operatorProfile,
      cliPathSettings: cliPathSettings.success
        ? cliPathSettings.data
        : defaults.cliPathSettings,
      approval: approval.success ? approval.data : defaults.approval
    } satisfies SettingsSnapshot;
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error ? String(error.code) : null;

    if (code === "ENOENT") {
      return null;
    }

    throw error;
  }
}

function persistSettingsSnapshot(db: ReturnType<typeof openControlPlaneDb>, value: SettingsSnapshot) {
  const persist = db.transaction((snapshot: SettingsSnapshot) => {
    writeSettingsRow(
      db,
      "restartStrategy",
      snapshot.restartStrategy,
      snapshot.restartStrategy.updatedAt
    );
    writeSettingsRow(
      db,
      "operatorProfile",
      snapshot.operatorProfile,
      snapshot.operatorProfile.updatedAt
    );
    writeSettingsRow(
      db,
      "cliPathSettings",
      snapshot.cliPathSettings,
      snapshot.cliPathSettings.updatedAt
    );
    writeSettingsRow(db, "approval", snapshot.approval, snapshot.approval.updatedAt);
  });

  persist(value);
}

async function hydrateFromLegacyIfNeeded(db: ReturnType<typeof openControlPlaneDb>) {
  const row = db.prepare("select count(*) as count from settings").get() as {
    count?: number;
  };

  if ((row.count ?? 0) > 0) {
    return;
  }

  const legacy = await loadLegacySettingsSnapshot();

  if (!legacy) {
    return;
  }

  persistSettingsSnapshot(db, legacy);
}

export function createSettingsRepository(input?: ControlPlaneDbOptions) {
  const db = openControlPlaneDb(input);

  return {
    async loadAll(): Promise<SettingsSnapshot> {
      await hydrateFromLegacyIfNeeded(db);
      const defaults = createDefaultSnapshot();
      const restartStrategy = readSettingsRow(db, "restartStrategy");
      const operatorProfile = readSettingsRow(db, "operatorProfile");
      const cliPathSettings = readSettingsRow(db, "cliPathSettings");
      const approval = readSettingsRow(db, "approval");

      return {
        restartStrategy: RestartStrategySchema.safeParse(restartStrategy).success
          ? RestartStrategySchema.parse(restartStrategy)
          : defaults.restartStrategy,
        operatorProfile: OperatorProfileSchema.safeParse(operatorProfile).success
          ? OperatorProfileSchema.parse(operatorProfile)
          : defaults.operatorProfile,
        cliPathSettings: CliPathSettingsSchema.safeParse(cliPathSettings).success
          ? CliPathSettingsSchema.parse(cliPathSettings)
          : defaults.cliPathSettings,
        approval: ApprovalSettingsSchema.safeParse(approval).success
          ? ApprovalSettingsSchema.parse(approval)
          : defaults.approval
      };
    },
    async saveAll(snapshot: SettingsSnapshot): Promise<void> {
      await hydrateFromLegacyIfNeeded(db);
      const parsedSnapshot = {
        restartStrategy: RestartStrategySchema.parse(snapshot.restartStrategy),
        operatorProfile: OperatorProfileSchema.parse(snapshot.operatorProfile),
        cliPathSettings: CliPathSettingsSchema.parse(snapshot.cliPathSettings),
        approval: ApprovalSettingsSchema.parse(snapshot.approval)
      };

      persistSettingsSnapshot(db, parsedSnapshot);
    }
  };
}
