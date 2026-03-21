import type { ReactNode } from "react";
import { navItems } from "./console-constants";
import type { ViewKey } from "./console-types";

type ConsoleShellProps = {
  activeView: ViewKey;
  incidentCount: number;
  releaseCount: number;
  healthyCount: number;
  topbarEyebrow: string;
  topbarTitle: string;
  topbarDescription: string;
  topbarStatus?: ReactNode;
  refreshDisabled: boolean;
  refreshLabel: string;
  onRefresh: () => void;
  onNavigate: (view: ViewKey) => void;
  topbarActions: ReactNode;
  errorBanner?: ReactNode;
  children: ReactNode;
};

export function ConsoleShell({
  activeView,
  incidentCount,
  releaseCount,
  healthyCount,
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
    <div className="app-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />

      <div className="console-shell">
        <aside className="shell-panel sidebar">
          <div className="brand-block">
            <div className="brand-badge">控</div>
            <div className="brand-copy">
              <p className="eyebrow">OpenClaw 指挥台</p>
              <h2>运营指挥台</h2>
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
            <div className="sidebar-title">当班摘要</div>
            <div className="mini-list">
              <div className="mini-item">
                <strong>{incidentCount} 条待处理</strong>
                <p>优先关注断连、审批阻塞和待验证项。</p>
              </div>
              <div className="mini-item">
                <strong>{releaseCount} 个复核 / 恢复对象</strong>
                <p>近期活跃或需要人工复核的对象会集中出现在这里。</p>
              </div>
              <div className="mini-item">
                <strong>{healthyCount} 个健康智能体</strong>
                <p>当前可以直接承接工作的在线对象。</p>
              </div>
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
