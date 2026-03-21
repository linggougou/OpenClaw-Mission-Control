import { agentStatuses } from "@openclaw-mission-control/shared";
import { StatusChip, ToneChip } from "../console-chips";
import { statusMeta } from "../console-constants";
import type { AgentRecord, StatusFilter, Tone } from "../console-types";

type AgentsViewProps = {
  agents: AgentRecord[];
  selectedAgent: AgentRecord | null;
  selectedAgentId: string;
  statusFilter: StatusFilter;
  onStatusFilterChange: (filter: StatusFilter) => void;
  onOpenAgentDetail: (agentId: string) => void;
  onOpenAgentSession: (agentId: string) => void;
};

type AgentDutyProfile = {
  tone: Tone;
  label: string;
  reason: string;
  nextStep: string;
  target: "detail" | "session";
  score: number;
};

const dutyKeywords = ["审批", "阻塞", "失败", "异常", "待", "未", "风险", "重启", "回滚"];

function hasDutyKeyword(text: string) {
  return dutyKeywords.some((keyword) => text.includes(keyword));
}

function getAgentDutyProfile(agent: AgentRecord): AgentDutyProfile {
  const statusTone = statusMeta[agent.status].tone;
  const combinedText = [
    agent.summary,
    agent.draftState,
    agent.releaseStage,
    agent.restartPlan,
    agent.riskNote,
    agent.desiredState,
    agent.observedState,
    ...(agent.pendingDiff ?? [])
  ].join(" ");

  let score = 0;
  let label = "可继续跟进";
  let reason = agent.summary;
  let nextStep = "先开详情页，确认是否需要动作。";
  let target: AgentDutyProfile["target"] = "detail";

  switch (agent.status) {
    case "config-error":
      score = 100;
      label = "先修配置";
      reason = agent.riskNote;
      nextStep = "先开详情页看草稿和差异。";
      target = "detail";
      break;
    case "disconnected":
      score = 90;
      label = "先查断连";
      reason = agent.riskNote;
      nextStep = "先开详情页确认最后信号。";
      target = "detail";
      break;
    case "restarting":
      score = 85;
      label = "盯重启";
      reason = agent.restartPlan;
      nextStep = "先开详情页确认恢复和验证。";
      target = "detail";
      break;
    case "pending-apply":
      score = 80;
      label = "待应用";
      reason = agent.releaseStage;
      nextStep = "先开详情页核对草稿能否应用。";
      target = "detail";
      break;
    case "degraded":
      score = 70;
      label = "先看降级";
      reason = agent.riskNote;
      nextStep = "先看风险，再决定进详情或会话。";
      target = "detail";
      break;
    case "online-running":
      score = 45;
      label = "运行中";
      reason = agent.summary;
      nextStep = "如果要追踪执行，先开会话。";
      target = "session";
      break;
    case "online-idle":
    default:
      score = 30;
      label = "可观察";
      reason = agent.summary;
      nextStep = "先看详情，确认是否有新变更。";
      target = "detail";
      break;
  }

  if (hasDutyKeyword(combinedText)) {
    score += 30;
    label = "有风险信号";
    reason = agent.riskNote || agent.releaseStage || agent.draftState || reason;
    nextStep = "先看风险和最近信号，再决定进详情还是会话。";
    target = agent.status === "online-running" ? "session" : "detail";
  }

  if (agent.pendingDiff?.length) {
    score += 15;
    if (target === "detail") {
      label = label === "可继续跟进" ? "待确认变更" : label;
      nextStep = "先看草稿差异，再决定要不要继续推进。";
    }
  }

  return {
    tone: statusTone,
    label,
    reason,
    nextStep,
    target,
    score
  };
}

