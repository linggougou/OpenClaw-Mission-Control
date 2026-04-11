import { useEffect, useMemo, type ReactNode } from "react";
import { ToneChip } from "../console-chips";
import { formatDateTimeLabel } from "../console-helpers";
import type {
  DailyDigestArchiveDetail,
  DailyDigestArchiveListItem
} from "../console-types";

type DailyDigestViewProps = {
  digestArchives: DailyDigestArchiveListItem[];
  isLoadingDigestArchives: boolean;
  digestArchivesError: string | null;
  selectedDigestId: string | null;
  selectedDigestDetail: DailyDigestArchiveDetail | null;
  isLoadingDigestDetail: boolean;
  digestDetailError: string | null;
  onOpenToday: () => void;
  onOpenSearch: (query?: string) => void;
  onSelectDigest: (digestId: string) => void;
  onRefreshDigests: () => void;
};

type MarkdownBlock =
  | { type: "h1" | "h2" | "h3" | "p" | "blockquote"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "hr" };

type DigestOutlineEntry = {
  id: string;
  label: string;
  level: "h2" | "h3";
};

type DailyDigestReference = {
  id?: string;
  title: string;
  url: string;
  sourceId?: string;
  sourceLabel?: string;
};

type DailyDigestDetailWithReferences = DailyDigestArchiveDetail & {
  references?: DailyDigestReference[];
};

function getDigestSectionId(index: number) {
  return `digest-section-${index}`;
}

function renderInline(text: string) {
  const parts: ReactNode[] = [];
  const pattern = /\[([^\]]+)\]\(([^)]+)\)/g;
  let cursor = 0;

  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;

    if (start > cursor) {
      parts.push(text.slice(cursor, start));
    }

    const label = match[1] ?? "";
    const href = match[2] ?? "#";
    parts.push(
      <a
        key={`${href}:${start}`}
        className="digest-inline-link"
        href={href}
        rel="noreferrer"
        target="_blank"
      >
        {label}
      </a>
    );
    cursor = start + match[0].length;
  }

  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }

  return parts.length > 0 ? parts : [text];
}

function parseMarkdown(markdown: string) {
  const blocks: MarkdownBlock[] = [];
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let paragraphLines: string[] = [];
  let listItems: string[] = [];

  const flushParagraph = () => {
    const text = paragraphLines.join(" ").trim();

    if (text) {
      blocks.push({ type: "p", text });
    }

    paragraphLines = [];
  };

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push({ type: "ul", items: [...listItems] });
    }

    listItems = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }

    if (line === "---") {
      flushParagraph();
      flushList();
      blocks.push({ type: "hr" });
      continue;
    }

    if (line.startsWith("- ")) {
      flushParagraph();
      listItems.push(line.slice(2).trim());
      continue;
    }

    flushList();

    if (line.startsWith("### ")) {
      flushParagraph();
      blocks.push({ type: "h3", text: line.slice(4).trim() });
      continue;
    }

    if (line.startsWith("## ")) {
      flushParagraph();
      blocks.push({ type: "h2", text: line.slice(3).trim() });
      continue;
    }

    if (line.startsWith("# ")) {
      flushParagraph();
      blocks.push({ type: "h1", text: line.slice(2).trim() });
      continue;
    }

    if (line.startsWith("> ")) {
      flushParagraph();
      blocks.push({ type: "blockquote", text: line.slice(2).trim() });
      continue;
    }

    paragraphLines.push(line);
  }

  flushParagraph();
  flushList();

  return blocks;
}

function getDigestStatusLabel(props: DailyDigestViewProps) {
  if (props.isLoadingDigestArchives || props.isLoadingDigestDetail) {
    return {
      tone: "amber" as const,
      label: "归档读取中"
    };
  }

  if (props.digestArchivesError || props.digestDetailError) {
    return {
      tone: "rust" as const,
      label: "归档读取异常"
    };
  }

  return {
    tone: "teal" as const,
    label: `${props.digestArchives.length} 期归档`
  };
}

