import { useEffect, useRef, useState } from "react";
import {
  applyAgentDraft as requestApplyAgentDraft,
  getDailyDigestArchive,
  getDailyDigestArchives,
  getLatestTeamSmokeResult,
  getRecentTeamSmokeReports,
  getQueueTaskDetail,
  getTeamWorkflow,
  getTeamWorkflowLane,
  restartAgent as requestRestartAgent,
  updateQueueTaskState as requestUpdateQueueTaskState,
  validateAgentDraft as requestValidateAgentDraft
} from "./api";
import {
  healthyStatuses,
  viewMeta
} from "./console-constants";
import { getSessionApprovalState } from "./console-helpers";
import { useAgentChangeWorkflow } from "./hooks/use-agent-change-workflow";
import { useAuditSelection } from "./hooks/use-audit-selection";
import { useAuditFeed } from "./hooks/use-audit-feed";
import { useConsoleBootstrap } from "./hooks/use-console-bootstrap";
import { useConsoleFilters } from "./hooks/use-console-filters";
import { useConsoleNavigation } from "./hooks/use-console-navigation";
import { useConsoleStream } from "./hooks/use-console-stream";
import { useMemoryConsole } from "./hooks/use-memory-console";
import { useOperationStream } from "./hooks/use-operation-stream";
import { useOperationFeed } from "./hooks/use-operation-feed";
import { useSessionWorkflow } from "./hooks/use-session-workflow";
import { useSettingsWorkflow } from "./hooks/use-settings-workflow";
import type {
  DailyDigestArchiveDetail,
  DailyDigestArchiveListItem,
  QueueTaskDetail,
  TeamFocus,
  TeamTaskDetail,
  TeamTaskSelection,
  TeamWorkflowLaneDetail,
  TeamWorkflowReadModel,
  ViewKey
} from "./console-types";
import type {
  QueueTaskState,
  TeamSmokeLatestReport,
  TeamSmokeReportSummary
} from "@openclaw-mission-control/shared";
import { ConsoleShell } from "./console-shell";
import { ConsoleTopbarActions } from "./console-topbar-actions";
import { ConsoleStageView } from "./views/console-stage-view";

function getTaskSourceLabel(source: TeamTaskSelection["source"]) {
  switch (source) {
    case "backlog":
      return "待处理任务入口";
    case "handoff":
      return "交接入口";
    default:
      return "lane 入口";
  }
}

function getQueueTaskStateLabel(state: QueueTaskState) {
  switch (state) {
    case "doing":
      return "进行中";
    case "blocked":
      return "阻塞";
    case "review":
      return "待复核";
    case "inbox":
      return "待接收";
    case "done":
      return "已完成";
    default:
      return state;
  }
}

function parseQueueTaskState(value: string): QueueTaskState | null {
  if (
    value === "inbox" ||
    value === "doing" ||
    value === "blocked" ||
    value === "review" ||
    value === "done"
  ) {
    return value;
  }

  return null;
}

function parseQueueTaskStateHistoryEntry(entryText: string, index: number) {
  const raw = entryText.trim();
  const parts = raw.split("·").map((part) => part.trim()).filter(Boolean);
  const transitionIndex = parts.findIndex((part) => part.includes("->"));
  const transitionPart = transitionIndex >= 0 ? parts[transitionIndex] : null;
  const transitionMatch = transitionPart?.match(
    /^(inbox|doing|blocked|review|done)\s*->\s*(inbox|doing|blocked|review|done)(?:[：:]\s*(.*))?$/i
  );
  const fromState = transitionMatch
    ? parseQueueTaskState(transitionMatch[1]!.toLowerCase())
    : null;
  const toState = transitionMatch
    ? parseQueueTaskState(transitionMatch[2]!.toLowerCase())
    : null;
  const transitionNote =
    transitionMatch && typeof transitionMatch[3] === "string" && transitionMatch[3].trim()
      ? transitionMatch[3].trim()
      : null;

  let at: string | null = null;
  const firstPart = parts[0] ?? "";
  const firstPartTs = Date.parse(firstPart);
  if (!Number.isNaN(firstPartTs)) {
    at = new Date(firstPartTs).toISOString();
  }

  const actor =
    transitionIndex >= 0 && parts.length > transitionIndex + 1
      ? parts[transitionIndex + 1] ?? null
      : null;
  const noteParts =
    transitionIndex >= 0 && parts.length > transitionIndex + 2
      ? parts.slice(transitionIndex + 2)
      : [];
  const fallbackNote =
    transitionIndex === -1
      ? raw
      : parts.length > 0
        ? parts
            .filter((_, partIndex) => partIndex !== transitionIndex && partIndex !== transitionIndex + 1)
            .join(" · ")
        : raw;
  const note = noteParts.length > 0
    ? noteParts.join(" · ")
    : (transitionNote ?? fallbackNote) || null;

  return {
    state: toState ?? ("unknown" as const),
    label:
      fromState && toState
        ? `${getQueueTaskStateLabel(fromState)} -> ${getQueueTaskStateLabel(toState)}`
        : `状态记录 ${index + 1}`,
    at,
    note,
    actor
  };
}

function buildQueueTaskDetail(
  payload: QueueTaskDetail | null,
  fallback?: TeamTaskSelection | null
): TeamTaskDetail | null {
  if (!payload && !fallback) {
    return null;
  }

  const taskId = payload?.id ?? fallback?.taskId ?? "unknown-task";
  const taskPath = payload?.path ?? fallback?.taskPath ?? taskId;
  const title = payload?.title ?? fallback?.taskTitle ?? taskId;
  const state = payload?.state ?? "inbox";
  const owner = payload?.owner ?? null;
  const blocker = payload?.blocker ?? null;
  const nextAction = payload?.nextAction ?? null;
  const updatedAt = payload?.updatedAt ?? "";
  const summary = nextAction ?? payload?.handoff?.body ?? title;

  return {
    taskId,
    taskPath,
    detailPath: payload?.detailPath ?? taskPath,
    title,
    state,
    owner,
    blocker,
    nextAction,
    updatedAt,
    summary,
    sourceLabel: fallback ? getTaskSourceLabel(fallback.source) : null,
    laneAgentId: fallback?.agentId ?? null,
    handoff: payload?.handoff
      ? {
          ...payload.handoff,
          occurredAt: payload.updatedAt,
          source: fallback?.source ?? null
        }
      : null,
    stateHistory: payload
      ? payload.stateHistory.map((entry, index) =>
          parseQueueTaskStateHistoryEntry(entry.entry, index)
        )
      : [],
    reviewNotes: payload
      ? payload.reviewNotes.map((entry) => ({
          author: null,
          note: entry.entry,
          at: null,
          decision: null
        }))
      : [],
    closeoutSummary: payload?.closeoutSummary
      ? {
          summary: payload.closeoutSummary.summary ?? title,
          outcome: null,
          nextStep: payload.closeoutSummary.nextStep,
          note: payload.closeoutSummary.notes.length > 0
            ? payload.closeoutSummary.notes.join(" · ")
            : null
        }
      : null
  };
}

function taskSelectionMatchesLane(
  selection: TeamTaskSelection | null,
  lane: TeamWorkflowLaneDetail | null
) {
  if (!selection || !lane) {
    return false;
  }

  return (
    selection.agentId === lane.agentId &&
    [...(lane.activeTask ? [lane.activeTask] : []), ...(lane.queueTasks ?? [])].some(
      (task) => task !== null && (task.id === selection.taskId || task.path === selection.taskPath)
    )
  );
}

