# System Boundaries And Storage Strategy

## Purpose

This document fixes the current architecture decision for storage ownership across `OpenClaw`, `Memory Hub`, and `Mission Control`.

It is intended to prevent implementation drift. If future work needs to violate these boundaries, the document should be updated first instead of letting the codebase drift silently.

## Mirror Sync Rule

This document must remain semantically aligned with its mirror copy:

- `/Users/ling/.openclaw/workspace/SYSTEM_BOUNDARIES_AND_STORAGE_STRATEGY.md`

Any future change to the conclusions, ownership rules, database choices, default execution model, or guardrails in this file must be reviewed and synchronized into the mirror document as part of the same change.

## Final Decision

### 1. Keep the three-plane architecture

- `OpenClaw` = Runtime Plane
- `Memory Hub` = Memory Plane
- `Mission Control` = Control Plane

### 2. Do not force one database across both systems

The recommended design is layered storage, not one shared database for everything.

Use:

- `OpenClaw`: runtime truth plus human-readable file truth
- `Mission Control`: `SQLite`
- `Memory Hub`: `Postgres + pgvector`
- `Cold Store`: filesystem / media directories / future object storage
- `Redis`: optional later addition for working memory only

### 3. Storage ownership by system

#### Mission Control

Database: `SQLite`

Owns:

- config drafts
- config revisions
- operation records
- restart attempts
- audit events
- settings
- operator annotations
- memory sync metadata

Why:

- local-first deployment
- single-machine default topology
- product-owned metadata rather than large-scale machine memory
- lower operational complexity for the control plane

#### Memory Hub

Database: `Postgres + pgvector`

Owns:

- episodic memory
- semantic memory
- entities
- relations
- recall events
- recall items
- artifact metadata
- promotion history

Why:

- better fit for structured recall
- better fit for typed entities and relations
- better extension path for semantic retrieval
- more appropriate canonical store for machine memory than SQLite

#### OpenClaw

No new “make OpenClaw itself the memory database” initiative should be the default path.

OpenClaw continues to own:

- runtime state
- sessions
- chat history
- tool execution
- active config
- workspace files, SOPs, briefs, and human-readable memory files

Why:

- its primary role is runtime orchestration, not memory-database ownership
- it should evolve into an event producer for Memory Hub rather than a second memory backend

## Why not all SQLite

SQLite is a strong fit for Mission Control, but not for canonical machine memory once the system needs:

- cross-agent recall
- cross-session recall
- entities and relations
- recall traces
- future vector retrieval

Using SQLite everywhere would overfit the control plane and underfit the memory plane.

## Why not all Postgres

If forced to choose one database only, Postgres is the safer universal choice.

But that is still not the best architecture today, because:

- Mission Control is local-first and product-metadata-heavy
- the control plane does not yet justify the added operational weight
- unifying purely for consistency would increase complexity without enough operator value

So:

- “single database everywhere” is not the recommended target
- “layered storage by ownership” is the recommended target

## Redis Position

Redis is not phase-1 mandatory.

Introduce Redis only after working-memory value is proven in practice, for example:

- `session_state`
- `task_state`
- `recent_summary`
- `recall_cache`
- `open_loops`

Until then:

- stabilize Postgres-backed warm memory first
- keep Redis as a later optimization, not a prerequisite

## Cold Store Boundary

The following should not be moved into Mission Control SQLite and should not be injected into model context by default:

- raw transcripts
- videos
- audio
- screenshots
- large attachments
- rendered outputs

These should remain in:

- filesystem paths
- workspace directories
- media folders
- future object storage

Memory Hub should store only:

- summaries
- URIs / paths
- metadata
- tags
- hashes
- related entities

## Development Implications

### OpenClaw should strengthen

- event production
- task brief discipline
- file truth governance
- low-token context assembly
- structured decision / issue / fix / handoff outputs

### Mission Control should strengthen

- operator-facing memory views
- recall explainability
- moderation and annotation surfaces
- stable Memory Hub API integration

### Memory Hub should strengthen

- migration from `seed` to `Postgres + pgvector`
- runtime event ingestion from OpenClaw
- operator event ingestion from Mission Control
- stable read APIs for search, recall, entities, and episodes

## Guardrails

The following drifts are explicitly disallowed:

- putting canonical machine memory into Mission Control SQLite
- putting product drafts / revisions / audit into Memory Hub Postgres
- turning OpenClaw itself into the canonical machine-memory database
- forcing both systems into one mixed schema for the sake of superficial consistency

## Fallback If Only One Database Is Allowed

If deployment constraints later force a single database choice:

- choose `Postgres`
- do not choose `SQLite`

But this is a fallback, not the preferred architecture.

## Default Execution From Now On

From this point forward, the default architecture is:

- `OpenClaw`: runtime truth + file truth
- `Mission Control`: `SQLite`
- `Memory Hub`: `Postgres + pgvector`
- `Cold Store`: filesystem / media directories
- `Redis`: evaluate in Phase 2

## Sync Requirement

Any future edit to this document should also explicitly update:

- `/Users/ling/.openclaw/workspace/SYSTEM_BOUNDARIES_AND_STORAGE_STRATEGY.md`
