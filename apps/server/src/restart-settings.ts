import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import path from "node:path";
import {
  ApprovalHistoryEntrySchema,
  ApprovalRuleSchema,
  ApprovalSettingsSchema,
  ApprovalTemplateSchema,
  ApprovalSettingsUpdateRequestSchema,
  ApprovalRuleTopicSchema,
  CliPathSettingsSchema,
  CliPathSettingsUpdateRequestSchema,
  OperatorProfileSchema,
  OperatorProfileUpdateRequestSchema,
  SessionApprovalDecisionSchema,
  RestartStrategySchema,
  RestartStrategyUpdateRequestSchema,
  type ApprovalHistoryEntry,
  type ApprovalRule,
  type ApprovalRuleTopic,
  type ApprovalSettings,
  type ApprovalSettingsUpdateRequest,
  type ApprovalTemplate,
  type CliPathSettings,
  type CliPathSettingsUpdateRequest,
  type OperatorProfile,
  type OperatorProfileUpdateRequest,
  type SessionApprovalDecision,
  type RestartStrategy,
  type RestartStrategyUpdateRequest
} from "@openclaw-mission-control/shared";

const DEFAULT_SETTINGS_PATH = path.join(
  homedir(),
  ".openclaw",
  "mission-control",
  "settings.json"
);

type PersistedSettings = {
  restartStrategy: RestartStrategy;
  operatorProfile: OperatorProfile;
  cliPathSettings: CliPathSettings;
  approval: ApprovalSettings;
};

function resolveSettingsPath() {
  return process.env.MISSION_CONTROL_SETTINGS_PATH ?? DEFAULT_SETTINGS_PATH;
}

function buildDefaultRestartStrategy(): RestartStrategy {
  return RestartStrategySchema.parse({
    type: "manual",
    healthCheckTimeoutMs: 45_000,
    updatedAt: new Date().toISOString()
  });
}

function buildDefaultOperatorProfile(): OperatorProfile {
  return OperatorProfileSchema.parse({
    name: "值班控制台",
    updatedAt: new Date().toISOString()
  });
}

function buildDefaultApprovalSettings(): ApprovalSettings {
  return ApprovalSettingsSchema.parse({
    updatedAt: new Date().toISOString(),
    templates: [],
    history: [],
    rules: buildDefaultApprovalRules(),
    archivedRules: []
  });
}

function buildDefaultCliPathSettings(): CliPathSettings {
  return CliPathSettingsSchema.parse({
    cliPath: null,
    updatedAt: new Date().toISOString()
  });
}

function classifyApprovalTopic(text: string): ApprovalRuleTopic {
  if (/导出|权限|目录|文件|路径/.test(text)) {
    return "export_permission";
  }

  if (/重启|恢复|验证|上线|回退/.test(text)) {
    return "restart_verify";
  }

  if (/配置|发布|应用|草稿|revision/.test(text)) {
    return "config_release";
  }

  if (/审批|放行|驳回|策略|边界/.test(text)) {
    return "approval_policy";
  }

  return "general";
}

function getApprovalRuleMatchScore(
  rule: ApprovalRule,
  input: {
    decision: SessionApprovalDecision;
    topic: ApprovalRuleTopic;
    scope: string;
    note: string;
    reasonText: string;
  }
) {
  if (rule.decision !== input.decision) {
    return -1;
  }

  let score = 0;

  if (rule.topic === input.topic) {
    score += 100;
  } else if (rule.topic === "general") {
    score += 40;
  } else {
    return -1;
  }

  if (input.scope) {
    if (rule.scope === input.scope) {
      score += 30;
    } else if (
      rule.scope.includes(input.scope) ||
      input.scope.includes(rule.scope)
    ) {
      score += 15;
    }
  }

  if (input.note) {
    if (rule.note === input.note) {
      score += 24;
    } else if (
      rule.note.includes(input.note) ||
      input.note.includes(rule.note)
    ) {
      score += 12;
    }
  }

  if (
    input.reasonText &&
    (input.reasonText.includes(rule.note) || rule.note.includes(input.reasonText))
  ) {
    score += 6;
  }

  return score;
}