export function AgentsView({
  agents,
  selectedAgent,
  selectedAgentId,
  statusFilter,
  onStatusFilterChange,
  onOpenAgentDetail,
  onOpenAgentSession
}: AgentsViewProps) {
  const abnormalStatusPriority: StatusFilter[] = [
    "config-error",
    "disconnected",
    "restarting",
    "pending-apply",
    "degraded"
  ];
  const filteredAgents =
    statusFilter === "all"
      ? agents
      : agents.filter((agent) => agent.status === statusFilter);
  const focusStatus =
    abnormalStatusPriority.find((status) => agents.some((agent) => agent.status === status)) ??
    null;
  const prioritizedAgents = [...filteredAgents].sort((left, right) => {
    const scoreDelta = getAgentDutyProfile(right).score - getAgentDutyProfile(left).score;
    if (scoreDelta !== 0) {
      return scoreDelta;
    }

    return left.name.localeCompare(right.name);
  });
  const topPriorityAgents = prioritizedAgents.slice(0, 3);
  const topPriorityAgent = prioritizedAgents[0] ?? null;
  const topPriorityProfile = topPriorityAgent ? getAgentDutyProfile(topPriorityAgent) : null;
  const selectedAgentProfile = selectedAgent ? getAgentDutyProfile(selectedAgent) : null;

  const statusCounts = {
    all: agents.length,
    ...Object.fromEntries(
      agentStatuses.map((status) => [
        status,
        agents.filter((agent) => agent.status === status).length
      ])
    )
  } as Record<StatusFilter, number>;

  return (
    <div className="view-stack">
      <section className="panel-card emphasis-card">
        <div className="panel-header">
          <div>
            <p className="panel-title">智能体值班台</p>
            <p className="panel-copy">先看有风险、待推进和正在跑的对象，再进详情或会话。</p>
          </div>
          <ToneChip tone="mint" label={`${filteredAgents.length} / ${agents.length} 可见`} />
        </div>
        <div className="filter-row">
          <button
            className={`filter-button ${statusFilter === "all" ? "active" : ""}`}
            onClick={() => onStatusFilterChange("all")}
            type="button"
          >
            全部 <span>{statusCounts.all}</span>
          </button>
          {agentStatuses.map((status) => (
            <button
              key={status}
              className={`filter-button ${statusFilter === status ? "active" : ""}`}
              onClick={() => onStatusFilterChange(status)}
              type="button"
            >
              {statusMeta[status].label} <span>{statusCounts[status]}</span>
            </button>
          ))}
          {focusStatus ? (
            <button
              className={`filter-button ${statusFilter === focusStatus ? "active" : ""}`}
              onClick={() => onStatusFilterChange(focusStatus)}
              type="button"
            >
              只看异常智能体 <span>{statusCounts[focusStatus]}</span>
            </button>
          ) : null}
        </div>
        <div className="detail-pairs compact">
          <div>
            <span>当前先看</span>
            <strong>{topPriorityAgent ? topPriorityAgent.name : "暂无对象"}</strong>
          </div>
          <div>
            <span>优先理由</span>
            <strong>{topPriorityProfile?.reason ?? "先切一个状态筛选。"}</strong>
          </div>
          <div>
            <span>建议动作</span>
            <strong>{topPriorityProfile?.nextStep ?? "先打开详情页或会话页。"}</strong>
          </div>
        </div>
        {topPriorityAgents.length > 0 ? (
          <div className="list dense">
            {topPriorityAgents.map((agent) => {
              const profile = getAgentDutyProfile(agent);

              return (
                <button
                  key={agent.id}
                  className="list-item clickable"
                  onClick={() =>
                    profile.target === "session"
                      ? onOpenAgentSession(agent.id)
                      : onOpenAgentDetail(agent.id)
                  }
                  type="button"
                >
                  <div className="list-head">
                    <div className="list-title">{agent.name}</div>
                    <ToneChip tone={profile.tone} label={profile.label} />
                  </div>
                  <div className="list-copy">
                    {profile.reason}。{profile.nextStep}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="empty-note">先切一个筛选条件，才能看到优先对象。</div>
        )}
      </section>

      <section className="card-grid two">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">当前队列</p>
              <p className="panel-copy">按值班优先级排好序，先点最需要处理的那台。</p>
            </div>
          </div>
          <div className="agent-grid">
            {prioritizedAgents.map((agent) => {
              const profile = getAgentDutyProfile(agent);

              return (
                <div
                  key={agent.id}
                  className={`agent-card ${selectedAgentId === agent.id ? "selected" : ""}`}
                >
                  <div className="agent-card-head">
                    <div>
                      <h3>{agent.name}</h3>
                      <p>{agent.id}</p>
                    </div>
                    <div className="inline-group">
                      <ToneChip tone={profile.tone} label={profile.label} />
                      <StatusChip status={agent.status} />
                    </div>
                  </div>
                  <div className="agent-meta">
                    <span>{agent.role}</span>
                    <span>{agent.model}</span>
                    <span>{agent.lastSeen}</span>
                  </div>
                  <p className="agent-summary">{agent.summary}</p>
                  <div className="detail-pairs compact">
                    <div>
                      <span>优先动作</span>
                      <strong>{profile.nextStep}</strong>
                    </div>
                    <div>
                      <span>风险信号</span>
                      <strong>{profile.reason}</strong>
                    </div>
                  </div>
                  <div className="detail-pairs compact">
                    <div>
                      <span>工作区</span>
                      <strong>{agent.workspace}</strong>
                    </div>
                    <div>
                      <span>草稿状态</span>
                      <strong>{agent.draftState}</strong>
                    </div>
                  </div>
                  <div className="agent-actions">
                    <button
                      className="action-button secondary small"
                      onClick={() => onOpenAgentDetail(agent.id)}
                      type="button"
                    >
                      查看详情
                    </button>
                    <button
                      className="action-button secondary small"
                      onClick={() => onOpenAgentSession(agent.id)}
                      type="button"
                    >
                      查看会话
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">当前焦点</p>
              <p className="panel-copy">先把这台处理完，再回到列表继续往下看。</p>
            </div>
          </div>
          {selectedAgent ? (
            <div className="focus-card">
              <div className="agent-card-head">
                <div>
                  <h3>{selectedAgent.name}</h3>
                  <p>{selectedAgent.id}</p>
                </div>
                <div className="inline-group">
                  {selectedAgentProfile ? (
                    <ToneChip tone={selectedAgentProfile.tone} label={selectedAgentProfile.label} />
                  ) : null}
                  <StatusChip status={selectedAgent.status} />
                </div>
              </div>
              <p>{selectedAgent.summary}</p>
              <div className="detail-pairs compact">
                <div>
                  <span>当前先看</span>
                  <strong>{selectedAgentProfile?.label ?? "继续观察"}</strong>
                </div>
                <div>
                  <span>优先理由</span>
                  <strong>{selectedAgentProfile?.reason ?? selectedAgent.riskNote}</strong>
                </div>
                <div>
                  <span>下一步</span>
                  <strong>{selectedAgentProfile?.nextStep ?? "先开详情页。"}</strong>
                </div>
                <div>
                  <span>工作区</span>
                  <strong>{selectedAgent.workspace}</strong>
                </div>
                <div>
                  <span>草稿状态</span>
                  <strong>{selectedAgent.draftState}</strong>
                </div>
              </div>
              <div className="agent-actions">
                <button
                  className="action-button primary small"
                  onClick={() => onOpenAgentDetail(selectedAgent.id)}
                  type="button"
                >
                  打开详情页
                </button>
                <button
                  className="action-button secondary small"
                  onClick={() => onOpenAgentSession(selectedAgent.id)}
                  type="button"
                >
                  打开关联会话
                </button>
              </div>
            </div>
          ) : (
            <div className="empty-note">先从左侧队列点一台，再继续处理。</div>
          )}
          <div className="legend-list">
            {agentStatuses.map((status) => (
              <div key={status} className="legend-item">
                <StatusChip status={status} />
                <p>{statusMeta[status].description}</p>
              </div>
            ))}
          </div>
        </article>
      </section>
    </div>
  );
}
