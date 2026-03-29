import { randomUUID } from "node:crypto";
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
import { createSettingsRepository } from "./storage/repositories/settings-repository.js";

type PersistedSettings = {
  restartStrategy: RestartStrategy;
  operatorProfile: OperatorProfile;
  cliPathSettings: CliPathSettings;
  approval: ApprovalSettings;
};

const settingsRepositoryCache = new Map<string, ReturnType<typeof createSettingsRepository>>();

function getSettingsRepository() {
  const filename = process.env.MISSION_CONTROL_DB_PATH ?? "__default__";
  const existing = settingsRepositoryCache.get(filename);

  if (existing) {
    return existing;
  }

  const repo = createSettingsRepository(
    process.env.MISSION_CONTROL_DB_PATH ? { filename: process.env.MISSION_CONTROL_DB_PATH } : undefined
  );
  settingsRepositoryCache.set(filename, repo);
  return repo;
}

async function readSettingsSnapshot(): Promise<PersistedSettings> {
  return getSettingsRepository().loadAll();
}

async function writeSettingsSnapshot(settings: PersistedSettings) {
  await getSettingsRepository().saveAll(settings);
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

async function readSettingsFile() {
  return readSettingsSnapshot();
}

async function writeSettingsFile(settings: PersistedSettings) {
  await writeSettingsSnapshot(settings);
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
