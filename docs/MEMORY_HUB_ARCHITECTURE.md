# Memory Hub Architecture

## 1. Purpose

This document defines how OpenClaw Mission Control should integrate with a dedicated memory system without collapsing product boundaries.

For the canonical ownership and database decision across OpenClaw, Memory Hub, and Mission Control, see [System Boundaries And Storage Strategy](./SYSTEM_BOUNDARIES_AND_STORAGE_STRATEGY.md).

The target outcome is:

- lower context replay cost for long-running agent work
- better cross-session and cross-agent recall
- operator-visible and explainable memory surfaces inside Mission Control
- a memory architecture that scales beyond flat files and raw transcript replay

## 2. Problem Statement

OpenClaw already produces valuable runtime signals, sessions, tool outputs, and workspace files. Mission Control already adds operator actions, revisions, and audit events. Today, however, long-running work still tends to rely on raw chat history, manual file reading, and weak recall patterns.

That creates four problems:

- context windows grow too fast across long conversations
- agents forget useful facts across sessions
- knowledge shared across agents is hard to normalize and retrieve
- operators cannot easily inspect why a memory was recalled or what an agent actually "knows"

The architecture in this document treats memory as a first-class plane rather than a side effect of transcripts or docs.

## 3. Design Goals

- Preserve the existing product thesis: Mission Control remains an operator console, not a second runtime.
- Introduce a dedicated Memory Hub as the canonical machine-memory plane.
- Keep human-readable files and docs as durable reference material rather than discard them.
- Replace transcript replay with structured recall, semantic search, and bounded context assembly.
- Make memory inspectable from Mission Control with clear provenance and recall explanations.
- Support incremental delivery. The system should be useful before every advanced component ships.

## 4. Non-Goals

- Replacing OpenClaw session storage or chat history ownership
- Moving all memory into Mission Control SQLite
- Requiring Neo4j, Elasticsearch, or a distributed architecture in the first delivery slice
- Turning Mission Control into a generic knowledge graph product

## 5. Three-Plane Model

Mission Control should operate inside a three-plane architecture:

1. Runtime Plane: OpenClaw
2. Memory Plane: Memory Hub
3. Control Plane: Mission Control

```mermaid
flowchart LR
    UI["Mission Control Browser UI"] --> MC["Mission Control API Server"]
    MC --> GW["OpenClaw Gateway"]
    MC --> MCDB["Mission Control SQLite"]
    MC --> MH["Memory Hub API"]

    GW --> RT["OpenClaw Runtime Truth"]

    MH --> REDIS["Redis<br/>Working Memory"]
    MH --> PG["Postgres + pgvector<br/>Episodic + Semantic Memory"]
    MH --> COLD["Cold Store<br/>Files, media, transcripts, artifacts"]

    FILES["Workspace Docs + Memory Files"] --> MH
    GW --> MH
    MC --> MH
```

### 5.1 Runtime Plane

OpenClaw remains the owner of:

- live sessions
- message flow
- tool execution
- presence and runtime status
- active config

### 5.2 Memory Plane

Memory Hub becomes the owner of:

- machine-readable episodic memory
- semantic facts, entities, and relations
- recall ranking and context packing inputs
- artifact summaries and cold-store references
- recall traces and promotion records

### 5.3 Control Plane

Mission Control remains the owner of:

- config drafts and revisions
- apply and rollback operations
- audit and operator metadata
- approval actions
- operator-facing memory views, annotations, and moderation actions

## 6. Source Of Truth Boundaries

The boundaries must stay explicit.

### OpenClaw-Owned Truth

- runtime state
- session history
- live agent execution
- gateway health and presence
- currently applied config

### Memory Hub-Owned Truth

- canonical machine memory
- episodic summaries
- semantic facts and preferences
- entity and relation graph
- recall candidates and recall explanations
- long-lived artifact metadata

### Mission Control-Owned Truth

- drafts
- revisions
- operations
- audit history
- operator notes and moderation decisions
- memory-side UI preferences and saved searches

### Important Rule

Mission Control should project memory, not absorb it. Memory Hub should project runtime memory state into operator-grade views, just as Mission Control projects runtime state into operator-grade control views.

## 7. Memory Model

The recommended model is a layered memory system.

### L0 Working Memory

Purpose:

- hold current task state
- hold recent turn summary
- hold unresolved slots and active constraints
- cache recent recall results

Recommended storage:

- Redis

Characteristics:

- low latency
- strongly time-bounded
- expiring by default
- optimized for active work, not durable truth

