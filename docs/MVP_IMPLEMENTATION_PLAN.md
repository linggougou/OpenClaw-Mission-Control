# MVP Implementation Plan

## 1. Goal

Ship the smallest version of OpenClaw Mission Control that fully supports the operator loop:

inspect -> change -> verify

This document turns the PRD and architecture into implementation slices that can be built and tested incrementally.

## 2. MVP Definition

The MVP is complete when an operator can:

- connect the product to one OpenClaw environment
- view all agents and their runtime status
- open a session and chat with an agent
- edit an agent safely
- validate and diff a change before apply
- apply the change and understand whether restart is required
- complete a restart flow or receive explicit manual restart instructions
- verify the result and inspect the audit trail

## 3. Slice Strategy

Each slice must end in a runnable product increment. No slice should exist only to set up future work without leaving something usable behind.

## 4. Slice 0: Workspace Foundation

### Scope

- create monorepo skeleton
- add package manager and workspace config
- add TypeScript base config
- add lint, format, and test base tooling
- create `apps/web` and `apps/server`
- create shared package skeletons

### Output

- bootable workspace
- consistent build commands
- baseline CI-ready project scripts

### Acceptance

- workspace install succeeds
- web and server packages build
- a placeholder page and health endpoint run locally

## 5. Slice 1: Shared Domain Contracts

### Scope

- define shared types for:
  - system summary
  - agent views
  - session views
  - operation views
  - audit events
- define Zod schemas for API boundaries
- define frontend-safe status enums

### Output

- one shared domain contract package used by both apps

### Acceptance

- server responses and frontend consumers both compile against shared contracts
- status definitions are stable and documented in code

## 6. Slice 2: OpenClaw Read Path

### Scope

- implement backend OpenClaw client wrapper
- connect to Gateway
- fetch or subscribe to live state needed for:
  - system summary
  - agent list
  - session list
- normalize raw OpenClaw signals into Mission Control projections

### Output

- working read-side API for overview, agents, and sessions

### Acceptance

- `GET /api/system/summary` returns real or clearly degraded data
- `GET /api/agents` returns normalized agent items
- `GET /api/sessions` returns session list data without raw payload leakage

## 7. Slice 3: Web Shell And Command Deck

### Scope

- build app shell
- add navigation
- implement connection state handling
- implement Command Deck
- implement Agents list page

### Output

- first usable operator UI

### Acceptance

- operator can load the app and understand connection status
- operator can see the agent roster and filter it
- degraded and disconnected states are visually distinct

## 8. Slice 4: Chat And Session Visibility

### Scope

- session list page
- session detail page
- chat composer
- streaming response surface
- tool activity cards
- abort control

### Output

- built-in operator chat flow with session drill-down

### Acceptance

- operator can send a message to an agent from the web UI
- operator can observe streaming output
- operator can inspect recent session history

## 9. Slice 5: Agent Detail And Desired Versus Observed

### Scope

- agent detail route
- desired config summary
- observed runtime summary
- recent errors
- current session summary
- status explanation block

### Output

- one complete operator page for an individual agent

### Acceptance

- operator can tell what the agent should be and what it currently is
- operator can jump from agent detail to chat, sessions, and audit

## 10. Slice 6: Draft Editing And Validation

### Scope

- draft persistence
- structured config form
- raw config fallback
- schema validation
- product-level validation rules
- diff preview

### Output

- safe editing flow before any live apply

### Acceptance

- invalid config is blocked before apply
- operator can inspect a readable diff
- draft changes survive page refresh

## 11. Slice 7: Apply Pipeline And Audit

### Scope

- revision creation
- apply pipeline
- operation tracking
- audit event writing
- post-apply verification

### Output

- first complete write-side release flow

### Acceptance

- each apply creates a revision and an operation record
- operator sees progress and final outcome
- audit timeline shows who did what and when

## 12. Slice 8: Restart Engine

### Scope

- restart strategy settings
- `manual` adapter
- one automated adapter:
  - `systemd` recommended first
- restart progress reporting
- restart failure handling

### Output

- safe restart orchestration

### Acceptance

- product can complete a config change that requires restart
- manual restart path is explicit when automation is unavailable
- restart outcomes appear in audit and operation views

## 13. Slice 9: Rollback And Hardening

### Scope

- rollback action
- revision comparison
- conflict detection
- optimistic-update cleanup
- error-state hardening
- E2E tests for core flows

### Output

- resilient MVP

### Acceptance

- operator can recover from a bad revision
- concurrent change conflicts are visible and safe
- core flows are covered by repeatable tests

## 14. MVP Exit Checklist

- one trusted OpenClaw environment can be connected
- command deck is usable
- agent roster is accurate enough for operations
- chat parity is functional
- desired versus observed state is visible per agent
- draft, validate, diff, apply, restart, verify flow works
- audit trail exists for all protected operations
- the app remains usable when optional sources are missing

## 15. Suggested Engineering Order

If one engineer is leading the work, a strong order is:

1. Slice 0
2. Slice 1
3. Slice 2
4. Slice 3
5. Slice 4
6. Slice 5
7. Slice 6
8. Slice 7
9. Slice 8
10. Slice 9

If two engineers are working in parallel after Slice 2:

- Track A: web shell, command deck, agents, chat
- Track B: config engine, revisions, apply pipeline, audit

## 16. Delivery Risks

- Gateway behavior may differ across OpenClaw versions
- Config schema or apply semantics may evolve
- Restart automation may be environment-specific
- Chat parity may expose edge cases in streaming and abort handling
- Draft editing can expand in scope if raw config fallback is not controlled

## 17. Anti-Scope-Creep Rules

- do not build tasks, approvals, usage, docs, or memory before the core loop is stable
- do not add multi-environment support to MVP
- do not build team permissions before operator workflows are solid
- do not create a second runtime-state database for convenience

## 18. What Comes Right After MVP

After the MVP exits cleanly, the next expansion should be:

- collaboration view
- usage and context pressure
- docs and memory
- task and approval surfaces
- batch operations and templates
