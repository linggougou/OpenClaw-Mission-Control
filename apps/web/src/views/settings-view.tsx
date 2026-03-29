import { ToneChip } from "../console-chips";
import {
  classifyApprovalTopic,
  formatDateTimeLabel,
  getApprovalDecisionLabel,
  getApprovalTopicLabel,
  getRestartStrategyLabel
} from "../console-helpers";
import type {
  ApprovalHistoryEntry,
  ApprovalRule,
  ApprovalTemplate,
  CliPathSettings
} from "@openclaw-mission-control/shared";
import type {
  OperatorProfile,
  RestartStrategy,
  RestartStrategyType,
  SettingGroup
} from "../console-types";

type SettingsViewProps = {
  operatorProfile: OperatorProfile | null;
  operatorProfileError: string | null;
  operatorProfileNotice: string | null;
  operatorNameInput: string;
  isSavingOperatorProfile: boolean;
  restartStrategy: RestartStrategy | null;
  restartTypeInput: RestartStrategyType;
  restartServiceInput: string;
  restartCommandInput: string;
  restartTimeoutInput: string;
  isSavingRestartStrategy: boolean;
  restartStrategyError: string | null;
  restartStrategyNotice: string | null;
  approvalTemplates: ApprovalTemplate[];
  approvalHistory: ApprovalHistoryEntry[];
  approvalRules: ApprovalRule[];
  archivedApprovalRules: ApprovalRule[];
  isSavingApprovalSettings: boolean;
  approvalSettingsError: string | null;
  approvalSettingsNotice: string | null;
  cliPathSettings: CliPathSettings | null;
  cliPathInput: string;
  isSavingCliPathSettings: boolean;
  cliPathSettingsError: string | null;
  cliPathSettingsNotice: string | null;
  settingGroups: SettingGroup[];
  onOperatorNameChange: (value: string) => void;
  onSaveOperatorProfile: () => void;
  onRestartTypeChange: (value: RestartStrategyType) => void;
  onRestartServiceChange: (value: string) => void;
  onRestartCommandChange: (value: string) => void;
  onRestartTimeoutChange: (value: string) => void;
  onSaveRestartStrategy: () => void;
  onAddApprovalTemplate: () => void;
  onChangeApprovalTemplate: (
    templateId: string,
    field: "label" | "scope" | "note",
    value: string
  ) => void;
  onRemoveApprovalTemplate: (templateId: string) => void;
  onAddApprovalRule: () => void;
  onChangeApprovalRule: (
    ruleId: string,
    field: "label" | "topic" | "decision" | "scope" | "note",
    value: string
  ) => void;
  onRemoveApprovalRule: (ruleId: string) => void;
  onArchiveApprovalRule: (ruleId: string) => void;
  onRestoreApprovalRule: (ruleId: string) => void;
  onDemoteApprovalRuleToGeneral: (ruleId: string) => void;
  onDeleteArchivedApprovalRule: (ruleId: string) => void;
  onAdoptApprovalRuleSuggestion: (suggestion: {
    label: string;
    topic: ApprovalRule["topic"];
    decision: ApprovalRule["decision"];
    scope: string;
    note: string;
    usageCount: number;
    lastMatchedAt: string;
  }) => void;
  onSaveApprovalSettings: () => void;
  onCliPathChange: (value: string) => void;
  onSaveCliPathSettings: () => void;
};

type ApprovalRuleSuggestion = {
  key: string;
  label: string;
  topic: ApprovalRule["topic"];
  decision: ApprovalRule["decision"];
  scope: string;
  note: string;
  usageCount: number;
  lastMatchedAt: string;
  sessionTitle: string;
  agentName: string;
};

type ApprovalRuleHealth = {
  tone: "teal" | "amber" | "dark";
  label: string;
  detail: string;
  rank: number;
};

const APPROVAL_RULE_PRIORITY_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;
const APPROVAL_RULE_STALE_WINDOW_MS = 21 * 24 * 60 * 60 * 1000;