### L1 Episodic Memory

Purpose:

- capture task episodes, decision points, incidents, fixes, and handoffs
- preserve useful session history without replaying full transcripts

Recommended storage:

- Postgres

Characteristics:

- append-heavy
- queryable by time, task, agent, project, incident, and entity
- summarized and chunked for retrieval

### L2 Semantic Memory

Purpose:

- store stable facts, preferences, SOPs, relationships, and reusable lessons
- support cross-session and cross-agent recall

Recommended storage:

- Postgres plus pgvector
- ontology-aware entity and relation schema

Characteristics:

- slower-changing than episodic memory
- curated or promoted from episodic signals
- supports structured and semantic retrieval

### L3 Archive Memory

Purpose:

- retain raw transcripts, media, documents, screenshots, generated assets, and long artifacts

Recommended storage:

- file system or object store

Characteristics:

- referenced by metadata and summaries
- not injected into model context by default
- accessed only when higher layers point to it

## 8. Ontology-Oriented Entity Model

The Memory Hub should use a typed entity and relation model even if the first implementation stays inside Postgres tables.

Recommended entity types:

- `Agent`
- `Session`
- `Task`
- `Project`
- `Workspace`
- `Document`
- `Artifact`
- `Decision`
- `Issue`
- `Fix`
- `Policy`
- `Person`
- `Organization`
- `ChannelAccount`
- `Campaign`

Recommended relation types:

- `OWNS`
- `BELONGS_TO`
- `BLOCKS`
- `DEPENDS_ON`
- `DERIVED_FROM`
- `MENTIONS`
- `SOLVED_BY`
- `APPROVED_BY`
- `PUBLISHED_TO`
- `CONFLICTS_WITH`
- `PREFERS`

The first implementation does not need Neo4j. These relations can be modeled in Postgres and expanded with bounded graph traversal during recall.

## 9. Recommended Storage Topology

### 9.1 Redis

Suggested key families:

- `session_state:{agentId}:{sessionId}`
- `task_state:{taskId}`
- `recent_summary:{agentId}`
- `recall_cache:{agentId}:{queryHash}`
- `open_loops:{agentId}`

### 9.2 Postgres

Suggested core tables:

- `episodes`
- `episode_chunks`
- `facts`
- `entities`
- `relations`
- `decisions`
- `preferences`
- `artifacts`
- `artifact_chunks`
- `recall_events`
- `memory_promotions`
- `memory_annotations`

Suggested indexing strategy:

- B-tree indexes for time, agent, task, project, and entity scopes
- full-text search for exact and lexical retrieval
- pgvector embeddings for semantic recall

### 9.3 Cold Store

Cold storage should continue to point at:

- OpenClaw workspace files
- shared docs and memory files
- media assets
- generated reports
- raw transcripts when retained

The Memory Hub should store metadata, ownership, tags, hashes, summaries, and access paths rather than duplicate every file body.

## 10. Ingestion Pipeline

Memory should not depend on replaying the full transcript each time. It should be built asynchronously from meaningful signals.

Recommended pipeline:

1. Observe
   - ingest runtime events from OpenClaw
   - ingest operator events from Mission Control
   - ingest file and artifact changes from selected sources
2. Normalize
   - map inputs into a stable event schema
   - attach environment, agent, session, task, and entity references
3. Detect
   - identify candidate facts, decisions, incidents, fixes, preferences, and approvals
4. Compact
   - summarize a run of events into episode-level chunks
   - extract entities and relation candidates
5. Promote
   - move high-confidence durable knowledge into semantic memory
6. Index
   - refresh structured, lexical, and semantic retrieval surfaces

This pipeline should be asynchronous. Memory writes should not block normal agent chat or operator actions.

## 11. Retrieval And Context Assembly

The system should not solve long context by simply increasing window size.

Instead, each retrieval should follow a bounded pipeline:

1. Read working memory
   - current task
   - current phase
   - recent summary
   - unresolved loops
2. Apply structured filters
   - agent
   - project
   - task
   - account
   - artifact
3. Run semantic recall
   - retrieve the top relevant episode chunks, facts, and artifact summaries
4. Expand relations
   - one-hop or two-hop relation expansion only
5. Rank and explain
   - score by recency, scope match, confidence, and semantic relevance
6. Assemble context pack
   - target a strict token budget
   - include summaries, not raw transcripts
   - include file pointers for cold follow-up

### Recommended Retrieval Budget

