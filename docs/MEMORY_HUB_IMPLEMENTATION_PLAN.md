# Memory Hub Implementation Plan

## 1. Purpose

This document turns the Memory Hub architecture into an implementation program for OpenClaw Mission Control.

For the currently agreed near-term execution order, see [Next Development Plan](./NEXT_DEVELOPMENT_PLAN.md).

It answers four practical questions:

- what to build first
- which modules belong in Mission Control versus Memory Hub
- how to keep delivery incremental and testable
- what "done" means for each slice

## 2. Delivery Principles

- Contract-first before infrastructure-first
- Read-side value before write-side complexity
- Keep Mission Control as the control plane
- Measure token savings and recall quality, not only feature count
- Introduce new storage only when the preceding slice proves its value

## 3. Current Starting Point

After the contract-first pass, the repository should treat memory work as having an initial scaffold:

- architecture direction defined in [Memory Hub Architecture](./MEMORY_HUB_ARCHITECTURE.md)
- product APIs reserved for memory surfaces
- shared schemas available for memory overview, agent memory, entity memory, search, and recall explanation
- server-side read adapter capable of serving draft memory views without a real Memory Hub backend

This means frontend work can begin before Redis, Postgres, or vector search are online.

## 4. Workstreams

### 4.1 Shared Contract Layer

Scope:

- shared Zod schemas
- response envelopes
- memory entity and relation vocabulary
- future write request contracts for annotations and promotions

Primary files:

- `packages/shared/src/index.ts`

Exit criteria:

- all planned read endpoints have stable response contracts
- server and frontend can both compile against the same types
- contract naming matches the memory architecture document

### 4.2 Mission Control Read Adapter

Scope:

- file-backed and projection-backed draft memory endpoints
- source health reporting
- per-agent memory view
- per-entity memory view
- memory search
- recall inspector response

Primary files:

- `apps/server/src/memory-read-model.ts`
- `apps/server/src/index.ts`

Exit criteria:

- the frontend can load memory pages without a real Memory Hub service
- endpoint payloads are explainable and stable
- disconnected or partial states are explicit

### 4.3 Mission Control UI Memory Surfaces

Scope:

- Agent Detail > Memory tab
- Docs and Memory workspace
- memory search results
- recall inspector
- source health indicators

Primary areas:

- `apps/web/src`

Exit criteria:

- operators can inspect what an agent remembers
- operators can see why a recall happened
- the UI clearly distinguishes partial mock projections from canonical memory

### 4.4 Memory Hub Core Service

Scope:

- standalone service or module boundary
- provider interface for working, episodic, semantic, and archive layers
- health endpoint
- ingestion endpoint
- query endpoint
- raw ingestion journal before full compaction

Recommended package layout:

- `services/memory-hub/`
  - `src/app.ts`
  - `src/routes/`
  - `src/providers/`
  - `src/ingest/`
  - `src/retrieval/`
  - `src/schema/`

Exit criteria:

- Mission Control can talk to Memory Hub through one API
- provider health is observable
- ingestion and retrieval are independently testable
- raw events can be accepted and deduplicated before full memory promotion logic is online

### 4.5 Warm Memory Storage

Scope:

- Postgres schema
- pgvector integration
- episode and fact storage
- entity and relation storage
- artifact metadata storage

Recommended tables:

- `episodes`
- `episode_chunks`
- `facts`
- `entities`
- `relations`
- `artifacts`
- `recall_events`
- `memory_promotions`

Exit criteria:

- memory retrieval no longer depends on raw file scanning alone
- semantic retrieval can return relevant facts and episodes
- entity graph traversal works for one-hop and two-hop expansion

### 4.6 Working Memory

Scope:

- Redis-backed task state
- session state
- recent summary cache
- open-loop cache
- recall result cache

Exit criteria:

- active-agent memory can refresh without replaying recent transcript tail
- recall latency for repeated related queries drops measurably
- stale working-memory entries expire automatically

### 4.7 Ingestion And Promotion

Scope:

- event normalization from OpenClaw and Mission Control
- candidate fact extraction
- episode compaction
- promotion review and audit trail

Producer sources:

- OpenClaw sessions
- OpenClaw tool events
- OpenClaw status changes
- Mission Control revisions
- Mission Control operations
- Mission Control annotations and approvals

Exit criteria:

- recent agent work becomes episodic memory automatically
- high-confidence durable knowledge can be promoted
- every promotion has provenance and moderation history

### 4.8 Observability And Quality

Scope:

- memory source health
- indexing freshness
- recall latency
- recall precision feedback
- token budget tracking

Success metrics:

- average context pack size versus transcript replay size
- recall hit rate for task-relevant memory
- percentage of operator-visible recalls with valid provenance
- time to diagnose "why did the agent do that"

## 5. Delivery Slices

### Slice A: Contract-First Read Prototype

Goal:

- unblock frontend and product iteration before real infrastructure exists

Scope:

- shared schemas
- draft memory read adapter
- read-only endpoints

Deliverables:

- `/api/memory/overview`
- `/api/agents/:agentId/memory`
- `/api/agents/:agentId/memory/episodes`
- `/api/entities/:entityType/:entityId/memory`
- `/api/memory/search`
- `/api/memory/recalls/:recallId`

