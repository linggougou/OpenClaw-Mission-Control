import type { ReactNode } from "react";
import type { AuditOpenOptions } from "./hooks/use-audit-selection";
import type { AgentRecord, ViewKey } from "./console-types";

type ConsoleTopbarActionsProps = {
  activeView: ViewKey;
  selectedAgent: AgentRecord | null;
  setActiveView: (view: ViewKey) => void;
  setMemorySearchQuery: (value: string) => void;
  onSearchMemoryReset: () => void;
  onRefreshDocsMemory: () => void;
  onOpenAgentSession: (agentId: string) => void;
  onOpenAudit: (options?: AuditOpenOptions) => void;
  onOpenAgentDetail: (agentId: string) => void;
};

export function ConsoleTopbarActions({
  activeView,
  selectedAgent,
  setActiveView,
  setMemorySearchQuery,
  onSearchMemoryReset,
  onRefreshDocsMemory,
  onOpenAgentSession,
  onOpenAudit,
  onOpenAgentDetail
}: ConsoleTopbarActionsProps): ReactNode {
  if (activeView === "agent-detail" && selectedAgent) {
    return (
      <>
        <button
          className="action-button secondary"
          onClick={() => setActiveView("agents")}
          type="button"
        >
          返回智能体
        </button>
        <button
          className="action-button secondary"
          onClick={() => onOpenAgentSession(selectedAgent.id)}
          type="button"
        >
          打开关联会话
        </button>
        <button
          className="action-button primary"
          onClick={() => onOpenAudit({ agentId: selectedAgent.id })}
          type="button"
        >
          当前智能体记录
        </button>
      </>
    );
  }

  if (activeView === "queue") {
    return (
      <>
        <button
          className="action-button secondary"
          onClick={() => setActiveView("command-deck")}
          type="button"
        >
          返回指挥台
        </button>
        <button
          className="action-button primary"
          onClick={() => onOpenAudit()}
          type="button"
        >
          查看审计
        </button>
      </>
    );
  }

  if (activeView === "docs-memory") {
    return (
      <>
        <button
          className="action-button secondary"
          onClick={() => {
            setMemorySearchQuery("");
            onSearchMemoryReset();
          }}
          type="button"
        >
          刷新默认召回
        </button>
        {selectedAgent ? (
          <button
            className="action-button secondary"
            onClick={() => onOpenAgentDetail(selectedAgent.id)}
            type="button"
          >
            返回当前智能体
          </button>
        ) : null}
        <button
          className="action-button primary"
          onClick={() => onRefreshDocsMemory()}
          type="button"
        >
          刷新记忆视图
        </button>
      </>
    );
  }

  if (activeView === "digest") {
    return (
      <>
        <button
          className="action-button secondary"
          onClick={() => setActiveView("command-deck")}
          type="button"
        >
          返回指挥台
        </button>
        <button
          className="action-button secondary"
          onClick={() => setActiveView("docs-memory")}
          type="button"
        >
          记忆治理
        </button>
        <button
          className="action-button primary"
          onClick={() => setActiveView("team")}
          type="button"
        >
          打开团队控制台
        </button>
      </>
    );
  }

  if (activeView === "team") {
    return (
      <>
        <button
          className="action-button secondary"
          onClick={() => setActiveView("command-deck")}
          type="button"
        >
          回到指挥台
        </button>
        <button
          className="action-button secondary"
          onClick={() => setActiveView("queue")}
          type="button"
        >
          打开待办台
        </button>
        <button
          className="action-button secondary"
          onClick={() => setActiveView("docs-memory")}
          type="button"
        >
          记忆治理
        </button>
        <button
          className="action-button primary"
          onClick={() => setActiveView("agents")}
          type="button"
        >
          智能体列表
        </button>
      </>
    );
  }

  return (
    <>
      {selectedAgent ? (
        <button
          className="action-button secondary"
          onClick={() =>
            onOpenAudit({ agentId: selectedAgent.id, query: selectedAgent.id })
          }
          type="button"
        >
          当前智能体记录
        </button>
      ) : null}
      <button
        className="action-button secondary"
        onClick={() => setActiveView("command-deck")}
        type="button"
      >
        回到指挥台
      </button>
      <button
        className="action-button secondary"
        onClick={() => setActiveView("agents")}
        type="button"
      >
        智能体
      </button>
      <button
        className="action-button secondary"
        onClick={() => setActiveView("team")}
        type="button"
      >
        团队控制台
      </button>
      <button
        className="action-button primary"
        onClick={() => setActiveView("sessions")}
        type="button"
      >
        会话中心
      </button>
    </>
  );
}