- `main`-style strategic agents: 12 to 18 recalled objects
- operational agents: 8 to 12 recalled objects
- coding agents: 6 to 10 memory objects, preserving more budget for code context

## 12. Mission Control Integration

Mission Control should integrate at two layers:

- as an event producer into Memory Hub
- as a read and moderation console over Memory Hub

### 12.1 Events Mission Control Should Publish

- config draft created or updated
- revision created
- apply started, succeeded, or failed
- rollback started, succeeded, or failed
- restart started, succeeded, or failed
- operator annotation created
- approval or rejection decisions
- incident labels and postmortem notes

### 12.2 Read Views Mission Control Should Consume

- per-agent memory summary
- active open loops
- recent episodes
- top stable facts and preferences
- related incidents and fixes
- recall traces for a given answer or action
- source connectivity and indexing health

## 13. Proposed Mission Control APIs

The browser should keep talking only to Mission Control APIs. Mission Control then queries Memory Hub and reshapes responses into product-facing views.

Recommended read endpoints:

- `GET /api/memory/overview`
- `GET /api/agents/:agentId/memory`
- `GET /api/agents/:agentId/memory/episodes`
- `GET /api/entities/:entityType/:entityId/memory`
- `GET /api/memory/search?q=...`
- `GET /api/memory/recalls/:recallId`
- `GET /api/memory/health`

Recommended write endpoints:

- `POST /api/memory/annotations`
- `POST /api/memory/promotions/:candidateId/approve`
- `POST /api/memory/promotions/:candidateId/reject`
- `POST /api/memory/entries/:entryId/pin`
- `POST /api/memory/entries/:entryId/hide`

## 14. Mission Control UI Surfaces

Mission Control should expose memory in operator language, not storage-engine language.

Recommended surfaces:

- Agent Detail > Memory
  - current working summary
  - open loops
  - recent episodes
  - stable facts
  - recall explanations
- Docs and Memory Workspace
  - cross-agent memory search
  - long-term facts
  - daily memory views
  - artifact drill-down
  - indexing health
- Episode Timeline
  - incidents
  - fixes
  - decisions
  - approvals
- Recall Inspector
  - what was recalled
  - why it ranked
  - what was suppressed
  - source provenance

## 15. Security, Safety, And Governance

The memory system should make risk more visible, not less.

Required controls:

- redact secrets before promotion into semantic memory
- tag memory entries by source and sensitivity
- support retention rules by memory class
- make operator moderation actions auditable
- allow hiding or suppressing faulty memory entries
- record why a fact became long-term memory

## 16. Delivery Plan

### Phase 0: Contracts And Boundaries

- define the three-plane model
- define event schema and ownership rules
- define product-facing memory views

### Phase 1: Read-Only Memory Surfaces

- connect Mission Control to current file-backed docs and memory sources
- add source health and per-agent memory panels
- expose disconnected and partial states clearly

### Phase 2: Memory Hub Core

- introduce Postgres plus pgvector
- build ingestion pipeline for episodes, facts, entities, and relations
- bridge selected OpenClaw and Mission Control events into Memory Hub

### Phase 3: Working Memory And Recall Explainability

- add Redis-backed working memory
- add recall traces and context-pack inspection
- add operator moderation and annotation flows

### Phase 4: Advanced Retrieval

- expand lexical search where volume demands it
- evaluate Elasticsearch plus IK only if native search becomes insufficient
- evaluate a dedicated graph database only if Postgres relation traversal becomes a bottleneck

## 17. Risks And Mitigations

- Risk: Mission Control becomes a shadow runtime or shadow memory source.
  - Mitigation: keep runtime truth in OpenClaw and memory truth in Memory Hub only.
- Risk: memory quality is polluted by noisy transcript extraction.
  - Mitigation: separate event detection, promotion rules, and moderation.
- Risk: token savings do not materialize.
  - Mitigation: measure recall-pack size versus transcript replay size from the first slice.
- Risk: operators cannot trust recalled memory.
  - Mitigation: expose provenance, recall ranking, and moderation actions in the UI.

## 18. Recommended First Build Order

1. Add a dedicated memory architecture track to the project docs.
2. Extend Mission Control API contracts for read-only memory views.
3. Implement a simple file-bridge memory adapter for current docs and memory files.
4. Add Postgres plus pgvector as the first real Memory Hub store.
5. Add Redis working memory only after warm-memory retrieval is proven useful.
6. Delay Elasticsearch and Neo4j until search volume or graph complexity justifies them.
