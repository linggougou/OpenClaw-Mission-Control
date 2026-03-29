# Memory Hub Connectivity

## 1. Purpose

This document explains how Mission Control connects to memory data today, how to switch from local projection mode to a real remote Memory Hub, and how operators should diagnose connectivity problems.

It is intentionally narrower than the main architecture document:

- the architecture document explains the target system shape
- this document explains how the connection boundary behaves in production

## 2. Provider Modes

Mission Control currently supports two memory provider modes.

### 2.1 `local_projection`

Use this mode when:

- the standalone Memory Hub is not online yet
- frontend and operator workflows need to proceed anyway
- the team is still validating contracts and page design

Behavior:

- Mission Control reads local session, audit, and workspace projections
- `/api/memory/overview` and related read endpoints remain available
- `/api/memory/health` reports `providerMode = local_projection`
- health status is usually `partial`, because this is a bridge, not a canonical memory plane

Operational meaning:

- good for product iteration
- not suitable as the final source of truth for episodic and semantic memory

### 2.2 `remote_hub`

Use this mode when:

- a standalone Memory Hub service is online
- Mission Control should stop behaving like a draft adapter
- operators need probe-based visibility into a real memory backend

Behavior:

- Mission Control sends memory reads through `memory-client.ts`
- `/api/memory/health` probes the remote service instead of synthesizing a local bridge status
- overview payloads are still normalized to the same frontend contract
- runtime and operator producers can post raw memory events to `POST /api/memory/ingest`

Operational meaning:

- Mission Control stays the control plane
- Memory Hub becomes the canonical memory plane

## 3. Environment Variables

Mission Control uses the following environment variables for memory connectivity.

### Required for local projection

No extra variables are required.

Default behavior:

```bash
MISSION_CONTROL_MEMORY_PROVIDER=local_projection
```

### Required for remote hub

```bash
MISSION_CONTROL_MEMORY_PROVIDER=remote_hub
MEMORY_HUB_BASE_URL=http://127.0.0.1:8788
```

### Optional remote hub settings

```bash
MEMORY_HUB_HEALTH_PATH=/healthz
```

Notes:

- `MEMORY_HUB_BASE_URL` should point at the root of the Memory Hub service
- `MEMORY_HUB_HEALTH_PATH` defaults to `/healthz`
- Mission Control will probe both the health path and the memory overview API

### Memory Hub service settings

When running the standalone Memory Hub scaffold itself, these variables control the bind address:

```bash
MEMORY_HUB_PROVIDER=seed
MEMORY_HUB_HOST=127.0.0.1
MEMORY_HUB_PORT=8788
```

Notes:

- `8788` is the default scaffold port
- if another local process already uses `8788`, move the service to a free port and update `MEMORY_HUB_BASE_URL` accordingly
- `MEMORY_HUB_PROVIDER=seed` keeps the standalone service on the in-memory seed provider
- the standalone service now exposes both read endpoints and `POST /api/memory/ingest`

### Postgres warm memory settings

Switch the Memory Hub scaffold to the first real storage layer with:

```bash
MEMORY_HUB_PROVIDER=postgres
DATABASE_URL=postgres://user:password@127.0.0.1:5432/openclaw_memory
```

Notes:

- `DATABASE_URL` is required when `MEMORY_HUB_PROVIDER=postgres`
- initialize the schema from [`apps/memory-hub/sql/001_memory_hub_init.sql`](../apps/memory-hub/sql/001_memory_hub_init.sql) before starting the service
- the first Postgres version supports structured reads now; vector recall depends on the `pgvector` extension being available

### Local macOS setup used in development

On the current macOS development machine, the working local setup is:

```bash
brew install postgresql@17 pgvector
brew services start postgresql@17
/opt/homebrew/opt/postgresql@17/bin/createdb openclaw_memory
/opt/homebrew/opt/postgresql@17/bin/psql openclaw_memory -c 'create extension if not exists vector;'
```

Then use:

```bash
DATABASE_URL='postgresql://ling@127.0.0.1:5432/openclaw_memory'
```

Notes:

- this local setup uses peer-style local access for the current macOS user
- if the database already exists, `createdb` can be skipped
- `pgcrypto` is created automatically by the bootstrap SQL

### Pure Node bootstrap commands

If the operator machine does not have `psql` installed, use the built-in Node scripts instead:

```bash
DATABASE_URL=postgres://user:password@127.0.0.1:5432/openclaw_memory \
corepack pnpm -C /Users/ling/codeHome/myOpenclaw db:memory-hub:init
```

```bash
DATABASE_URL=postgres://user:password@127.0.0.1:5432/openclaw_memory \
corepack pnpm -C /Users/ling/codeHome/myOpenclaw db:memory-hub:seed
```

