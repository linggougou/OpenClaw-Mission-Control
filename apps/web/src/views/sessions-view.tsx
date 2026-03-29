import { useEffect, useState } from "react";
import { ToneChip } from "../console-chips";
import { getApprovalSettings as requestApprovalSettings } from "../api";
import {
  classifyApprovalTopic,
  getApprovalDecisionLabel,
  getApprovalRuleRecommendationHint,
  getApprovalRuleSummary,
  getRecommendedApprovalRules,
  getApprovalTopicLabel,
  formatDateTimeLabel,
  getLiveOutputMeta,
  getSessionApprovalState,
  getSessionStreamMeta
} from "../console-helpers";
import type {
  ApprovalHistoryEntry,
  ApprovalRule,
  ApprovalTemplate
} from "@openclaw-mission-control/shared";
import type {
  AgentRecord,
  LiveSessionOutput,
  SessionApprovalDraftOverrides,
  PendingSessionRun,
  SessionApprovalDecision,
  SessionRecord,
  SessionStreamState
} from "../console-types";

type OpenAuditOptions = {
  agentId?: string;
  operationId?: string;
  query?: string;
};

type SessionsViewProps = {
  agents: AgentRecord[];
  sessions: SessionRecord[];
  selectedSession: SessionRecord;
  currentPendingRun: PendingSessionRun | null;
  activeLiveOutput: LiveSessionOutput | null;
  sessionStreamState: SessionStreamState;
  isCreatingSession: boolean;
  isSubmittingMessage: boolean;
  isAbortingRun: boolean;
  composerError: string | null;
  composerNotice: string | null;
  composerMessage: string;
  approvalScopeDraft: string;
  approvalNoteDraft: string;
  approvalActionError: string | null;
  approvalActionNotice: string | null;
  approvalBusySessionId: string | null;
  approvalBusyDecision: SessionApprovalDecision | null;
  onSelectSession: (session: SessionRecord) => void;
  onRefreshSessions: () => void;
  onStartNewSession: () => void;
  onOpenAudit: (options?: OpenAuditOptions) => void;
  onApprovalScopeChange: (value: string) => void;
  onApprovalNoteChange: (value: string) => void;
  onResolveSessionApproval: (
    session: SessionRecord,
    decision: SessionApprovalDecision,
    overrides?: SessionApprovalDraftOverrides
  ) => void;
  onComposerMessageChange: (value: string) => void;
  onSendMessage: () => void;
  onAbortRun: () => void;
  onOpenAgentDetail: (agentId: string) => void;
};

type ApprovalRuleLike = Omit<ApprovalRule, "usageCount" | "lastMatchedAt"> & {
  usageCount?: number | undefined;
  lastMatchedAt?: string | null | undefined;
};

function getApprovalTopic(selectedSessionApproval: ReturnType<
  typeof getSessionApprovalState
>) {
  if (!selectedSessionApproval) {
    return "general";
  }

  const haystack = [
    selectedSessionApproval.reason,
    selectedSessionApproval.recommendation,
    selectedSessionApproval.scope
  ]
    .filter(Boolean)
    .join(" ");

  return classifyApprovalTopic(haystack);
}

function getApprovalHistoryItems(
  session: SessionRecord,
  approvalHistory: ApprovalHistoryEntry[]
): Array<{
  title: string;
  meta: string;
  body: string;
}> {
  const persistedItems = approvalHistory
    .filter(
      (entry) => entry.sessionId === session.id || entry.agentId === session.agentId
    )
    .slice(0, 4)
    .map((entry) => ({
      title: `${getApprovalDecisionLabel(entry.decision)} · ${entry.sessionTitle}`,
      meta: `${entry.agentName} · ${formatDateTimeLabel(entry.createdAt)}`,
      body: entry.summary
    }));

  if (persistedItems.length > 0) {
    return persistedItems;
  }

  const recentMessages = [...session.messages]
    .filter((message) => {
      const text = [message.label, message.body, message.meta].join(" ");
      return /审批|批准|驳回|放行|阻塞|策略|边界|确认|回写/.test(text);
    })
    .slice(-4);

  if (recentMessages.length > 0) {
    return recentMessages.map((message) => ({
      title: message.label,
      meta: message.meta,
      body: message.body
    }));
  }

  return session.messages.slice(-2).map((message) => ({
    title: message.label,
    meta: message.meta,
    body: message.body
  }));
}

