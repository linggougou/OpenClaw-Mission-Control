import type { SystemSummary as SystemSummaryData } from "@openclaw-mission-control/shared";
import { ToneChip } from "../console-chips";
import { statusMeta } from "../console-constants";
import type { AuditOpenOptions } from "../hooks/use-audit-selection";
import type { AgentRecord, AuditEvent, IncidentItem, SessionRecord, WatchItem } from "../console-types";

type CommandDeckViewProps = {
  agents: AgentRecord[];
  sessions: SessionRecord[];
  systemSignals: SystemSummaryData["systemSignals"];
  incidentQueue: IncidentItem[];
  watchList: WatchItem[];
  releaseQueue: SystemSummaryData["releaseQueue"];
  previewAuditEvents: AuditEvent[];
  healthyCount: number;
  attentionCount: number;
  isAutoRefreshing?: boolean | undefined;
  lastUpdatedAt?: number | null | undefined;
  firstSession: SessionRecord | null;
  firstIncident: IncidentItem | null;
  firstAttentionAgent: AgentRecord | null;
  onOpenQueue: () => void;
  onOpenAgents: () => void;
  onOpenTarget: (target: string) => void;
  onOpenAudit: (options?: AuditOpenOptions) => void;
  onOpenAgentDetail: (agentId: string) => void;
  onOpenSettings: () => void;
};

