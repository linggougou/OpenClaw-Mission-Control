import { agentStatuses, type AgentStatus } from "@openclaw-mission-control/shared";

const statusMeta: Record<
  AgentStatus,
  {
    label: string;
    tone: "teal" | "amber" | "rust" | "mint" | "dark";
    description: string;
  }
> = {
  "online-idle": {
    label: "Online / Idle",
    tone: "mint",
    description: "Connected and ready for the next operator command."
  },
  "online-running": {
    label: "Online / Running",
    tone: "teal",
    description: "Actively processing a live session."
  },
  degraded: {
    label: "Degraded",
    tone: "amber",
    description: "Reachable, but runtime or policy conditions need attention."
  },
  disconnected: {
    label: "Disconnected",
    tone: "rust",
    description: "No trustworthy live signal from the agent."
  },
  restarting: {
    label: "Restarting",
    tone: "amber",
    description: "The release pipeline is waiting for service recovery."
  },
  "pending-apply": {
    label: "Pending Apply",
    tone: "amber",
    description: "Desired state has changed, but live runtime has not caught up yet."
  },
  "config-error": {
    label: "Config Error",
    tone: "rust",
    description: "The current draft or active config is invalid."
  }
};

const milestoneItems = [
  {
    title: "Slice 0",
    copy: "Workspace, app shell, and package boundaries are now scaffolded for real implementation work."
  },
  {
    title: "Slice 1",
    copy: "Shared contracts in `packages/shared` already define the first health and status primitives."
  },
  {
    title: "Slice 2",
    copy: "Next up is wiring the OpenClaw read path into the Fastify server and projecting it into operator views."
  }
];

export default function App() {
  return (
    <div className="app-shell">
      <div className="backdrop" />
      <main className="page">
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow">OpenClaw Mission Control</p>
            <h1>Slice 0 is live: the monorepo is ready for real feature work.</h1>
            <p className="lede">
              This placeholder web app exists to prove the workspace, build chain,
              and package boundaries. The next slice will replace static content
              with live OpenClaw projections.
            </p>
            <div className="actions">
              <a className="button primary" href="../../../prototype/index.html">
                Open high-fidelity prototype
              </a>
              <a className="button secondary" href="../../../docs/MVP_IMPLEMENTATION_PLAN.md">
                Review MVP slices
              </a>
            </div>
          </div>
          <div className="hero-card">
            <div className="hero-card-label">Workspace status</div>
            <div className="hero-card-value">Ready for Slice 1</div>
            <div className="hero-card-copy">
              React web app, Fastify server, and shared contracts package are all
              wired into one pnpm workspace.
            </div>
          </div>
        </section>

        <section className="grid two-up">
          <article className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Core module planning</p>
                <h2>First-class operator modules</h2>
              </div>
            </div>
            <div className="module-list">
              <div className="module-item">
                <strong>Command Deck</strong>
                <span>System overview, release queue, and first-response triage.</span>
              </div>
              <div className="module-item">
                <strong>Agents</strong>
                <span>Roster, desired-versus-observed state, and config lifecycle entry.</span>
              </div>
              <div className="module-item">
                <strong>Chat and Sessions</strong>
                <span>Operator-grade conversation flow with tool activity visibility.</span>
              </div>
              <div className="module-item">
                <strong>Audit</strong>
                <span>Revision, apply, restart, and rollback traceability.</span>
              </div>
            </div>
          </article>

          <article className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Shared package proof</p>
                <h2>Agent status domain</h2>
              </div>
            </div>
            <div className="status-grid">
              {agentStatuses.map((status) => {
                const meta = statusMeta[status];
                return (
                  <div key={status} className="status-card">
                    <div className={`status-chip ${meta.tone}`}>{meta.label}</div>
                    <p>{meta.description}</p>
                  </div>
                );
              })}
            </div>
          </article>
        </section>

        <section className="grid two-up">
          <article className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Implementation slices</p>
                <h2>What this scaffold unlocks next</h2>
              </div>
            </div>
            <div className="timeline">
              {milestoneItems.map((item, index) => (
                <div key={item.title} className="timeline-row">
                  <div className="timeline-index">0{index + 1}</div>
                  <div>
                    <h3>{item.title}</h3>
                    <p>{item.copy}</p>
                  </div>
                </div>
              ))}
            </div>
          </article>

          <article className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Run commands</p>
                <h2>Developer entry points</h2>
              </div>
            </div>
            <div className="command-list">
              <div className="command-item">
                <code>pnpm dev:web</code>
                <span>Start the Vite frontend.</span>
              </div>
              <div className="command-item">
                <code>pnpm dev:server</code>
                <span>Start the Fastify placeholder API.</span>
              </div>
              <div className="command-item">
                <code>pnpm build</code>
                <span>Build shared package, server, and web app.</span>
              </div>
              <div className="command-item">
                <code>pnpm typecheck</code>
                <span>Run TypeScript checks across the workspace.</span>
              </div>
            </div>
          </article>
        </section>
      </main>
    </div>
  );
}