```bash
DATABASE_URL=postgres://user:password@127.0.0.1:5432/openclaw_memory \
corepack pnpm -C /Users/ling/codeHome/myOpenclaw db:memory-hub:bootstrap
```

```bash
DATABASE_URL=postgres://user:password@127.0.0.1:5432/openclaw_memory \
corepack pnpm -C /Users/ling/codeHome/myOpenclaw db:memory-hub:compact
```

```bash
DATABASE_URL=postgres://user:password@127.0.0.1:5432/openclaw_memory \
corepack pnpm -C /Users/ling/codeHome/myOpenclaw db:memory-hub:backfill-promotions
```

```bash
DATABASE_URL=postgres://user:password@127.0.0.1:5432/openclaw_memory \
corepack pnpm -C /Users/ling/codeHome/myOpenclaw db:memory-hub:list-pending-promotions -- --limit 20
```

```bash
DATABASE_URL=postgres://user:password@127.0.0.1:5432/openclaw_memory \
corepack pnpm -C /Users/ling/codeHome/myOpenclaw db:memory-hub:review-promotion -- \
  --promotion-key promotion_fact_example \
  --decision approved \
  --actor ops-reviewer \
  --comment "approved for long-term memory"
```

Operational notes:

- `db:memory-hub:init` only applies schema and extensions
- `db:memory-hub:seed` only upserts demo entities, loops, episodes, facts, artifacts, recalls, and promotions
- `db:memory-hub:bootstrap` runs both steps in order and is the fastest path for local remote-hub validation
- `db:memory-hub:compact` scans the raw `ingestion_events` journal and materializes the first canonical `episodes`, `facts`, and `relations`
- `db:memory-hub:backfill-promotions` repairs missing `memory_promotions` for already materialized canonical `episodes / facts`
- `db:memory-hub:list-pending-promotions` lists current pending promotion candidates
- `db:memory-hub:review-promotion` approves or rejects a single promotion candidate without changing the server/UI path yet
- demo rows are written idempotently and marked with the internal `memory_hub_demo` seed tag
- raw ingest events are stored in the `ingestion_events` journal first; later compaction and promotion can map them into canonical memory tables
- if `MEMORY_HUB_COMPACT_AFTER_INGEST=true`, the ingest API will attempt a best-effort compaction pass for the current event keys after journaling succeeds

## 4. Health Probe Behavior

Mission Control exposes:

- `GET /api/memory/health`

This endpoint does not replace Memory Hub health. It translates provider state into a stable Mission Control contract for the UI.

### 4.1 Local projection response

In `local_projection`, the response is synthesized from the current bridge mode and returns three conceptual probes:

- `provider_mode`
- `projection_adapter`
- `canonical_hub`

Expected result:

- `provider_mode`: `connected`
- `projection_adapter`: `connected`
- `canonical_hub`: `not_connected`

This is healthy for local bridge mode.

### 4.2 Remote hub response

In `remote_hub`, Mission Control actively probes:

- the remote health endpoint
- the remote memory overview endpoint

Expected result:

- both probes `connected`
- top-level status `connected`

Possible degraded state:

- one probe succeeds, one probe returns non-200
- top-level status becomes `partial`

Failure state:

- network failure, DNS failure, TLS failure, or connection refusal
- top-level status becomes `not_connected`

## 5. UI Semantics

The `Docs and Memory` page should show three different meanings clearly:

- `providerMode`: where the memory view comes from
- `status`: whether the current memory path is connected, partial, or not connected
- `probes`: which concrete checks passed or failed

This distinction matters because:

- `local_projection + partial` is expected and usable
- `remote_hub + partial` means the standalone service is reachable but not fully healthy
- `remote_hub + not_connected` means the memory plane is unavailable

## 6. Recommended Rollout

### Stage 1: local projection by default

Use this while:

- contracts are stabilizing
- UI is still evolving
- Memory Hub is not yet deployed

### Stage 2: remote hub in development

Switch one environment to:

```bash
MISSION_CONTROL_MEMORY_PROVIDER=remote_hub
MEMORY_HUB_BASE_URL=http://127.0.0.1:8788
```

Start the scaffold:

```bash
corepack pnpm -C /Users/ling/codeHome/myOpenclaw dev:memory-hub
```

Or start it directly on Postgres:

```bash
MEMORY_HUB_PROVIDER=postgres \
DATABASE_URL=postgres://user:password@127.0.0.1:5432/openclaw_memory \
MEMORY_HUB_COMPACT_AFTER_INGEST=true \
corepack pnpm -C /Users/ling/codeHome/myOpenclaw dev:memory-hub:postgres
```

If the database is empty, bootstrap it first:

```bash
DATABASE_URL=postgres://user:password@127.0.0.1:5432/openclaw_memory \
corepack pnpm -C /Users/ling/codeHome/myOpenclaw db:memory-hub:bootstrap
```