function touchMatchedApprovalRule(
  rules: ApprovalRule[],
  input: {
    decision: SessionApprovalDecision;
    topic: ApprovalRuleTopic;
    scope: string;
    note: string;
    reasonText: string;
    matchedAt: string;
  }
) {
  const ranked = rules
    .map((rule) => ({
      ruleId: rule.id,
      score: getApprovalRuleMatchScore(rule, input),
      usageCount: rule.usageCount,
      lastMatchedAtMs: rule.lastMatchedAt ? Date.parse(rule.lastMatchedAt) : 0,
      updatedAtMs: Date.parse(rule.updatedAt)
    }))
    .filter((entry) => entry.score >= 0)
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score;
      }

      if (right.usageCount !== left.usageCount) {
        return right.usageCount - left.usageCount;
      }

      if (right.lastMatchedAtMs !== left.lastMatchedAtMs) {
        return right.lastMatchedAtMs - left.lastMatchedAtMs;
      }

      return right.updatedAtMs - left.updatedAtMs;
    });

  const matchedRuleId = ranked[0]?.ruleId ?? null;

  if (!matchedRuleId) {
    return rules;
  }

  return rules.map((rule) =>
    rule.id === matchedRuleId
      ? ApprovalRuleSchema.parse({
          ...rule,
          usageCount: rule.usageCount + 1,
          lastMatchedAt: input.matchedAt
        })
      : ApprovalRuleSchema.parse(rule)
  );
}

function normalizeApprovalText(input?: string | null) {
  return input?.trim() ?? "";
}

function buildApprovalTemplateLabel(scope: string, note: string) {
  if (scope && note) {
    return `${scope} · ${note.slice(0, 16)}`;
  }

  if (scope) {
    return scope;
  }

  if (note) {
    return note.slice(0, 24);
  }

  return "审批模板";
}

function buildApprovalHistorySummary(
  decision: SessionApprovalDecision,
  scope: string,
  note: string
) {
  const decisionLabel = decision === "approved" ? "已批准" : "已驳回";

  return [
    decisionLabel,
    scope ? `范围：${scope}` : null,
    note ? `说明：${note}` : null
  ]
    .filter(Boolean)
    .join("，");
}

function buildStoredApprovalRules(
  inputs: ApprovalSettingsUpdateRequest["rules"] | undefined,
  currentRules: ApprovalRule[],
  fallbackRules: ApprovalRule[],
  updatedAtOffset = 0
) {
  const existingRulesById = new Map(
    [...currentRules, ...fallbackRules].map((rule) => [rule.id, rule])
  );

  return (inputs ?? currentRules).map((rule, index) => {
    const existing = (rule.id ? existingRulesById.get(rule.id) : null) ?? null;
    const normalizedLabel = rule.label.trim();
    const normalizedScope = rule.scope.trim();
    const normalizedNote = rule.note.trim();

    return ApprovalRuleSchema.parse({
      id: existing?.id ?? rule.id ?? `approval_rule_${randomUUID().slice(0, 8)}`,
      label: normalizedLabel,
      topic: ApprovalRuleTopicSchema.parse(rule.topic),
      decision: SessionApprovalDecisionSchema.parse(rule.decision),
      scope: normalizedScope,
      note: normalizedNote,
      usageCount: existing?.usageCount ?? rule.usageCount ?? 0,
      lastMatchedAt: existing?.lastMatchedAt ?? rule.lastMatchedAt ?? null,
      updatedAt:
        existing &&
        existing.label === normalizedLabel &&
        existing.topic === rule.topic &&
        existing.decision === rule.decision &&
        existing.scope === normalizedScope &&
        existing.note === normalizedNote
          ? existing.updatedAt
          : new Date(Date.now() + updatedAtOffset + index).toISOString()
    });
  });
}

function buildDefaultApprovalRules(): ApprovalRule[] {
  const now = new Date().toISOString();

  return [
    {
      id: "approval_rule_export_release",
      label: "导出范围确认后放行",
      topic: "export_permission",
      decision: "approved",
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
      decision: "rejected",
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
      decision: "approved",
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
      decision: "rejected",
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
      decision: "approved",
      scope: "本次请求",
      note: "已确认执行边界，允许继续执行。",
      usageCount: 0,
      lastMatchedAt: null,
      updatedAt: now
    }
  ].map((rule) => ApprovalRuleSchema.parse(rule));
}

