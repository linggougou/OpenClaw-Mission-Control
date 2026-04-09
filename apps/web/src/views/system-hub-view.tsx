import { ToneChip } from "../console-chips";
import type {
  DailyDigestArchiveListItem
} from "../console-types";
import type {
  MemoryHealth,
  MemoryOverview
} from "@openclaw-mission-control/shared";

type SystemHubViewProps = {
  digestArchives: DailyDigestArchiveListItem[];
  digestArchivesError: string | null;
  memoryOverview: MemoryOverview | null;
  memoryHealth: MemoryHealth | null;
  onRefreshDigests: () => void;
  onRefreshDocsMemory: () => void;
};

export function SystemHubView({
  digestArchives,
  digestArchivesError,
  memoryOverview,
  memoryHealth,
  onRefreshDigests,
  onRefreshDocsMemory
}: SystemHubViewProps) {
  return (
    <div className="view-stack">
      <section className="panel-card system-hero">
        <div className="panel-header">
          <div>
            <p className="eyebrow">SYSTEM ENTRY</p>
            <h2 className="search-hero-title">接入与系统</h2>
            <p className="panel-copy">这里专门处理接入、归档目录、检索接线和调试刷新，不再占主阅读流程。</p>
          </div>
          <div className="inline-group">
            <ToneChip tone={digestArchivesError ? "rust" : "teal"} label="接入状态" />
            <ToneChip tone="dark" label="弱化入口" />
          </div>
        </div>
      </section>

      <section className="card-grid two">
        <article className="panel-card system-status-panel">
          <div className="panel-header">
            <div>
              <p className="panel-title">接入状态</p>
              <p className="panel-copy">检查日报导入与归档读取是否顺畅。</p>
            </div>
            <ToneChip tone={digestArchivesError ? "rust" : "teal"} label={digestArchivesError ? "异常" : "正常"} />
          </div>
          <div className="detail-pairs compact">
            <div>
              <span>归档期数</span>
              <strong>{digestArchives.length} 期</strong>
            </div>
            <div>
              <span>错误</span>
              <strong>{digestArchivesError ?? "无"}</strong>
            </div>
          </div>
          <div className="panel-actions">
            <button className="action-button secondary" onClick={onRefreshDigests} type="button">
              刷新归档
            </button>
          </div>
        </article>

        <article className="panel-card system-status-panel">
          <div className="panel-header">
            <div>
              <p className="panel-title">检索接线</p>
              <p className="panel-copy">这里汇总 memory 概览和 health，帮助判断检索面板是否可信。</p>
            </div>
            <ToneChip tone={memoryHealth ? "teal" : "amber"} label={memoryHealth ? "已接线" : "部分接线"} />
          </div>
          <div className="detail-pairs compact">
            <div>
              <span>Provider</span>
              <strong>{memoryOverview?.providerMode ?? "unknown"}</strong>
            </div>
            <div>
              <span>Health</span>
              <strong>{memoryHealth?.status ?? "暂无"}</strong>
            </div>
          </div>
          <div className="panel-actions">
            <button className="action-button secondary" onClick={() => void onRefreshDocsMemory()} type="button">
              刷新接线
            </button>
          </div>
        </article>
      </section>
    </div>
  );
}