type AuditDirectActionType = "validate" | "apply" | "restart";
type AuditDirectActionState = {
  action: AuditDirectActionType | null;
  status: "idle" | "running" | "succeeded" | "failed";
  message: string | null;
  operationId: string | null;
  nextStep: string | null;
};

export default function App() {
  const [activeView, setActiveView] = useState<ViewKey>("command-deck");
  const [selectedAgentId, setSelectedAgentId] = useState<string>("");
  const [selectedSessionId, setSelectedSessionId] = useState<string>("");
  const [selectedTeamLaneId, setSelectedTeamLaneId] = useState<string>("");
  const [selectedTeamFocus, setSelectedTeamFocus] =
    useState<TeamFocus>("owner");
  const [selectedTeamTask, setSelectedTeamTask] =
    useState<TeamTaskSelection | null>(null);
  const [selectedTeamTaskDetail, setSelectedTeamTaskDetail] =
    useState<TeamTaskDetail | null>(null);
  const [isLoadingTeamTaskDetail, setIsLoadingTeamTaskDetail] = useState(false);
  const [teamTaskDetailError, setTeamTaskDetailError] = useState<string | null>(null);
  const [isTransitioningTeamTask, setIsTransitioningTeamTask] = useState(false);
  const [teamTaskTransitionTaskId, setTeamTaskTransitionTaskId] =
    useState<string | null>(null);
  const [teamTaskTransitionTargetState, setTeamTaskTransitionTargetState] =
    useState<QueueTaskState | null>(null);
  const [teamTaskTransitionNotice, setTeamTaskTransitionNotice] =
    useState<string | null>(null);
  const [teamTaskTransitionError, setTeamTaskTransitionError] =
    useState<string | null>(null);
  const [teamWorkflow, setTeamWorkflow] = useState<TeamWorkflowReadModel | null>(null);
  const [isLoadingTeamWorkflow, setIsLoadingTeamWorkflow] = useState(false);
  const [teamWorkflowError, setTeamWorkflowError] = useState<string | null>(null);
  const [latestTeamSmokeResult, setLatestTeamSmokeResult] =
    useState<TeamSmokeLatestReport | null>(null);
  const [isLoadingLatestTeamSmokeResult, setIsLoadingLatestTeamSmokeResult] =
    useState(false);
  const [latestTeamSmokeResultError, setLatestTeamSmokeResultError] =
    useState<string | null>(null);
  const [recentTeamSmokeReports, setRecentTeamSmokeReports] = useState<
    TeamSmokeReportSummary[]
  >([]);
  const [isLoadingRecentTeamSmokeReports, setIsLoadingRecentTeamSmokeReports] =
    useState(false);
  const [recentTeamSmokeReportsError, setRecentTeamSmokeReportsError] =
    useState<string | null>(null);
  const [selectedTeamLaneDetail, setSelectedTeamLaneDetail] =
    useState<TeamWorkflowLaneDetail | null>(null);
  const [isLoadingTeamLaneDetail, setIsLoadingTeamLaneDetail] = useState(false);
  const [teamLaneDetailError, setTeamLaneDetailError] = useState<string | null>(null);
  const [digestArchives, setDigestArchives] = useState<DailyDigestArchiveListItem[]>([]);
  const [isLoadingDigestArchives, setIsLoadingDigestArchives] = useState(false);
  const [digestArchivesError, setDigestArchivesError] = useState<string | null>(null);
  const [selectedDigestId, setSelectedDigestId] = useState<string | null>(null);
  const [selectedDigestDetail, setSelectedDigestDetail] =
    useState<DailyDigestArchiveDetail | null>(null);
  const [isLoadingDigestDetail, setIsLoadingDigestDetail] = useState(false);
  const [digestDetailError, setDigestDetailError] = useState<string | null>(null);
  const [digestDetailReloadToken, setDigestDetailReloadToken] = useState(0);
  const [latestOperationId, setLatestOperationId] = useState<string | null>(null);
  const [auditDirectActionState, setAuditDirectActionState] =
    useState<AuditDirectActionState>({
      action: null,
      status: "idle",
      message: null,
      operationId: null,
      nextStep: null
    });
  const refreshConsoleFromStreamRef = useRef<(() => void) | null>(null);
  const consoleRealtimeEnabled =
    activeView === "command-deck" ||
    activeView === "queue" ||
    activeView === "agents" ||
    activeView === "team";
  const {
    statusFilter,
    setStatusFilter,
    auditKindFilter,
    setAuditKindFilter,
    auditResultFilter,
    setAuditResultFilter,
    auditTargetQuery,
    setAuditTargetQuery,
    logAgentFilter,
    setLogAgentFilter,
    auditPage,
    setAuditPage,
    operationTypeFilter,
    setOperationTypeFilter,
    operationStatusFilter,
    setOperationStatusFilter,
    operationQuery,
    setOperationQuery,
    operationPage,
    setOperationPage,
    goPrevAuditPage,
    goNextAuditPage,
    goPrevOperationPage,
    goNextOperationPage
  } = useConsoleFilters();

  const {
    auditEvents,
    auditPagination,
    isLoadingAuditPage,
    loadAuditTimeline
  } = useAuditFeed({
    page: auditPage,
    kind: auditKindFilter,
    result: auditResultFilter,
    query: auditTargetQuery,
    agentId: logAgentFilter,
    syncPage: setAuditPage
  });

  const {
    operationEvents,
    operationPagination,
    isLoadingOperationPage,
    loadOperationFeed
  } = useOperationFeed({
    page: operationPage,
    type: operationTypeFilter,
    status: operationStatusFilter,
    query: operationQuery,
    agentId: logAgentFilter,
    syncPage: setOperationPage
  });

  const {
    agentMemory,
    isLoadingAgentMemory,
    agentMemoryError,
    setAgentMemoryError,
    selectedRecallId,
    setSelectedRecallId,
    agentRecallDetail,
    isLoadingAgentRecall,
    agentRecallError,
    memoryOverview,
    isLoadingMemoryOverview,
    memoryOverviewError,
    memoryHealth,
    isLoadingMemoryHealth,
    memoryHealthError,
    memorySearchQuery,
    setMemorySearchQuery,
    memorySearchData,
    isSearchingMemory,
    memorySearchError,
    pendingPromotions,
    isLoadingPendingPromotions,
    pendingPromotionsError,
    reviewedPromotions,
    isLoadingReviewedPromotions,
    reviewedPromotionsError,
    selectedPromotionKey,
    setSelectedPromotionKey,
    selectedPromotionDetail,
    isLoadingPromotionDetail,
    promotionDetailError,
    promotionReviewError,
    promotionReviewNotice,
    promotionReviewBusyKey,
    loadAgentMemoryView,
    loadMemoryOverview,
    loadMemoryHealth,
    handleMemorySearch,
    reviewPromotion,
    refreshDocsMemory,
    resetAgentMemoryContext
  } = useMemoryConsole({
    activeView
  });

  const { streamState: consoleStreamState } = useConsoleStream({
    enabled: consoleRealtimeEnabled,
    onRefreshSignal: () => {
      refreshConsoleFromStreamRef.current?.();
    }
  });

  const refreshConsoleSidecars = async (memoryAgentId?: string) => {
    await Promise.all([
      loadAuditTimeline({ silent: true }),
      loadOperationFeed({ silent: true }),
      ...(activeView === "team"
        ? [
            getTeamWorkflow()
              .then((data) => {
                setTeamWorkflow(data);
                setTeamWorkflowError(null);
              })
              .catch((error) => {
                setTeamWorkflowError(
                  error instanceof Error ? error.message : "读取团队工作流视图失败。"
                );
              }),
            ...(selectedTeamLaneId
              ? [
                  getTeamWorkflowLane(selectedTeamLaneId)
                    .then((data) => {
                      setSelectedTeamLaneDetail(data);
                      setTeamLaneDetailError(null);
                    })
                    .catch((error) => {
                      setTeamLaneDetailError(
                        error instanceof Error ? error.message : "读取团队 lane 详情失败。"
                      );
                    })
                ]
              : [])
            ,
            getLatestTeamSmokeResult()
              .then((data) => {
                setLatestTeamSmokeResult(data);
                setLatestTeamSmokeResultError(null);
              })
              .catch((error) => {
                setLatestTeamSmokeResultError(
                  error instanceof Error
                    ? error.message
                    : "读取最新 smoke 报告失败。"
                );
              }),
            getRecentTeamSmokeReports(6)
              .then((items) => {
                setRecentTeamSmokeReports(items);
                setRecentTeamSmokeReportsError(null);
              })
              .catch((error) => {
                setRecentTeamSmokeReportsError(
                  error instanceof Error
                    ? error.message
                    : "读取近期 smoke 报告失败。"
                );
              })
          ]
        : []),
      loadMemoryOverview({ silent: true }).catch(() => {
        // Memory remains optional while the Hub is still partial.
      }),
      loadMemoryHealth({ silent: true }).catch(() => {
        // Memory health remains optional while the Hub is still partial.
      }),
      ...(memoryAgentId
        ? [
            loadAgentMemoryView(memoryAgentId, { silent: true }).catch(() => {
              // Keep the rest of the console refresh healthy even if memory is partial.
            })
          ]
        : [])
    ]);
  };

  const {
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
  } = useConsoleBootstrap({
    selectedAgentId,
    onRefreshSidecars: refreshConsoleSidecars,
    autoRefreshEnabled:
      (activeView === "command-deck" ||
        activeView === "queue" ||
        activeView === "agents" ||
        activeView === "team") &&
      consoleStreamState !== "live",
    autoRefreshIntervalMs:
      activeView === "command-deck" ||
      activeView === "queue" ||
      activeView === "team"
        ? 10_000
        : 20_000
  });

  async function refreshDigestArchive(options?: { preserveSelection?: boolean }) {
    setIsLoadingDigestArchives(true);

    try {
      const data = await getDailyDigestArchives();
      setDigestArchives(data.items);
      setDigestArchivesError(null);

      const nextSelectedDigestId =
        options?.preserveSelection &&
        selectedDigestId &&
        data.items.some((item) => item.id === selectedDigestId)
          ? selectedDigestId
          : (data.items[0]?.id ?? null);
      const shouldReloadCurrentDetail =
        nextSelectedDigestId !== null &&
        nextSelectedDigestId === selectedDigestId &&
        options?.preserveSelection === true;

      setSelectedDigestId(nextSelectedDigestId);

      if (shouldReloadCurrentDetail) {
        setDigestDetailReloadToken((current) => current + 1);
      }
    } catch (error) {
      setDigestArchivesError(
        error instanceof Error ? error.message : "读取日报归档列表失败。"
      );
    } finally {
      setIsLoadingDigestArchives(false);
    }
  }

  useEffect(() => {
    refreshConsoleFromStreamRef.current = () => {
      void loadConsoleData({ refresh: true, background: true });
    };
  }, [loadConsoleData]);

  useEffect(() => {
    void loadConsoleData();
  }, []);

  useEffect(() => {
    if (activeView !== "digest") {
      return;
    }

    void refreshDigestArchive({ preserveSelection: true });
  }, [activeView]);

  useEffect(() => {
    if (activeView !== "digest" || !selectedDigestId) {
      if (!selectedDigestId) {
        setSelectedDigestDetail(null);
        setDigestDetailError(null);
      }
      return;
    }

    let cancelled = false;
    setSelectedDigestDetail(null);
    setDigestDetailError(null);
    setIsLoadingDigestDetail(true);

    void getDailyDigestArchive(selectedDigestId)
      .then((data) => {
        if (cancelled) {
          return;
        }

        setSelectedDigestDetail(data);
        setDigestDetailError(null);
      })
      .catch((error) => {
        if (cancelled) {
          return;
        }

        setDigestDetailError(
          error instanceof Error ? error.message : "读取日报归档详情失败。"
        );
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingDigestDetail(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeView, selectedDigestId, digestDetailReloadToken]);

  useEffect(() => {
    if (agentData.length === 0) {
      return;
    }

    if (!agentData.some((agent) => agent.id === selectedAgentId)) {
      setSelectedAgentId(agentData[0]!.id);
    }
  }, [agentData, selectedAgentId]);

  useEffect(() => {
    if (sessionData.length === 0) {
      return;
    }

    if (!sessionData.some((session) => session.id === selectedSessionId)) {
      const firstSession = sessionData[0]!;
      setSelectedSessionId(firstSession.id);
      setSelectedAgentId(firstSession.agentId);
    }
  }, [sessionData, selectedSessionId]);

  useEffect(() => {
    if (!selectedAgentId) {
      return;
    }

    resetAgentMemoryContext();
    setLatestOperationId(null);
    resetRestartFeedback();

    void loadAgentMemoryView(selectedAgentId).catch((error) => {
      setAgentMemoryError(
        error instanceof Error ? error.message : "读取智能体记忆视图失败。"
      );
    });
  }, [selectedAgentId]);

  useEffect(() => {
    if (agentData.length === 0) {
      return;
    }

    const fallbackLaneId =
      agentData.some((agent) => agent.id === selectedTeamLaneId)
        ? selectedTeamLaneId
        : agentData.some((agent) => agent.id === selectedAgentId)
          ? selectedAgentId
          : agentData[0]!.id;

    if (fallbackLaneId !== selectedTeamLaneId) {
      setSelectedTeamLaneId(fallbackLaneId);
    }
  }, [agentData, selectedAgentId, selectedTeamLaneId]);

  useEffect(() => {
    if (activeView !== "team" && activeView !== "queue") {
      return;
    }

    let cancelled = false;
    setIsLoadingTeamWorkflow(true);

    void getTeamWorkflow()
      .then((data) => {
        if (cancelled) {
          return;
        }

        setTeamWorkflow(data);
        setTeamWorkflowError(null);
      })
      .catch((error) => {
        if (cancelled) {
          return;
        }

        setTeamWorkflowError(
          error instanceof Error ? error.message : "读取团队工作流视图失败。"
        );
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingTeamWorkflow(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeView, selectedTeamLaneId, agentData.length, sessionData.length]);

  useEffect(() => {
    if (activeView !== "team") {
      return;
    }

    let cancelled = false;
    setIsLoadingLatestTeamSmokeResult(true);
    setIsLoadingRecentTeamSmokeReports(true);

    void Promise.all([
      getLatestTeamSmokeResult()
        .then((data) => {
          if (cancelled) {
            return;
          }

          setLatestTeamSmokeResult(data);
          setLatestTeamSmokeResultError(null);
        })
        .catch((error) => {
          if (cancelled) {
            return;
          }

          setLatestTeamSmokeResultError(
            error instanceof Error ? error.message : "读取最新 smoke 报告失败。"
          );
        })
        .finally(() => {
          if (!cancelled) {
            setIsLoadingLatestTeamSmokeResult(false);
          }
        }),
      getRecentTeamSmokeReports(6)
        .then((items) => {
          if (cancelled) {
            return;
          }

          setRecentTeamSmokeReports(items);
          setRecentTeamSmokeReportsError(null);
        })
        .catch((error) => {
          if (cancelled) {
            return;
          }

          setRecentTeamSmokeReportsError(
            error instanceof Error ? error.message : "读取近期 smoke 报告失败。"
          );
        })
        .finally(() => {
          if (!cancelled) {
            setIsLoadingRecentTeamSmokeReports(false);
          }
        })
    ]);

    return () => {
      cancelled = true;
    };
  }, [activeView]);

  useEffect(() => {
    if (activeView !== "team" || !selectedTeamLaneId) {
      if (!selectedTeamLaneId) {
        setSelectedTeamLaneDetail(null);
        setTeamLaneDetailError(null);
      }
      return;
    }

    let cancelled = false;
    setIsLoadingTeamLaneDetail(true);
    setSelectedTeamLaneDetail(null);

    void getTeamWorkflowLane(selectedTeamLaneId)
      .then((data) => {
        if (cancelled) {
          return;
        }

        setSelectedTeamLaneDetail(data);
        setTeamLaneDetailError(null);
      })
      .catch((error) => {
        if (cancelled) {
          return;
        }

        setTeamLaneDetailError(
          error instanceof Error ? error.message : "读取团队 lane 详情失败。"
        );
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingTeamLaneDetail(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeView, selectedTeamLaneId]);

  useEffect(() => {
    if (activeView !== "team" || !selectedTeamLaneDetail) {
      return;
    }

    if (taskSelectionMatchesLane(selectedTeamTask, selectedTeamLaneDetail)) {
      return;
    }

    const fallbackTask =
      selectedTeamLaneDetail.activeTask ?? selectedTeamLaneDetail.queueTasks[0] ?? null;

    if (!fallbackTask) {
      setSelectedTeamTask(null);
      setSelectedTeamTaskDetail(null);
      setTeamTaskDetailError(null);
      return;
    }

    setSelectedTeamTask({
      taskId: fallbackTask.id,
      taskPath: fallbackTask.path,
      taskTitle: fallbackTask.title,
      agentId: selectedTeamLaneDetail.agentId,
      source: "lane"
    });
  }, [activeView, selectedTeamLaneDetail, selectedTeamTask]);

  useEffect(() => {
    if (
      activeView !== "team" ||
      !selectedTeamTask ||
      (selectedTeamLaneId && selectedTeamTask.agentId !== selectedTeamLaneId)
    ) {
      if (
        !selectedTeamTask ||
        (selectedTeamLaneId && selectedTeamTask.agentId !== selectedTeamLaneId)
      ) {
        setSelectedTeamTaskDetail(null);
        setTeamTaskDetailError(null);
      }
      setIsLoadingTeamTaskDetail(false);
      return;
    }

    let cancelled = false;
    setIsLoadingTeamTaskDetail(true);

    void getQueueTaskDetail({
      taskId: selectedTeamTask.taskId,
      taskPath: selectedTeamTask.taskPath
    })
      .then((data) => {
        if (cancelled) {
          return;
        }

        setSelectedTeamTaskDetail(buildQueueTaskDetail(data, selectedTeamTask));
        setTeamTaskDetailError(null);
      })
      .catch((error) => {
        if (cancelled) {
          return;
        }

        setSelectedTeamTaskDetail(buildQueueTaskDetail(null, selectedTeamTask));
        setTeamTaskDetailError(
          error instanceof Error ? error.message : "读取 queue task 详情失败。"
        );
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingTeamTaskDetail(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeView, selectedTeamTask, selectedTeamLaneId, teamWorkflow?.generatedAt]);

  useEffect(() => {
    setTeamTaskTransitionNotice(null);
    setTeamTaskTransitionError(null);
  }, [selectedTeamTask?.taskId, selectedTeamLaneId]);

  async function transitionQueueTaskState(
    input: {
      taskId: string;
      taskPath?: string | null;
      taskTitle?: string;
      agentId?: string;
    },
    nextState: QueueTaskState,
    note?: string
  ) {
    setIsTransitioningTeamTask(true);
    setTeamTaskTransitionTaskId(input.taskId);
    setTeamTaskTransitionTargetState(nextState);
    setTeamTaskTransitionNotice(null);
    setTeamTaskTransitionError(null);

    try {
      const data = await requestUpdateQueueTaskState({
        taskId: input.taskId,
        state: nextState,
        ...(note?.trim() ? { note: note.trim() } : {})
      });

      if (selectedTeamTask?.taskId === input.taskId) {
        setSelectedTeamTask((current) =>
          current
            ? {
                ...current,
                taskPath: data.path,
                taskTitle: data.title
              }
            : current
        );
        setSelectedTeamTaskDetail(buildQueueTaskDetail(data, selectedTeamTask));
        setTeamTaskDetailError(null);
      }

      setTeamTaskTransitionNotice(
        `任务「${data.title}」状态已更新为 ${getQueueTaskStateLabel(data.state)}。`
      );

      const laneToRefresh = input.agentId ?? selectedTeamLaneId;
      const [workflowResult, laneResult] = await Promise.allSettled([
        getTeamWorkflow(),
        laneToRefresh ? getTeamWorkflowLane(laneToRefresh) : Promise.resolve(null)
      ]);

      if (workflowResult.status === "fulfilled") {
        setTeamWorkflow(workflowResult.value);
        setTeamWorkflowError(null);
      }

      if (laneResult.status === "fulfilled") {
        if (laneResult.value && laneToRefresh === selectedTeamLaneId) {
          setSelectedTeamLaneDetail(laneResult.value);
          setTeamLaneDetailError(null);
        }
      } else if (laneToRefresh === selectedTeamLaneId) {
        setTeamLaneDetailError(
          laneResult.reason instanceof Error
            ? laneResult.reason.message
            : "读取团队 lane 详情失败。"
        );
      }
    } catch (error) {
      setTeamTaskTransitionError(
        error instanceof Error ? error.message : "更新队列任务状态失败。"
      );
    } finally {
      setIsTransitioningTeamTask(false);
      setTeamTaskTransitionTaskId(null);
      setTeamTaskTransitionTargetState(null);
    }
  }

  async function handleTransitionTeamTaskState(nextState: QueueTaskState, note?: string) {
    if (!selectedTeamTask) {
      return;
    }

    await transitionQueueTaskState(
      {
        taskId: selectedTeamTask.taskId,
        taskPath: selectedTeamTask.taskPath,
        taskTitle: selectedTeamTask.taskTitle,
        agentId: selectedTeamTask.agentId
      },
      nextState,
      note
    );
  }

  const agents = agentData;
  const sessions = sessionData;
  const previewAuditEvents = auditPreviewData;
  const settingGroups = settingData;
  const systemSignals = summaryData?.systemSignals ?? [];
  const incidentQueue = summaryData?.incidentQueue ?? [];
  const watchList = summaryData?.watchList ?? [];
  const releaseQueue = summaryData?.releaseQueue ?? [];
  const isBootstrapping = isLoading && !summaryData;

  const defaultAgent = agents[0] ?? null;
  const defaultSession = sessions[0] ?? null;
  const selectedAgent =
    agents.find((agent) => agent.id === selectedAgentId) ?? defaultAgent;
  const selectedSession =
    sessions.find((session) => session.id === selectedSessionId) ?? defaultSession;
  const {
    operatorNameInput,
    setOperatorNameInput,
    isSavingOperatorProfile,
    operatorProfileError,
    operatorProfileNotice,
    restartTypeInput,
    setRestartTypeInput,
    restartServiceInput,
    setRestartServiceInput,
    restartCommandInput,
    setRestartCommandInput,
    restartTimeoutInput,
    setRestartTimeoutInput,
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
    setCliPathInput,
    isSavingCliPathSettings,
    cliPathSettingsError,
    cliPathSettingsNotice,
    isRestartingAgent,
    isVerifyingRestart,
    latestRestartVerification,
    restartActionError,
    restartActionNotice,
    resetRestartFeedback,
    handleAddApprovalTemplate,
    handleChangeApprovalTemplate,
    handleRemoveApprovalTemplate,
    handleAddApprovalRule,
    handleChangeApprovalRule,
    handleRemoveApprovalRule,
    handleArchiveApprovalRule,
    handleRestoreApprovalRule,
    handleDemoteApprovalRuleToGeneral,
    handleDeleteArchivedApprovalRule,
    handleAdoptApprovalRuleSuggestion,
    handleSaveApprovalSettings,
    handleSaveCliPathSettings,
    handleSaveRestartStrategy,
    handleSaveOperatorProfile,
    handleRestartAgent,
    handleVerifyRestart
  } = useSettingsWorkflow({
    selectedAgent,
    operatorProfile,
    restartStrategy,
    setOperatorProfile,
    setRestartStrategy,
    onRefreshConsole: () => loadConsoleData({ refresh: true }),
    onOperationCreated: setLatestOperationId
  });
  const {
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
    setComposerMessage,
    setApprovalScopeDraft,
    setApprovalNoteDraft,
    handleSendMessage,
    handleAbortRun,
    handleStartNewSession,
    handleResolveSessionApproval
  } = useSessionWorkflow({
    selectedSession,
    selectedSessionId,
    sessionData,
    onRefreshConsole: () => loadConsoleData({ refresh: true }),
    onOperationCreated: setLatestOperationId,
    onSwitchSession: setSelectedSessionId
  });
  const {
    selectedAgentChangeState,
    isLoadingAgentChangeState,
    agentDraftModel,
    agentDraftWorkspace,
    agentDraftNotice,
    agentDraftError,
    agentValidateResult,
    agentDiffResult,
    isSavingAgentDraft,
    isValidatingAgentDraft,
    isDiffingAgentDraft,
    isApplyingAgentDraft,
    isRollingBackAgentDraft,
    selectedAgentRevisionId,
    selectedAgentRevisionCompareMode,
    selectedAgentRevisionDetail,
    selectedAgentLiveRevisionDetail,
    isLoadingAgentRevisionDetail,
    agentRevisionError,
    setSelectedAgentRevisionId,
    setSelectedAgentRevisionCompareMode,
    setAgentDraftModel,
    setAgentDraftWorkspace,
    handleSaveAgentDraft,
    handleValidateAgentDraft,
    handleDiffAgentDraft,
    handleApplyAgentDraft,
    handleRollbackAgent
  } = useAgentChangeWorkflow({
    selectedAgent,
    selectedAgentId,
    onRefreshConsole: () => loadConsoleData({ refresh: true }),
    onOperationCreated: setLatestOperationId
  });
  const {
    selectedAuditEventKey,
    selectedOperationId,
    selectedRevisionDetail,
    isLoadingSelectedRevision,
    selectedRevisionError,
    setSelectedAuditEventKey,
    loadSelectedRevisionDetail,
    openAuditView,
    handleClearAuditFilters,
    handleSelectAuditEvent,
    handleSelectOperation
  } = useAuditSelection({
    auditEvents,
    operationEvents,
    setLogAgentFilter,
    setSelectedAgentId,
    setAuditKindFilter,
    setAuditResultFilter,
    setOperationTypeFilter,
    setOperationStatusFilter,
    setAuditPage,
    setOperationPage,
    setOperationQuery,
    setAuditTargetQuery,
    setActiveView
  });
  const {
    openTarget,
    openAgentDetail,
    openMemoryActionTarget,
    openAgentSession
  } = useConsoleNavigation({
    agents,
    sessions,
    setSelectedAgentId,
    setSelectedSessionId,
    setActiveView
  });

  const runAuditDirectAction = async (
    action: AuditDirectActionType,
    agentId: string
  ) => {
    setAuditDirectActionState({
      action,
      status: "running",
      message:
        action === "validate"
          ? "正在重新执行草稿校验。"
          : action === "apply"
            ? "正在重新执行草稿应用。"
            : "正在按当前策略执行重启。",
      operationId: null,
      nextStep: null
    });

    try {
      setSelectedAgentId(agentId);

      if (action === "validate") {
        const result = await requestValidateAgentDraft(agentId);
        await loadConsoleData({ refresh: true });
        setLatestOperationId(result.operationId);
        handleSelectOperation(result.operationId);
        setAuditDirectActionState({
          action,
          status: "succeeded",
          message: result.valid
            ? `已重新校验草稿：${result.operationId}`
            : `已重新校验草稿但仍未通过：${result.operationId}`,
          operationId: result.operationId,
          nextStep: result.valid ? "diff" : "fix_draft"
        });
        return;
      }

      if (action === "apply") {
        const result = await requestApplyAgentDraft(agentId, {
          label: "审计台重试应用",
          restartMode: "auto"
        });
        await loadConsoleData({ refresh: true });
        setLatestOperationId(result.operationId);
        handleSelectOperation(result.operationId);
        setAuditDirectActionState({
          action,
          status: "succeeded",
          message: `已发起重新应用：${result.operationId}`,
          operationId: result.operationId,
          nextStep: result.nextStep
        });
        return;
      }

      const result = await requestRestartAgent(agentId, {
        mode: "auto",
        reason: "审计台重试重启"
      });
      await loadConsoleData({ refresh: true });
      setLatestOperationId(result.operationId);
      handleSelectOperation(result.operationId);
      setAuditDirectActionState({
        action,
        status: "succeeded",
        message: `已发起重启流程：${result.operationId}`,
        operationId: result.operationId,
        nextStep: result.nextStep
      });
    } catch (error) {
      setAuditDirectActionState({
        action,
        status: "failed",
        message: error instanceof Error ? error.message : "执行审计台直接处置失败。",
        operationId: null,
        nextStep: null
      });
    }
  };

  const healthyCount = agents.filter((agent) =>
    healthyStatuses.includes(agent.status)
  ).length;
  const attentionCount = agents.length - healthyCount;
  const firstSession = sessions[0] ?? null;
  const firstAttentionAgent =
    agents.find((agent) => !healthyStatuses.includes(agent.status)) ?? agents[0] ?? null;
  const firstIncident = incidentQueue[0] ?? null;
  const approvalBlockedSessions = sessions.filter(
    (session) => getSessionApprovalState(session)?.status === "blocked"
  );
  const approvalBlockedAgents = agents.filter(
    (agent) =>
      agent.releaseStage.includes("审批") ||
      agent.summary.includes("审批") ||
      agent.riskNote.includes("审批")
  );
  const releaseCandidates = agents.filter((agent) =>
    ["pending-apply", "restarting", "config-error"].includes(agent.status)
  );
  const queuePendingCount =
    incidentQueue.length +
    approvalBlockedSessions.length +
    approvalBlockedAgents.length +
    releaseCandidates.length;
  const selectedAgentMemory =
    selectedAgent && agentMemory?.agentId === selectedAgent.id ? agentMemory : null;
  const selectedAgentRecall =
    selectedRecallId && agentRecallDetail?.recallId === selectedRecallId
      ? agentRecallDetail
      : null;

  const topbarMeta = viewMeta[activeView];
  const isDigestView = activeView === "digest";
  const activeDigestDetail =
    selectedDigestDetail?.id === selectedDigestId ? selectedDigestDetail : null;
  const topbarEyebrow = topbarMeta.eyebrow;
  const topbarTitle =
    activeView === "agent-detail" && selectedAgent
      ? `${selectedAgent.name} · ${topbarMeta.title}`
      : topbarMeta.title;
  const topbarDescription =
    activeView === "agent-detail" && selectedAgent
      ? `当前选中 ${selectedAgent.id}，优先核对期望态、观察态和待处理动作。`
      : topbarMeta.description;
  const topbarSyncLabel = isDigestView
    ? isLoadingDigestArchives || isLoadingDigestDetail
      ? "归档读取中"
      : digestArchivesError || digestDetailError
        ? "归档读取异常"
        : `已归档 ${digestArchives.length} 期`
    : loadError
      ? "同步异常"
      : !isOnline
        ? "已离线，等待恢复"
        : consoleRealtimeEnabled && consoleStreamState === "live"
          ? "实时订阅中"
          : consoleRealtimeEnabled && consoleStreamState === "connecting"
            ? "连接实时总线中"
            : consoleRealtimeEnabled && consoleStreamState === "fallback"
              ? "实时总线异常，已回退轮询"
        : autoRefreshPauseReason === "hidden"
          ? "窗口隐藏，暂停后台同步"
        : isRefreshing
          ? "手动同步中"
          : isAutoRefreshing
            ? "后台刷新中"
            : "数据已同步";
  const topbarSyncTime = isDigestView
    ? activeDigestDetail?.publishedAt
      ? new Intl.DateTimeFormat("zh-CN", {
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false
        }).format(new Date(activeDigestDetail.publishedAt))
      : "等待首期归档"
    : lastUpdatedAt
      ? new Intl.DateTimeFormat("zh-CN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false
        }).format(new Date(lastUpdatedAt))
      : "等待首轮同步";
  const topbarSyncTone = isDigestView
    ? digestArchivesError || digestDetailError
      ? "error"
      : isLoadingDigestArchives || isLoadingDigestDetail
        ? "busy"
        : "ready"
    : loadError
      ? "error"
      : !isOnline
        ? "amber"
        : consoleRealtimeEnabled && consoleStreamState === "fallback"
          ? "amber"
          : consoleRealtimeEnabled && consoleStreamState === "live"
            ? "teal"
        : autoRefreshPauseReason === "hidden"
          ? "amber"
        : isRefreshing || isAutoRefreshing
          ? "busy"
          : "ready";
  const refreshDisabled = isDigestView
    ? isLoadingDigestArchives || isLoadingDigestDetail
    : isLoading || isRefreshing;
  const refreshLabel = isDigestView
    ? isLoadingDigestArchives || isLoadingDigestDetail
      ? "读取中..."
      : "刷新归档"
    : isRefreshing
      ? "同步中..."
      : "刷新数据";
  const handleTopbarRefresh = () => {
    if (isDigestView) {
      void refreshDigestArchive({ preserveSelection: true });
      return;
    }

    void loadConsoleData({ refresh: true });
  };

  const {
    detail: selectedOperationDetail,
    streamState: selectedOperationStreamState,
    error: operationDetailError,
    isLoading: isLoadingOperationDetail
  } = useOperationStream({
    operationId: selectedOperationId,
    invalidPayloadMessage: "操作流水事件格式不合法。",
    parseErrorMessage: "解析操作流水失败。",
    disconnectedMessage: "操作流水连接中断，正在重试。"
  });

  const {
    detail: latestOperationDetail,
    streamState: latestOperationStreamState,
    error: latestOperationError
  } = useOperationStream({
    operationId: latestOperationId,
    invalidPayloadMessage: "最近操作事件格式不合法。",
    parseErrorMessage: "解析最近操作失败。",
    disconnectedMessage: "最近操作连接中断，正在重试。",
    onTerminalOperation: () => {
      void loadConsoleData({ refresh: true });
    }
  });

  useEffect(() => {
    return loadSelectedRevisionDetail(
      selectedOperationDetail?.agentId,
      selectedOperationDetail?.revisionId
    );
  }, [selectedOperationDetail?.agentId, selectedOperationDetail?.revisionId]);

  const errorBanner = loadError ? (
    <section className="panel-card notice-card error">
      <div className="panel-header">
        <div>
          <p className="panel-title">控制台数据同步失败</p>
          <p className="panel-copy">
            {loadError} 当前不会回退到示例数据，只展示真实读取失败后的状态。
          </p>
        </div>
        <button
          className="action-button secondary small"
          onClick={() => void loadConsoleData({ refresh: true })}
          type="button"
        >
          重试
        </button>
      </div>
    </section>
  ) : null;

  return (
    <ConsoleShell
      activeView={activeView}
      incidentCount={incidentQueue.length}
      releaseCount={releaseQueue.length}
      healthyCount={healthyCount}
      topbarEyebrow={topbarEyebrow}
      topbarTitle={topbarTitle}
      topbarDescription={topbarDescription}
      topbarStatus={
        <div className="sync-strip">
          <span className={`sync-pill ${topbarSyncTone}`}>{topbarSyncLabel}</span>
          <span className="sync-copy">最近同步：{topbarSyncTime}</span>
        </div>
      }
      refreshDisabled={refreshDisabled}
      refreshLabel={refreshLabel}
      onRefresh={handleTopbarRefresh}
      onNavigate={setActiveView}
      topbarActions={
        <ConsoleTopbarActions
          activeView={activeView}
          selectedAgent={selectedAgent}
          setActiveView={setActiveView}
          setMemorySearchQuery={setMemorySearchQuery}
          onSearchMemoryReset={() => void handleMemorySearch("")}
          onRefreshDocsMemory={() => void refreshDocsMemory()}
          onOpenAgentSession={openAgentSession}
          onOpenAudit={openAuditView}
          onOpenAgentDetail={openAgentDetail}
        />
      }
      errorBanner={errorBanner}
    >
      <ConsoleStageView
        activeView={activeView}
        isBootstrapping={isBootstrapping}
        agents={agents}
        sessions={sessions}
        systemSignals={systemSignals}
        incidentQueue={incidentQueue}
        watchList={watchList}
        releaseQueue={releaseQueue}
        teamWorkflow={teamWorkflow}
        isLoadingTeamWorkflow={isLoadingTeamWorkflow}
        teamWorkflowError={teamWorkflowError}
        latestTeamSmokeResult={latestTeamSmokeResult}
        isLoadingLatestTeamSmokeResult={isLoadingLatestTeamSmokeResult}
        latestTeamSmokeResultError={latestTeamSmokeResultError}
        recentTeamSmokeReports={recentTeamSmokeReports}
        isLoadingRecentTeamSmokeReports={isLoadingRecentTeamSmokeReports}
        recentTeamSmokeReportsError={recentTeamSmokeReportsError}
        selectedTeamLaneDetail={selectedTeamLaneDetail}
        isLoadingTeamLaneDetail={isLoadingTeamLaneDetail}
        teamLaneDetailError={teamLaneDetailError}
        selectedTeamTask={selectedTeamTask}
        selectedTeamTaskDetail={selectedTeamTaskDetail}
        isLoadingTeamTaskDetail={isLoadingTeamTaskDetail}
        teamTaskDetailError={teamTaskDetailError}
        isTransitioningTeamTask={isTransitioningTeamTask}
        queueTaskTransitionTaskId={teamTaskTransitionTaskId}
        teamTaskTransitionTargetState={teamTaskTransitionTargetState}
        teamTaskTransitionNotice={teamTaskTransitionNotice}
        teamTaskTransitionError={teamTaskTransitionError}
        previewAuditEvents={previewAuditEvents}
        healthyCount={healthyCount}
        attentionCount={attentionCount}
        isAutoRefreshing={isAutoRefreshing}
        lastUpdatedAt={lastUpdatedAt}
        firstSession={firstSession}
        firstIncident={firstIncident}
        firstAttentionAgent={firstAttentionAgent}
        queuePendingCount={queuePendingCount}
        approvalBlockedSessions={approvalBlockedSessions}
        approvalBlockedAgents={approvalBlockedAgents}
        releaseCandidates={releaseCandidates}
        selectedTeamLaneId={selectedTeamLaneId}
        selectedTeamFocus={selectedTeamFocus}
        selectedAgent={selectedAgent}
        selectedAgentId={selectedAgentId}
        statusFilter={statusFilter}
        selectedAgentChangeState={selectedAgentChangeState}
        selectedAgentMemory={selectedAgentMemory}
        selectedAgentRecall={selectedAgentRecall}
        selectedRecallId={selectedRecallId}
        latestOperationId={latestOperationId}
        latestOperationDetail={latestOperationDetail}
        latestOperationStreamState={latestOperationStreamState}
        latestOperationError={latestOperationError}
        latestRestartVerification={latestRestartVerification}
        restartStrategy={restartStrategy}
        restartActionError={restartActionError}
        restartActionNotice={restartActionNotice}
        isRestartingAgent={isRestartingAgent}
        isVerifyingRestart={isVerifyingRestart}
        isLoadingAgentMemory={isLoadingAgentMemory}
        agentMemoryError={agentMemoryError}
        isLoadingAgentRecall={isLoadingAgentRecall}
        agentRecallError={agentRecallError}
        isLoadingAgentChangeState={isLoadingAgentChangeState}
        selectedAgentRevisionId={selectedAgentRevisionId}
        selectedAgentRevisionCompareMode={selectedAgentRevisionCompareMode}
        selectedAgentRevisionDetail={selectedAgentRevisionDetail}
        selectedAgentLiveRevisionDetail={selectedAgentLiveRevisionDetail}
        isLoadingAgentRevisionDetail={isLoadingAgentRevisionDetail}
        agentRevisionError={agentRevisionError}
        agentDraftError={agentDraftError}
        agentDraftNotice={agentDraftNotice}
        agentDraftModel={agentDraftModel}
        agentDraftWorkspace={agentDraftWorkspace}
        isSavingAgentDraft={isSavingAgentDraft}
        isValidatingAgentDraft={isValidatingAgentDraft}
        isDiffingAgentDraft={isDiffingAgentDraft}
        isApplyingAgentDraft={isApplyingAgentDraft}
        isRollingBackAgentDraft={isRollingBackAgentDraft}
        agentValidateResult={agentValidateResult}
        agentDiffResult={agentDiffResult}
        selectedSession={selectedSession}
        currentPendingRun={currentPendingRun}
        activeLiveOutput={activeLiveOutput}
        sessionStreamState={sessionStreamState}
        isCreatingSession={isCreatingSession}
        isSubmittingMessage={isSubmittingMessage}
        isAbortingRun={isAbortingRun}
        composerError={composerError}
        composerNotice={composerNotice}
        composerMessage={composerMessage}
        approvalScopeDraft={approvalScopeDraft}
        approvalNoteDraft={approvalNoteDraft}
        approvalActionError={approvalActionError}
        approvalActionNotice={approvalActionNotice}
        approvalBusySessionId={approvalBusySessionId}
        approvalBusyDecision={approvalBusyDecision}
        digestArchives={digestArchives}
        isLoadingDigestArchives={isLoadingDigestArchives}
        digestArchivesError={digestArchivesError}
        selectedDigestId={selectedDigestId}
        selectedDigestDetail={activeDigestDetail}
        isLoadingDigestDetail={isLoadingDigestDetail}
        digestDetailError={digestDetailError}
        memoryOverview={memoryOverview}
        isLoadingMemoryOverview={isLoadingMemoryOverview}
        memoryOverviewError={memoryOverviewError}
        memoryHealth={memoryHealth}
        isLoadingMemoryHealth={isLoadingMemoryHealth}
        memoryHealthError={memoryHealthError}
        pendingPromotions={pendingPromotions}
        isLoadingPendingPromotions={isLoadingPendingPromotions}
        pendingPromotionsError={pendingPromotionsError}
        reviewedPromotions={reviewedPromotions}
        isLoadingReviewedPromotions={isLoadingReviewedPromotions}
        reviewedPromotionsError={reviewedPromotionsError}
        selectedPromotionKey={selectedPromotionKey}
        selectedPromotionDetail={selectedPromotionDetail}
        isLoadingPromotionDetail={isLoadingPromotionDetail}
        promotionDetailError={promotionDetailError}
        promotionReviewError={promotionReviewError}
        promotionReviewNotice={promotionReviewNotice}
        promotionReviewBusyKey={promotionReviewBusyKey}
        memorySearchData={memorySearchData}
        memorySearchQuery={memorySearchQuery}
        isSearchingMemory={isSearchingMemory}
        memorySearchError={memorySearchError}
        auditEvents={auditEvents}
        auditPagination={auditPagination}
        auditKindFilter={auditKindFilter}
        auditResultFilter={auditResultFilter}
        auditTargetQuery={auditTargetQuery}
        logAgentFilter={logAgentFilter}
        operationEvents={operationEvents}
        operationPagination={operationPagination}
        operationTypeFilter={operationTypeFilter}
        operationStatusFilter={operationStatusFilter}
        operationQuery={operationQuery}
        selectedAuditEventKey={selectedAuditEventKey}
        selectedOperationId={selectedOperationId}
        selectedOperationDetail={selectedOperationDetail}
        selectedOperationStreamState={selectedOperationStreamState}
        selectedRevisionDetail={selectedRevisionDetail}
        isLoadingAuditPage={isLoadingAuditPage}
        isLoadingOperationPage={isLoadingOperationPage}
        isLoadingOperationDetail={isLoadingOperationDetail}
        isLoadingSelectedRevision={isLoadingSelectedRevision}
        operationDetailError={operationDetailError}
        selectedRevisionError={selectedRevisionError}
        auditDirectActionState={auditDirectActionState}
        operatorProfile={operatorProfile}
        operatorProfileError={operatorProfileError}
        operatorProfileNotice={operatorProfileNotice}
        operatorNameInput={operatorNameInput}
        isSavingOperatorProfile={isSavingOperatorProfile}
        restartTypeInput={restartTypeInput}
        restartServiceInput={restartServiceInput}
        restartCommandInput={restartCommandInput}
        restartTimeoutInput={restartTimeoutInput}
        isSavingRestartStrategy={isSavingRestartStrategy}
        restartStrategyError={restartStrategyError}
        restartStrategyNotice={restartStrategyNotice}
        approvalTemplates={approvalTemplates}
        approvalHistory={approvalHistory}
        approvalRules={approvalRules}
        archivedApprovalRules={archivedApprovalRules}
        isSavingApprovalSettings={isSavingApprovalSettings}
        approvalSettingsError={approvalSettingsError}
        approvalSettingsNotice={approvalSettingsNotice}
        cliPathSettings={cliPathSettings}
        cliPathInput={cliPathInput}
        isSavingCliPathSettings={isSavingCliPathSettings}
        cliPathSettingsError={cliPathSettingsError}
        cliPathSettingsNotice={cliPathSettingsNotice}
        settingGroups={settingGroups}
        onOpenQueue={() => setActiveView("queue")}
        onOpenAgents={() => setActiveView("agents")}
        onOpenTarget={openTarget}
        onOpenAudit={openAuditView}
        onOpenAgentDetail={openAgentDetail}
        onOpenTeamLane={(agentId: string) => {
          setSelectedTeamLaneId(agentId);
          setActiveView("team");
        }}
        onOpenTeamTask={(task) => {
          setSelectedTeamLaneId(task.agentId);
          setSelectedTeamTask({
            taskId: task.taskId,
            taskPath: task.taskPath,
            taskTitle: task.taskTitle,
            agentId: task.agentId,
            source: "lane"
          });
          setActiveView("team");
        }}
        onOpenSettings={() => setActiveView("settings")}
        onResolveSessionApproval={(
          session: (typeof sessions)[number],
          decision: "approved" | "rejected",
          overrides?: { scope?: string; note?: string }
        ) =>
          void handleResolveSessionApproval(session, decision, overrides)
        }
        onStatusFilterChange={setStatusFilter}
        onOpenAgentSession={openAgentSession}
        onTransitionQueueTaskState={(
          task: {
            taskId: string;
            taskPath: string;
            taskTitle: string;
            agentId: string;
          },
          state: QueueTaskState,
          note?: string
        ) => transitionQueueTaskState(task, state, note)}
        onSelectTeamTask={setSelectedTeamTask}
        onTransitionTeamTaskState={(state: QueueTaskState, note?: string) =>
          void handleTransitionTeamTaskState(state, note)
        }
        onSelectTeamLane={setSelectedTeamLaneId}
        onSelectTeamFocus={setSelectedTeamFocus}
        onSelectRecall={setSelectedRecallId}
        onRollbackAgent={(targetRevisionId?: string) =>
          void handleRollbackAgent(targetRevisionId)
        }
        onSelectRevision={setSelectedAgentRevisionId}
        onRevisionCompareModeChange={setSelectedAgentRevisionCompareMode}
        onAgentDraftModelChange={setAgentDraftModel}
        onAgentDraftWorkspaceChange={setAgentDraftWorkspace}
        onSaveAgentDraft={() => void handleSaveAgentDraft()}
        onValidateAgentDraft={() => void handleValidateAgentDraft()}
        onDiffAgentDraft={() => void handleDiffAgentDraft()}
        onApplyAgentDraft={() => void handleApplyAgentDraft()}
        onRestartAgent={(mode: "auto" | "manual") => void handleRestartAgent(mode)}
        onVerifyRestart={() => void handleVerifyRestart()}
        onSelectSession={(session: (typeof sessions)[number]) => {
          setSelectedSessionId(session.id);
          setSelectedAgentId(session.agentId);
        }}
        onRefreshSessions={() => void loadConsoleData({ refresh: true })}
        onStartNewSession={() => void handleStartNewSession()}
        onApprovalScopeChange={setApprovalScopeDraft}
        onApprovalNoteChange={setApprovalNoteDraft}
        onComposerMessageChange={setComposerMessage}
        onSendMessage={() => void handleSendMessage()}
        onAbortRun={() => void handleAbortRun()}
        onMemorySearchQueryChange={setMemorySearchQuery}
        onSearchMemory={() => void handleMemorySearch()}
        onSelectDigest={setSelectedDigestId}
        onRefreshDigests={() => void refreshDigestArchive({ preserveSelection: true })}
        onReviewPromotion={(
          promotionKey: string,
          decision: "approved" | "rejected",
          comment?: string
        ) =>
          void reviewPromotion({
            promotionKey,
            decision,
            ...(comment?.trim() ? { comment: comment.trim() } : {})
          }).catch(() => {
            // Error state is handled inside the memory console hook.
          })
        }
        onSelectPromotion={setSelectedPromotionKey}
        onResetSearch={() => {
          setMemorySearchQuery("");
          void handleMemorySearch("");
        }}
        onOpenMemoryActionTarget={openMemoryActionTarget}
        onAddApprovalTemplate={handleAddApprovalTemplate}
        onChangeApprovalTemplate={handleChangeApprovalTemplate}
        onRemoveApprovalTemplate={handleRemoveApprovalTemplate}
        onAddApprovalRule={handleAddApprovalRule}
        onChangeApprovalRule={handleChangeApprovalRule}
        onRemoveApprovalRule={handleRemoveApprovalRule}
        onArchiveApprovalRule={handleArchiveApprovalRule}
        onRestoreApprovalRule={handleRestoreApprovalRule}
        onDemoteApprovalRuleToGeneral={handleDemoteApprovalRuleToGeneral}
        onDeleteArchivedApprovalRule={handleDeleteArchivedApprovalRule}
        onAdoptApprovalRuleSuggestion={handleAdoptApprovalRuleSuggestion}
        onSaveApprovalSettings={() => void handleSaveApprovalSettings()}
        onCliPathChange={setCliPathInput}
        onSaveCliPathSettings={() => void handleSaveCliPathSettings()}
        onLogAgentFilterChange={setLogAgentFilter}
        onClearFilters={handleClearAuditFilters}
        onAuditKindFilterChange={setAuditKindFilter}
        onAuditResultFilterChange={setAuditResultFilter}
        onAuditTargetQueryChange={setAuditTargetQuery}
        onPrevAuditPage={goPrevAuditPage}
        onNextAuditPage={() => goNextAuditPage(auditPagination)}
        onSelectAuditEvent={handleSelectAuditEvent}
        onOperationTypeFilterChange={setOperationTypeFilter}
        onOperationStatusFilterChange={setOperationStatusFilter}
        onOperationQueryChange={setOperationQuery}
        onPrevOperationPage={goPrevOperationPage}
        onNextOperationPage={() => goNextOperationPage(operationPagination)}
        onSelectOperation={handleSelectOperation}
        onFocusAgentRecords={setLogAgentFilter}
        onFocusLinkedEvent={setSelectedAuditEventKey}
        onRetryValidateAgent={(agentId: string) =>
          void runAuditDirectAction("validate", agentId)
        }
        onRetryApplyAgent={(agentId: string) => void runAuditDirectAction("apply", agentId)}
        onRetryRestartAgent={(agentId: string) =>
          void runAuditDirectAction("restart", agentId)
        }
        onOperatorNameChange={setOperatorNameInput}
        onSaveOperatorProfile={() => void handleSaveOperatorProfile()}
        onRestartTypeChange={setRestartTypeInput}
        onRestartServiceChange={setRestartServiceInput}
        onRestartCommandChange={setRestartCommandInput}
        onRestartTimeoutChange={setRestartTimeoutInput}
        onSaveRestartStrategy={() => void handleSaveRestartStrategy()}
      />
    </ConsoleShell>
  );
}