function buildApprovalRuleSuggestionLabel(
  topic: ApprovalRule["topic"],
  decision: ApprovalRule["decision"]
) {
  const topicLabel = getApprovalTopicLabel(topic);
  return decision === "approved" ? `${topicLabel}放行` : `${topicLabel}驳回`;
}

function buildApprovalRuleSuggestions(
  approvalHistory: ApprovalHistoryEntry[],
  approvalRules: ApprovalRule[]
) {
  const existingRuleKeys = new Set(
    approvalRules.map((rule) =>
      [rule.topic, rule.decision, rule.scope.trim(), rule.note.trim()].join("::")
    )
  );
  const grouped = new Map<string, ApprovalRuleSuggestion>();

  for (const entry of approvalHistory) {
    const scope = entry.scope.trim();
    const note = entry.note.trim();

    if (!scope || !note) {
      continue;
    }

    const topic = classifyApprovalTopic(
      [entry.summary, entry.scope, entry.note, entry.sessionTitle].join(" ")
    );
    const key = [topic, entry.decision, scope, note].join("::");

    if (existingRuleKeys.has(key)) {
      continue;
    }

    const current = grouped.get(key);
    if (!current) {
      grouped.set(key, {
        key,
        label: buildApprovalRuleSuggestionLabel(topic, entry.decision),
        topic,
        decision: entry.decision,
        scope,
        note,
        usageCount: 1,
        lastMatchedAt: entry.createdAt,
        sessionTitle: entry.sessionTitle,
        agentName: entry.agentName
      });
      continue;
    }

    grouped.set(key, {
      ...current,
      usageCount: current.usageCount + 1,
      lastMatchedAt:
        Date.parse(entry.createdAt) > Date.parse(current.lastMatchedAt)
          ? entry.createdAt
          : current.lastMatchedAt,
      sessionTitle:
        Date.parse(entry.createdAt) > Date.parse(current.lastMatchedAt)
          ? entry.sessionTitle
          : current.sessionTitle,
      agentName:
        Date.parse(entry.createdAt) > Date.parse(current.lastMatchedAt)
          ? entry.agentName
          : current.agentName
    });
  }

  return [...grouped.values()]
    .sort((left, right) => {
      if (right.usageCount !== left.usageCount) {
        return right.usageCount - left.usageCount;
      }

      return Date.parse(right.lastMatchedAt) - Date.parse(left.lastMatchedAt);
    })
    .slice(0, 6);
}

function getApprovalRuleHealth(rule: ApprovalRule): ApprovalRuleHealth {
  const now = Date.now();
  const updatedAtMs = Date.parse(rule.updatedAt);
  const lastMatchedAtMs = rule.lastMatchedAt ? Date.parse(rule.lastMatchedAt) : 0;
  const hasRecentMatch =
    lastMatchedAtMs > 0 && now - lastMatchedAtMs <= APPROVAL_RULE_PRIORITY_WINDOW_MS;
  const isStale =
    rule.usageCount === 0
      ? now - updatedAtMs > 7 * 24 * 60 * 60 * 1000
      : lastMatchedAtMs > 0 && now - lastMatchedAtMs > APPROVAL_RULE_STALE_WINDOW_MS;

  if (rule.usageCount >= 3 || (rule.usageCount >= 2 && hasRecentMatch)) {
    return {
      tone: "teal",
      label: "建议置顶",
      detail: hasRecentMatch
        ? "最近连续命中，适合放在同类场景最前面。"
        : "这是当前高频规则，值班时应优先复用。",
      rank: 3
    };
  }

  if (isStale || (rule.usageCount <= 1 && !rule.lastMatchedAt)) {
    return {
      tone: "amber",
      label: "建议清理",
      detail:
        rule.usageCount === 0
          ? "长期没有命中过，建议确认是否还要保留。"
          : "最近很久没再用到，建议合并或移到更通用规则。",
      rank: 1
    };
  }

  return {
    tone: "dark",
    label: "持续观察",
    detail: "这条规则还在使用，但优先级没有明显高到需要置顶。",
    rank: 2
  };
}