async function readSettingsFile() {
  const settingsPath = resolveSettingsPath();

  try {
    const raw = await readFile(settingsPath, "utf8");
    const parsed = JSON.parse(raw) as unknown;

    if (!parsed || typeof parsed !== "object") {
      return {
        restartStrategy: buildDefaultRestartStrategy(),
        operatorProfile: buildDefaultOperatorProfile(),
        cliPathSettings: buildDefaultCliPathSettings(),
        approval: buildDefaultApprovalSettings()
      } satisfies PersistedSettings;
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
        : buildDefaultRestartStrategy(),
      operatorProfile: operatorProfile.success
        ? operatorProfile.data
        : buildDefaultOperatorProfile(),
      cliPathSettings: cliPathSettings.success
        ? cliPathSettings.data
        : buildDefaultCliPathSettings(),
      approval: approval.success ? approval.data : buildDefaultApprovalSettings()
    } satisfies PersistedSettings;
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error ? String(error.code) : null;

    if (code === "ENOENT") {
      return {
        restartStrategy: buildDefaultRestartStrategy(),
        operatorProfile: buildDefaultOperatorProfile(),
        cliPathSettings: buildDefaultCliPathSettings(),
        approval: buildDefaultApprovalSettings()
      } satisfies PersistedSettings;
    }

    throw error;
  }
}

async function writeSettingsFile(settings: PersistedSettings) {
  const settingsPath = resolveSettingsPath();
  await mkdir(path.dirname(settingsPath), { recursive: true });
  await writeFile(settingsPath, JSON.stringify(settings, null, 2), "utf8");
}

export async function getRestartStrategy() {
  const settings = await readSettingsFile();
  return settings.restartStrategy;
}

export async function getOperatorProfile() {
  const settings = await readSettingsFile();
  return settings.operatorProfile;
}

export async function getApprovalSettings() {
  const settings = await readSettingsFile();
  return settings.approval;
}

export async function getCliPathSettings() {
  const settings = await readSettingsFile();
  return settings.cliPathSettings;
}

export async function updateCliPathSettings(input: CliPathSettingsUpdateRequest) {
  const parsed = CliPathSettingsUpdateRequestSchema.parse(input);
  const current = await readSettingsFile();
  const cliPathSettings = CliPathSettingsSchema.parse({
    cliPath: parsed.cliPath,
    updatedAt: new Date().toISOString()
  });

  await writeSettingsFile({
    restartStrategy: current.restartStrategy,
    operatorProfile: current.operatorProfile,
    cliPathSettings,
    approval: current.approval
  });

  return cliPathSettings;
}

export async function updateApprovalSettings(input: ApprovalSettingsUpdateRequest) {
  const parsed = ApprovalSettingsUpdateRequestSchema.parse(input);
  const current = await readSettingsFile();
  const now = new Date().toISOString();
  const existingById = new Map(
    current.approval.templates.map((template) => [template.id, template])
  );

  const templates = parsed.templates.map((template, index) => {
    const existing =
      (template.id ? existingById.get(template.id) : null) ?? null;

    return ApprovalTemplateSchema.parse({
      id: existing?.id ?? template.id ?? `approval_tpl_${randomUUID().slice(0, 8)}`,
      label: template.label.trim(),
      scope: template.scope.trim(),
      note: template.note.trim(),
      usageCount: existing?.usageCount ?? 0,
      updatedAt:
        existing &&
        existing.label === template.label.trim() &&
        existing.scope === template.scope.trim() &&
        existing.note === template.note.trim()
          ? existing.updatedAt
          : new Date(Date.now() + index).toISOString()
    });
  });

  const rules = buildStoredApprovalRules(
    parsed.rules,
    current.approval.rules,
    current.approval.archivedRules,
    templates.length
  );
  const archivedRules = buildStoredApprovalRules(
    parsed.archivedRules,
    current.approval.archivedRules,
    current.approval.rules,
    templates.length + rules.length
  );

  const approval = ApprovalSettingsSchema.parse({
    updatedAt: now,
    templates,
    history: current.approval.history,
    rules,
    archivedRules
  });

  await writeSettingsFile({
    restartStrategy: current.restartStrategy,
    operatorProfile: current.operatorProfile,
    cliPathSettings: current.cliPathSettings,
    approval
  });

  return approval;
}

