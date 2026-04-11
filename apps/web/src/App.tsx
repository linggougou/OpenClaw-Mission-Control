import { useEffect, useMemo, useState } from "react";
import {
  getDailyDigestArchive,
  getDailyDigestArchives
} from "./api";
import { viewMeta } from "./console-constants";
import { formatDateTimeLabel } from "./console-helpers";
import { ConsoleShell } from "./console-shell";
import { ConsoleTopbarActions } from "./console-topbar-actions";
import type {
  DailyDigestArchiveDetail,
  DailyDigestArchiveListItem,
  ProductViewKey
} from "./console-types";
import { useMemoryConsole } from "./hooks/use-memory-console";
import { ConsoleStageView } from "./views/console-stage-view";

function formatTopbarTime(value?: string | null) {
  if (!value) {
    return "等待同步";
  }

  return formatDateTimeLabel(value);
}

export default function App() {
  const [activeView, setActiveView] = useState<ProductViewKey>("today");
  const [digestArchives, setDigestArchives] = useState<DailyDigestArchiveListItem[]>([]);
  const [isLoadingDigestArchives, setIsLoadingDigestArchives] = useState(false);
  const [digestArchivesError, setDigestArchivesError] = useState<string | null>(null);
  const [selectedDigestId, setSelectedDigestId] = useState<string | null>(null);
  const [selectedDigestDetail, setSelectedDigestDetail] =
    useState<DailyDigestArchiveDetail | null>(null);
  const [isLoadingDigestDetail, setIsLoadingDigestDetail] = useState(false);
  const [digestDetailError, setDigestDetailError] = useState<string | null>(null);
  const {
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
  } = useMemoryConsole({
    activeView
  });

  const activeDigestDetail = useMemo(
    () =>
      selectedDigestDetail?.id === selectedDigestId
        ? selectedDigestDetail
        : null,
    [selectedDigestDetail, selectedDigestId]
  );

  async function refreshDigestArchive(options?: { preserveSelection?: boolean }) {
    setIsLoadingDigestArchives(true);
    setDigestArchivesError(null);

    try {
      const data = await getDailyDigestArchives();
      setDigestArchives(data.items);

      const nextSelectedDigestId =
        options?.preserveSelection &&
        selectedDigestId &&
        data.items.some((item) => item.id === selectedDigestId)
          ? selectedDigestId
          : (data.items[0]?.id ?? null);

      setSelectedDigestId(nextSelectedDigestId);
    } catch (error) {
      setDigestArchivesError(
        error instanceof Error ? error.message : "读取日报归档列表失败。"
      );
    } finally {
      setIsLoadingDigestArchives(false);
    }
  }

  useEffect(() => {
    void refreshDigestArchive();
  }, []);

  useEffect(() => {
    if (selectedDigestId || digestArchives.length === 0) {
      return;
    }

    setSelectedDigestId(digestArchives[0]?.id ?? null);
  }, [digestArchives, selectedDigestId]);

  useEffect(() => {
    if (!selectedDigestId) {
      setSelectedDigestDetail(null);
      setDigestDetailError(null);
      return;
    }

    let cancelled = false;
    setIsLoadingDigestDetail(true);
    setDigestDetailError(null);
    setSelectedDigestDetail((current) =>
      current?.id === selectedDigestId ? current : null
    );

    void getDailyDigestArchive(selectedDigestId)
      .then((data) => {
        if (cancelled) {
          return;
        }

        setSelectedDigestDetail({
          ...data,
          references: data.references ?? []
        });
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
  }, [selectedDigestId]);

  const topbarMeta = viewMeta[activeView];
  const isDigestView = activeView === "today" || activeView === "archive";
  const readingFocusCount = activeDigestDetail?.keyTopics.length ?? 0;
  const archiveCount = digestArchives.length;
  const searchSignalCount =
    memoryOverview?.counts.recalls ??
    memorySearchData?.items.length ??
    0;
  const topbarSyncLabel = isDigestView
    ? isLoadingDigestArchives || isLoadingDigestDetail
      ? "归档读取中"
      : digestArchivesError || digestDetailError
        ? "归档读取异常"
        : `已归档 ${digestArchives.length} 期`
    : activeView === "search"
      ? isSearchingMemory
        ? "检索更新中"
        : memorySearchError
          ? "检索异常"
          : "检索已就绪"
      : memoryOverviewError || memoryHealthError
        ? "接线异常"
        : "接线已同步";
  const topbarSyncTone = isDigestView
    ? digestArchivesError || digestDetailError
      ? "error"
      : isLoadingDigestArchives || isLoadingDigestDetail
        ? "busy"
        : "ready"
    : activeView === "search"
      ? memorySearchError
        ? "error"
        : isSearchingMemory
          ? "busy"
          : "ready"
      : memoryOverviewError || memoryHealthError
        ? "error"
        : "ready";
  const topbarSyncTime = isDigestView
    ? formatTopbarTime(activeDigestDetail?.publishedAt)
    : activeView === "search"
      ? formatTopbarTime(memorySearchData?.items[0]?.updatedAt ?? null)
      : formatTopbarTime(memoryHealth?.checkedAt ?? null);
  const refreshDisabled = isDigestView
    ? isLoadingDigestArchives || isLoadingDigestDetail
    : isSearchingMemory;
  const refreshLabel = isDigestView ? "刷新归档" : "刷新接线";

  const handleTopbarRefresh = () => {
    if (isDigestView) {
      void refreshDigestArchive({ preserveSelection: true });
      return;
    }

    void refreshDocsMemory();

    if (activeView === "search") {
      void handleMemorySearch(memorySearchQuery);
    }
  };

  const handleOpenArchive = () => {
    if (!selectedDigestId && digestArchives[0]) {
      setSelectedDigestId(digestArchives[0].id);
    }

    setActiveView("archive");
  };

  const handleOpenToday = () => {
    setActiveView("today");
  };

  const handleOpenSearch = (query?: string) => {
    const nextQuery = query?.trim() ?? "";
    setMemorySearchQuery(nextQuery);
    setActiveView("search");

    void handleMemorySearch(nextQuery);
  };

  return (
    <ConsoleShell
      activeView={activeView}
      readingFocusCount={readingFocusCount}
      archiveCount={archiveCount}
      searchSignalCount={searchSignalCount}
      topbarEyebrow={topbarMeta.eyebrow}
      topbarTitle={topbarMeta.title}
      topbarDescription={topbarMeta.description}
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
          setActiveView={setActiveView}
          setMemorySearchQuery={setMemorySearchQuery}
          onSearchMemoryReset={() => void handleMemorySearch("")}
          onRefreshDocsMemory={() => void refreshDocsMemory()}
          onOpenArchive={handleOpenArchive}
        />
      }
    >
      <ConsoleStageView
        activeView={activeView}
        isBootstrapping={false}
        digestArchives={digestArchives}
        isLoadingDigestArchives={isLoadingDigestArchives}
        digestArchivesError={digestArchivesError}
        selectedDigestId={selectedDigestId}
        selectedDigestDetail={activeDigestDetail}
        isLoadingDigestDetail={isLoadingDigestDetail}
        digestDetailError={digestDetailError}
        memoryOverview={memoryOverview}
        memoryHealth={memoryHealth}
        memorySearchData={memorySearchData}
        memorySearchQuery={memorySearchQuery}
        isSearchingMemory={isSearchingMemory}
        memorySearchError={memorySearchError}
        onOpenArchive={handleOpenArchive}
        onOpenToday={handleOpenToday}
        onOpenSearch={handleOpenSearch}
        onSelectDigest={setSelectedDigestId}
        onRefreshDigests={() => void refreshDigestArchive({ preserveSelection: true })}
        onRefreshDocsMemory={() => void refreshDocsMemory()}
        onMemorySearchQueryChange={setMemorySearchQuery}
        onSearchMemory={(query?: string) => void handleMemorySearch(query)}
        onResetSearch={() => {
          setMemorySearchQuery("");
          void handleMemorySearch("");
        }}
      />
    </ConsoleShell>
  );
}
