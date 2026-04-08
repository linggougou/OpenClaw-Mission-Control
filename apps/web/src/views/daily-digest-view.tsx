import { useMemo, type ReactNode } from "react";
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
  onSelectDigest: (digestId: string) => void;
  onRefreshDigests: () => void;
};

type MarkdownBlock =
  | { type: "h1" | "h2" | "h3" | "p" | "blockquote"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "hr" };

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
  const activeDigestDetail =
    props.selectedDigestDetail?.id === props.selectedDigestId
      ? props.selectedDigestDetail
      : null;
  const digestBlocks = useMemo(
    () => parseMarkdown(activeDigestDetail?.markdown ?? ""),
    [activeDigestDetail?.markdown]
  );
  const digestStatus = getDigestStatusLabel(props);

  return (
    <div className="view-stack">
      <section className="panel-card digest-hero-card">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Daily Digest Archive</p>
            <h2 className="digest-hero-title">把每天 8 点的晨读，整理成一份可以翻阅的报纸。</h2>
            <p className="panel-copy">
              现在先展示 Markdown 归档和期次切换，后续抓取任务接进来后，这里会直接承接每日输出。
            </p>
          </div>
          <div className="inline-group">
            <ToneChip tone={digestStatus.tone} label={digestStatus.label} />
            <ToneChip tone="dark" label="报纸版式" />
          </div>
        </div>
      </section>

      <section className="digest-layout">
        <aside className="panel-card digest-archive-rail">
          <div className="panel-header">
            <div>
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
            <div className="digest-archive-list">
              {props.digestArchives.map((item) => {
                const isActive = item.id === props.selectedDigestId;

                return (
                  <button
                    key={item.id}
                    className={`digest-archive-card ${isActive ? "active" : ""}`}
                    onClick={() => props.onSelectDigest(item.id)}
                    type="button"
                  >
                    <div className="digest-archive-head">
                      <span className="digest-edition-label">{item.editionLabel}</span>
                      <span className="digest-reading-time">{item.readingTimeMinutes} 分钟</span>
                    </div>
                    <strong>{item.title}</strong>
                    <p>{item.summary}</p>
                    <div className="digest-card-footer">
                      <span>{formatDateTimeLabel(item.publishedAt)}</span>
                      <span>{item.sourceLabels.join(" / ")}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="empty-note">当前还没有归档日报，后续每天 8 点的抓取结果会落在这里。</div>
          )}
        </aside>

        <article className="panel-card newspaper-shell">
          {props.digestDetailError ? (
            <div className="composer-banner error">{props.digestDetailError}</div>
          ) : null}

          {props.isLoadingDigestDetail && !props.selectedDigestDetail ? (
            <div className="empty-note">正在铺开今天的报纸版面。</div>
          ) : activeDigestDetail ? (
            <>
              <header className="newspaper-header">
                <div className="newspaper-nameplate">OpenClaw Morning Post</div>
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
                        className={`digest-block digest-block-${block.type}`}
                      >
                        {renderInline(block.text)}
                      </Tag>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="empty-note">先从左侧选择一期日报归档。</div>
          )}
        </article>
      </section>
    </div>
  );
}
