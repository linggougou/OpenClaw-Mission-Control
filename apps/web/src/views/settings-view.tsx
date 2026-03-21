import { ToneChip } from "../console-chips";
import {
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
  onSaveApprovalSettings: () => void;
  onCliPathChange: (value: string) => void;
  onSaveCliPathSettings: () => void;
};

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
  onSaveApprovalSettings,
  onCliPathChange,
  onSaveCliPathSettings
}: SettingsViewProps) {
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
          <div className="settings-template-stack">
            {approvalRules.length > 0 ? (
              approvalRules.map((rule) => (
                <div key={rule.id} className="settings-template-card">
                  <div className="settings-template-head">
                    <div className="composer-meta">
                      <span>{getApprovalTopicLabel(rule.topic)}</span>
                      <span>{getApprovalDecisionLabel(rule.decision)}</span>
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
