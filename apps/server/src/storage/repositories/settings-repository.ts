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

export function createSettingsRepository(input?: ControlPlaneDbOptions) {
  const db = openControlPlaneDb(input);

  return {
    async loadAll(): Promise<SettingsSnapshot> {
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
      const parsedSnapshot = {
        restartStrategy: RestartStrategySchema.parse(snapshot.restartStrategy),
        operatorProfile: OperatorProfileSchema.parse(snapshot.operatorProfile),
        cliPathSettings: CliPathSettingsSchema.parse(snapshot.cliPathSettings),
        approval: ApprovalSettingsSchema.parse(snapshot.approval)
      };

      const persist = db.transaction((value: SettingsSnapshot) => {
        db.prepare("delete from settings").run();
        writeSettingsRow(db, "restartStrategy", value.restartStrategy, value.restartStrategy.updatedAt);
        writeSettingsRow(db, "operatorProfile", value.operatorProfile, value.operatorProfile.updatedAt);
        writeSettingsRow(db, "cliPathSettings", value.cliPathSettings, value.cliPathSettings.updatedAt);
        writeSettingsRow(db, "approval", value.approval, value.approval.updatedAt);
      });

      persist(parsedSnapshot);
    }
  };
}