export function CommandDeckView({
  agents,
  sessions,
  systemSignals,
  incidentQueue,
  watchList,
  releaseQueue,
  previewAuditEvents,
  healthyCount,
  attentionCount,
  isAutoRefreshing = false,
  lastUpdatedAt = null,
  firstSession,
  firstIncident,
  firstAttentionAgent,
  onOpenQueue,
  onOpenAgents,
  onOpenTarget,
  onOpenAudit,
  onOpenAgentDetail,
  onOpenSettings
}: CommandDeckViewProps) {
  const priorityIncident = firstIncident ?? incidentQueue[0] ?? null;
  const prioritySession = firstSession ?? sessions[0] ?? null;
  const priorityAgent = firstAttentionAgent ?? null;
  const latestAuditEvent = previewAuditEvents[0] ?? null;

  return (
    <div className="view-stack">
      <section
        className="panel-card emphasis-card command-hero command-hero-cyber"
        data-command-style="cyber-tactical"
      >
        <div className="command-hero-grid">
          <div className="command-hero-copy">
            <div className="panel-header">
              <div>
                <p className="eyebrow">TACTICAL DECK</p>
                <h2 className="command-hero-title">现在优先处理什么，一屏内先看清楚。</h2>
                <p className="panel-copy">
                  把异常、会话、对象与操作流压进同一块战术终端，先锁定最需要人工介入的一条线。
                </p>
              </div>
              <div className="inline-group">
                <ToneChip tone="rust" label={`${incidentQueue.length} 条待处理`} />
                <ToneChip tone="amber" label={`${releaseQueue.length} 个发布/恢复事项`} />
              </div>
            </div>
          </div>

          <aside className="command-hero-aside">
            <div className="command-hero-aside-title">终端焦点</div>
            <div className="command-hero-aside-grid">
              <div className="command-hero-aside-card">
                <span>优先异常</span>
                <strong>{priorityIncident ? priorityIncident.title : "当前没有排队异常"}</strong>
                <p>{priorityIncident ? priorityIncident.nextAction : "可先转去待办台继续巡视。"}</p>
              </div>
              <div className="command-hero-aside-card">
                <span>活跃会话</span>
                <strong>{prioritySession ? prioritySession.title : "当前没有活跃会话"}</strong>
                <p>{prioritySession ? prioritySession.summary : "审计流会继续回补最近动作。"}</p>
              </div>
              <div className="command-hero-aside-card">
                <span>风险对象</span>
                <strong>{priorityAgent ? priorityAgent.name : "当前没有需关注对象"}</strong>
                <p>{priorityAgent ? priorityAgent.riskNote : "健康对象可直接承接下一轮工作。"}</p>
              </div>
            </div>
          </aside>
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
          {systemSignals.map((signal) => (
            <div key={signal.label} className="metric-card">
              <div className="metric-topline">
                <span className="metric-label">{signal.label}</span>
                <ToneChip tone={signal.tone} label={signal.value} />
              </div>
              <p className="metric-note">{signal.note}</p>
            </div>
          ))}
        </div>
        <div className="panel-actions">
          <button className="action-button primary" onClick={onOpenQueue} type="button">
            打开待办台
          </button>
          <button className="action-button secondary" onClick={onOpenAgents} type="button">
            查看异常智能体
          </button>
          <button
            className="action-button secondary"
            onClick={() => {
              if (firstSession) {
                onOpenTarget(firstSession.id);
              }
            }}
            type="button"
          >
            打开活跃会话
          </button>
          <button className="action-button secondary" onClick={() => onOpenAudit()} type="button">
            查看操作流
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

      <section className="panel-card duty-switchboard" data-panel-variant="switchboard">
        <div className="panel-header">
          <div>
            <p className="panel-title">现在先处理哪一件</p>
            <p className="panel-copy">先开最急的一条线，再继续看别的对象。</p>
          </div>
          <ToneChip tone={priorityIncident ? "rust" : "teal"} label={priorityIncident ? "异常优先" : "暂时平稳"} />
        </div>
        <div className="duty-switchboard-grid">
          <button
            className="duty-switchboard-item"
            onClick={() => {
              if (priorityIncident) {
                onOpenTarget(priorityIncident.target);
                return;
              }

              onOpenQueue();
            }}
            type="button"
          >
            <div className="duty-switchboard-label">先看异常</div>
            <strong>{priorityIncident ? priorityIncident.title : "当前没有排队异常"}</strong>
            <span>
              {priorityIncident
                ? `${priorityIncident.owner} · ${priorityIncident.nextAction}`
                : "去待办台继续看审批和恢复。"}
            </span>
          </button>

          <button
            className="duty-switchboard-item"
            onClick={() => {
              if (prioritySession) {
                onOpenTarget(prioritySession.id);
                return;
              }

              onOpenAudit();
            }}
            type="button"
          >
            <div className="duty-switchboard-label">先看会话</div>
            <strong>{prioritySession ? prioritySession.title : "当前没有活跃会话"}</strong>
            <span>{prioritySession ? prioritySession.summary : "去审计台补看最近操作流。"}</span>
          </button>

          <button
            className="duty-switchboard-item"
            onClick={() => {
              if (priorityAgent) {
                onOpenAgentDetail(priorityAgent.id);
                return;
              }

              onOpenAgents();
            }}
            type="button"
          >
            <div className="duty-switchboard-label">先看对象</div>
            <strong>{priorityAgent ? priorityAgent.name : "当前没有需关注对象"}</strong>
            <span>{priorityAgent ? priorityAgent.riskNote : "去智能体列表继续筛选。"}</span>
          </button>

          <button
            className="duty-switchboard-item"
            onClick={() => onOpenAudit()}
            type="button"
          >
            <div className="duty-switchboard-label">先看操作</div>
            <strong>{latestAuditEvent ? latestAuditEvent.title : "暂无最近操作"}</strong>
            <span>
              {latestAuditEvent
                ? `${latestAuditEvent.actor} · ${latestAuditEvent.result}`
                : "去审计台查看最近的发布与审批。"}
            </span>
          </button>
        </div>
      </section>

      <section className="stat-band" data-stat-style="terminal-band">
        <div className="stat-card">
          <div className="stat-label">智能体总数</div>
          <div className="stat-value">{agents.length}</div>
          <div className="stat-note">当前值班视角内可见的智能体名册</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">健康智能体</div>
          <div className="stat-value">{healthyCount}</div>
          <div className="stat-note">在线并可直接处理工作</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">需关注智能体</div>
          <div className="stat-value">{attentionCount}</div>
          <div className="stat-note">包含待应用、断连、错误与重启中</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">进行中 / 待处理会话</div>
          <div className="stat-value">{sessions.length}</div>
          <div className="stat-note">当前从 OpenClaw 读到的会话列表</div>
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-header">
          <div>
            <p className="panel-title">值班告警队列</p>
            <p className="panel-copy">按优先级看当前最需要人工处理的对象，点击可直接跳转。</p>
          </div>
          <ToneChip tone="rust" label={`${incidentQueue.length} 条待处理`} />
        </div>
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
      </section>

      <section className="panel-card">
        <div className="panel-header">
          <div>
            <p className="panel-title">在线会话监控</p>
            <p className="panel-copy">立刻看到谁在运行、谁阻塞、谁值得继续跟进。</p>
          </div>
          <ToneChip tone="teal" label={`${sessions.length} 条会话`} />
        </div>
        <div className="ops-list">
          {sessions.map((session) => {
            const agent = agents.find((item) => item.id === session.agentId);

            return (
              <button
                key={session.id}
                className="ops-row session"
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
                    <span>{agent?.name ?? session.agentId}</span>
                    <span>{session.operator}</span>
                    <span>{session.id}</span>
                  </div>
                </div>
                <div className="ops-row-next">
                  <span>当前摘要</span>
                  <strong>{session.summary}</strong>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="card-grid three compact-grid">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">值班观察名单</p>
              <p className="panel-copy">把需要持续盯着的对象单独拎出来，而不是埋在列表里。</p>
            </div>
          </div>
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
                    <ToneChip
                      tone={item.tone}
                      label={statusMeta[agent?.status ?? "degraded"].label}
                    />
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
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">恢复与复核对象</p>
              <p className="panel-copy">把近期活跃或需要人工复核的对象单独拎出来。</p>
            </div>
          </div>
          {releaseQueue.length > 0 ? (
            <div className="list dense">
              {releaseQueue.map((item) => {
                const related = agents.find((agent) => agent.name === item.title);

                return (
                  <button
                    key={item.title}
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
          ) : (
            <div className="empty-note">当前没有需要单独复核的对象。</div>
          )}
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">快捷动作</p>
              <p className="panel-copy">把高频动作收在一处，减少来回切页。</p>
            </div>
          </div>
          <div className="quick-actions">
            {firstIncident ? (
              <button
                className="quick-action"
                onClick={() => onOpenTarget(firstIncident.target)}
                type="button"
              >
                <strong>{firstIncident.title}</strong>
                <span>{firstIncident.nextAction}</span>
              </button>
            ) : null}
            {firstSession ? (
              <button
                className="quick-action"
                onClick={() => onOpenTarget(firstSession.id)}
                type="button"
              >
                <strong>打开最近会话</strong>
                <span>{firstSession.summary}</span>
              </button>
            ) : null}
            {firstAttentionAgent ? (
              <button
                className="quick-action"
                onClick={() => onOpenAgentDetail(firstAttentionAgent.id)}
                type="button"
              >
                <strong>检查 {firstAttentionAgent.name}</strong>
                <span>{firstAttentionAgent.riskNote}</span>
              </button>
            ) : null}
            <button className="quick-action" onClick={onOpenSettings} type="button">
              <strong>检查重启策略</strong>
              <span>快速确认 `systemd` 与人工回退路径是否一致。</span>
            </button>
          </div>
        </article>
      </section>

      <section className="card-grid two">
        <article className="panel-card">
          <div className="panel-header">
          <div>
            <p className="panel-title">最近操作流</p>
              <p className="panel-copy">最近发生了什么，先看一眼再决定。</p>
          </div>
          </div>
          <div className="list dense">
            {previewAuditEvents.slice(0, 4).map((event) => (
              <button
                key={`${event.time}-${event.title}`}
                className="list-item clickable"
                onClick={() => onOpenAudit()}
                type="button"
              >
                <div className="list-head">
                  <div className="list-title">
                    {event.time} · {event.title}
                  </div>
                  <ToneChip tone={event.tone} label={event.result} />
                </div>
                <div className="list-copy">
                  {event.actor} · {event.target} · {event.detail}
                </div>
              </button>
            ))}
          </div>
        </article>
      </section>
    </div>
  );
}