Point Mission Control at the remote hub:

```bash
MEMORY_HUB_BASE_URL=http://127.0.0.1:8788 \
corepack pnpm -C /Users/ling/codeHome/myOpenclaw dev:server:remote-hub
```

If your local Mission Control server is already using the default port, start a second instance with another port:

```bash
PORT=4312 MEMORY_HUB_BASE_URL=http://127.0.0.1:8790 \
corepack pnpm -C /Users/ling/codeHome/myOpenclaw dev:server:remote-hub
```

Then verify:

- `/api/memory/health`
- `/api/memory/overview`
- `Docs and Memory` probe card

### Stage 3: remote hub as normal path

Promote remote hub only after:

- overview and health both succeed consistently
- recall explanations still render correctly
- operator diagnostics remain readable

## 7. Builder Live Smoke

This section ties the memory connection rules to the builder live smoke path used by Mission Control operators.

The same scripts now also support a second validated lane via `--lane ops`. Builder remains the default path, but the live smoke harness is no longer builder-only.

For operator duty runs that need both primary lanes, use:

```bash
/Users/ling/.openclaw/company/90_ops/scripts/team_console_multi_lane_live_smoke_matrix.mjs
```

The current matrix run also writes runtime reports to:

- `/Users/ling/.openclaw/workspace/runtime/team-console-live-stack/multi-lane-smoke/last-report.json`
- `/Users/ling/.openclaw/workspace/runtime/team-console-live-stack/multi-lane-smoke/last-report.md`

Mission Control now also exposes the latest report through:

- `GET /api/team/smoke/latest`

When the UI is healthy, operators can see the same latest result directly from the Team Console hero area under `最近 Smoke`.

### 7.1 Recommended local startup order

Use this order for repeatable smoke runs:

1. Start Memory Hub first on `8788`
2. Start Mission Control server next on `4311`
3. Start Mission Control web last on `5173`

Suggested environment shape:

```bash
DATABASE_URL='postgresql://ling@127.0.0.1:5432/openclaw_memory' \
MEMORY_HUB_PROVIDER=postgres \
MEMORY_HUB_PORT=8788 \
corepack pnpm dev:memory-hub:postgres
```

```bash
MISSION_CONTROL_MEMORY_PROVIDER=remote_hub \
MEMORY_HUB_BASE_URL='http://127.0.0.1:8788' \
PORT=4311 \
corepack pnpm dev:server:remote-hub
```

```bash
corepack pnpm dev:web
```

Port conventions:

- `8788` for Memory Hub
- `4311` for Mission Control server
- `5173` for Mission Control web
- if any port changes, update the downstream URL or `PORT` value in the same run so the three processes still point at each other correctly

### 7.2 Diagnostics during smoke

Use these endpoints to separate memory issues from workflow issues:

- `GET /api/memory/health`
- `GET /api/team/workflow/builder`
- `GET /api/team/workflow/ops` when validating the second lane

How to read them:

- if `/api/memory/health` is `connected` or `partial`, the Memory Hub path is reachable
- if `/api/memory/health` is `not_connected`, fix `MEMORY_HUB_BASE_URL`, the Memory Hub process, or port reachability first
- if `/api/team/workflow/builder` is empty, stale, or 404 while memory is healthy, the builder read model is the likely problem, not the memory plane
- if builder data exists but the UI still fails, the issue is in Mission Control rendering or lane wiring rather than the upstream services

## 8. Troubleshooting Guide

### Symptom: `/api/memory/health` returns `502`

Likely causes:

- `MEMORY_HUB_BASE_URL` is missing or wrong
- the remote service is down
- the service is reachable but returns an unexpected response

Check:

- environment variables
- remote process status
- reverse proxy or port binding

### Symptom: health is connected, but overview is partial

Likely causes:

- the health endpoint is alive, but the memory API contract is incomplete
- the service is up, but retrieval routes are not ready

Check:

- remote `/api/memory/overview`
- response envelope shape
- server logs for parse failures

### Symptom: provider mode says `local_projection`

Likely causes:

- `MISSION_CONTROL_MEMORY_PROVIDER` is unset
- a deployment still uses the default bridge configuration

Check:

- environment file actually loaded by the Mission Control server
- process restart after config change

### Symptom: probes show `not_connected`

Likely causes:

- network error
- DNS resolution failure
- TLS certificate failure
- connection timeout

Check:

- base URL
- port reachability
- certificate chain
- service firewall and bind address

## 9. Design Constraint

Mission Control must not become the memory database.

Even after remote connectivity is enabled:

- Mission Control remains the control plane
- Memory Hub remains the memory plane
- runtime truth still belongs to OpenClaw

This keeps responsibilities stable and makes operator-facing diagnostics easier to trust.