Acceptance criteria:

- frontend can render memory views against local development data
- every payload includes partial-versus-connected signal
- recall inspector returns ranked items and context-pack summary

### Slice B: UI And Operator Readability

Goal:

- make memory visible and trustworthy inside Mission Control

Scope:

- agent memory tab
- docs and memory workspace
- recall inspector
- source health banners

Acceptance criteria:

- operators can answer "what does this agent currently remember"
- operators can answer "why was this memory recalled"
- memory panels degrade gracefully when source status is partial or disconnected

### Slice C: Warm Memory Foundation

Goal:

- replace derived-only memory with canonical episodic and semantic storage

Scope:

- Postgres
- pgvector
- first ingestion jobs
- first retrieval queries

Acceptance criteria:

- recent episodes and stable facts are stored outside Mission Control
- semantic search returns more than file-bridge matches
- Mission Control switches from draft adapter to Memory Hub API for selected endpoints

### Slice D: Working Memory And Recall Engine

Goal:

- reduce repeated context assembly cost for active tasks

Scope:

- Redis
- recall caches
- task-state snapshots
- bounded context-pack builder

Acceptance criteria:

- repeated related asks avoid replaying recent transcript history
- context packs stay within explicit per-agent budgets
- recall engine exposes ranking factors and suppression notes

### Slice E: Moderation, Promotion, And Governance

Goal:

- make long-term memory safe to trust

Scope:

- operator annotations
- promotion approval and rejection
- hide and pin actions
- retention and redaction rules

Acceptance criteria:

- long-term facts can be approved or rejected explicitly
- faulty memory can be hidden without deleting source evidence
- operator actions become auditable memory events

## 6. Recommended Module Layout

### Mission Control

- `packages/shared/src/index.ts`
  - API contracts and shared schemas
- `apps/server/src/memory-read-model.ts`
  - temporary draft adapter
- `apps/server/src/memory-client.ts`
  - future Memory Hub HTTP client
- `apps/server/src/index.ts`
  - route registration and response shaping
- `apps/web/src/features/memory/`
  - memory UI surfaces

### Memory Hub

- `services/memory-hub/src/routes`
  - read APIs, health, moderation APIs
- `services/memory-hub/src/providers`
  - Redis, Postgres, file bridge
- `services/memory-hub/src/ingest`
  - event normalization and compaction
- `services/memory-hub/src/retrieval`
  - ranking, graph expansion, context packing
- `services/memory-hub/src/schema`
  - SQL migrations and relation definitions

## 7. Detailed Build Order

1. Finalize shared contracts for all planned read endpoints.
2. Build the draft read adapter and wire it into Mission Control routes.
3. Build the frontend memory panels against the draft adapter.
4. Introduce a real `memory-client` boundary in Mission Control.
5. Stand up Memory Hub with health and read endpoints only.
6. Add Postgres plus pgvector and switch read endpoints progressively.
7. Add ingestion from OpenClaw sessions and Mission Control operations.
8. Add Redis-backed working memory.
9. Add moderation and promotion actions.
10. Add token and recall quality metrics to the Command Deck and Usage surfaces.

## 8. Proposed Milestones

### Milestone 1

- contract-first scaffold compiles
- read-only endpoints live
- frontend can begin integration

### Milestone 2

- memory UI lands in Mission Control
- operators can inspect memory and recall explanations

### Milestone 3

- Memory Hub service is online with Postgres-backed episodic and semantic memory

### Milestone 4

- working memory and context budget controls measurably reduce transcript replay

### Milestone 5

- memory moderation and governance become production-ready

## 9. Test Strategy

### Contract Tests

- validate every memory endpoint with shared Zod schemas
- snapshot representative payloads

### Adapter Tests

- derive memory views from fallback read model data
- verify empty, partial, and disconnected states

### Retrieval Tests

- confirm search ranking behavior on representative examples
- confirm recall inspector payloads remain stable

### Integration Tests

- Mission Control UI loads memory panels successfully
- source health warnings appear when Memory Hub is offline

### Quality Tests

- compare context pack token count versus transcript replay token count
- confirm recall explanations include provenance

## 10. Risks

- Risk: the draft adapter becomes permanent accidental architecture.
  - Guardrail: isolate it in `memory-read-model.ts` and keep `memory-client.ts` as the next hop.
- Risk: Memory Hub schema grows too abstract before retrieval quality improves.
  - Guardrail: measure retrieval usefulness slice by slice.
- Risk: Mission Control starts storing canonical memory in SQLite.
  - Guardrail: keep SQLite limited to product-owned annotations, sync metadata, and saved queries.
- Risk: graph modeling complexity explodes early.
  - Guardrail: keep graph traversal in Postgres first, delay Neo4j.

## 11. Recommended Immediate Next Tickets

1. Add `memory-client.ts` with an interface that can swap from draft adapter to real HTTP calls.
2. Build shared frontend query hooks for every memory read endpoint.
3. Implement Agent Detail > Memory tab against the new contracts.
4. Add a Docs and Memory overview page with source health, search, and recall drill-down.
5. Define initial Postgres migrations for `episodes`, `facts`, `entities`, `relations`, and `recall_events`.
