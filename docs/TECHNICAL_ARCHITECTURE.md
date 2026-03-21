# Technical Architecture

## 1. Architecture Goal

The system should provide an operator-grade web console on top of OpenClaw without becoming a second runtime.

For storage ownership and database selection across OpenClaw, Memory Hub, and Mission Control, the canonical decision is documented in [System Boundaries And Storage Strategy](./SYSTEM_BOUNDARIES_AND_STORAGE_STRATEGY.md).

The architecture must preserve a few hard rules:

- OpenClaw remains the runtime source of truth
- The product owns operator metadata, drafts, audit, and release tracking
- Browsers do not talk to OpenClaw Gateway directly
- Risky writes flow through one backend pipeline
- Realtime state stays explainable and debuggable

## 2. Chosen Technical Direction

### Frontend

- React
- Vite
- TypeScript
- TanStack Router
- TanStack Query
- Zustand
- Tailwind CSS
- shadcn/ui

### Backend

- Node.js
- Fastify
- TypeScript
- WebSocket server for realtime updates to the browser
- Zod for boundary validation
- Pino for logging

### Persistence

- SQLite as the local product-owned database
- Drizzle ORM for typed schema and migrations

### Testing

- Vitest for unit and integration tests
- Playwright for end-to-end operator flows

## 3. Why This Stack

### Why React plus Vite

The frontend is an interactive control surface with heavy state transitions, live updates, and operator workflows. React plus Vite keeps the stack lean while still supporting a rich SPA.

### Why Fastify

The product needs a BFF that can:

- proxy and normalize OpenClaw Gateway traffic
- protect write operations
- read local config and runtime files
- coordinate restart operations
- persist audit and revision history

Fastify is a strong fit because it is lightweight, fast, and easy to keep explicit.

### Why SQLite

The product is local-first and initially single-environment. SQLite is enough for:

- config revision history
- audit events
- operation progress
- drafts
- future user preferences

There is no reason to pay the PostgreSQL complexity tax in the first version.

### Why Not Pure Frontend Direct To Gateway

Direct browser-to-Gateway control would make the following much harder:

- protected writes
- revision conflict handling
- restart orchestration
- local file access
- audit durability
- token handling and redaction

This product needs a backend by design.

### Why Not Next.js As The Primary Choice

This product is closer to a local operator console than a content-heavy website. SSR is not the primary constraint. Realtime status, long-lived connections, and release workflows matter more.

## 4. System Context

```mermaid
flowchart LR
    A["Browser UI"] --> B["Mission Control Web App"]
    B --> C["Mission Control API Server"]
    C --> D["OpenClaw Gateway"]
    C --> K["Memory Hub API"]
    C --> E["OpenClaw Config Source"]
    C --> F["Restart Adapter"]
    C --> G["SQLite"]
    K --> L["Redis / Working Memory"]
    K --> M["Postgres + pgvector / Episodic + Semantic Memory"]
    K --> N["Cold Store / Files + Artifacts"]
    D --> H["Sessions, chat, status, presence, config APIs"]
    E --> I["openclaw config files or official config surfaces"]
    F --> J["manual/systemd/custom restart path"]
```

## 5. Deployment Topology

The default deployment is one trusted machine:

- browser on the same machine or same trusted network
- Fastify server running locally
- SQLite on local disk
- OpenClaw Gateway reachable from the server
- optional restart adapter configured locally

This keeps the first version aligned with the product's local-first and safe-by-default stance.

## 6. Source Of Truth Model

The architecture intentionally separates live truth from product-owned truth.

### OpenClaw-Owned Truth

- live sessions
- chat history
- agent presence and status
- runtime health
- current config
- config schema

### Memory Hub-Owned Truth

- canonical machine memory
- episodic summaries
- semantic facts and preferences
- entity and relation graph
- recall traces and promotion history
- artifact metadata and cold-store references

### Mission Control-Owned Truth

- config drafts
- config revisions
- operation records
- restart attempts
- audit events
- UI preferences
- future annotations and saved filters

