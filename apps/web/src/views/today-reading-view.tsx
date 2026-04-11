import { ToneChip } from "../console-chips";
import { formatDateTimeLabel } from "../console-helpers";
import type {
  DailyDigestArchiveDetail,
  DailyDigestArchiveListItem
} from "../console-types";

type TodayReadingViewProps = {
  digestArchives: DailyDigestArchiveListItem[];
  selectedDigestDetail: DailyDigestArchiveDetail | null;
  isLoadingDigestDetail: boolean;
  digestDetailError: string | null;
  onSelectDigest: (digestId: string) => void;
  onOpenArchive: () => void;
};

type ReadingSignal = {
  label: string;
  count: number;
};

function buildReadingSignals(
  items: DailyDigestArchiveListItem[],
  selector: (item: DailyDigestArchiveListItem) => string[]
) {
  const counts = new Map<string, number>();

  for (const item of items) {
    for (const value of selector(item)) {
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .map(([label, count]) => ({ label, count } satisfies ReadingSignal))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label))
    .slice(0, 6);
}

export function TodayReadingView({
  digestArchives,
  selectedDigestDetail,
  isLoadingDigestDetail,
  digestDetailError,
  onSelectDigest,
  onOpenArchive
}: TodayReadingViewProps) {
  const focusWindow = digestArchives.slice(0, 4);
  const readingQueue = digestArchives
    .filter((item) => item.id !== selectedDigestDetail?.id)
    .slice(0, 3);
  const keyTopics = selectedDigestDetail?.keyTopics.slice(0, 3) ?? [];
  const topicSignals = buildReadingSignals(focusWindow, (item) => item.keyTopics);
  const sourceSignals = buildReadingSignals(focusWindow, (item) => item.sourceLabels);
  const primarySources =
    selectedDigestDetail?.sourceLabels.slice(0, 2).join(" / ") ?? "等待来源";

  return (
    <div className="view-stack">
      <section className="panel-card reading-home-hero">
        <div className="panel-header">
          <div>
            <p className="eyebrow">TODAY&apos;S EDITION</p>
            <h2 className="reading-home-title">今天先读什么</h2>
            <p className="panel-copy">
              先把今天最值得读的一期晨报铺开，再决定要不要继续追踪历史线索。
            </p>
            <p className="panel-title reading-static-title">今日头版</p>
            {selectedDigestDetail ? (
              <div className="reading-home-ledger">
                <span>{selectedDigestDetail.dateline}</span>
                <span>{selectedDigestDetail.editionLabel}</span>
                <span>{selectedDigestDetail.readingTimeMinutes} 分钟晨读</span>
                <span>{primarySources}</span>
              </div>
            ) : null}
          </div>
          <div className="inline-group">
            <ToneChip tone="teal" label={selectedDigestDetail ? "今日推荐" : "等待归档"} />
            <ToneChip tone="dark" label={`${digestArchives.length} 期可翻`} />
          </div>
        </div>

        {digestDetailError ? <div className="composer-banner error">{digestDetailError}</div> : null}

        {isLoadingDigestDetail && !selectedDigestDetail ? (
          <div className="empty-note">正在铺开今天的晨读版面。</div>
        ) : selectedDigestDetail ? (
          <div className="reading-home-feature">
            <div className="reading-feature-main">
              <p className="reading-feature-label">头版导读</p>
              <p className="reading-feature-kicker">{selectedDigestDetail.dateline}</p>
              <h3>{selectedDigestDetail.title}</h3>
              <p className="reading-feature-summary">{selectedDigestDetail.summary}</p>
              <div className="digest-card-footer">
                <span>{formatDateTimeLabel(selectedDigestDetail.publishedAt)}</span>
                <span>{selectedDigestDetail.editionLabel}</span>
                <span>{selectedDigestDetail.readingTimeMinutes} 分钟</span>
              </div>
              {keyTopics.length > 0 ? (
                <div className="reading-brief-grid">
                  {keyTopics.map((topic, index) => (
                    <div key={topic} className="reading-brief-item">
                      <span>{String(index + 1).padStart(2, "0")}</span>
                      <strong>{topic}</strong>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="reading-feature-aside">
              <div className="reading-focus-card">
                <p className="reading-feature-label">阅读动作</p>
                <p className="reading-focus-copy">先读正文主版，再决定是否继续回翻历史期次。</p>
                <div className="reading-focus-meta">
                  <span>{selectedDigestDetail.readingTimeMinutes} 分钟</span>
                  <span>{selectedDigestDetail.sources.length} 个来源</span>
                  <span>{selectedDigestDetail.keyTopics.length} 个主题</span>
                </div>
                <button className="action-button primary" onClick={onOpenArchive} type="button">
                  打开正文晨读
                </button>
              </div>
              <div className="reading-focus-card">
                <p className="reading-feature-label">近期主题地图</p>
                {topicSignals.length > 0 ? (
                  <div className="reading-signal-list">
                    {topicSignals.map((signal) => (
                      <div key={signal.label} className="reading-signal-item">
                        <strong>{signal.label}</strong>
                        <span>{signal.count} 期提及</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="empty-note">等更多晨报归档后，这里会自动聚合主题热区。</div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="empty-note">当前还没有可作为今日头版的晨报。</div>
        )}
      </section>

      <section className="card-grid two reading-home-grid">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">继续跟踪</p>
              <p className="panel-copy">把最近几天仍值得继续看的主题保留在首页。</p>
            </div>
          </div>
          {readingQueue.length > 0 ? (
            <div className="reading-focus-list">
              {readingQueue.map((item) => (
                <button
                  key={item.id}
                  className="reading-recent-card"
                  onClick={() => {
                    onSelectDigest(item.id);
                    onOpenArchive();
                  }}
                  type="button"
                >
                  <strong>{item.title}</strong>
                  <p>{item.summary}</p>
                  <div className="reading-recent-meta">
                    <span>{item.editionLabel}</span>
                    <span>{item.sourceLabels.join(" / ")}</span>
                  </div>
                  {item.keyTopics.length > 0 ? (
                    <div className="digest-tag-list">
                      {item.keyTopics.slice(0, 3).map((topic) => (
                        <span key={`${item.id}-${topic}`} className="digest-tag">
                          {topic}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </button>
              ))}
            </div>
          ) : (
            <div className="empty-note">还没有其他期次可加入继续跟踪队列。</div>
          )}
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">来源分布</p>
              <p className="panel-copy">快速感知最近几期晨报主要来自哪些信息源。</p>
            </div>
          </div>
          {sourceSignals.length > 0 ? (
            <div className="reading-signal-list">
              {sourceSignals.map((signal) => (
                <div key={signal.label} className="reading-signal-item">
                  <strong>{signal.label}</strong>
                  <span>{signal.count} 期覆盖</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-note">来源分布会在积累更多归档后自动显现。</div>
          )}
        </article>
      </section>
    </div>
  );
}