function upsertApprovalTemplate(
  templates: ApprovalTemplate[],
  template: ApprovalTemplate
) {
  const existingIndex = templates.findIndex(
    (item) => item.scope === template.scope && item.note === template.note
  );

  if (existingIndex >= 0) {
    const existing = templates[existingIndex]!;
    const refreshedTemplate = ApprovalTemplateSchema.parse({
      ...existing,
      label: template.label,
      usageCount: existing.usageCount + 1,
      updatedAt: template.updatedAt
    });
    return [
      refreshedTemplate,
      ...templates.slice(0, existingIndex),
      ...templates.slice(existingIndex + 1)
    ].slice(0, 8);
  }

  return [template, ...templates].slice(0, 8).map((item) =>
    ApprovalTemplateSchema.parse(item)
  );
}

function appendApprovalHistory(
  history: ApprovalHistoryEntry[],
  entry: ApprovalHistoryEntry
) {
  return [entry, ...history].slice(0, 20).map((item) =>
    ApprovalHistoryEntrySchema.parse(item)
  );
}

export async function recordApprovalResolution(input: {
  operationId: string;
  sessionId: string;
  sessionKey: string;
  sessionTitle: string;
  agentId: string;
  agentName: string;
  actor: string;
  decision: SessionApprovalDecision;
  topic?: ApprovalRuleTopic;
  scope?: string;
  note?: string;
  reasonText?: string;
}) {
  const current = await readSettingsFile();
  const now = new Date().toISOString();
  const scope = normalizeApprovalText(input.scope);
  const note = normalizeApprovalText(input.note);
  const reasonText = normalizeApprovalText(input.reasonText);
  const topic =
    input.topic ?? classifyApprovalTopic([scope, note, reasonText].filter(Boolean).join(" "));
  const template: ApprovalTemplate = ApprovalTemplateSchema.parse({
    id: `approval_tpl_${randomUUID().slice(0, 8)}`,
    label: buildApprovalTemplateLabel(scope, note),
    scope,
    note,
    usageCount: 1,
    updatedAt: now
  });
  const historyEntry: ApprovalHistoryEntry = ApprovalHistoryEntrySchema.parse({
    id: `approval_hist_${randomUUID().slice(0, 8)}`,
    operationId: input.operationId,
    sessionId: input.sessionId,
    sessionKey: input.sessionKey,
    sessionTitle: input.sessionTitle,
    agentId: input.agentId,
    agentName: input.agentName,
    actor: input.actor,
    decision: SessionApprovalDecisionSchema.parse(input.decision),
    scope,
    note,
    summary: buildApprovalHistorySummary(input.decision, scope, note),
    createdAt: now
  });

  const approval = ApprovalSettingsSchema.parse({
    updatedAt: now,
    templates: upsertApprovalTemplate(current.approval.templates, template),
    history: appendApprovalHistory(current.approval.history, historyEntry),
    rules: touchMatchedApprovalRule(current.approval.rules, {
      decision: input.decision,
      topic,
      scope,
      note,
      reasonText,
      matchedAt: now
    }),
    archivedRules: current.approval.archivedRules
  });

  await writeSettingsFile({
    restartStrategy: current.restartStrategy,
    operatorProfile: current.operatorProfile,
    cliPathSettings: current.cliPathSettings,
    approval
  });

  return approval;
}

export async function updateRestartStrategy(input: RestartStrategyUpdateRequest) {
  const parsed = RestartStrategyUpdateRequestSchema.parse(input);
  const current = await readSettingsFile();
  const strategy = RestartStrategySchema.parse({
    type: parsed.type,
    ...(parsed.serviceName ? { serviceName: parsed.serviceName } : {}),
    ...(parsed.command ? { command: parsed.command } : {}),
    healthCheckTimeoutMs:
      parsed.healthCheckTimeoutMs ?? current.restartStrategy.healthCheckTimeoutMs ?? 45_000,
    updatedAt: new Date().toISOString()
  });

  await writeSettingsFile({
    restartStrategy: strategy,
    operatorProfile: current.operatorProfile,
    cliPathSettings: current.cliPathSettings,
    approval: current.approval
  });

  return strategy;
}

export async function updateOperatorProfile(input: OperatorProfileUpdateRequest) {
  const parsed = OperatorProfileUpdateRequestSchema.parse(input);
  const current = await readSettingsFile();
  const operatorProfile = OperatorProfileSchema.parse({
    name: parsed.name,
    updatedAt: new Date().toISOString()
  });

  await writeSettingsFile({
    restartStrategy: current.restartStrategy,
    operatorProfile,
    cliPathSettings: current.cliPathSettings,
    approval: current.approval
  });

  return operatorProfile;
}
