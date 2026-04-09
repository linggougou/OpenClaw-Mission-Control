import type { ReactNode } from "react";
import { navItems } from "./console-constants";
import type { ProductViewKey } from "./console-types";

type ConsoleShellProps = {
  activeView: ProductViewKey;
  readingFocusCount: number;
  archiveCount: number;
  searchSignalCount: number;
  topbarEyebrow: string;
  topbarTitle: string;
  topbarDescription: string;
  topbarStatus?: ReactNode;
  refreshDisabled: boolean;
  refreshLabel: string;
  onRefresh: () => void;
  onNavigate: (view: ProductViewKey) => void;
  topbarActions: ReactNode;
  errorBanner?: ReactNode;
  children: ReactNode;
};

export function ConsoleShell({
  activeView,
  readingFocusCount,
  archiveCount,
  searchSignalCount,
  topbarEyebrow,
  topbarTitle,
  topbarDescription,
  topbarStatus,
  refreshDisabled,
  refreshLabel,
  onRefresh,
  onNavigate,
  topbarActions,
  errorBanner,
  children
}: ConsoleShellProps) {
  return (
    <div className="app-shell" data-console-theme="cyberpunk">
      <div aria-hidden="true" className="ambient ambient-one" />
      <div aria-hidden="true" className="ambient ambient-two" />
      <div aria-hidden="true" className="ambient ambient-grid" />
      <div aria-hidden="true" className="ambient ambient-scanlines" />

      <div className="console-shell" data-console-surface="hud">
        <aside className="shell-panel sidebar">
          <div className="brand-block">
            <div className="brand-badge">读</div>
            <div className="brand-copy">
              <p className="eyebrow">myOpenclaw // 每日阅读中枢</p>
              <h2>个人日报与知识中枢</h2>
            </div>
          </div>

          <nav className="nav-list" aria-label="主导航">
            {navItems.map((item) => (
              <button
                key={item.id}
                className={`nav-button ${activeView === item.id ? "active" : ""}`}
                onClick={() => onNavigate(item.id)}
                type="button"
              >
                <span className="nav-icon">{item.short}</span>
                <span className="nav-copy">
                  <span className="nav-label">{item.label}</span>
                </span>
              </button>
            ))}
          </nav>

          <section className="sidebar-section">
            <div className="sidebar-title">阅读主线</div>
            <div className="mini-list">
              <div className="mini-item">
                <strong>先读今天</strong>
                <p>当前头版已经提炼出 {readingFocusCount} 个值得先看的主题线索。</p>
              </div>
              <div className="mini-item">
                <strong>再翻归档</strong>
                <p>目前已有 {archiveCount} 期日报可继续回翻和补读。</p>
              </div>
              <div className="mini-item">
                <strong>最后检索</strong>
                <p>检索面板可联动 {searchSignalCount} 条接入信号帮助你找回线索。</p>
              </div>
            </div>
          </section>

          <section className="sidebar-section sidebar-section-terminal">
            <div className="sidebar-title">产品边界</div>
            <div className="terminal-signals">
              <span>每日阅读优先</span>
              <span>归档回看</span>
              <span>接入弱化</span>
            </div>
          </section>
        </aside>

        <main className="shell-main">
          <header className="shell-panel topbar">
            <div className="topbar-copy">
              <p className="eyebrow">{topbarEyebrow}</p>
              <h1>{topbarTitle}</h1>
              <p>{topbarDescription}</p>
              {topbarStatus ? <div className="topbar-status">{topbarStatus}</div> : null}
            </div>
            <div className="topbar-actions">
              <button
                className="action-button secondary"
                disabled={refreshDisabled}
                onClick={onRefresh}
                type="button"
              >
                {refreshLabel}
              </button>
              {topbarActions}
            </div>
          </header>

          <section className="shell-panel stage">
            {errorBanner}
            {children}
          </section>
        </main>
      </div>
    </div>
  );
}
