import {
  type AgentMemoryView,
  type MemoryHealth,
  type MemoryOverview,
  type MemoryPromotionDetail,
  type MemoryPromotionListData,
  type MemoryPromotionReviewResult,
  type MemoryRecallDetail,
  type MemorySearchData
} from "@openclaw-mission-control/shared";
import { useEffect, useState } from "react";
import {
  getAgentMemory as requestGetAgentMemory,
  getMemoryHealth as requestGetMemoryHealth,
  getMemoryPromotionDetail as requestGetMemoryPromotionDetail,
  getMemoryOverview as requestGetMemoryOverview,
  getPendingMemoryPromotions as requestGetPendingMemoryPromotions,
  getMemoryRecall as requestGetMemoryRecall,
  getReviewedMemoryPromotions as requestGetReviewedMemoryPromotions,
  reviewMemoryPromotion as requestReviewMemoryPromotion,
  searchMemory as requestSearchMemory
} from "../api";
import type { ViewKey } from "../console-types";

type UseMemoryConsoleOptions = {
  activeView: ViewKey;
};

export function useMemoryConsole({ activeView }: UseMemoryConsoleOptions) {
  const [agentMemory, setAgentMemory] = useState<AgentMemoryView | null>(null);
  const [isLoadingAgentMemory, setIsLoadingAgentMemory] = useState(false);
  const [agentMemoryError, setAgentMemoryError] = useState<string | null>(null);
  const [selectedRecallId, setSelectedRecallId] = useState<string | null>(null);
  const [agentRecallDetail, setAgentRecallDetail] =
    useState<MemoryRecallDetail | null>(null);
  const [isLoadingAgentRecall, setIsLoadingAgentRecall] = useState(false);
  const [agentRecallError, setAgentRecallError] = useState<string | null>(null);
  const [memoryOverview, setMemoryOverview] = useState<MemoryOverview | null>(null);
  const [isLoadingMemoryOverview, setIsLoadingMemoryOverview] = useState(false);
  const [memoryOverviewError, setMemoryOverviewError] = useState<string | null>(null);
  const [memoryHealth, setMemoryHealth] = useState<MemoryHealth | null>(null);
  const [isLoadingMemoryHealth, setIsLoadingMemoryHealth] = useState(false);
  const [memoryHealthError, setMemoryHealthError] = useState<string | null>(null);
  const [memorySearchQuery, setMemorySearchQuery] = useState("");
  const [memorySearchData, setMemorySearchData] = useState<MemorySearchData | null>(
    null
  );
  const [isSearchingMemory, setIsSearchingMemory] = useState(false);
  const [memorySearchError, setMemorySearchError] = useState<string | null>(null);
  const [pendingPromotions, setPendingPromotions] =
    useState<MemoryPromotionListData | null>(null);
  const [isLoadingPendingPromotions, setIsLoadingPendingPromotions] = useState(false);
  const [pendingPromotionsError, setPendingPromotionsError] = useState<string | null>(
    null
  );
  const [reviewedPromotions, setReviewedPromotions] =
    useState<MemoryPromotionListData | null>(null);
  const [isLoadingReviewedPromotions, setIsLoadingReviewedPromotions] = useState(false);
  const [reviewedPromotionsError, setReviewedPromotionsError] = useState<string | null>(
    null
  );
  const [selectedPromotionKey, setSelectedPromotionKey] = useState<string | null>(
    null
  );
  const [selectedPromotionDetail, setSelectedPromotionDetail] =
    useState<MemoryPromotionDetail | null>(null);
  const [isLoadingPromotionDetail, setIsLoadingPromotionDetail] = useState(false);
  const [promotionDetailError, setPromotionDetailError] = useState<string | null>(null);
  const [promotionReviewError, setPromotionReviewError] = useState<string | null>(null);
  const [promotionReviewNotice, setPromotionReviewNotice] = useState<string | null>(null);
  const [promotionReviewBusyKey, setPromotionReviewBusyKey] = useState<string | null>(
    null
  );

  async function loadAgentMemoryView(
    agentId: string,
    options?: { silent?: boolean }
  ) {
    if (!options?.silent) {
      setIsLoadingAgentMemory(true);
    }

    try {
      const memory = await requestGetAgentMemory(agentId);
      setAgentMemory(memory);
      setSelectedRecallId((current) =>
        current && memory.recentRecalls.some((item) => item.recallId === current)
          ? current
          : memory.recentRecalls[0]?.recallId ?? null
      );
      return memory;
    } finally {
      if (!options?.silent) {
        setIsLoadingAgentMemory(false);
      }
    }
  }

  async function loadAgentRecallDetail(
    recallId: string,
    options?: { silent?: boolean }
  ) {
    if (!options?.silent) {
      setIsLoadingAgentRecall(true);
    }

    try {
      const recall = await requestGetMemoryRecall(recallId);
      setAgentRecallDetail(recall);
      return recall;
    } finally {
      if (!options?.silent) {
        setIsLoadingAgentRecall(false);
      }
    }
  }

  async function loadMemoryOverview(options?: { silent?: boolean }) {
    if (!options?.silent) {
      setIsLoadingMemoryOverview(true);
    }

    try {
      const overview = await requestGetMemoryOverview();
      setMemoryOverview(overview);
      return overview;
    } finally {
      if (!options?.silent) {
        setIsLoadingMemoryOverview(false);
      }
    }
  }

  async function loadMemoryHealth(options?: { silent?: boolean }) {
    if (!options?.silent) {
      setIsLoadingMemoryHealth(true);
    }

    try {
      const health = await requestGetMemoryHealth();
      setMemoryHealth(health);
      return health;
    } finally {
      if (!options?.silent) {
        setIsLoadingMemoryHealth(false);
      }
    }
  }

  async function runMemorySearch(
    query: string,
    options?: { silent?: boolean }
  ) {
    if (!options?.silent) {
      setIsSearchingMemory(true);
    }

    try {
      const results = await requestSearchMemory(query);
      setMemorySearchData(results);
      return results;
    } finally {
      if (!options?.silent) {
        setIsSearchingMemory(false);
      }
    }
  }

  async function loadPendingPromotions(options?: { silent?: boolean }) {
    if (!options?.silent) {
      setIsLoadingPendingPromotions(true);
    }

    try {
      const data = await requestGetPendingMemoryPromotions({ limit: 12 });
      setPendingPromotions(data);
      return data;
    } finally {
      if (!options?.silent) {
        setIsLoadingPendingPromotions(false);
      }
    }
  }

  async function loadReviewedPromotions(options?: { silent?: boolean }) {
    if (!options?.silent) {
      setIsLoadingReviewedPromotions(true);
    }

    try {
      const data = await requestGetReviewedMemoryPromotions({ limit: 16 });
      setReviewedPromotions(data);
      setSelectedPromotionKey((current) =>
        current && data.items.some((item) => item.promotionKey === current)
          ? current
          : data.items[0]?.promotionKey ?? null
      );
      return data;
    } finally {
      if (!options?.silent) {
        setIsLoadingReviewedPromotions(false);
      }
    }
  }

  async function loadPromotionDetail(
    promotionKey: string,
    options?: { silent?: boolean }
  ) {
    if (!options?.silent) {
      setIsLoadingPromotionDetail(true);
    }

    try {
      const detail = await requestGetMemoryPromotionDetail(promotionKey);
      setSelectedPromotionDetail(detail);
      return detail;
    } finally {
      if (!options?.silent) {
        setIsLoadingPromotionDetail(false);
      }
    }
  }

  async function reviewPromotion(input: {
    promotionKey: string;
    decision: "approved" | "rejected";
    comment?: string;
  }) {
    setPromotionReviewError(null);
    setPromotionReviewNotice(null);
    setPromotionReviewBusyKey(input.promotionKey);

    try {
      const result = await requestReviewMemoryPromotion(input.promotionKey, {
        decision: input.decision,
        ...(input.comment?.trim() ? { comment: input.comment.trim() } : {})
      });
      setPromotionReviewNotice(
        result.outcome === "updated"
          ? `已${input.decision === "approved" ? "批准" : "驳回"} ${result.promotionKey}。`
          : result.outcome === "noop"
            ? `${result.promotionKey} 已经是当前审核结果。`
            : `${result.promotionKey} 已被其他审核动作更新，当前结果未覆盖。`
      );
      setSelectedPromotionKey(result.promotionKey);
      await Promise.allSettled([
        loadPendingPromotions({ silent: true }),
        loadReviewedPromotions({ silent: true }),
        loadMemoryOverview({ silent: true })
      ]);
      return result as MemoryPromotionReviewResult;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "写入 promotion 审核结果失败。";
      setPromotionReviewError(message);
      throw error;
    } finally {
      setPromotionReviewBusyKey(null);
    }
  }

  async function handleMemorySearch(query = memorySearchQuery) {
    setMemorySearchError(null);

    try {
      await runMemorySearch(query);
    } catch (error) {
      setMemorySearchError(
        error instanceof Error ? error.message : "执行记忆搜索失败。"
      );
    }
  }

  async function refreshDocsMemory() {
    setMemoryOverviewError(null);
    setMemoryHealthError(null);
    setPendingPromotionsError(null);
    setReviewedPromotionsError(null);
    setPromotionDetailError(null);

    const providerMode =
      reviewedPromotions?.providerMode ??
      memoryOverview?.providerMode ??
      memoryHealth?.providerMode ??
      null;

    await Promise.allSettled([
      loadMemoryOverview().catch((error) => {
        setMemoryOverviewError(
          error instanceof Error ? error.message : "读取记忆总览失败。"
        );
      }),
      loadMemoryHealth().catch((error) => {
        setMemoryHealthError(
          error instanceof Error ? error.message : "读取记忆健康探针失败。"
        );
      }),
      loadPendingPromotions().catch((error) => {
        setPendingPromotionsError(
          error instanceof Error ? error.message : "读取待审核 promotion 失败。"
        );
      }),
      loadReviewedPromotions().catch((error) => {
        setReviewedPromotionsError(
          error instanceof Error ? error.message : "读取已审核 promotion 历史失败。"
        );
      }),
      ...(selectedPromotionKey && providerMode === "remote_hub"
        ? [
            loadPromotionDetail(selectedPromotionKey).catch((error) => {
              setPromotionDetailError(
                error instanceof Error ? error.message : "读取 promotion 详情失败。"
              );
            })
          ]
        : [])
    ]);
  }

  function resetAgentMemoryContext() {
    setAgentMemory(null);
    setAgentMemoryError(null);
    setSelectedRecallId(null);
    setAgentRecallDetail(null);
    setAgentRecallError(null);
  }

  useEffect(() => {
    if (activeView !== "docs-memory" && activeView !== "team") {
      return;
    }

    setMemoryOverviewError(null);
    setMemoryHealthError(null);
    setMemorySearchError(null);
    setPendingPromotionsError(null);
    setReviewedPromotionsError(null);

    if (!memoryOverview) {
      void loadMemoryOverview().catch((error) => {
        setMemoryOverviewError(
          error instanceof Error ? error.message : "读取记忆总览失败。"
        );
      });
    }

    if (!memoryHealth) {
      void loadMemoryHealth().catch((error) => {
        setMemoryHealthError(
          error instanceof Error ? error.message : "读取记忆健康探针失败。"
        );
      });
    }

    if (!memorySearchData) {
      void runMemorySearch("", { silent: true }).catch((error) => {
        setMemorySearchError(
          error instanceof Error ? error.message : "读取初始记忆搜索结果失败。"
        );
      });
    }

    if (!pendingPromotions) {
      void loadPendingPromotions({ silent: true }).catch((error) => {
        setPendingPromotionsError(
          error instanceof Error ? error.message : "读取待审核 promotion 失败。"
        );
      });
    }

    if (!reviewedPromotions) {
      void loadReviewedPromotions({ silent: true }).catch((error) => {
        setReviewedPromotionsError(
          error instanceof Error ? error.message : "读取已审核 promotion 历史失败。"
        );
      });
    }
  }, [activeView]);

  useEffect(() => {
    if (!selectedRecallId) {
      setAgentRecallDetail(null);
      setAgentRecallError(null);
      return;
    }

    setAgentRecallError(null);

    void loadAgentRecallDetail(selectedRecallId).catch((error) => {
      setAgentRecallError(
        error instanceof Error ? error.message : "读取召回解释失败。"
      );
    });
  }, [selectedRecallId]);

  useEffect(() => {
    if (activeView !== "docs-memory" && activeView !== "team") {
      return;
    }

    if (!selectedPromotionKey) {
      setSelectedPromotionDetail(null);
      setPromotionDetailError(null);
      return;
    }

    const providerMode =
      reviewedPromotions?.providerMode ??
      memoryOverview?.providerMode ??
      memoryHealth?.providerMode ??
      null;

    if (providerMode === "local_projection") {
      setSelectedPromotionDetail(null);
      setPromotionDetailError(
        "当前处于 Local Projection，单条 promotion detail / provenance 需要接入 Remote Hub 才能查看。"
      );
      return;
    }

    setPromotionDetailError(null);
    setSelectedPromotionDetail((current) =>
      current?.promotionKey === selectedPromotionKey ? current : null
    );

    void loadPromotionDetail(selectedPromotionKey).catch((error) => {
      setPromotionDetailError(
        error instanceof Error ? error.message : "读取 promotion 详情失败。"
      );
    });
  }, [
    activeView,
    selectedPromotionKey,
    reviewedPromotions?.providerMode,
    memoryOverview?.providerMode,
    memoryHealth?.providerMode
  ]);

  return {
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
    loadPendingPromotions,
    loadReviewedPromotions,
    loadPromotionDetail,
    runMemorySearch,
    handleMemorySearch,
    reviewPromotion,
    refreshDocsMemory,
    resetAgentMemoryContext
  };
}