function buildScopeTemplates(
  session: SessionRecord,
  selectedSessionApproval: ReturnType<typeof getSessionApprovalState>,
  approvalTopicLabel: string,
  approvalTemplates: ApprovalTemplate[]
) {
  const computedTemplates = selectedSessionApproval
    ? approvalTopicLabel === "导出 / 权限"
      ? [
          {
            label: "导出任务",
            scope: "导出任务"
          },
          {
            label: "本次请求",
            scope: selectedSessionApproval.scope ?? "本次请求"
          },
          {
            label: "当前对象",
            scope: session.id
          }
        ]
      : approvalTopicLabel === "重启 / 验证"
        ? [
            {
              label: "重启窗口",
              scope: "重启窗口"
            },
            {
              label: "恢复验证",
              scope: "恢复验证"
            },
            {
              label: "当前对象",
              scope: session.id
            }
          ]
        : approvalTopicLabel === "配置 / 发布"
          ? [
              {
                label: "发布窗口",
                scope: "发布窗口"
              },
              {
                label: "本次应用",
                scope: session.title
              },
              {
                label: "当前对象",
                scope: session.id
              }
            ]
          : [
              {
                label: "沿用当前范围",
                scope: selectedSessionApproval.scope ?? "本次请求"
              },
              {
                label: "本次会话",
                scope: session.title
              },
              {
                label: "当前对象",
                scope: session.id
              }
            ]
    : [];

  const persistedTemplates = approvalTemplates.slice(0, 4).map((template) => ({
    label: `常用 · ${template.label}`,
    scope: template.scope
  }));

  const deduped = new Map<string, { label: string; scope: string }>();
  for (const preset of [...persistedTemplates, ...computedTemplates]) {
    const key = preset.scope.trim();
    if (!key || deduped.has(key)) {
      continue;
    }

    deduped.set(key, preset);
  }

  return [...deduped.values()];
}

function buildNoteTemplates(
  session: SessionRecord,
  selectedSessionApproval: ReturnType<typeof getSessionApprovalState>,
  approvalTopicLabel: string,
  approvalTemplates: ApprovalTemplate[]
) {
  const computedTemplates = selectedSessionApproval
    ? approvalTopicLabel === "导出 / 权限"
      ? [
          {
            label: "确认后放行",
            note: "已确认导出范围，允许继续执行。"
          },
          {
            label: "补权限说明",
            note: "请先补齐权限说明，再继续执行。"
          },
          {
            label: "驳回改方案",
            note: "先按建议调整，再回到这里处理。"
          }
        ]
      : approvalTopicLabel === "重启 / 验证"
        ? [
            {
              label: "确认后重启",
              note: "已确认恢复窗口，允许继续执行。"
            },
            {
              label: "补验证条件",
              note: "请先补齐验证条件，再继续执行。"
            },
            {
              label: "驳回等恢复",
              note: "先等恢复条件满足，再回到这里处理。"
            }
          ]
        : [
            {
              label: "确认后放行",
              note: "已确认范围，允许继续执行。"
            },
            {
              label: "补条件再执行",
              note: "请先补齐条件，再继续执行。"
            },
            {
              label: "驳回改方案",
              note: "先按建议调整，再回到这里处理。"
            }
          ]
    : [];

  const persistedTemplates = approvalTemplates
    .filter((template) => template.note.trim())
    .slice(0, 4)
    .map((template) => ({
      label: `常用 · ${template.label}`,
      note: template.note
    }));

  const deduped = new Map<string, { label: string; note: string }>();
  for (const preset of [...persistedTemplates, ...computedTemplates]) {
    const key = preset.note.trim();
    if (!key || deduped.has(key)) {
      continue;
    }

    deduped.set(key, preset);
  }

  return [...deduped.values()];
}

function getApprovalRuleActivityLabel(rule: ApprovalRule) {
  if (rule.usageCount <= 0) {
    return "还没命中过，先按场景试一次。";
  }

  return `命中 ${rule.usageCount} 次 · 最近命中 ${formatDateTimeLabel(
    rule.lastMatchedAt ?? rule.updatedAt
  )}`;
}

