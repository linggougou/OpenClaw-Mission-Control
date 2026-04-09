import { ToneChip } from "../console-chips";
import type {
  DailyDigestArchiveListItem
} from "../console-types";
import type { MemorySearchData } from "@openclaw-mission-control/shared";

type SearchHubViewProps = {
  digestArchives: DailyDigestArchiveListItem[];
  memorySearchData: MemorySearchData | null;
  memorySearchQuery: string;
  isSearchingMemory: boolean;
  memorySearchError: string | null;
  onMemorySearchQueryChange: (value: string) => void;
  onSearchMemory: (query?: string) => void;
  onResetSearch: () => void;
  onSelectDigest: (digestId: string) => void;
  onOpenArchive: () => void;
};

export function SearchHubView({
  digestArchives,
  memorySearchData,
  memorySearchQuery,
  isSearchingMemory,
  memorySearchError,
  onMemorySearchQueryChange,
  onSearchMemory,
  onResetSearch,
  onSelectDigest,
  onOpenArchive
}: SearchHubViewProps) {
  const normalizedQuery = memorySearchQuery.trim().toLowerCase();
  const archiveMatches =
    normalizedQuery.length === 0
      ? digestArchives.slice(0, 5)
      : digestArchives.filter((item) =>
          [
            item.title,
            item.summary,
            item.editionLabel,
            item.sourceLabels.join(" ")
          ]
            .join(" ")
            .toLowerCase()
            .includes(normalizedQuery)
        );
  const searchItems = memorySearchData?.items ?? [];

  return (
    <div className="view-stack">
      <section className="panel-card search-hero">
        <div className="panel-header">
          <div>
            <p className="eyebrow">SEARCH HUB</p>
            <h2 className="search-hero-title">检索</h2>
            <p className="panel-copy">搜索记忆与归档，把需要的内容重新找回来。</p>
          </div>
          <div className="inline-group">
            <ToneChip tone="teal" label={`${archiveMatches.length} 条归档结果`} />
            <ToneChip tone="dark" label={`${searchItems.length} 条记忆结果`} />
          </div>
        </div>
        <div className="search-toolbar">
          <input
            className="text-input search-input"
            onChange={(event) => onMemorySearchQueryChange(event.target.value)}
            placeholder="输入主题、来源、对象或关键词"
            value={memorySearchQuery}
          />
          <button
            className="action-button primary"
            onClick={() => onSearchMemory(memorySearchQuery)}
            type="button"
          >
            {isSearchingMemory ? "检索中..." : "开始检索"}
          </button>
          <button className="action-button secondary" onClick={onResetSearch} type="button">
            清空
          </button>
        </div>
        {memorySearchError ? <div className="composer-banner error">{memorySearchError}</div> : null}
      </section>

      <section className="card-grid two search-results-grid">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">归档命中</p>
              <p className="panel-copy">按标题、摘要、来源和期次筛出最相关的晨报。</p>
            </div>
          </div>
          {archiveMatches.length > 0 ? (
            <div className="list dense">
              {archiveMatches.map((item) => (
                <button
                  key={item.id}
                  className="list-item clickable"
                  onClick={() => {
                    onSelectDigest(item.id);
                    onOpenArchive();
                  }}
                  type="button"
                >
                  <div className="list-head">
                    <div className="list-title">{item.title}</div>
                    <ToneChip tone="dark" label={item.editionLabel} />
                  </div>
                  <div className="list-copy">{item.summary}</div>
                </button>
              ))}
            </div>
          ) : (
            <div className="empty-note">当前没有命中归档，换个关键词试试。</div>
          )}
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">记忆命中</p>
              <p className="panel-copy">如果已有记忆召回，会在这里作为补充线索展示。</p>
            </div>
          </div>
          {searchItems.length > 0 ? (
            <div className="list dense">
              {searchItems.map((item) => (
                <div key={item.itemId} className="list-item">
                  <div className="list-head">
                    <div className="list-title">{item.title}</div>
                    <ToneChip tone="teal" label={`${item.score.toFixed(2)} 分`} />
                  </div>
                  <div className="list-copy">{item.summary}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-note">当前没有记忆命中，归档结果会优先承担检索入口。</div>
          )}
        </article>
      </section>
    </div>
  );
}