### Important Rule

Mission Control should not create a shadow source of truth for all runtime state, and it should not absorb canonical machine memory into product-owned SQLite. It should project runtime state and memory state into operator-friendly views, not replace them.

## 7. High-Level Runtime Flow

### Read Path

1. Browser requests `/api/agents`
2. Fastify asks the OpenClaw client for live config and runtime signals
3. The backend combines desired and observed state into a normalized `AgentView`
4. Browser renders `AgentView`
5. Realtime updates arrive through the Mission Control WebSocket

### Write Path

1. Browser edits an agent draft
2. Fastify validates the draft against schema and product rules
3. Backend computes a diff against the current config revision
4. Backend creates a new pending revision
5. Backend applies the change using the OpenClaw config interface
6. Backend decides whether restart is required
7. Backend invokes the configured restart adapter if needed
8. Backend verifies post-apply health
9. Backend records final operation and audit outcomes

## 8. Backend Modules

The backend should be modular from the start. A recommended split is:

- `api`: Fastify routes, request validation, response shaping
- `gateway-client`: OpenClaw Gateway transport and message handling
- `memory-client`: Memory Hub transport, query, and moderation calls
- `projections`: desired-plus-observed state composition
- `config-engine`: draft validation, diffing, apply, rollback
- `restart-engine`: restart orchestration and adapters
- `operations`: long-running operation tracking
- `audit`: append-only audit event writer and queries
- `storage`: SQLite schema, repositories, migrations
- `auth`: local token gate and future operator identity hooks
- `files`: safe file readers for docs, memory, or config-adjacent resources

For the detailed memory architecture and delivery plan, see [Memory Hub Architecture](./MEMORY_HUB_ARCHITECTURE.md).

## 9. Frontend Modules

The frontend should mirror operator workflows rather than backend services.

- `app-shell`: layout, navigation, global connection state
- `agents`: list, filters, detail pages, draft editing
- `chat`: session selection, streaming conversation UI, tool activity
- `command-deck`: system overview and quick actions
- `audit`: timeline, operation detail, revision history
- `settings`: connectivity, restart strategy, safety gates
- `shared-ui`: cards, tables, status chips, timelines, diff surfaces
- `shared-domain`: typed contracts shared with the backend

## 10. BFF API Boundary

The browser should use Mission Control APIs only.

Recommended initial endpoints:

- `GET /api/system/summary`
- `GET /api/agents`
- `GET /api/agents/:agentId`
- `POST /api/agents`
- `PATCH /api/agents/:agentId/draft`
- `POST /api/agents/:agentId/validate`
- `GET /api/agents/:agentId/diff`
- `POST /api/agents/:agentId/apply`
- `POST /api/agents/:agentId/rollback`
- `GET /api/sessions`
- `GET /api/sessions/:sessionId`
- `POST /api/chat/send`
- `POST /api/chat/abort`
- `GET /api/audit`
- `GET /api/operations/:operationId`
- `GET /api/settings/connectivity`
- `PATCH /api/settings/restart-strategy`

The server may internally call many OpenClaw methods, but the browser sees one stable product API.

## 11. Realtime Architecture

The backend should maintain the OpenClaw connection and publish normalized updates to browsers.

### Backend To OpenClaw

- one managed WebSocket client per environment
- reconnect with backoff
- heartbeat and stale-connection detection

### Backend To Browser

- one application WebSocket channel
- server-pushed events for:
  - system summary changes
  - agent status changes
  - session updates
  - operation progress
  - restart lifecycle
  - audit stream updates

### Event Design Rule

Events should be normalized domain events such as `agent.status_changed`, not raw Gateway payload dumps.

## 12. Projection Layer

This product lives or dies by the quality of its projections.

The backend should create stable operator views:

- `SystemSummary`
- `AgentListItem`
- `AgentDetailView`
- `SessionListItem`
- `SessionDetailView`
- `OperationView`
- `AuditTimelineItem`

An `AgentDetailView` should explicitly contain:

