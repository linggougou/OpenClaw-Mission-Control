import { useEffect, useMemo, useState } from "react";
import { ToneChip } from "../console-chips";
import {
  formatDateTimeLabel,
  getDataSourceStatusMeta,
  getMemoryItemTypeLabel,
  getMemoryLayerLabel,
  getMemoryProviderModeMeta
} from "../console-helpers";
import type {
  MemoryHealth,
  MemoryOverview,
  MemoryPromotionDecision,
  MemoryPromotionDetail,
  MemoryPromotionListData,
  MemorySearchData
} from "@openclaw-mission-control/shared";

type DocsMemoryViewProps = {
  memoryOverview: MemoryOverview | null;
  isLoadingMemoryOverview: boolean;
  memoryOverviewError: string | null;
  memoryHealth: MemoryHealth | null;
  isLoadingMemoryHealth: boolean;
  memoryHealthError: string | null;
  pendingPromotions: MemoryPromotionListData | null;
  isLoadingPendingPromotions: boolean;
  pendingPromotionsError: string | null;
  reviewedPromotions: MemoryPromotionListData | null;
  isLoadingReviewedPromotions: boolean;
  reviewedPromotionsError: string | null;
  selectedPromotionKey: string | null;
  selectedPromotionDetail: MemoryPromotionDetail | null;
  isLoadingPromotionDetail: boolean;
  promotionDetailError: string | null;
  promotionReviewError: string | null;
  promotionReviewNotice: string | null;
  promotionReviewBusyKey: string | null;
  memorySearchData: MemorySearchData | null;
  memorySearchQuery: string;
  isSearchingMemory: boolean;
  memorySearchError: string | null;
  onMemorySearchQueryChange: (value: string) => void;
  onSearchMemory: (query?: string) => void;
  onReviewPromotion: (
    promotionKey: string,
    decision: MemoryPromotionDecision,
    comment?: string
  ) => void;
  onSelectPromotion: (promotionKey: string) => void;
  onResetSearch: () => void;
  onOpenTarget: (target: string) => void;
  onOpenMemoryActionTarget: (target: string) => void;
};

function getPromotionTone(
  decision: MemoryPromotionListData["items"][number]["decision"]
) {
  switch (decision) {
    case "approved":
      return "mint" as const;
    case "rejected":
      return "amber" as const;
    default:
      return "teal" as const;
  }
}

function getPromotionLabel(
  decision: MemoryPromotionListData["items"][number]["decision"]
) {
  switch (decision) {
    case "approved":
      return "已批准";
    case "rejected":
      return "已驳回";
    default:
      return "待审批";
  }
}

