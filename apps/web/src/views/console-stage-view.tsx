import { lazy, Suspense } from "react";
import type {
  MemoryHealth,
  MemoryOverview,
  MemorySearchData
} from "@openclaw-mission-control/shared";
import { ToneChip } from "../console-chips";
import type {
  DailyDigestArchiveDetail,
  DailyDigestArchiveListItem,
  ProductViewKey
} from "../console-types";
import { SearchHubView } from "./search-hub-view";
import { SystemHubView } from "./system-hub-view";
import { TodayReadingView } from "./today-reading-view";

const LazyDailyDigestView = lazy(() =>
  import("./daily-digest-view").then((module) => ({ default: module.DailyDigestView }))
);

type ConsoleStageViewProps = {
  activeView: ProductViewKey;
  isBootstrapping: boolean;
  digestArchives: DailyDigestArchiveListItem[];
  isLoadingDigestArchives: boolean;
  digestArchivesError: string | null;
  selectedDigestId: string | null;
  selectedDigestDetail: DailyDigestArchiveDetail | null;
  isLoadingDigestDetail: boolean;
  digestDetailError: string | null;
  memoryOverview: MemoryOverview | null;
  memoryHealth: MemoryHealth | null;
  memorySearchData: MemorySearchData | null;
  memorySearchQuery: string;
  isSearchingMemory: boolean;
  memorySearchError: string | null;
  onOpenArchive: () => void;
  onOpenToday: () => void;
  onOpenSearch: (query?: string) => void;
  onSelectDigest: (digestId: string) => void;
  onRefreshDigests: () => void;
  onRefreshDocsMemory: () => void;
  onMemorySearchQueryChange: (value: string) => void;
  onSearchMemory: (query?: string) => void;
  onResetSearch: () => void;
};

function DataStateView({
  title,
  copy,
  actionLabel
}: {
  title: string;
  copy: string;
  actionLabel?: string;
}) {
  return (
    <div className="view-stack">
      <section className="panel-card emphasis-card notice-card">
        <div className="panel-header">
          <div>
            <p className="panel-title">{title}</p>
            <p className="panel-copy">{copy}</p>
          </div>
          {actionLabel ? <ToneChip tone="amber" label={actionLabel} /> : null}
        </div>
      </section>
    </div>
  );
}

export function ConsoleStageView(props: ConsoleStageViewProps) {
  if (props.isBootstrapping) {
    return (
      <DataStateView
        title="正在同步阅读中枢数据"
        copy="正在读取今日晨报、归档目录、检索接线和接入概览。"
        actionLabel="同步中"
      />
    );
  }

  switch (props.activeView) {
    case "today":
      return (
        <TodayReadingView
          digestArchives={props.digestArchives}
          selectedDigestDetail={props.selectedDigestDetail}
          isLoadingDigestDetail={props.isLoadingDigestDetail}
          digestDetailError={props.digestDetailError}
          onSelectDigest={props.onSelectDigest}
          onOpenArchive={props.onOpenArchive}
        />
      );
    case "archive":
      return (
        <Suspense
          fallback={
            <DataStateView
              title="正在加载归档"
              copy="归档目录和正文分开读取，先把阅读结构搭起来。"
              actionLabel="加载中"
            />
          }
        >
          <LazyDailyDigestView
            digestArchives={props.digestArchives}
            isLoadingDigestArchives={props.isLoadingDigestArchives}
            digestArchivesError={props.digestArchivesError}
            selectedDigestId={props.selectedDigestId}
            selectedDigestDetail={props.selectedDigestDetail}
            isLoadingDigestDetail={props.isLoadingDigestDetail}
            digestDetailError={props.digestDetailError}
            onOpenToday={props.onOpenToday}
            onOpenSearch={props.onOpenSearch}
            onSelectDigest={props.onSelectDigest}
            onRefreshDigests={props.onRefreshDigests}
          />
        </Suspense>
      );
    case "search":
      return (
        <SearchHubView
          digestArchives={props.digestArchives}
          memorySearchData={props.memorySearchData}
          memorySearchQuery={props.memorySearchQuery}
          isSearchingMemory={props.isSearchingMemory}
          memorySearchError={props.memorySearchError}
          onMemorySearchQueryChange={props.onMemorySearchQueryChange}
          onSearchMemory={props.onSearchMemory}
          onResetSearch={props.onResetSearch}
          onSelectDigest={props.onSelectDigest}
          onOpenArchive={props.onOpenArchive}
        />
      );
    case "system":
      return (
        <SystemHubView
          digestArchives={props.digestArchives}
          digestArchivesError={props.digestArchivesError}
          memoryOverview={props.memoryOverview}
          memoryHealth={props.memoryHealth}
          onRefreshDigests={props.onRefreshDigests}
          onRefreshDocsMemory={props.onRefreshDocsMemory}
        />
      );
  }
}