- desired config summary
- observed runtime summary
- status
- last heartbeat
- current session summary
- latest errors
- pending draft metadata
- last successful revision

## 13. Config Engine

The config engine is the center of write-side correctness.

### Responsibilities

- fetch current config snapshot and revision hash
- fetch schema where available
- validate product-level constraints
- compute diffs
- produce revision records
- submit apply requests
- detect conflicts
- initiate rollback when requested

### Rules

- no optimistic success states on writes
- every apply must be linked to a revision
- concurrent writes must compare base revision or hash
- drafts are editable, revisions are immutable

## 14. Restart Engine

Restart orchestration must be explicit and adapter-driven.

### Restart Strategy Types

- `manual`
- `systemd`
- `custom_command`

### Strategy Notes

- `manual` is the safest default when no trusted automation exists
- `systemd` is the most likely first-class adapter on Linux hosts
- `custom_command` exists for controlled advanced setups and must require explicit configuration

`pm2` and `docker_compose` can be added later once the core release loop is stable.

### Restart Engine Responsibilities

- evaluate whether restart is required
- check adapter readiness
- execute restart or emit manual instructions
- track start, finish, and failure
- trigger post-restart health verification

## 15. SQLite Data Model

The database should store only product-owned durable state.

### Core Tables

- `config_drafts`
  - current editable draft per agent
- `config_revisions`
  - immutable saved revisions
- `operations`
  - high-level apply, restart, rollback, and validation runs
- `operation_steps`
  - step-by-step status for long-running operations
- `audit_events`
  - append-only operator and system timeline
- `settings`
  - local product settings such as restart strategy
- `ui_preferences`
  - optional persisted operator UI state

### Future Tables

- `environment_profiles`
- `annotations`
- `notifications`
- `saved_filters`

### Important Constraint

Do not persist raw OpenClaw session history as a second database unless there is a proven product need. Query live first, cache only when justified.

## 16. Suggested Repository Layout

```text
myOpenclaw/
  apps/
    web/
    server/
  packages/
    shared/
    openclaw-client/
    config-engine/
    restart-adapters/
  docs/
  scripts/
  .gitignore
  package.json
  pnpm-workspace.yaml
```

### Package Responsibilities

- `apps/web`: React application
- `apps/server`: Fastify server and runtime orchestration
- `packages/shared`: shared types, schemas, event contracts
- `packages/openclaw-client`: official-protocol Gateway client and adapters
- `packages/config-engine`: draft, diff, validation, revision logic
- `packages/restart-adapters`: restart strategy implementations

## 17. Security Model

- protected operations require local token auth
- secrets are never returned in full to the browser
- restart adapters are allowlisted by config, not user-input commands
- all write operations generate audit events
- read-only mode should be available globally
- configuration conflicts should fail closed, not auto-merge silently

## 18. Error Handling Strategy

- external source failures should be classified by source
- partial failures should degrade one surface, not crash the app shell
- apply failures should preserve the draft and the failed revision context
- restart failures should be separate from config-apply failures
- all operator-facing errors should include suggested next action when possible

## 19. Testing Strategy

### Unit Tests

- projection logic
- config diff logic
- schema validation
- restart adapter state logic

### Integration Tests

- Fastify routes
- SQLite repositories
- OpenClaw client normalization
- apply pipeline with mocked Gateway responses

### End-To-End Tests

- connect and load dashboard
- open agent detail
- start chat and receive streaming output
- edit draft and validate
- apply config and observe audit trail
- rollback a failed or test revision

## 20. Deferred Decisions

These are intentionally left open until implementation proves the need:

- multi-environment support in one UI
- role-based access control
- docs and memory editing depth
- secondary background workers for long-running sync
- full session history caching

## 21. Immediate Build Order

The architecture implies this implementation order:

1. workspace and monorepo setup
2. shared types and server skeleton
3. OpenClaw client and read-side projections
4. web shell and agent list
5. chat and session flows
6. config engine and revision persistence
7. apply pipeline and manual restart
8. systemd or custom restart support
9. audit hardening and E2E coverage
