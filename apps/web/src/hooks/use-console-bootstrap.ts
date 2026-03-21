import { useEffect, useRef, useState } from "react";
import { getAgents, getAuditEvents, getOperatorProfile, getRestartStrategy, getSessions, getSettingsConnectivity, getSystemSummary } from "../api";
import type {
  AgentRecord,
  AuditEvent,
  OperatorProfile,
  RestartStrategy,
  SessionRecord,
  SettingGroup
} from "../console-types";
import type { SystemSummary as SystemSummaryData } from "@openclaw-mission-control/shared";

type UseConsoleBootstrapOptions = {
  selectedAgentId: string;
  onRefreshSidecars: (memoryAgentId?: string) => Promise<void>;
  autoRefreshEnabled?: boolean;
  autoRefreshIntervalMs?: number;
};

type AutoRefreshPauseReason = "hidden" | "offline" | null;

export function useConsoleBootstrap({
  selectedAgentId,
  onRefreshSidecars,
  autoRefreshEnabled = false,
  autoRefreshIntervalMs = 15_000
}: UseConsoleBootstrapOptions) {
  const [summaryData, setSummaryData] = useState<SystemSummaryData | null>(null);
  const [agentData, setAgentData] = useState<AgentRecord[]>([]);
  const [sessionData, setSessionData] = useState<SessionRecord[]>([]);
  const [auditPreviewData, setAuditPreviewData] = useState<AuditEvent[]>([]);
  const [settingData, setSettingData] = useState<SettingGroup[]>([]);
  const [operatorProfile, setOperatorProfile] = useState<OperatorProfile | null>(null);
  const [restartStrategy, setRestartStrategy] = useState<RestartStrategy | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isAutoRefreshing, setIsAutoRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [autoRefreshPauseReason, setAutoRefreshPauseReason] =
    useState<AutoRefreshPauseReason>(null);
  const isLoadingRef = useRef(false);
  const lastResumeRefreshAtRef = useRef(0);
  const [isDocumentVisible, setIsDocumentVisible] = useState(
    typeof document === "undefined" ? true : document.visibilityState === "visible"
  );
  const [isOnline, setIsOnline] = useState(
    typeof navigator === "undefined" ? true : navigator.onLine
  );

  async function loadConsoleData(options?: { refresh?: boolean; background?: boolean }) {
    const isManualRefresh = options?.refresh ?? false;
    const isBackgroundRefresh = options?.background ?? false;

    if (isLoadingRef.current) {
      return;
    }

    isLoadingRef.current = true;

    if (isBackgroundRefresh) {
      setIsAutoRefreshing(true);
    } else if (isManualRefresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }

    try {
      setLoadError(null);

      const [
        nextSummary,
        nextAgents,
        nextSessions,
        nextAuditPreview,
        nextSettings,
        nextRestartStrategy,
        nextOperatorProfile
      ] = await Promise.all([
        getSystemSummary(),
        getAgents(),
        getSessions(),
        getAuditEvents({
          page: 1,
          pageSize: 8
        }),
        getSettingsConnectivity(),
        getRestartStrategy(),
        getOperatorProfile()
      ]);

      setSummaryData(nextSummary);
      setAgentData(nextAgents);
      setSessionData(nextSessions);
      setAuditPreviewData(nextAuditPreview.items);
      setSettingData(nextSettings);
      setRestartStrategy(nextRestartStrategy);
      setOperatorProfile(nextOperatorProfile);
      setLastUpdatedAt(Date.now());

      const memoryAgentId = nextAgents.some((agent) => agent.id === selectedAgentId)
        ? selectedAgentId
        : nextAgents[0]?.id;

      await onRefreshSidecars(memoryAgentId);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "控制台数据同步失败。");
    } finally {
      isLoadingRef.current = false;
      setIsLoading(false);
      setIsRefreshing(false);
      setIsAutoRefreshing(false);
    }
  }

  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") {
      return;
    }

    const handleVisibilityChange = () => {
      setIsDocumentVisible(document.visibilityState === "visible");
    };
    const handleWindowFocus = () => {
      setIsDocumentVisible(document.visibilityState === "visible");
    };
    const handleOnline = () => {
      setIsOnline(true);
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleWindowFocus);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleWindowFocus);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!autoRefreshEnabled) {
      setAutoRefreshPauseReason(null);
      return;
    }

    if (!isOnline) {
      setAutoRefreshPauseReason("offline");
      return;
    }

    if (!isDocumentVisible) {
      setAutoRefreshPauseReason("hidden");
      return;
    }

    setAutoRefreshPauseReason(null);
  }, [autoRefreshEnabled, isDocumentVisible, isOnline]);

  useEffect(() => {
    if (!autoRefreshEnabled || !isDocumentVisible || !isOnline) {
      return;
    }

    const now = Date.now();
    const justResumed = now - lastResumeRefreshAtRef.current < 5_000;
    const isFresh = lastUpdatedAt ? now - lastUpdatedAt < 10_000 : false;

    if (justResumed || isFresh) {
      return;
    }

    lastResumeRefreshAtRef.current = now;
    void loadConsoleData({ refresh: true, background: true });
  }, [autoRefreshEnabled, isDocumentVisible, isOnline]);

  useEffect(() => {
    if (!autoRefreshEnabled || !isDocumentVisible || !isOnline) {
      setIsAutoRefreshing(false);
      return;
    }

    const intervalId = window.setInterval(() => {
      void loadConsoleData({ refresh: true, background: true });
    }, autoRefreshIntervalMs);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [autoRefreshEnabled, autoRefreshIntervalMs, isDocumentVisible, isOnline, selectedAgentId]);

  return {
    summaryData,
    agentData,
    sessionData,
    auditPreviewData,
    settingData,
    operatorProfile,
    setOperatorProfile,
    restartStrategy,
    setRestartStrategy,
    isLoading,
    isRefreshing,
    isAutoRefreshing,
    loadError,
    lastUpdatedAt,
    autoRefreshPauseReason,
    isOnline,
    loadConsoleData
  };
}
