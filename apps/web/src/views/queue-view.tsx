import { ToneChip } from "../console-chips";
import { statusMeta } from "../console-constants";
import { getSessionApprovalState } from "../console-helpers";
import type { AuditOpenOptions } from "../hooks/use-audit-selection";
import type {
  AgentRecord,
  IncidentItem,
  SessionApprovalDecision,
  SessionRecord,
  WatchItem
} from "../console-types";
import type { SystemSummary as SystemSummaryData } from "@openclaw-mission-control/shared";

type QueueViewProps = {
  agents: AgentRecord[];
  incidentQueue: IncidentItem[];
  approvalBlockedSessions: SessionRecord[];
  approvalBlockedAgents: AgentRecord[];
  releaseCandidates: AgentRecord[];
  watchList: WatchItem[];
  releaseQueue: SystemSummaryData["releaseQueue"];
  queuePendingCount: number;
  isAutoRefreshing?: boolean | undefined;
  lastUpdatedAt?: number | null | undefined;
  approvalActionError: string | null;
  approvalActionNotice: string | null;
  approvalBusySessionId: string | null;
  approvalBusyDecision: SessionApprovalDecision | null;
  onOpenAudit: (options?: AuditOpenOptions) => void;
  onOpenAgents: () => void;
  onOpenTarget: (target: string) => void;
  onOpenAgentDetail: (agentId: string) => void;
  onResolveSessionApproval: (
    session: SessionRecord,
    decision: SessionApprovalDecision
  ) => void;
};