function normalizeApprovalRules(rules: ApprovalRuleLike[]): ApprovalRule[] {
  return rules.map((rule) => ({
    ...rule,
    usageCount: rule.usageCount ?? 0,
    lastMatchedAt: rule.lastMatchedAt ?? null
  }));
}

export function SessionsView({
  agents,
  sessions,
  selectedSession,
  currentPendingRun,
  activeLiveOutput,
  sessionStreamState,
  isCreatingSession,
  isSubmittingMessage,
  isAbortingRun,
  composerError,
  composerNotice,
  composerMessage,
  approvalScopeDraft,
  approvalNoteDraft,
  approvalActionError,
  approvalActionNotice,
  approvalBusySessionId,
  approvalBusyDecision,
  onSelectSession,
  onRefreshSessions,
  onStartNewSession,
  onOpenAudit,
  onApprovalScopeChange,
  onApprovalNoteChange,
  onResolveSessionApproval,
  onComposerMessageChange,
  onSendMessage,
  onAbortRun,
  onOpenAgentDetail
}: SessionsViewProps) {
  const [approvalTemplates, setApprovalTemplates] = useState<ApprovalTemplate[]>([]);
  const [approvalHistory, setApprovalHistory] = useState<ApprovalHistoryEntry[]>([]);
  const [approvalRules, setApprovalRules] = useState<ApprovalRule[]>([]);

  useEffect(() => {
    let active = true;

    void requestApprovalSettings()
      .then((settings) => {
        if (!active) {
          return;
        }

        setApprovalTemplates(settings.templates);
        setApprovalHistory(settings.history);
        setApprovalRules(normalizeApprovalRules(settings.rules ?? []));
      })
      .catch(() => {
        if (!active) {
          return;
        }

        setApprovalTemplates([]);
        setApprovalHistory([]);
        setApprovalRules([]);
      });

    return () => {
      active = false;
    };
  }, [approvalActionNotice, selectedSession.id]);

  const streamMeta = getSessionStreamMeta(sessionStreamState);
  const liveOutputMeta = activeLiveOutput ? getLiveOutputMeta(activeLiveOutput) : null;
  const selectedSessionApproval = getSessionApprovalState(selectedSession);
  const approvalTopic = getApprovalTopic(selectedSessionApproval);
  const approvalTopicLabel = getApprovalTopicLabel(approvalTopic);
  const approvalHistoryItems = getApprovalHistoryItems(selectedSession, approvalHistory);
  const approvalRuleRecommendations = getRecommendedApprovalRules(
    selectedSession,
    approvalRules,
    approvalHistory
  );
  const approvalScopeTemplates = buildScopeTemplates(
    selectedSession,
    selectedSessionApproval,
    approvalTopicLabel,
    approvalTemplates
  );
  const approvalNoteTemplates = buildNoteTemplates(
    selectedSession,
    selectedSessionApproval,
    approvalTopicLabel,
    approvalTemplates
  );
  const approvalStateLabel = selectedSessionApproval
    ? selectedSessionApproval.status === "blocked"
      ? "待处理"
      : selectedSessionApproval.decision === "approved"
        ? "已批准"
        : "已驳回"
    : "未命中";
  const approvalNextStepHint = selectedSessionApproval
    ? selectedSessionApproval.status === "blocked"
      ? `卡点：${selectedSessionApproval.reason}。归类：${approvalTopicLabel}。先套模板再批准或驳回。`
      : selectedSessionApproval.decision === "approved"
        ? approvalTopicLabel === "导出 / 权限"
          ? "已批准。下一步：回会话确认导出结果。"
          : approvalTopicLabel === "重启 / 验证"
            ? "已批准。下一步：盯恢复信号，再补验证。"
            : "已批准。下一步：继续看会话输出或打开审计。"
        : approvalTopicLabel === "导出 / 权限"
          ? "已驳回。下一步：补范围或权限说明。"
          : "已驳回。下一步：让会话改走替代方案后再处理。"
    : "先从会话里找到阻塞点，再回到这里处理。";
  return (
    <div className="view-stack">
      <section className="card-grid session-layout">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">会话列表</p>
              <p className="panel-copy">按最近活跃程度查看当前会话。</p>
            </div>
          </div>
          <div className="session-list">
            {sessions.map((session) => {
              const agent = agents.find((item) => item.id === session.agentId);

              return (
                <button
                  key={session.id}
                  className={`session-item ${
                    selectedSession.id === session.id ? "active" : ""
                  }`}
                  onClick={() => onSelectSession(session)}
                  type="button"
                >
                  <div className="session-item-head">
                    <div>
                      <strong>{session.title}</strong>
                      <p>{session.id}</p>
                    </div>
                    <ToneChip tone={session.tone} label={session.statusLabel} />
                  </div>
                  <div className="session-item-meta">
                    <span>{agent?.name ?? session.agentId}</span>
                    <span>{session.startedAt}</span>
                  </div>
                  <div className="session-item-copy">{session.summary}</div>
                </button>
              );
            })}
          </div>
        </article>

        <article className="panel-card conversation-card">
          <div className="conversation-header">
            <div>
              <p className="panel-title">{selectedSession.title}</p>
              <p className="panel-copy">
                {selectedSession.operator} · {selectedSession.startedAt} ·{" "}
                {selectedSession.summary}
              </p>
            </div>
            <div className="conversation-actions">
              <ToneChip tone={selectedSession.tone} label={selectedSession.statusLabel} />
              <ToneChip tone={streamMeta.tone} label={streamMeta.label} />
              <button
                className="action-button secondary small"
                onClick={onRefreshSessions}
                type="button"
              >
                刷新会话
              </button>
              <button
                className="action-button secondary small"
                disabled={isCreatingSession || isSubmittingMessage || isAbortingRun}
                onClick={onStartNewSession}
                type="button"
              >
                {isCreatingSession ? "创建中..." : "开始新会话"}
              </button>
              <button
                className="action-button secondary small"
                onClick={() => onOpenAudit({ agentId: selectedSession.agentId })}
                type="button"
              >
                查看审计
              </button>
            </div>
          </div>
          <div className="conversation-stream">
            {selectedSession.messages.length > 0 ? (
              selectedSession.messages.map((message) => (
                <div key={message.id} className={`message-card ${message.speaker}`}>
                  <div className="message-head">
                    <strong>{message.label}</strong>
                    <span>{message.meta}</span>
                  </div>
                  <p>{message.body}</p>
                </div>
              ))
            ) : (
              <div className="empty-note">暂无消息，先发一条。</div>
            )}
            {activeLiveOutput && liveOutputMeta ? (
              <div className={`message-card assistant live ${activeLiveOutput.state}`}>
                <div className="message-head">
                  <strong>{liveOutputMeta.title}</strong>
                  <span>{liveOutputMeta.note}</span>
                </div>
                <p>
                  {activeLiveOutput.text.trim()
                    ? activeLiveOutput.text
                    : activeLiveOutput.state === "error"
                      ? activeLiveOutput.errorMessage ?? "本轮回合失败。"
                      : activeLiveOutput.state === "aborted"
                        ? "本轮已中止。"
                        : "等流式输出。"}
                </p>
              </div>
            ) : null}
          </div>
          {selectedSessionApproval ? (
            <div className="composer-card approval-console">
              <div className="composer-head">
                <div>
                  <div className="composer-title">审批处理台</div>
                  <p>
                    {selectedSessionApproval.status === "blocked"
                      ? "卡住了就先套模板，再批准或驳回。"
                      : "审批已回写，继续看后续回复即可。"}
                  </p>
                </div>
                <ToneChip
                  tone={
                    selectedSessionApproval.status === "blocked"
                      ? "amber"
                      : selectedSessionApproval.decision === "approved"
                        ? "mint"
                        : "amber"
                  }
                  label={
                    selectedSessionApproval.status === "blocked"
                      ? "等待审批"
                      : selectedSessionApproval.decision
                        ? getApprovalDecisionLabel(selectedSessionApproval.decision)
                        : "已处理"
                  }
                />
              </div>
              <div className="detail-pairs compact">
                <div>
                  <span>处理状态</span>
                  <strong>{approvalStateLabel}</strong>
                </div>
                <div>
                  <span>下一步</span>
                  <strong>{approvalNextStepHint}</strong>
                </div>
              </div>
              {approvalActionError ? (
                <div className="composer-banner error">{approvalActionError}</div>
              ) : null}
              {approvalActionNotice ? (
                <div className="composer-banner">{approvalActionNotice}</div>
              ) : null}
              <div className="detail-pairs compact">
                <div>
                  <span>卡点</span>
                  <strong>{selectedSessionApproval.reason}</strong>
                </div>
                <div>
                  <span>范围</span>
                  <strong>{selectedSessionApproval.scope ?? "沿用当前请求"}</strong>
                </div>
                <div>
                  <span>建议</span>
                  <strong>{selectedSessionApproval.recommendation}</strong>
                </div>
              </div>
              <div className="panel-header">
                <div>
                  <p className="panel-title">历史回看</p>
                  <p className="panel-copy">只看最近几条和审批边界有关的消息。</p>
                </div>
                <ToneChip
                  tone={approvalHistoryItems.length > 0 ? "teal" : "dark"}
                  label={approvalHistoryItems.length > 0 ? `${approvalHistoryItems.length} 条` : "暂无"}
                />
              </div>
              {approvalHistoryItems.length > 0 ? (
                <div className="note-list">
                  {approvalHistoryItems.map((item) => (
                    <div key={`${item.meta}-${item.title}`} className="note-item">
                      <strong>
                        {item.title}
                        <span> · {item.meta}</span>
                      </strong>
                      <p>{item.body}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-note">当前没有可回看的审批痕迹。</div>
              )}
              {approvalRuleRecommendations.length > 0 ? (
                <>
                  <div className="panel-header">
                    <div>
                      <p className="panel-title">规则推荐</p>
                      <p className="panel-copy">这类阻塞通常先套这些推荐口径。</p>
                    </div>
                    <ToneChip tone="teal" label={`${approvalRuleRecommendations.length} 条`} />
                  </div>
                  <div className="note-list">
                    {approvalRuleRecommendations.map((rule) => (
                      <div key={rule.id} className="note-item">
                        <strong>
                          {rule.label}
                          <span>
                            {" "}
                            · {getApprovalDecisionLabel(rule.decision)} ·{" "}
                            {getApprovalTopicLabel(rule.topic)}
                          </span>
                        </strong>
                        <p>{getApprovalRuleSummary(rule)}</p>
                        <div className="composer-meta">
                          <span>{getApprovalRuleActivityLabel(rule)}</span>
                          <span>{getApprovalRuleRecommendationHint(rule, selectedSession, approvalHistory)}</span>
                        </div>
                        <div className="panel-actions">
                          <button
                            className="action-button secondary small"
                            onClick={() => {
                              onApprovalScopeChange(rule.scope);
                              onApprovalNoteChange(rule.note);
                            }}
                            type="button"
                          >
                            整条套用
                          </button>
                          <button
                            className="action-button secondary small"
                            onClick={() => onApprovalNoteChange(rule.note)}
                            type="button"
                          >
                            套用说明
                          </button>
                          <button
                            className="action-button primary small"
                            onClick={() =>
                              onResolveSessionApproval(selectedSession, rule.decision, {
                                scope: rule.scope,
                                note: rule.note
                              })
                            }
                            type="button"
                          >
                            {rule.decision === "approved" ? "按此规则批准" : "按此规则驳回"}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : null}
              {selectedSessionApproval.status === "blocked" ? (
                <>
                  <div className="panel-actions">
                    {approvalScopeTemplates.map((preset) => (
                      <button
                        key={preset.label}
                        className="action-button secondary small"
                        onClick={() => onApprovalScopeChange(preset.scope)}
                        type="button"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <label className="composer-field">
                    <span>审批范围</span>
                    <input
                      className="draft-input"
                      onChange={(event) => onApprovalScopeChange(event.target.value)}
                      placeholder="例如：导出任务 / 本次请求"
                      type="text"
                      value={approvalScopeDraft}
                    />
                  </label>
                  <label className="composer-field">
                    <span>补充说明</span>
                    <textarea
                      className="composer-input"
                      onChange={(event) => onApprovalNoteChange(event.target.value)}
                      placeholder="可选：补一句放行条件、驳回原因或执行要求。"
                      rows={3}
                      value={approvalNoteDraft}
                    />
                  </label>
                  <div className="panel-actions">
                    {approvalNoteTemplates.map((preset) => (
                      <button
                        key={preset.label}
                        className="action-button secondary small"
                        onClick={() => onApprovalNoteChange(preset.note)}
                        type="button"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <div className="panel-actions">
                    <button
                      className="action-button primary small"
                      disabled={approvalBusySessionId === selectedSession.id}
                      onClick={() => onResolveSessionApproval(selectedSession, "approved")}
                      type="button"
                    >
                      {approvalBusySessionId === selectedSession.id &&
                      approvalBusyDecision === "approved"
                        ? "批准中..."
                        : "批准继续执行"}
                    </button>
                    <button
                      className="action-button secondary small"
                      disabled={approvalBusySessionId === selectedSession.id}
                      onClick={() => onResolveSessionApproval(selectedSession, "rejected")}
                      type="button"
                    >
                      {approvalBusySessionId === selectedSession.id &&
                      approvalBusyDecision === "rejected"
                        ? "驳回中..."
                        : "驳回并回写"}
                    </button>
                    <button
                      className="action-button secondary small"
                      onClick={() =>
                        onOpenAudit({
                          agentId: selectedSession.agentId,
                          query: selectedSession.id
                        })
                      }
                      type="button"
                    >
                      关联审计
                    </button>
                  </div>
                </>
              ) : (
                <div className="panel-actions">
                  <button
                    className="action-button secondary small"
                    onClick={() =>
                      onOpenAudit({
                        agentId: selectedSession.agentId,
                        query: selectedSession.id
                      })
                    }
                    type="button"
                  >
                    审批记录
                  </button>
                </div>
              )}
            </div>
          ) : null}
          <div className="composer-card">
            <div className="composer-head">
              <div>
                <div className="composer-title">发送区</div>
                <p>补一句指令到当前会话，必要时可直接中止。</p>
              </div>
              <ToneChip
                tone={currentPendingRun ? "teal" : "dark"}
                label={currentPendingRun ? "运行中" : "待命"}
              />
            </div>
            {composerError ? <div className="composer-banner error">{composerError}</div> : null}
            {composerNotice ? <div className="composer-banner">{composerNotice}</div> : null}
            <label className="composer-field">
              <span>消息内容</span>
              <textarea
                className="composer-input"
                onChange={(event) => onComposerMessageChange(event.target.value)}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                    event.preventDefault();
                    onSendMessage();
                  }
                }}
                placeholder="输入补充指令、追问或确认。"
                rows={4}
                value={composerMessage}
              />
            </label>
            <div className="composer-meta">
              <span>目标：{selectedSession.sessionKey}</span>
              <span>快捷键：Ctrl / Cmd + Enter</span>
              <span>同步：{streamMeta.shortLabel}</span>
              {currentPendingRun ? <span>RunId：{currentPendingRun.runId}</span> : null}
            </div>
            <div className="panel-actions">
              <button
                className="action-button primary small"
                disabled={
                  isCreatingSession ||
                  isSubmittingMessage ||
                  isAbortingRun ||
                  !composerMessage.trim()
                }
                onClick={onSendMessage}
                type="button"
              >
                {isSubmittingMessage ? "发送中..." : "发送"}
              </button>
              <button
                className="action-button secondary small"
                disabled={
                  isCreatingSession ||
                  !currentPendingRun ||
                  isSubmittingMessage ||
                  isAbortingRun
                }
                onClick={onAbortRun}
                type="button"
              >
                {isAbortingRun ? "中止中..." : "中止"}
              </button>
              <button
                className="action-button secondary small"
                onClick={() => onOpenAgentDetail(selectedSession.agentId)}
                type="button"
              >
                智能体
              </button>
            </div>
          </div>
        </article>
      </section>

      <section className="card-grid two">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">工具事件</p>
              <p className="panel-copy">看本轮工具调用和结果。</p>
            </div>
          </div>
          <div className="tool-list">
            {selectedSession.toolEvents.map((event) => (
              <div key={event.name} className="tool-item">
                <div className="list-head">
                  <div className="list-title">{event.name}</div>
                  <ToneChip tone={event.tone} label={event.result} />
                </div>
                <div className="list-copy">{event.detail}</div>
              </div>
            ))}
          </div>
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">处置建议</p>
              <p className="panel-copy">下一步通常先看这些。</p>
            </div>
          </div>
          <div className="note-list">
            {selectedSession.guidance.map((guide) => (
              <div key={guide} className="note-item">
                {guide}
              </div>
            ))}
          </div>
        </article>
      </section>
    </div>
  );
}