export function DailyDigestView(props: DailyDigestViewProps) {
  useEffect(() => {
    if (props.selectedDigestId || props.digestArchives.length === 0) {
      return;
    }

    props.onSelectDigest(props.digestArchives[0]!.id);
  }, [props.digestArchives, props.onSelectDigest, props.selectedDigestId]);

  const activeDigestDetail =
    props.selectedDigestDetail?.id === props.selectedDigestId
      ? (props.selectedDigestDetail as DailyDigestDetailWithReferences)
      : null;
  const digestBlocks = useMemo(
    () => parseMarkdown(activeDigestDetail?.markdown ?? ""),
    [activeDigestDetail?.markdown]
  );
  const digestOutline = useMemo(
    () =>
      digestBlocks.flatMap((block, index) =>
        block.type === "h2" || block.type === "h3"
          ? [
              {
                id: getDigestSectionId(index),
                label: block.text,
                level: block.type
              } satisfies DigestOutlineEntry
            ]
          : []
      ),
    [digestBlocks]
  );
  const digestStatus = getDigestStatusLabel(props);
  const isImmersiveReading = Boolean(activeDigestDetail || props.selectedDigestId);
  const primarySourceLabel =
    activeDigestDetail?.sources[0]?.label ??
    activeDigestDetail?.sourceLabels[0] ??
    "晨读汇编";
  const readingStats = activeDigestDetail
    ? [
        { label: "版面", value: `${Math.max(digestOutline.length, 1)} 节` },
        { label: "来源", value: `${activeDigestDetail.sources.length} 个` },
        { label: "主题", value: `${activeDigestDetail.keyTopics.length} 个` }
      ]
    : [];
  const activeDigestIndex = props.selectedDigestId
    ? props.digestArchives.findIndex((item) => item.id === props.selectedDigestId)
    : -1;
  const nextDigestCandidate =
    activeDigestIndex >= 0
      ? props.digestArchives[activeDigestIndex + 1] ??
        props.digestArchives[activeDigestIndex - 1] ??
        null
      : null;
  const nextDigestActionLabel =
    activeDigestIndex >= 0 && props.digestArchives[activeDigestIndex + 1]
      ? "继续翻下一期"
      : "切回另一篇归档";
  const primaryTopic = activeDigestDetail?.keyTopics[0] ?? null;
  const primarySourceQuery = activeDigestDetail?.sourceLabels[0] ?? null;
  const structuredReferences = activeDigestDetail?.references ?? [];

  const renderArchiveList = (variant: "rail" | "immersive") => (
    <div
      className={
        variant === "immersive" ? "digest-reader-rail-list" : "digest-archive-list"
      }
    >
      {props.digestArchives.map((item) => {
        const isActive = item.id === props.selectedDigestId;

        return (
          <button
            key={`${variant}-${item.id}`}
            className={`digest-archive-card ${isActive ? "active" : ""} ${
              variant === "immersive" ? "compact" : ""
            }`}
            onClick={() => props.onSelectDigest(item.id)}
            type="button"
          >
            <div className="digest-archive-head">
              <span className="digest-edition-label">{item.editionLabel}</span>
              <span className="digest-reading-time">{item.readingTimeMinutes} 分钟</span>
            </div>
            <strong>{item.title}</strong>
            <p>{item.summary}</p>
            {item.keyTopics.length > 0 ? (
              <div className="digest-archive-topics">
                {item.keyTopics.slice(0, 2).map((topic) => (
                  <span key={`${item.id}-${topic}`} className="digest-tag">
                    {topic}
                  </span>
                ))}
              </div>
            ) : null}
            <div className="digest-card-footer">
              <span>{formatDateTimeLabel(item.publishedAt)}</span>
              <span>{item.sourceLabels.join(" / ")}</span>
            </div>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="view-stack">
      <section className="panel-card digest-hero-card">
        <div className="panel-header">
          <div>
            <p className="eyebrow">ARCHIVE READER</p>
            <h2 className="digest-hero-title">归档</h2>
            <p className="panel-copy">
              按日期、期次、来源和主题回翻已经入档的晨报，在同一页完成筛选和阅读。
            </p>
          </div>
          <div className="inline-group">
            <ToneChip tone={digestStatus.tone} label={digestStatus.label} />
            <ToneChip tone="dark" label="报馆终端" />
          </div>
        </div>
      </section>

      <section className={`digest-layout ${isImmersiveReading ? "immersive" : ""}`}>
        {isImmersiveReading ? (
          <section className="panel-card digest-reader-rail">
            <div className="panel-header digest-reader-rail-head">
              <div>
                <p className="eyebrow">READING MODE</p>
                <p className="panel-title">沉浸式阅读</p>
                <p className="panel-copy">正文全宽展示，期次切换收进顶部导览栏。</p>
                {props.selectedDigestId ? (
                  <div className="digest-reader-rail-current">
                    <strong>{activeDigestDetail?.editionLabel ?? "正在切换期次"}</strong>
                    <span>{activeDigestDetail?.title ?? "正在铺开新一期正文版面。"}</span>
                  </div>
                ) : null}
              </div>
              <button
                className="action-button secondary small"
                onClick={props.onRefreshDigests}
                type="button"
              >
                刷新归档
              </button>
            </div>

            {props.digestArchivesError ? (
              <div className="composer-banner error">{props.digestArchivesError}</div>
            ) : null}

            {props.isLoadingDigestArchives && props.digestArchives.length === 0 ? (
              <div className="empty-note">正在读取日报归档目录。</div>
            ) : props.digestArchives.length > 0 ? (
              renderArchiveList("immersive")
            ) : (
              <div className="empty-note">
                当前还没有归档日报，后续每天 8 点的抓取结果会落在这里。
              </div>
            )}
          </section>
        ) : (
          <aside className="panel-card digest-archive-rail">
            <div className="panel-header">
              <div>
                <p className="eyebrow">ARCHIVE RAIL</p>
                <p className="panel-title">期次归档</p>
                <p className="panel-copy">先选一个日期，再进入正文晨读。</p>
              </div>
              <button
                className="action-button secondary small"
                onClick={props.onRefreshDigests}
                type="button"
              >
                刷新归档
              </button>
            </div>

            {props.digestArchivesError ? (
              <div className="composer-banner error">{props.digestArchivesError}</div>
            ) : null}

            {props.isLoadingDigestArchives && props.digestArchives.length === 0 ? (
              <div className="empty-note">正在读取日报归档目录。</div>
            ) : props.digestArchives.length > 0 ? (
              renderArchiveList("rail")
            ) : (
              <div className="empty-note">
                当前还没有归档日报，后续每天 8 点的抓取结果会落在这里。
              </div>
            )}
          </aside>
        )}

        <article
          className={`panel-card newspaper-shell ${isImmersiveReading ? "is-immersive" : ""}`}
          data-digest-style="cyber-gazette"
        >
          {props.digestDetailError ? (
            <div className="composer-banner error">{props.digestDetailError}</div>
          ) : null}

          {props.isLoadingDigestDetail && !activeDigestDetail ? (
            <div className="empty-note">正在铺开今天的报纸版面。</div>
          ) : activeDigestDetail ? (
            <>
              <header className="newspaper-header">
                <div className="newspaper-masthead">
                  <div className="newspaper-nameplate">OpenClaw Morning Post</div>
                  <div className="newspaper-ledger">
                    <span>{primarySourceLabel} 晨读汇编</span>
                    <span>08:00 自动归档</span>
                    <span>{Math.max(digestOutline.length, 1)} 个版面</span>
                  </div>
                </div>
                <div className="newspaper-date-row">
                  <span>{activeDigestDetail.dateline}</span>
                  <span>{activeDigestDetail.editionLabel}</span>
                  <span>{formatDateTimeLabel(activeDigestDetail.publishedAt)}</span>
                </div>
                <div className="newspaper-deck">
                  <p className="newspaper-kicker">晨读归档</p>
                  <h1>{activeDigestDetail.title}</h1>
                  <p>{activeDigestDetail.summary}</p>
                </div>
                <div className="newspaper-meta-strip">
                  <ToneChip
                    tone="dark"
                    label={`${activeDigestDetail.readingTimeMinutes} 分钟`}
                  />
                  <ToneChip
                    tone="teal"
                    label={`${activeDigestDetail.sources.length} 个来源`}
                  />
                  <ToneChip
                    tone="amber"
                    label={`${activeDigestDetail.keyTopics.length} 个主题`}
                  />
                </div>
              </header>

              <div className="newspaper-content">
                <div className="newspaper-sidebar">
                  <section className="newspaper-note">
                    <p className="newspaper-note-title">阅读提示</p>
                    <div className="newspaper-note-grid">
                      {readingStats.map((item) => (
                        <div key={item.label} className="newspaper-note-stat">
                          <span>{item.label}</span>
                          <strong>{item.value}</strong>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="newspaper-note">
                    <p className="newspaper-note-title">版面导览</p>
                    {digestOutline.length > 0 ? (
                      <div className="newspaper-outline">
                        {digestOutline.map((entry) => (
                          <a
                            key={entry.id}
                            className={`newspaper-outline-link ${
                              entry.level === "h3" ? "is-sub" : ""
                            }`}
                            href={`#${entry.id}`}
                          >
                            {entry.label}
                          </a>
                        ))}
                      </div>
                    ) : (
                      <p className="newspaper-note-copy">
                        当前正文没有拆出小节标题，可以直接顺读整篇晨报。
                      </p>
                    )}
                  </section>

                  <section className="newspaper-note">
                    <p className="newspaper-note-title">来源</p>
                    <div className="digest-tag-list">
                      {activeDigestDetail.sources.map((source) => (
                        <span key={source.id} className="digest-tag">
                          {source.label}
                          {source.itemCount > 0 ? ` · ${source.itemCount}` : ""}
                        </span>
                      ))}
                    </div>
                  </section>

                  {structuredReferences.length > 0 ? (
                    <section className="newspaper-note">
                      <p className="newspaper-note-title">原文跳转</p>
                      <div className="newspaper-reference-list">
                        {structuredReferences.map((reference) => (
                          <a
                            key={reference.id ?? reference.url}
                            className="newspaper-reference-card"
                            href={reference.url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <strong className="newspaper-reference-title">
                              {reference.title}
                            </strong>
                            <div className="newspaper-reference-meta">
                              {reference.sourceLabel || reference.sourceId ? (
                                <span className="newspaper-reference-source">
                                  {reference.sourceLabel ?? reference.sourceId}
                                </span>
                              ) : null}
                              <span className="newspaper-reference-callout">
                                打开原帖
                              </span>
                            </div>
                          </a>
                        ))}
                      </div>
                    </section>
                  ) : null}

                  <section className="newspaper-note">
                    <p className="newspaper-note-title">主题线索</p>
                    <div className="digest-tag-list">
                      {activeDigestDetail.keyTopics.map((topic) => (
                        <span key={topic} className="digest-tag">
                          {topic}
                        </span>
                      ))}
                    </div>
                  </section>
                </div>

                <div className="digest-markdown-flow">
                  {digestBlocks.map((block, index) => {
                    if (block.type === "hr") {
                      return <hr key={`hr-${index}`} className="digest-divider" />;
                    }

                    if (block.type === "ul") {
                      return (
                        <ul key={`ul-${index}`} className="digest-bullet-list">
                          {block.items.map((item, itemIndex) => (
                            <li key={`li-${index}-${itemIndex}`}>{renderInline(item)}</li>
                          ))}
                        </ul>
                      );
                    }

                    if (block.type === "blockquote") {
                      return (
                        <blockquote key={`quote-${index}`} className="digest-pullquote">
                          {renderInline(block.text)}
                        </blockquote>
                      );
                    }

                    const Tag =
                      block.type === "h1"
                        ? "h2"
                        : block.type === "h2"
                          ? "h3"
                          : block.type === "h3"
                            ? "h4"
                            : "p";

                    return (
                      <Tag
                        key={`${block.type}-${index}`}
                        id={
                          block.type === "h2" || block.type === "h3"
                            ? getDigestSectionId(index)
                            : undefined
                        }
                        className={`digest-block digest-block-${block.type}`}
                      >
                        {renderInline(block.text)}
                      </Tag>
                    );
                  })}
                </div>
              </div>

              <section className="detail-action-band detail-action-band--direct digest-next-step-band">
                <div className="detail-action-lead">
                  <strong>读完下一步</strong>
                  <p>
                    正文读完后，直接继续翻下一期、带着当前主题去检索，或者回到今日头版重新安排阅读顺序。
                  </p>
                </div>
                <div className="detail-action-buttons">
                  {nextDigestCandidate ? (
                    <button
                      className="action-button primary small"
                      onClick={() => props.onSelectDigest(nextDigestCandidate.id)}
                      type="button"
                    >
                      {nextDigestActionLabel}
                    </button>
                  ) : null}
                  {primaryTopic ? (
                    <button
                      className="action-button secondary small"
                      onClick={() => props.onOpenSearch(primaryTopic)}
                      type="button"
                    >
                      按主题继续检索
                    </button>
                  ) : null}
                  {primarySourceQuery ? (
                    <button
                      className="action-button secondary small"
                      onClick={() => props.onOpenSearch(primarySourceQuery)}
                      type="button"
                    >
                      按来源继续检索
                    </button>
                  ) : null}
                  <button
                    className="action-button ghost small"
                    onClick={props.onOpenToday}
                    type="button"
                  >
                    回到今日头版
                  </button>
                </div>
              </section>
            </>
          ) : (
            <div className="empty-note">先从左侧选择一期日报归档。</div>
          )}
        </article>
      </section>
    </div>
  );
}