export function QueueView({
  agents,
  incidentQueue,
  approvalBlockedSessions,
  approvalBlockedAgents,
  releaseCandidates,
  watchList,
  releaseQueue,
  queuePendingCount,
  isAutoRefreshing = false,
  lastUpdatedAt = null,
  approvalActionError,
  approvalActionNotice,
  approvalBusySessionId,
  approvalBusyDecision,
  onOpenAudit,
  onOpenAgents,
  onOpenTarget,
  onOpenAgentDetail,
  onResolveSessionApproval
}: QueueViewProps) {
  const firstIncidentItem = incidentQueue[0] ?? null;
  const firstBlockedSession = approvalBlockedSessions[0] ?? null;
  const firstBlockedAgent = approvalBlockedAgents[0] ?? null;
  const firstReleaseCandidate = releaseCandidates[0] ?? null;
  const firstWatchItem = watchList[0] ?? null;
  const firstWatchAgent = firstWatchItem
    ? agents.find((entry) => entry.id === firstWatchItem.agentId) ?? null
    : null;

  return (
    <div className="view-stack">
      <section className="panel-card emphasis-card command-hero">
        <div className="panel-header">
          <div>
            <p className="eyebrow">值班待办台</p>
            <h2 className="command-hero-title">先把要处理的事集中起来，再决定往哪条链路钻。</h2>
            <p className="panel-copy">异常、审批、恢复、观察，先按优先级拆开看。</p>
          </div>
          <div className="inline-group">
            <ToneChip tone="rust" label={`${incidentQueue.length} 条异常`} />
            <ToneChip
              tone="amber"
              label={`${approvalBlockedSessions.length + approvalBlockedAgents.length} 条审批 / 阻塞`}
            />
            <ToneChip tone="teal" label={`${queuePendingCount} 条待推进`} />
          </div>
        </div>
        <div className="console-status-row">
          <span className={`sync-pill ${isAutoRefreshing ? "busy" : "ready"}`}>
            {isAutoRefreshing ? "自动刷新中" : "自动刷新已启用"}
          </span>
          <span className="sync-copy">
            最近同步：
            {lastUpdatedAt
              ? new Intl.DateTimeFormat("zh-CN", {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                  hour12: false
                }).format(new Date(lastUpdatedAt))
              : "尚未完成首轮同步"}
          </span>
        </div>
        <div className="metric-grid">
          <div className="metric-card">
            <div className="metric-topline">
              <span className="metric-label">异常待处理</span>
              <ToneChip tone="rust" label={`${incidentQueue.length} 条`} />
            </div>
            <p className="metric-note">优先看断连、审批阻塞和未闭合验证。</p>
          </div>
          <div className="metric-card">
            <div className="metric-topline">
              <span className="metric-label">审批 / 阻塞</span>
              <ToneChip
                tone="amber"
                label={`${approvalBlockedSessions.length + approvalBlockedAgents.length} 条`}
              />
            </div>
            <p className="metric-note">先放通边界，再继续会话或配置发布。</p>
          </div>
          <div className="metric-card">
            <div className="metric-topline">
              <span className="metric-label">发布 / 恢复</span>
              <ToneChip tone="amber" label={`${releaseCandidates.length} 个对象`} />
            </div>
            <p className="metric-note">把待应用、待验证和配置错误对象放在一起看。</p>
          </div>
          <div className="metric-card">
            <div className="metric-topline">
              <span className="metric-label">持续观察</span>
              <ToneChip tone="teal" label={`${watchList.length} 个对象`} />
            </div>
            <p className="metric-note">不急着动手，但需要当班持续盯住。</p>
          </div>
        </div>
        <div className="panel-actions">
          <button className="action-button primary" onClick={() => onOpenAudit()} type="button">
            打开审计台
          </button>
          <button className="action-button secondary" onClick={onOpenAgents} type="button">
            回到智能体列表
          </button>
        </div>
        <div className="panel-actions compact-actions">
          <button
            className="action-button secondary small"
            onClick={() =>
              onOpenAudit({
                auditKind: "session",
                operationType: "approval.resolve",
                query: "审批"
              })
            }
            type="button"
          >
            只看待审批
          </button>
          <button
            className="action-button secondary small"
            onClick={() =>
              onOpenAudit({
                auditResult: "failed",
                operationStatus: "failed",
                query: "失败"
              })
            }
            type="button"
          >
            只看失败操作
          </button>
        </div>
      </section>

      <section className="panel-card duty-switchboard">
        <div className="panel-header">
          <div>
            <p className="panel-title">先处理哪一条</p>
            <p className="panel-copy">四条线直接分流，少来回切页。</p>
          </div>
          <ToneChip tone="teal" label="快捷分流" />
        </div>
        <div className="duty-switchboard-grid">
          <div className="duty-switchboard-action-card duty-switchboard-action-card--primary">
            <div className="duty-switchboard-label">先看异常</div>
            <strong>{firstIncidentItem ? firstIncidentItem.title : "当前没有高优先级异常"}</strong>
            <span>
              {firstIncidentItem
                ? `${firstIncidentItem.owner} · ${firstIncidentItem.nextAction}`
                : "去审计台继续扫最近操作。"}
            </span>
            <div className="duty-switchboard-actions">
              <button
                className="action-button primary small"
                onClick={() => {
                  if (firstIncidentItem) {
                    onOpenTarget(firstIncidentItem.target);
                    return;
                  }

                  onOpenAudit({
                    auditResult: "failed",
                    operationStatus: "failed",
                    query: "失败"
                  });
                }}
                type="button"
              >
                {firstIncidentItem ? "打开对象" : "去审计台看失败"}
              </button>
              <button
                className="action-button secondary small"
                onClick={() =>
                  onOpenAudit({
                    auditResult: "failed",
                    operationStatus: "failed",
                    query: firstIncidentItem ? firstIncidentItem.target : "失败"
                  })
                }
                type="button"
              >
                看失败操作
              </button>
            </div>
          </div>

          <div className="duty-switchboard-action-card">
            <div className="duty-switchboard-label">先处理审批</div>
            <strong>
              {firstBlockedSession ? firstBlockedSession.title : "当前没有审批阻塞"}
            </strong>
            <span>
              {firstBlockedSession
                ? getSessionApprovalState(firstBlockedSession)?.reason ?? "立即回写"
                : firstBlockedAgent
                  ? `关联对象：${firstBlockedAgent.name}`
                  : "没有阻塞会话就回到异常和恢复。"}
            </span>
            {firstBlockedSession ? (
              <div className="duty-switchboard-actions">
                <button
                  className="action-button primary small"
                  onClick={() => onResolveSessionApproval(firstBlockedSession, "approved")}
                  type="button"
                >
                  批准继续
                </button>
                <button
                  className="action-button secondary small"
                  onClick={() => onResolveSessionApproval(firstBlockedSession, "rejected")}
                  type="button"
                >
                  驳回回写
                </button>
                <button
                  className="action-button secondary small"
                  onClick={() => onOpenTarget(firstBlockedSession.id)}
                  type="button"
                >
                  去审批
                </button>
              </div>
            ) : firstBlockedAgent ? (
              <div className="duty-switchboard-actions">
                <button
                  className="action-button primary small"
                  onClick={() => onOpenAgentDetail(firstBlockedAgent.id)}
                  type="button"
                >
                  打开关联对象
                </button>
                <button
                  className="action-button secondary small"
                  onClick={() =>
                    onOpenAudit({
                      agentId: firstBlockedAgent.id,
                      query: firstBlockedAgent.name
                    })
                  }
                  type="button"
                >
                  看对象审计
                </button>
              </div>
            ) : (
              <div className="duty-switchboard-actions">
                <button
                  className="action-button secondary small"
                  onClick={() =>
                    onOpenAudit({
                      auditKind: "session",
                      operationType: "approval.resolve",
                      query: "审批"
                    })
                  }
                  type="button"
                >
                  去审计台看审批
                </button>
                <button
                  className="action-button secondary small"
                  onClick={() =>
                    onOpenAudit({
                      auditResult: "failed",
                      operationStatus: "failed",
                      query: "失败"
                    })
                  }
                  type="button"
                >
                  去审计台看失败
                </button>
              </div>
            )}
          </div>

          <div className="duty-switchboard-action-card duty-switchboard-action-card--primary">
            <div className="duty-switchboard-label">先看发布恢复</div>
            <strong>
              {firstReleaseCandidate ? firstReleaseCandidate.name : "当前没有待恢复对象"}
            </strong>
            <span>
              {firstReleaseCandidate
                ? `${firstReleaseCandidate.releaseStage} · ${firstReleaseCandidate.restartPlan}`
                : "回智能体列表继续看对象状态。"}
            </span>
            <div className="duty-switchboard-actions">
              <button
                className="action-button primary small"
                onClick={() => {
                  if (firstReleaseCandidate) {
                    onOpenAgentDetail(firstReleaseCandidate.id);
                    return;
                  }

                  onOpenAgents();
                }}
                type="button"
              >
                {firstReleaseCandidate ? "去回滚对象" : "去智能体列表"}
              </button>
              <button
                className="action-button secondary small"
                onClick={() =>
                  onOpenAudit({
                    operationType: "rollback",
                    query: firstReleaseCandidate ? firstReleaseCandidate.id : "回滚"
                  })
                }
                type="button"
              >
                看回滚记录
              </button>
            </div>
          </div>

          <div className="duty-switchboard-action-card">
            <div className="duty-switchboard-label">继续观察</div>
            <strong>{firstWatchAgent ? firstWatchAgent.name : "当前没有观察对象"}</strong>
            <span>
              {firstWatchItem
                ? `${firstWatchItem.owner} · 心跳 ${firstWatchItem.heartbeat}`
                : "去智能体列表继续筛查关注对象。"}
            </span>
            <div className="duty-switchboard-actions">
              <button
                className="action-button primary small"
                onClick={() => {
                  if (firstWatchAgent) {
                    onOpenAgentDetail(firstWatchAgent.id);
                    return;
                  }

                  onOpenAgents();
                }}
                type="button"
              >
                {firstWatchAgent ? "打开对象" : "去智能体列表"}
              </button>
              <button
                className="action-button secondary small"
                onClick={() =>
                  firstWatchAgent
                    ? onOpenAudit({
                        agentId: firstWatchAgent.id,
                        query: firstWatchAgent.name
                      })
                    : firstWatchItem
                      ? onOpenAudit({
                          agentId: firstWatchItem.agentId,
                          query: firstWatchItem.agentId
                        })
                      : onOpenAudit({
                          query: "观察"
                        })
                }
                type="button"
              >
                看审计记录
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="card-grid two">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">异常处置</p>
              <p className="panel-copy">先处理最急的一条。</p>
            </div>
            <ToneChip tone="rust" label={`${incidentQueue.length} 条`} />
          </div>
          {incidentQueue.length > 0 ? (
            <div className="ops-list">
              {incidentQueue.map((incident) => (
                <button
                  key={incident.id}
                  className="ops-row"
                  onClick={() => onOpenTarget(incident.target)}
                  type="button"
                >
                  <div className="ops-row-side">
                    <ToneChip tone={incident.tone} label={incident.level} />
                    <span>{incident.age}</span>
                  </div>
                  <div className="ops-row-main">
                    <div className="ops-row-title">{incident.title}</div>
                    <div className="ops-row-meta">
                      <span>{incident.target}</span>
                      <span>{incident.owner}</span>
                    </div>
                  </div>
                  <div className="ops-row-next">
                    <span>下一动作</span>
                    <strong>{incident.nextAction}</strong>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="empty-note">当前没有排队中的高优先级异常。</div>
          )}
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">审批与阻塞</p>
              <p className="panel-copy">先看卡住的会话，再放行或回退。</p>
            </div>
            <ToneChip
              tone="amber"
              label={`${approvalBlockedSessions.length + approvalBlockedAgents.length} 条`}
            />
          </div>
          {approvalActionError ? (
            <div className="composer-banner error">{approvalActionError}</div>
          ) : null}
          {approvalActionNotice ? (
            <div className="composer-banner">{approvalActionNotice}</div>
          ) : null}
          {approvalBlockedSessions.length > 0 || approvalBlockedAgents.length > 0 ? (
            <div className="ops-list">
              {approvalBlockedSessions.map((session) => {
                const approval = getSessionApprovalState(session);
                const isBusy = approvalBusySessionId === session.id;

                if (!approval) {
                  return null;
                }

                return (
                  <div key={session.id} className="ops-row-card">
                    <button
                      className="ops-row ops-row-button"
                      onClick={() => onOpenTarget(session.id)}
                      type="button"
                    >
                      <div className="ops-row-side">
                        <ToneChip tone={session.tone} label={session.statusLabel} />
                        <span>{session.startedAt}</span>
                      </div>
                      <div className="ops-row-main">
                        <div className="ops-row-title">{session.title}</div>
                        <div className="ops-row-meta">
                          <span>{session.agentId}</span>
                          <span>{session.operator}</span>
                          <span>{session.id}</span>
                          {approval.scope ? <span>范围：{approval.scope}</span> : null}
                        </div>
                      </div>
                      <div className="ops-row-next">
                        <span>阻塞说明</span>
                        <strong>{approval.reason}</strong>
                      </div>
                    </button>
                    <div className="ops-row-inline-actions">
                      <button
                        className="action-button secondary small"
                        onClick={() => onOpenTarget(session.id)}
                        type="button"
                      >
                        打开会话
                      </button>
                      <button
                        className="action-button primary small"
                        disabled={isBusy}
                        onClick={() => onResolveSessionApproval(session, "approved")}
                        type="button"
                      >
                        {isBusy && approvalBusyDecision === "approved"
                          ? "批准中..."
                          : "批准继续"}
                      </button>
                      <button
                        className="action-button secondary small"
                        disabled={isBusy}
                        onClick={() => onResolveSessionApproval(session, "rejected")}
                        type="button"
                      >
                        {isBusy && approvalBusyDecision === "rejected"
                          ? "驳回中..."
                          : "驳回并回写"}
                      </button>
                    </div>
                  </div>
                );
              })}
              {approvalBlockedAgents.map((agent) => (
                <button
                  key={agent.id}
                  className="ops-row"
                  onClick={() => onOpenAgentDetail(agent.id)}
                  type="button"
                >
                  <div className="ops-row-side">
                    <ToneChip tone={statusMeta[agent.status].tone} label={agent.releaseStage} />
                    <span>{agent.lastSeen}</span>
                  </div>
                  <div className="ops-row-main">
                    <div className="ops-row-title">{agent.name}</div>
                    <div className="ops-row-meta">
                      <span>{agent.id}</span>
                      <span>{agent.owner}</span>
                    </div>
                  </div>
                  <div className="ops-row-next">
                    <span>建议动作</span>
                    <strong>{agent.riskNote}</strong>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="empty-note">当前没有审批阻塞中的对象。</div>
          )}
        </article>
      </section>

      <section className="card-grid two">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">发布 / 恢复 / 验证</p>
              <p className="panel-copy">先收口待应用、待验证和修复对象。</p>
            </div>
            <ToneChip tone="amber" label={`${releaseCandidates.length} 个对象`} />
          </div>
          {releaseCandidates.length > 0 ? (
            <div className="ops-list">
              {releaseCandidates.map((agent) => (
                <button
                  key={agent.id}
                  className="ops-row"
                  onClick={() => onOpenAgentDetail(agent.id)}
                  type="button"
                >
                  <div className="ops-row-side">
                    <ToneChip
                      tone={statusMeta[agent.status].tone}
                      label={statusMeta[agent.status].label}
                    />
                    <span>{agent.lastSeen}</span>
                  </div>
                  <div className="ops-row-main">
                    <div className="ops-row-title">{agent.name}</div>
                    <div className="ops-row-meta">
                      <span>{agent.releaseStage}</span>
                      <span>{agent.owner}</span>
                      <span>{agent.id}</span>
                    </div>
                  </div>
                  <div className="ops-row-next">
                    <span>下一动作</span>
                    <strong>{agent.restartPlan}</strong>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="empty-note">当前没有待发布或待恢复对象。</div>
          )}
          {releaseQueue.length > 0 ? (
            <div className="list dense">
              {releaseQueue.map((item) => {
                const related = agents.find((agent) => agent.name === item.title);

                return (
                  <button
                    key={`${item.title}-${item.badge}`}
                    className="list-item clickable"
                    onClick={() => {
                      if (related) {
                        onOpenAgentDetail(related.id);
                      }
                    }}
                    type="button"
                  >
                    <div className="list-head">
                      <div className="list-title">{item.title}</div>
                      <ToneChip tone={item.tone} label={item.badge} />
                    </div>
                    <div className="list-copy">{item.detail}</div>
                  </button>
                );
              })}
            </div>
          ) : null}
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">持续观察名单</p>
              <p className="panel-copy">把要盯住的对象单独列出来。</p>
            </div>
            <ToneChip tone="teal" label={`${watchList.length} 个对象`} />
          </div>
          {watchList.length > 0 ? (
            <div className="watch-list">
              {watchList.map((item) => {
                const agent = agents.find((entry) => entry.id === item.agentId);

                return (
                  <button
                    key={item.agentId}
                    className="watch-item"
                    onClick={() => onOpenAgentDetail(item.agentId)}
                    type="button"
                  >
                    <div className="list-head">
                      <div className="list-title">{agent?.name ?? item.agentId}</div>
                      <ToneChip tone={item.tone} label="观察中" />
                    </div>
                    <div className="watch-meta">
                      <span>{item.owner}</span>
                      <span>心跳 {item.heartbeat}</span>
                    </div>
                    <div className="list-copy">{item.focus}</div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="empty-note">当前没有需要持续盯住的观察对象。</div>
          )}
        </article>
      </section>
    </div>
  );
}
