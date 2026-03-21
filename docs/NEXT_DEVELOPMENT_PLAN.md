# Next Development Plan

## Purpose

This document turns the current architecture decision into the next executable delivery plan for both `OpenClaw` and `Mission Control`.

It is not a long-range vision document. It is the default execution plan for the next 3 to 6 weeks. Any change to this plan should be synchronized with:

- `/Users/ling/.openclaw/workspace/NEXT_DEVELOPMENT_PLAN.md`

The active parallel work slices for the current round live here:

- `/Users/ling/.openclaw/workspace/ACTIVE_DELIVERY_SLICES.md`
- `/Users/ling/codeHome/myOpenclaw/docs/ACTIVE_DELIVERY_SLICES.md`

## Current Baseline

The following foundation is already in place:

- `OpenClaw` has a defined one-person-company runtime architecture, queue discipline, file truth, and low-token context strategy
- `Mission Control` already exposes memory read contracts, Agent Memory surfaces, and Docs and Memory views
- `Memory Hub` already exists as a standalone service boundary with:
  - `seed` provider
  - `postgres` provider skeleton
  - Postgres schema
  - pure Node bootstrap scripts
- first real write paths are now in place:
  - `OpenClaw builder_closeout` can write best-effort ingestion events
  - `Mission Control apply / restart` can write operator events
  - `Memory Hub` can compact raw ingestion journal rows into first-pass canonical memory
- storage ownership has been fixed:
  - `OpenClaw` = runtime + file truth
  - `Mission Control` = `SQLite`
  - `Memory Hub` = `Postgres + pgvector`

## Delivery Strategy

The next phase should prioritize real working loops over additional conceptual expansion.

Default priority order:

1. stabilize `ingestion_events -> canonical memory` compaction and promotion
2. expand structured event coverage from `OpenClaw`
3. expand operator event coverage from `Mission Control`
4. add moderation / annotation / promotion controls
5. evaluate `Redis` only after real retrieval metrics exist

Explicitly deferred:

- no `Neo4j` in this phase
- no `Elasticsearch` in this phase
- no canonical memory in `Mission Control SQLite`
- no effort to turn `OpenClaw` into the machine-memory primary store

## Phase 1 - Real Postgres Read Path

### Goal

Move `Memory Hub` from scaffold validation into a real `Postgres`-backed read path consumed by `Mission Control remote_hub`.

### Main Work

- provision a usable local or development `Postgres`
- run `db:memory-hub:bootstrap`
- launch `MEMORY_HUB_PROVIDER=postgres`
- point `Mission Control` to `remote_hub`
- validate `health`, `overview`, `agent memory`, `entity memory`, and `recall` on real storage

### Exit Criteria

- `Memory Hub /healthz` is healthy on Postgres
- `Mission Control /api/memory/health` reports `remote_hub`
- `Docs and Memory` renders real Postgres-backed memory
- the main development path no longer depends on `seed`

## Phase 2 - OpenClaw Event Production

### Goal

Make `OpenClaw` a structured memory event producer instead of relying only on file memory and manual promotion.

### Main Work

- define the first ingestion event types:
  - `session_summary`
  - `decision`
  - `issue`
  - `fix`
  - `handoff`
  - `task_state_change`
- map event origins:
  - session outputs
  - tool events
  - task close-out actions
- extend close-out flows so they can emit ingestible payloads for Memory Hub
- connect one or two critical lanes first

### Exit Criteria

- at least one `builder` delivery flow writes episodes and facts into Memory Hub
- recent task knowledge can be recalled without replaying long chat history
- the first runtime-driven recall traces are inspectable in Mission Control

## Phase 3 - Mission Control Operator Event Ingestion

### Goal

Make operator actions part of memory provenance instead of leaving them only in product-side audit records.

### Main Work

- ingest operator actions such as:
  - apply
  - rollback
  - restart
  - validation
  - approval
  - annotation
- tag provenance clearly as runtime-driven or operator-driven
- ensure recall detail can explain that origin

### Exit Criteria

- one change lifecycle can be reconstructed from apply through restart and approval
- recall explanations can show whether a memory item came from runtime or operator control

## Phase 4 - Moderation, Annotation, Promotion Loop

### Goal

Turn memory from passive storage into an inspectable and governable system.

### Main Work

- add annotation and moderation APIs
- support:
  - approve
  - reject
  - hide
  - pin
  - merge
- add promotion review records
- expose those controls in Mission Control

### Exit Criteria

- operators can explicitly govern memory items
- promotion has an audit trail
- recall explanations can surface moderation influence

## Phase 5 - Working Memory Evaluation

### Goal

Only after the real read/write path is stable, decide whether `Redis` is justified.

### Main Work

- measure:
  - recall latency
  - context pack token size
  - recall hit rate
  - repeated-query cache value
- identify which state families deserve working-memory treatment:
  - `session_state`
  - `task_state`
  - `recent_summary`
  - `recall_cache`
- introduce `Redis` only if those measurements justify it

### Exit Criteria

- Redis adoption is backed by real metrics
- if value is weak, Postgres + file truth remains the default

## Responsibilities By System

### OpenClaw

Next focus:

- structured event production
- queue and brief discipline
- file-truth governance
- low-token context assembly
- lane-specific structured outputs

### Mission Control

Next focus:

- remote_hub validation and observability
- operator memory views
- explainability
- moderation and approval controls

### Memory Hub

Next focus:

- real `Postgres + pgvector` operation
- ingestion API
- search / recall / entity / episode APIs
- provenance and promotion records

## Immediate Top 5

1. stand up a real `Postgres` instance and run `db:memory-hub:bootstrap`
2. validate the complete `remote_hub` read path on `postgres`
3. define and implement the first `OpenClaw -> Memory Hub` ingestion schema
4. make task close-out flows emit ingestion payloads
5. connect `Mission Control` operator actions as a second ingestion source

## Guardrails

- do not automate every write path from day one
- do not add `Redis` before retrieval metrics exist
- do not introduce `Neo4j` for conceptual neatness
- do not move canonical memory into `Mission Control SQLite`

## Synchronization Requirement

Any change to this plan should also update:

- `/Users/ling/.openclaw/workspace/NEXT_DEVELOPMENT_PLAN.md`
- `/Users/ling/.openclaw/workspace/SYSTEM_BOUNDARIES_AND_STORAGE_STRATEGY.md`
- `/Users/ling/codeHome/myOpenclaw/docs/SYSTEM_BOUNDARIES_AND_STORAGE_STRATEGY.md`
