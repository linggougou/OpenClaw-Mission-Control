import type { Dispatch, SetStateAction } from "react";
import type { AgentRecord, SessionRecord, ViewKey } from "../console-types";

type UseConsoleNavigationOptions = {
  agents: AgentRecord[];
  sessions: SessionRecord[];
  setSelectedAgentId: Dispatch<SetStateAction<string>>;
  setSelectedSessionId: Dispatch<SetStateAction<string>>;
  setActiveView: Dispatch<SetStateAction<ViewKey>>;
};

export function useConsoleNavigation({
  agents,
  sessions,
  setSelectedAgentId,
  setSelectedSessionId,
  setActiveView
}: UseConsoleNavigationOptions) {
  const openTarget = (target: string) => {
    const relatedAgent = agents.find((agent) => agent.id === target);

    if (relatedAgent) {
      setSelectedAgentId(relatedAgent.id);
      setActiveView("agent-detail");
      return;
    }

    const relatedSession = sessions.find((session) => session.id === target);

    if (relatedSession) {
      setSelectedSessionId(relatedSession.id);
      setSelectedAgentId(relatedSession.agentId);
      setActiveView("sessions");
    }
  };

  const openAgentDetail = (agentId: string) => {
    setSelectedAgentId(agentId);
    setActiveView("agent-detail");
  };

  const openMemoryActionTarget = (actionTarget?: string) => {
    if (!actionTarget) {
      return;
    }

    if (actionTarget.startsWith("/agents/")) {
      const agentId = actionTarget.replace("/agents/", "").split("#")[0];
      if (agentId) {
        setSelectedAgentId(agentId);
        setActiveView("agent-detail");
      }
      return;
    }

    if (actionTarget.startsWith("/chat?")) {
      const query = actionTarget.split("?")[1] ?? "";
      const sessionId = new URLSearchParams(query).get("sessionId");

      if (sessionId) {
        const relatedSession = sessions.find((session) => session.id === sessionId);
        setSelectedSessionId(sessionId);
        if (relatedSession) {
          setSelectedAgentId(relatedSession.agentId);
        }
        setActiveView("sessions");
      }
    }
  };

  const openAgentSession = (agentId: string) => {
    const relatedSession = sessions.find((session) => session.agentId === agentId);

    if (relatedSession) {
      setSelectedSessionId(relatedSession.id);
    }

    setSelectedAgentId(agentId);
    setActiveView("sessions");
  };

  return {
    openTarget,
    openAgentDetail,
    openMemoryActionTarget,
    openAgentSession
  };
}