export function SettingsView({
  operatorProfile,
  operatorProfileError,
  operatorProfileNotice,
  operatorNameInput,
  isSavingOperatorProfile,
  restartStrategy,
  restartTypeInput,
  restartServiceInput,
  restartCommandInput,
  restartTimeoutInput,
  isSavingRestartStrategy,
  restartStrategyError,
  restartStrategyNotice,
  approvalTemplates,
  approvalHistory,
  approvalRules,
  archivedApprovalRules,
  isSavingApprovalSettings,
  approvalSettingsError,
  approvalSettingsNotice,
  cliPathSettings,
  cliPathInput,
  isSavingCliPathSettings,
  cliPathSettingsError,
  cliPathSettingsNotice,
  settingGroups,
  onOperatorNameChange,
  onSaveOperatorProfile,
  onRestartTypeChange,
  onRestartServiceChange,
  onRestartCommandChange,
  onRestartTimeoutChange,
  onSaveRestartStrategy,
  onAddApprovalTemplate,
  onChangeApprovalTemplate,
  onRemoveApprovalTemplate,
  onAddApprovalRule,
  onChangeApprovalRule,
  onRemoveApprovalRule,
  onArchiveApprovalRule,
  onRestoreApprovalRule,
  onDemoteApprovalRuleToGeneral,
  onDeleteArchivedApprovalRule,
  onAdoptApprovalRuleSuggestion,
  onSaveApprovalSettings,
  onCliPathChange,
  onSaveCliPathSettings
}: SettingsViewProps) {
  const approvalRuleSuggestions = buildApprovalRuleSuggestions(
    approvalHistory,
    approvalRules
  );
  const approvalRuleHealthMap = new Map(
    approvalRules.map((rule) => [rule.id, getApprovalRuleHealth(rule)])
  );
  const priorityRuleCount = [...approvalRuleHealthMap.values()].filter(
    (item) => item.label === "建议置顶"
  ).length;
  const staleRuleCount = [...approvalRuleHealthMap.values()].filter(
    (item) => item.label === "建议清理"
  ).length;

  return (
    <div className="view-stack">
      <section className="hero-panel compact">
        <div className="hero-copy">
          <p className="eyebrow">环境与护栏</p>
          <h1 className="hero-title">接线、护栏、重启策略，一页看清。</h1>
          <p className="lede">值班要看的开关和恢复规则，都放在这里。</p>
        </div>
        <div className="summary-card">
          <div className="summary-header">
            <div>
              <p className="panel-title">当前策略</p>
              <p className="panel-copy">高风险动作先保守，恢复后必须补验证。</p>
            </div>
          </div>
          <div className="summary-list">
            <div className="summary-item">
              <span className="summary-dot" />
              <span>高风险工具默认先人工确认。</span>
            </div>
            <div className="summary-item">
              <span className="summary-dot" />
              <span>重启优先走 `systemd`，失败就切人工。</span>
            </div>
            <div className="summary-item">
              <span className="summary-dot" />
              <span>恢复后补验证会话和结果记录。</span>
            </div>
            <div className="summary-item">
              <span className="summary-dot" />
              <span>页面出现 `spawn openclaw ENOENT` 时，先看下方 `CLI 接线`。</span>
            </div>
          </div>
        </div>
      </section>

      <section className="card-grid three compact-grid">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">当前值班人</p>
              <p className="panel-copy">不做登录系统，但审计默认记这个名字。</p>
            </div>
            <ToneChip
              tone={operatorProfile ? "teal" : "amber"}
              label={operatorProfile?.name ?? "读取中"}
            />
          </div>
          {operatorProfileError ? (
            <div className="composer-banner error">{operatorProfileError}</div>
          ) : null}
          {operatorProfileNotice ? (
            <div className="composer-banner">{operatorProfileNotice}</div>
          ) : null}
          <div className="draft-editor">
            <label className="draft-field">
              <span>值班人名称</span>
              <input
                className="draft-input"
                onChange={(event) => onOperatorNameChange(event.target.value)}
                placeholder="例如：Ling / 值班人"
                value={operatorNameInput}
              />
            </label>
            <div className="panel-actions">
              <button
                className="action-button primary small"
                disabled={isSavingOperatorProfile}
                onClick={onSaveOperatorProfile}
                type="button"
              >
                {isSavingOperatorProfile ? "保存中..." : "保存"}
              </button>
            </div>
            {operatorProfile ? (
              <div className="composer-meta">
                <span>当前默认人：{operatorProfile.name}</span>
                <span>更新时间：{operatorProfile.updatedAt}</span>
              </div>
            ) : null}
          </div>
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">重启策略控制</p>
              <p className="panel-copy">这里决定重启怎么走，失败怎么回退。</p>
            </div>
            <ToneChip
              tone={restartTypeInput === "systemd" ? "mint" : "amber"}
              label={getRestartStrategyLabel(restartTypeInput)}
            />
          </div>
          {restartStrategyError ? (
            <div className="composer-banner error">{restartStrategyError}</div>
          ) : null}
          {restartStrategyNotice ? (
            <div className="composer-banner">{restartStrategyNotice}</div>
          ) : null}
          <div className="draft-editor">
            <label className="draft-field">
              <span>策略类型</span>
              <select
                className="draft-input"
                onChange={(event) =>
                  onRestartTypeChange(event.target.value as RestartStrategyType)
                }
                value={restartTypeInput}
              >
                <option value="manual">manual / 人工</option>
                <option value="systemd">systemd</option>
                <option value="custom_command">custom_command / 自定义命令</option>
              </select>
            </label>
            {restartTypeInput === "systemd" ? (
              <label className="draft-field">
                <span>service 名称</span>
                <input
                  className="draft-input"
                  onChange={(event) => onRestartServiceChange(event.target.value)}
                  placeholder="例如：openclaw.service"
                  value={restartServiceInput}
                />
              </label>
            ) : null}
            {restartTypeInput === "custom_command" ? (
              <label className="draft-field">
                <span>命令</span>
                <input
                  className="draft-input"
                  onChange={(event) => onRestartCommandChange(event.target.value)}
                  placeholder="例如：sudo systemctl restart openclaw.service"
                  value={restartCommandInput}
                />
              </label>
            ) : null}
            <label className="draft-field">
              <span>健康检查超时 / 秒</span>
              <input
                className="draft-input"
                onChange={(event) => onRestartTimeoutChange(event.target.value)}
                value={restartTimeoutInput}
              />
            </label>
            <div className="panel-actions">
              <button
                className="action-button primary small"
                disabled={isSavingRestartStrategy}
                onClick={onSaveRestartStrategy}
                type="button"
              >
                {isSavingRestartStrategy ? "保存中..." : "保存"}
              </button>
            </div>
            {restartStrategy ? (
              <div className="composer-meta">
                <span>已生效：{getRestartStrategyLabel(restartStrategy.type)}</span>
                <span>更新时间：{restartStrategy.updatedAt}</span>
              </div>
            ) : null}
          </div>
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">CLI 固定路径</p>
              <p className="panel-copy">桌面环境拿不到 nvm PATH 时，就把路径固定在这里。</p>
            </div>
            <ToneChip
              tone={cliPathSettings?.cliPath ? "teal" : "amber"}
              label={cliPathSettings?.cliPath ? "已保存" : "自动探测"}
            />
          </div>
          {cliPathSettingsError ? (
            <div className="composer-banner error">{cliPathSettingsError}</div>
          ) : null}
          {cliPathSettingsNotice ? (
            <div className="composer-banner">{cliPathSettingsNotice}</div>
          ) : null}
          <div className="draft-editor">
            <label className="draft-field">
              <span>openclaw CLI 路径</span>
              <input
                className="draft-input"
                onChange={(event) => onCliPathChange(event.target.value)}
                placeholder="/Users/ling/.nvm/versions/node/.../openclaw"
                value={cliPathInput}
              />
            </label>
            <div className="composer-meta">
              <span>留空即回到自动探测</span>
              <span>优先级：环境变量 &gt; 设置保存 &gt; 自动探测</span>
            </div>
            <div className="panel-actions">
              <button
                className="action-button primary small"
                disabled={isSavingCliPathSettings}
                onClick={onSaveCliPathSettings}
                type="button"
              >
                {isSavingCliPathSettings ? "保存中..." : "保存路径"}
              </button>
            </div>
            <div className="note-list">
              <div className="note-item">推荐填真实可执行文件，不要填目录。</div>
              <div className="note-item">如果清空保存项，控制台会重新自动探测。</div>
              <div className="note-item">
                当前保存：{cliPathSettings?.cliPath ?? "未保存，使用自动探测"}
              </div>
            </div>
          </div>
        </article>
      </section>

      <section className="card-grid settings-approval-grid">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">审批模板管理</p>
              <p className="panel-copy">把常用放行和驳回话术收成模板，值班时直接套用。</p>
            </div>
            <ToneChip
              tone={approvalTemplates.length > 0 ? "teal" : "amber"}
              label={approvalTemplates.length > 0 ? `${approvalTemplates.length} 条模板` : "待整理"}
            />
          </div>
          {approvalSettingsError ? (
            <div className="composer-banner error">{approvalSettingsError}</div>
          ) : null}
          {approvalSettingsNotice ? (
            <div className="composer-banner">{approvalSettingsNotice}</div>
          ) : null}
          <div className="settings-template-stack">
            {approvalTemplates.length > 0 ? (
              approvalTemplates.map((template) => (
                <div key={template.id} className="settings-template-card">
                  <div className="settings-template-head">
                    <div className="composer-meta">
                      <span>命中 {template.usageCount} 次</span>
                      <span>最近更新：{formatDateTimeLabel(template.updatedAt)}</span>
                    </div>
                    <button
                      className="action-button ghost small"
                      onClick={() => onRemoveApprovalTemplate(template.id)}
                      type="button"
                    >
                      删除
                    </button>
                  </div>
                  <div className="settings-template-fields">
                    <label className="draft-field">
                      <span>模板名称</span>
                      <input
                        className="draft-input"
                        onChange={(event) =>
                          onChangeApprovalTemplate(template.id, "label", event.target.value)
                        }
                        placeholder="例如：导出放行 / 驳回等恢复"
                        value={template.label}
                      />
                    </label>
                    <label className="draft-field">
                      <span>审批范围</span>
                      <input
                        className="draft-input"
                        onChange={(event) =>
                          onChangeApprovalTemplate(template.id, "scope", event.target.value)
                        }
                        placeholder="例如：data-export / 恢复验证窗口"
                        value={template.scope}
                      />
                    </label>
                    <label className="draft-field">
                      <span>审批说明</span>
                      <textarea
                        className="draft-input"
                        onChange={(event) =>
                          onChangeApprovalTemplate(template.id, "note", event.target.value)
                        }
                        placeholder="例如：已确认范围，允许继续执行。"
                        rows={3}
                        value={template.note}
                      />
                    </label>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty-note">
                还没有审批模板。现在：先补一条常用放行或驳回说明。
              </div>
            )}
          </div>
          <div className="panel-actions">
            <button
              className="action-button secondary small"
              onClick={onAddApprovalTemplate}
              type="button"
            >
              新增模板
            </button>
            <button
              className="action-button primary small"
              disabled={isSavingApprovalSettings}
              onClick={onSaveApprovalSettings}
              type="button"
            >
              {isSavingApprovalSettings ? "保存中..." : "保存模板"}
            </button>
          </div>
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">审批规则推荐</p>
              <p className="panel-copy">把常见阻塞场景的推荐处理口径固定下来。</p>
            </div>
            <ToneChip
              tone={approvalRules.length > 0 ? "teal" : "amber"}
              label={approvalRules.length > 0 ? `${approvalRules.length} 条规则` : "待整理"}
            />
          </div>
          {approvalRules.length > 0 ? (
            <div className="composer-meta">
              <span>建议置顶：{priorityRuleCount} 条</span>
              <span>建议清理：{staleRuleCount} 条</span>
              <span>当前默认按命中频率和最近命中时间排序。</span>
            </div>
          ) : null}
          <div className="settings-template-stack">
            {approvalRules.length > 0 ? (
              approvalRules.map((rule) => (
                <div key={rule.id} className="settings-template-card">
                  {(() => {
                    const ruleHealth = approvalRuleHealthMap.get(rule.id)!;

                    return (
                      <div className="panel-header">
                        <div>
                          <p className="panel-title">{ruleHealth.label}</p>
                          <p className="panel-copy">{ruleHealth.detail}</p>
                        </div>
                        <ToneChip tone={ruleHealth.tone} label={ruleHealth.label} />
                      </div>
                    );
                  })()}
                  <div className="settings-template-head">
                    <div className="composer-meta">
                      <span>{getApprovalTopicLabel(rule.topic)}</span>
                      <span>{getApprovalDecisionLabel(rule.decision)}</span>
                      <span>
                        {rule.usageCount > 0 ? `命中 ${rule.usageCount} 次` : "尚未命中"}
                      </span>
                      <span>
                        最近命中：
                        {rule.lastMatchedAt
                          ? formatDateTimeLabel(rule.lastMatchedAt)
                          : "暂无"}
                      </span>
                      <span>最近更新：{formatDateTimeLabel(rule.updatedAt)}</span>
                    </div>
                    <button
                      className="action-button ghost small"
                      onClick={() => onRemoveApprovalRule(rule.id)}
                      type="button"
                    >
                      删除
                    </button>
                  </div>
                  <div className="settings-template-fields">
                    <label className="draft-field">
                      <span>规则名称</span>
                      <input
                        className="draft-input"
                        onChange={(event) =>
                          onChangeApprovalRule(rule.id, "label", event.target.value)
                        }
                        placeholder="例如：导出范围确认后放行"
                        value={rule.label}
                      />
                    </label>
                    <label className="draft-field">
                      <span>命中场景</span>
                      <select
                        className="draft-input"
                        onChange={(event) =>
                          onChangeApprovalRule(rule.id, "topic", event.target.value)
                        }
                        value={rule.topic}
                      >
                        <option value="general">通用阻塞</option>
                        <option value="export_permission">导出 / 权限</option>
                        <option value="restart_verify">重启 / 验证</option>
                        <option value="config_release">配置 / 发布</option>
                        <option value="approval_policy">审批 / 策略</option>
                      </select>
                    </label>
                    <label className="draft-field">
                      <span>推荐动作</span>
                      <select
                        className="draft-input"
                        onChange={(event) =>
                          onChangeApprovalRule(rule.id, "decision", event.target.value)
                        }
                        value={rule.decision}
                      >
                        <option value="approved">批准继续执行</option>
                        <option value="rejected">驳回并回写</option>
                      </select>
                    </label>
                    <label className="draft-field">
                      <span>推荐范围</span>
                      <input
                        className="draft-input"
                        onChange={(event) =>
                          onChangeApprovalRule(rule.id, "scope", event.target.value)
                        }
                        placeholder="例如：恢复验证窗口 / 本次导出任务"
                        value={rule.scope}
                      />
                    </label>
                    <label className="draft-field">
                      <span>推荐说明</span>
                      <textarea
                        className="draft-input"
                        onChange={(event) =>
                          onChangeApprovalRule(rule.id, "note", event.target.value)
                        }
                        placeholder="例如：已确认范围和验证要求，允许继续执行。"
                        rows={3}
                        value={rule.note}
                      />
                    </label>
                  </div>
                  {(() => {
                    const ruleHealth = approvalRuleHealthMap.get(rule.id)!;

                    if (ruleHealth.label !== "建议清理") {
                      return null;
                    }

                    return (
                      <div className="panel-actions">
                        {rule.topic !== "general" ? (
                          <button
                            className="action-button secondary small"
                            onClick={() => onDemoteApprovalRuleToGeneral(rule.id)}
                            type="button"
                          >
                            转成通用兜底
                          </button>
                        ) : null}
                        <button
                          className="action-button secondary small"
                          onClick={() => onArchiveApprovalRule(rule.id)}
                          type="button"
                        >
                          归档规则
                        </button>
                      </div>
                    );
                  })()}
                </div>
              ))
            ) : (
              <div className="empty-note">
                还没有审批规则。现在：先补一条最常见的放行或驳回场景。
              </div>
            )}
          </div>
          <div className="panel-actions">
            <button
              className="action-button secondary small"
              onClick={onAddApprovalRule}
              type="button"
            >
              新增规则
            </button>
            <button
              className="action-button primary small"
              disabled={isSavingApprovalSettings}
              onClick={onSaveApprovalSettings}
              type="button"
            >
              {isSavingApprovalSettings ? "保存中..." : "保存规则"}
            </button>
          </div>
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">已归档规则</p>
              <p className="panel-copy">低频规则先收进这里，等确认场景回来了再恢复。</p>
            </div>
            <ToneChip
              tone={archivedApprovalRules.length > 0 ? "dark" : "amber"}
              label={archivedApprovalRules.length > 0 ? `${archivedApprovalRules.length} 条` : "暂无"}
            />
          </div>
          <div className="setting-list">
            {archivedApprovalRules.length > 0 ? (
              archivedApprovalRules.map((rule) => (
                <div key={rule.id} className="setting-item">
                  <div className="list-head">
                    <div className="list-title">
                      {rule.label} · {getApprovalTopicLabel(rule.topic)}
                    </div>
                    <ToneChip tone="dark" label={getApprovalDecisionLabel(rule.decision)} />
                  </div>
                  <div className="list-copy">
                    {rule.scope} · {rule.note}
                  </div>
                  <div className="composer-meta">
                    <span>{rule.usageCount > 0 ? `命中 ${rule.usageCount} 次` : "未命中过"}</span>
                    <span>
                      最近命中：{rule.lastMatchedAt ? formatDateTimeLabel(rule.lastMatchedAt) : "暂无"}
                    </span>
                    <span>归档前更新：{formatDateTimeLabel(rule.updatedAt)}</span>
                  </div>
                  <div className="panel-actions">
                    <button
                      className="action-button secondary small"
                      onClick={() => onRestoreApprovalRule(rule.id)}
                      type="button"
                    >
                      恢复到活动区
                    </button>
                    <button
                      className="action-button ghost small"
                      onClick={() => onDeleteArchivedApprovalRule(rule.id)}
                      type="button"
                    >
                      彻底删除
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty-note">当前还没有归档规则。低频规则归档后会集中显示在这里。</div>
            )}
          </div>
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">最近审批历史</p>
              <p className="panel-copy">这里只看最近处理过的阻塞，方便回看口径和范围。</p>
            </div>
            <ToneChip
              tone={approvalHistory.length > 0 ? "dark" : "amber"}
              label={approvalHistory.length > 0 ? `${Math.min(approvalHistory.length, 6)} 条` : "暂无"}
            />
          </div>
          <div className="setting-list">
            {approvalHistory.length > 0 ? (
              approvalHistory.slice(0, 6).map((entry) => (
                <div key={entry.id} className="setting-item">
                  <div className="list-head">
                    <div className="list-title">
                      {getApprovalDecisionLabel(entry.decision)} · {entry.sessionTitle}
                    </div>
                    <ToneChip
                      tone={entry.decision === "approved" ? "mint" : "amber"}
                      label={entry.agentName}
                    />
                  </div>
                  <div className="list-copy">{entry.summary}</div>
                  <div className="composer-meta">
                    <span>{entry.actor}</span>
                    <span>{formatDateTimeLabel(entry.createdAt)}</span>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty-note">
                还没有审批历史。现在：等第一条阻塞会话处理后，这里会自动沉淀。
              </div>
            )}
          </div>
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">从历史沉淀规则</p>
              <p className="panel-copy">把反复出现的审批口径直接转成规则，少再手抄一遍。</p>
            </div>
            <ToneChip
              tone={approvalRuleSuggestions.length > 0 ? "teal" : "amber"}
              label={approvalRuleSuggestions.length > 0 ? `${approvalRuleSuggestions.length} 条建议` : "暂无建议"}
            />
          </div>
          <div className="setting-list">
            {approvalRuleSuggestions.length > 0 ? (
              approvalRuleSuggestions.map((suggestion) => (
                <div key={suggestion.key} className="setting-item">
                  <div className="list-head">
                    <div className="list-title">
                      {suggestion.label} · {getApprovalDecisionLabel(suggestion.decision)}
                    </div>
                    <ToneChip tone="teal" label={`命中 ${suggestion.usageCount} 次`} />
                  </div>
                  <div className="list-copy">
                    {getApprovalTopicLabel(suggestion.topic)} · {suggestion.scope} ·{" "}
                    {suggestion.note}
                  </div>
                  <div className="composer-meta">
                    <span>最近样本：{suggestion.sessionTitle}</span>
                    <span>{suggestion.agentName}</span>
                    <span>{formatDateTimeLabel(suggestion.lastMatchedAt)}</span>
                  </div>
                  <div className="panel-actions">
                    <button
                      className="action-button secondary small"
                      onClick={() => onAdoptApprovalRuleSuggestion(suggestion)}
                      type="button"
                    >
                      采纳为规则
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty-note">
                当前历史还没有形成新建议。先继续处理几条真实阻塞，再回来沉淀规则。
              </div>
            )}
          </div>
        </article>
      </section>

      <section className="card-grid two">
        {settingGroups.map((group) => (
          <article key={group.title} className="panel-card">
            <div className="panel-header">
              <div>
                <p className="panel-title">{group.title}</p>
                <p className="panel-copy">{group.copy}</p>
              </div>
            </div>
            <div className="setting-list">
              {group.items.map((item) => (
                <div key={item.label} className="setting-item">
                  <div className="list-head">
                    <div className="list-title">{item.label}</div>
                    <ToneChip tone={item.tone} label={item.value} />
                  </div>
                  <div className="list-copy">{item.detail}</div>
                </div>
              ))}
            </div>
          </article>
        ))}
      </section>

      <section className="card-grid two">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">值班前检查</p>
              <p className="panel-copy">开班前先扫一遍这几项。</p>
            </div>
          </div>
          <div className="note-list">
            <div className="note-item">Gateway 心跳、环境标识、读取链路都正常。</div>
            <div className="note-item">高风险写操作仍保持默认关闭。</div>
            <div className="note-item">`systemd` 和人工回退责任人没有变。</div>
            <div className="note-item">重启后验证要求已经同步。</div>
          </div>
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">异常时先看哪里</p>
              <p className="panel-copy">先回对应区块，少绕路。</p>
            </div>
          </div>
          <div className="note-list">
            <div className="note-item">断连或无信号：先看环境接线和 Gateway。</div>
            <div className="note-item">审批阻塞：先看护栏和责任人。</div>
            <div className="note-item">重启后无响应：先看恢复策略和验证闭环。</div>
          </div>
        </article>
      </section>
    </div>
  );
}
