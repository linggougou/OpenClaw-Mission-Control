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

export function TodayReadingView({
  digestArchives,
  selectedDigestDetail,
  isLoadingDigestDetail,
  digestDetailError,
  onSelectDigest,
  onOpenArchive
}: TodayReadingViewProps) {
  const recentIssues = digestArchives.slice(0, 3);
  const keyTopics = selectedDigestDetail?.keyTopics.slice(0, 4) ?? [];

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
              <div className="panel-title">晨报主栏</div>
              <h3>{selectedDigestDetail.title}</h3>
              <p>{selectedDigestDetail.summary}</p>
              <div className="digest-card-footer">
                <span>{formatDateTimeLabel(selectedDigestDetail.publishedAt)}</span>
                <span>{selectedDigestDetail.editionLabel}</span>
                <span>{selectedDigestDetail.readingTimeMinutes} 分钟</span>
              </div>
            </div>
            <div className="reading-feature-aside">
              <div className="reading-focus-card">
                <p className="reading-feature-label">今日要点</p>
                <div className="digest-tag-list">
                  {keyTopics.map((topic) => (
                    <span key={topic} className="digest-tag">
                      {topic}
                    </span>
                  ))}
                </div>
              </div>
              <div className="reading-focus-card">
                <p className="reading-feature-label">开始阅读</p>
                <p>{selectedDigestDetail.dateline}</p>
                <button className="action-button primary" onClick={onOpenArchive} type="button">
                  打开正文晨读
                </button>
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
          {recentIssues.length > 0 ? (
            <div className="reading-focus-list">
              {recentIssues.map((item) => (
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
                  <div className="digest-card-footer">
                    <span>{item.editionLabel}</span>
                    <span>{item.sourceLabels.join(" / ")}</span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="empty-note">还没有最近入档的内容。</div>
          )}
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">最近入档</p>
              <p className="panel-copy">如果今天的主报已经看过，就从这里回翻上一期。</p>
            </div>
          </div>
          {recentIssues.length > 0 ? (
            <div className="list dense">
              {recentIssues.map((item) => (
                <button
                  key={`recent-${item.id}`}
                  className="list-item clickable"
                  onClick={() => {
                    onSelectDigest(item.id);
                    onOpenArchive();
                  }}
                  type="button"
                >
                  <div className="list-head">
                    <div className="list-title">{item.title}</div>
                    <ToneChip tone="dark" label={`${item.readingTimeMinutes} 分钟`} />
                  </div>
                  <div className="list-copy">{item.summary}</div>
                </button>
              ))}
            </div>
          ) : (
            <div className="empty-note">暂无最近入档。</div>
          )}
        </article>
      </section>
    </div>
  );
}
