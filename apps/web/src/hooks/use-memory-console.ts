import type {
  MemoryHealth,
  MemoryOverview,
  MemorySearchData
} from "@openclaw-mission-control/shared";
import { useEffect, useState } from "react";
import {
  getMemoryHealth as requestGetMemoryHealth,
  getMemoryOverview as requestGetMemoryOverview,
  searchMemory as requestSearchMemory
} from "../api";
import type { ProductViewKey } from "../console-types";

type UseMemoryConsoleOptions = {
  activeView: ProductViewKey;
};

export function useMemoryConsole({ activeView }: UseMemoryConsoleOptions) {
  const [memoryOverview, setMemoryOverview] = useState<MemoryOverview | null>(null);
  const [memoryOverviewError, setMemoryOverviewError] = useState<string | null>(null);
  const [memoryHealth, setMemoryHealth] = useState<MemoryHealth | null>(null);
  const [memoryHealthError, setMemoryHealthError] = useState<string | null>(null);
  const [memorySearchQuery, setMemorySearchQuery] = useState("");
  const [memorySearchData, setMemorySearchData] = useState<MemorySearchData | null>(
    null
  );
  const [isSearchingMemory, setIsSearchingMemory] = useState(false);
  const [memorySearchError, setMemorySearchError] = useState<string | null>(null);

  async function loadMemoryOverview() {
    const overview = await requestGetMemoryOverview();
    setMemoryOverview(overview);
    return overview;
  }

  async function loadMemoryHealth() {
    const health = await requestGetMemoryHealth();
    setMemoryHealth(health);
    return health;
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
      })
    ]);
  }

  useEffect(() => {
    if (activeView !== "search" && activeView !== "system") {
      return;
    }

    setMemoryOverviewError(null);
    setMemoryHealthError(null);
    setMemorySearchError(null);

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

    if (activeView === "search" && !memorySearchData) {
      void runMemorySearch("", { silent: true }).catch((error) => {
        setMemorySearchError(
          error instanceof Error ? error.message : "读取初始记忆搜索结果失败。"
        );
      });
    }
  }, [activeView]);

  return {
    memoryOverview,
    memoryOverviewError,
    memoryHealth,
    memoryHealthError,
    memorySearchQuery,
    setMemorySearchQuery,
    memorySearchData,
    isSearchingMemory,
    memorySearchError,
    handleMemorySearch,
    refreshDocsMemory
  };
}