export function DocsMemoryView({
  memoryOverview,
  isLoadingMemoryOverview,
  memoryOverviewError,
  memoryHealth,
  isLoadingMemoryHealth,
  memoryHealthError,
  pendingPromotions,
  isLoadingPendingPromotions,
  pendingPromotionsError,
  reviewedPromotions,
  isLoadingReviewedPromotions,
  reviewedPromotionsError,
  selectedPromotionKey,
  selectedPromotionDetail,
  isLoadingPromotionDetail,
  promotionDetailError,
  promotionReviewError,
  promotionReviewNotice,
  promotionReviewBusyKey,
  memorySearchData,
  memorySearchQuery,
  isSearchingMemory,
  memorySearchError,
  onMemorySearchQueryChange,
  onSearchMemory,
  onReviewPromotion,
  onSelectPromotion,
  onResetSearch,
  onOpenTarget,
  onOpenMemoryActionTarget
}: DocsMemoryViewProps) {
  const [reviewComment, setReviewComment] = useState("");
  useEffect(() => {
    setReviewComment("");
  }, [selectedPromotionKey]);
  const overviewStatusMeta = getDataSourceStatusMeta(
    memoryOverview?.status ?? (memoryOverviewError ? "not_connected" : "partial")
  );
  const providerMeta = getMemoryProviderModeMeta(
    memoryOverview?.providerMode ?? memoryHealth?.providerMode ?? null
  );
  const reviewedStatusMeta = getDataSourceStatusMeta(
    reviewedPromotions?.status ?? (reviewedPromotionsError ? "not_connected" : "partial")
  );
  const reviewedProviderMeta = getMemoryProviderModeMeta(
    reviewedPromotions?.providerMode ??
      memoryOverview?.providerMode ??
      memoryHealth?.providerMode ??
      null
  );
  const selectedPromotion =
    selectedPromotionDetail ??
    pendingPromotions?.items.find((item) => item.promotionKey === selectedPromotionKey) ??
    reviewedPromotions?.items.find((item) => item.promotionKey === selectedPromotionKey) ??
    null;
  const reviewedPromotionItems = reviewedPromotions?.items ?? [];
  const searchItems = memorySearchData?.items ?? [];
  const searchSummary = useMemo(() => {
    if (!memorySearchData) {
      return "先搜记忆中的对象、事实或事件。";
    }

    return memorySearchData.items.length > 0
      ? `共命中 ${memorySearchData.items.length} 条，优先看分值更高的条目。`
      : "当前没有命中，建议换一个对象名、事件名或会话关键词。";
  }, [memorySearchData]);
  const hasPromotionProvenance = !!selectedPromotionDetail;
  const promotionOpenTarget =
    selectedPromotion &&
    (selectedPromotion.targetType === "agent" || selectedPromotion.targetType === "session"
      ? selectedPromotion.canonicalId ?? selectedPromotion.targetId
      : null);
  const promotionSelectionNote = hasPromotionProvenance
    ? "当前详情来自 promotion detail 接口，provenance 已展开。"
    : reviewedProviderMeta.label === "Remote Hub"
      ? "当前只拿到了列表级字段；如果这条 promotion 有 detail，切换选择后会在这里展开 provenance。"
      : "当前是 Local Projection，列表可读，但 provenance 需要切到 Remote Hub 才会完整展开。";

  return (
    <div className="view-stack">
      <section className="panel-card emphasis-card command-hero">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Memory Console</p>
            <h2 className="command-hero-title">记忆接线、promotion 审核和搜索，都放在这里。</h2>
            <p className="panel-copy">{overviewStatusMeta.description}</p>
          </div>
          <div className="inline-group">
            <ToneChip tone={overviewStatusMeta.tone} label={overviewStatusMeta.label} />
            <ToneChip tone={providerMeta.tone} label={providerMeta.label} />
          </div>
        </div>
        <div className="metric-grid">
          <div className="metric-card">
            <div className="metric-topline">
              <span className="metric-label">有记忆的智能体</span>
              <ToneChip
                tone="teal"
                label={`${memoryOverview?.counts.agentsWithMemory ?? 0} 个`}
              />
            </div>
            <p className="metric-note">先确认有没有真实记忆源，再判断界面信息能不能当依据。</p>
          </div>
          <div className="metric-card">
            <div className="metric-topline">
              <span className="metric-label">Open Loops</span>
              <ToneChip tone="amber" label={`${memoryOverview?.counts.openLoops ?? 0} 条`} />
            </div>
            <p className="metric-note">这类项目更适合继续追踪，不适合直接当成已完成结论。</p>
          </div>
          <div className="metric-card">
            <div className="metric-topline">
              <span className="metric-label">Episodes / Facts</span>
              <ToneChip
                tone="mint"
                label={`${memoryOverview?.counts.episodes ?? 0} / ${
                  memoryOverview?.counts.facts ?? 0
                }`}
              />
            </div>
            <p className="metric-note">事件和事实都应该能追到对象或来源层。</p>
          </div>
          <div className="metric-card">
            <div className="metric-topline">
              <span className="metric-label">待审 Promotion</span>
              <ToneChip tone="amber" label={`${pendingPromotions?.items.length ?? 0} 条`} />
            </div>
            <p className="metric-note">
              待审 {pendingPromotions?.items.length ?? 0} / 已审 {reviewedPromotionItems.length}
              ，先处理待审 promotion，再决定哪些记忆应正式保留。
            </p>
          </div>
        </div>
      </section>

      <section className="card-grid two">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">Memory Highlights</p>
              <p className="panel-copy">优先看这批高信号条目，决定跳哪里继续处理。</p>
            </div>
            <ToneChip
              tone={memoryOverview?.highlights.length ? "teal" : "dark"}
              label={
                isLoadingMemoryOverview
                  ? "读取中"
                  : `${memoryOverview?.highlights.length ?? 0} 条`
              }
            />
          </div>
          {memoryOverviewError ? (
            <div className="composer-banner error">{memoryOverviewError}</div>
          ) : null}
          {isLoadingMemoryOverview && !memoryOverview ? (
            <div className="empty-note">正在读取 memory 总览。</div>
          ) : memoryOverview?.highlights.length ? (
            <div className="note-list">
              {memoryOverview.highlights.map((item) => (
                <div key={item.id} className="note-item">
                  <strong>{item.title}</strong>
                  <p>{item.detail}</p>
                  {item.actionTarget ? (
                    <div className="panel-actions">
                      <button
                        className="action-button secondary small"
                        onClick={() => onOpenMemoryActionTarget(item.actionTarget!)}
                        type="button"
                      >
                        {item.actionLabel ?? "打开对象"}
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-note">当前没有高信号 highlight，先看待审 promotion 和搜索。</div>
          )}
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">Memory Health</p>
              <p className="panel-copy">先确认接线和探针状态，再决定这页能不能当真实依据。</p>
            </div>
            <ToneChip
              tone={getDataSourceStatusMeta(memoryHealth?.status ?? "partial").tone}
              label={providerMeta.label}
            />
          </div>
          {memoryHealthError ? (
            <div className="composer-banner error">{memoryHealthError}</div>
          ) : null}
          {isLoadingMemoryHealth && !memoryHealth ? (
            <div className="empty-note">正在读取 health。</div>
          ) : memoryHealth ? (
            <>
              <div className="detail-pairs compact">
                <div>
                  <span>状态</span>
                  <strong>{getDataSourceStatusMeta(memoryHealth.status).label}</strong>
                </div>
                <div>
                  <span>检查时间</span>
                  <strong>{formatDateTimeLabel(memoryHealth.checkedAt)}</strong>
                </div>
                <div>
                  <span>Endpoint</span>
                  <strong>{memoryHealth.endpoint ?? "未配置"}</strong>
                </div>
              </div>
              <div className="empty-note">{memoryHealth.note}</div>
              <div className="setting-list">
                {memoryHealth.probes.map((probe) => (
                  <div key={probe.probeId} className="setting-item">
                    <div className="list-head">
                      <div className="list-title">{probe.label}</div>
                      <ToneChip
                        tone={getDataSourceStatusMeta(probe.status).tone}
                        label={getDataSourceStatusMeta(probe.status).label}
                      />
                    </div>
                    <div className="list-copy">{probe.detail}</div>
                    <div className="composer-meta">
                      <span>{formatDateTimeLabel(probe.checkedAt)}</span>
                      <span>{probe.latencyMs != null ? `${probe.latencyMs} ms` : "无延迟数据"}</span>
                      {probe.target ? <span>{probe.target}</span> : null}
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="empty-note">当前没有 health 数据。</div>
          )}
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">Reviewed Promotion History</p>
              <p className="panel-copy">这里回看已经审过的 promotion，用来理解人工治理后的长期记忆边界。</p>
            </div>
            <div className="inline-group">
              <ToneChip tone={reviewedStatusMeta.tone} label={reviewedStatusMeta.label} />
              <ToneChip tone={reviewedProviderMeta.tone} label={reviewedProviderMeta.label} />
            </div>
          </div>
          {reviewedPromotionsError ? (
            <div className="composer-banner error">{reviewedPromotionsError}</div>
          ) : null}
          <div className="empty-note">
            {reviewedPromotions?.note ??
              (reviewedProviderMeta.label === "Remote Hub"
                ? "已审核 promotion 可以继续下钻到单条 provenance。"
                : "当前只保留已审核 promotion 的轻量历史视图。")}
          </div>
          <div className="list dense">
            {isLoadingReviewedPromotions && !reviewedPromotions ? (
              <div className="empty-note">正在读取已审核 promotion 历史。</div>
            ) : reviewedPromotionItems.length > 0 ? (
              reviewedPromotionItems.map((item) => (
                <button
                  key={item.promotionKey}
                  className={`list-item clickable ${
                    selectedPromotionKey === item.promotionKey ? "active" : ""
                  }`}
                  onClick={() => onSelectPromotion(item.promotionKey)}
                  type="button"
                >
                  <div className="list-head">
                    <div className="list-title">{item.targetType} · {item.targetId}</div>
                    <ToneChip
                      tone={getPromotionTone(item.decision)}
                      label={getPromotionLabel(item.decision)}
                    />
                  </div>
                  <div className="list-copy">
                    审核人：{item.decidedBy ?? "未标注"} · 审核时间：
                    {formatDateTimeLabel(item.decidedAt)}
                  </div>
                  <div className="composer-meta">
                    <span>{item.reviewSource ?? item.originalSource ?? "未知来源"}</span>
                    {item.canonicalTarget ? <span>{item.canonicalTarget}</span> : null}
                  </div>
                </button>
              ))
            ) : (
              <div className="empty-note">
                当前没有已审核 promotion。
                {reviewedProviderMeta.label === "Local Projection"
                  ? " 这通常意味着 reviewed history 还没由 Remote Hub 回填。 "
                  : ""}
              </div>
            )}
          </div>
        </article>
      </section>

      <section className="card-grid two">
        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">待审 Promotion</p>
              <p className="panel-copy">先选一条，再决定批准还是驳回。</p>
            </div>
            <ToneChip
              tone={pendingPromotions?.items.length ? "amber" : "dark"}
              label={
                isLoadingPendingPromotions
                  ? "读取中"
                  : `${pendingPromotions?.items.length ?? 0} 条`
              }
            />
          </div>
          {pendingPromotionsError ? (
            <div className="composer-banner error">{pendingPromotionsError}</div>
          ) : null}
          {promotionReviewError ? (
            <div className="composer-banner error">{promotionReviewError}</div>
          ) : null}
          {promotionReviewNotice ? (
            <div className="composer-banner">{promotionReviewNotice}</div>
          ) : null}
          <div className="list dense">
            {pendingPromotions?.items.length ? (
              pendingPromotions.items.map((item) => (
                <button
                  key={item.promotionKey}
                  className={`list-item clickable ${
                    selectedPromotionKey === item.promotionKey ? "active" : ""
                  }`}
                  onClick={() => onSelectPromotion(item.promotionKey)}
                  type="button"
                >
                  <div className="list-head">
                    <div className="list-title">{item.targetType} · {item.targetId}</div>
                    <ToneChip
                      tone={getPromotionTone(item.decision)}
                      label={getPromotionLabel(item.decision)}
                    />
                  </div>
                  <div className="list-copy">
                    事件：{item.originalEventType ?? "未标注"} · 来源：{item.originalSource ?? "未知"}
                  </div>
                  <div className="composer-meta">
                    <span>{formatDateTimeLabel(item.createdAt)}</span>
                    {item.canonicalTarget ? <span>{item.canonicalTarget}</span> : null}
                  </div>
                </button>
              ))
            ) : (
              <div className="empty-note">当前没有待审 promotion。</div>
            )}
          </div>
        </article>

        <article className="panel-card">
          <div className="panel-header">
            <div>
              <p className="panel-title">Promotion 详情</p>
              <p className="panel-copy">确认目标、来源、审核结果和 provenance，再决定动作。</p>
            </div>
            <ToneChip
              tone={selectedPromotion ? getPromotionTone(selectedPromotion.decision) : "dark"}
              label={selectedPromotion ? getPromotionLabel(selectedPromotion.decision) : "未选中"}
            />
          </div>
          {promotionDetailError ? (
            <div className="composer-banner error">{promotionDetailError}</div>
          ) : null}
          {isLoadingPromotionDetail && !selectedPromotion ? (
            <div className="empty-note">正在读取 promotion 详情。</div>
          ) : selectedPromotion ? (
            <>
              <div className="detail-pairs compact">
                <div>
                  <span>PromotionKey</span>
                  <strong>{selectedPromotion.promotionKey}</strong>
                </div>
                <div>
                  <span>对象</span>
                  <strong>{selectedPromotion.targetType} · {selectedPromotion.targetId}</strong>
                </div>
                <div>
                  <span>创建时间</span>
                  <strong>{formatDateTimeLabel(selectedPromotion.createdAt)}</strong>
                </div>
                <div>
                  <span>审核来源</span>
                  <strong>{selectedPromotion.reviewSource ?? selectedPromotion.originalSource ?? "未标注"}</strong>
                </div>
              </div>
              <div className="memory-callout">
                <strong>{reviewedProviderMeta.label}</strong>
                <p>{promotionSelectionNote}</p>
              </div>
              <div className="note-list">
                <div className="note-item">
                  原始事件：{selectedPromotion.originalEventType ?? "未标注"} · 来源：
                  {selectedPromotion.originalSource ?? "未知"}
                </div>
                <div className="note-item">
                  Canonical：{selectedPromotion.canonicalTarget ?? "未映射"} ·{" "}
                  {selectedPromotion.canonicalId ?? "无"}
                </div>
                <div className="note-item">
                  当前 comment：{selectedPromotion.comment ?? "暂无"}
                </div>
              </div>
              {hasPromotionProvenance ? (
                <div>
                  <p className="panel-copy">Provenance JSON</p>
                  <pre className="memory-json-block">
                    {JSON.stringify(selectedPromotionDetail.provenance, null, 2)}
                  </pre>
                </div>
              ) : null}
              {selectedPromotion.decision === "pending" ? (
                <>
                  <label className="composer-field">
                    <span>审核说明</span>
                    <textarea
                      className="composer-input"
                      onChange={(event) => setReviewComment(event.target.value)}
                      placeholder="可选：补一句批准依据或驳回原因。"
                      rows={3}
                      value={reviewComment}
                    />
                  </label>
                  <div className="panel-actions">
                    <button
                      className="action-button primary small"
                      disabled={promotionReviewBusyKey === selectedPromotion.promotionKey}
                      onClick={() =>
                        onReviewPromotion(
                          selectedPromotion.promotionKey,
                          "approved",
                          reviewComment.trim() || undefined
                        )
                      }
                      type="button"
                    >
                      {promotionReviewBusyKey === selectedPromotion.promotionKey
                        ? "处理中..."
                        : "批准收录"}
                    </button>
                    <button
                      className="action-button secondary small"
                      disabled={promotionReviewBusyKey === selectedPromotion.promotionKey}
                      onClick={() =>
                        onReviewPromotion(
                          selectedPromotion.promotionKey,
                          "rejected",
                          reviewComment.trim() || undefined
                        )
                      }
                      type="button"
                    >
                      驳回
                    </button>
                    {promotionOpenTarget ? (
                      <button
                        className="action-button secondary small"
                        onClick={() => onOpenTarget(promotionOpenTarget)}
                        type="button"
                      >
                        打开对象
                      </button>
                    ) : null}
                  </div>
                </>
              ) : promotionOpenTarget ? (
                <div className="panel-actions">
                  <button
                    className="action-button secondary small"
                    onClick={() => onOpenTarget(promotionOpenTarget)}
                    type="button"
                  >
                    打开对象
                  </button>
                </div>
              ) : null}
            </>
          ) : (
            <div className="empty-note">先从左侧选一条 promotion。</div>
          )}
        </article>
      </section>

      <section className="panel-card">
        <div className="panel-header">
          <div>
            <p className="panel-title">记忆搜索</p>
            <p className="panel-copy">按对象、事件、事实或会话关键词快速检索。</p>
          </div>
          <ToneChip
            tone={isSearchingMemory ? "amber" : "teal"}
            label={isSearchingMemory ? "搜索中" : `${searchItems.length} 条结果`}
          />
        </div>
        {memorySearchError ? (
          <div className="composer-banner error">{memorySearchError}</div>
        ) : null}
        <label className="composer-field">
          <span>搜索关键词</span>
          <textarea
            className="composer-input"
            onChange={(event) => onMemorySearchQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                event.preventDefault();
                onSearchMemory(memorySearchQuery);
              }
            }}
            placeholder="例如：finance-sentry / 导出审批 / rollback"
            rows={3}
            value={memorySearchQuery}
          />
        </label>
        <div className="panel-actions">
          <button
            className="action-button primary small"
            disabled={isSearchingMemory || !memorySearchQuery.trim()}
            onClick={() => onSearchMemory(memorySearchQuery)}
            type="button"
          >
            {isSearchingMemory ? "搜索中..." : "搜索"}
          </button>
          <button className="action-button secondary small" onClick={onResetSearch} type="button">
            清空
          </button>
        </div>
        <div className="empty-note">{searchSummary}</div>
        <div className="list dense">
          {searchItems.map((item) => (
            <div key={item.itemId} className="list-item">
              <div className="list-head">
                <div className="list-title">
                  {item.title} · {getMemoryItemTypeLabel(item.itemType)}
                </div>
                <ToneChip tone="teal" label={`${Math.round(item.score * 100)} 分`} />
              </div>
              <div className="list-copy">{item.summary}</div>
              <div className="composer-meta">
                <span>{getMemoryLayerLabel(item.layer)}</span>
                <span>{item.sourceLabel}</span>
                <span>{formatDateTimeLabel(item.updatedAt)}</span>
              </div>
              {item.actionTarget ? (
                <div className="panel-actions">
                  <button
                    className="action-button secondary small"
                    onClick={() => onOpenMemoryActionTarget(item.actionTarget!)}
                    type="button"
                  >
                    打开关联对象
                  </button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
