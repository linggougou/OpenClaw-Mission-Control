# Active Delivery Slices

## Purpose

This document fixes the current parallel delivery slices, write boundaries, and acceptance targets.

The goal of this round is to take the already-surfaced latest smoke result
and move it under automated regression,
so this operator-critical signal stays protected as Team Console evolves.

Any change to this file should also update:

- `/Users/ling/.openclaw/workspace/ACTIVE_DELIVERY_SLICES.md`

## Slice Overview

### Slice A - Latest Smoke Regression Task

- Goal:
  - create a new real task that owns latest smoke regression
  - make that task itself move through `inbox -> doing -> review -> done`
- Primary write scope:
  - `/Users/ling/.openclaw/company/03_delivery/projects/**`
  - `/Users/ling/.openclaw/company/queues/**`
- Current focus:
  - create a real task for “team console latest smoke regression”
  - decide whether this round should land in live browser smoke, local e2e, or both
  - continue using `task_lifecycle.mjs` for real handoff, review, and closeout
- Exit criteria:
  - at least one real task explicitly owns latest smoke regression
  - the task file captures the regression entry, checks, and verification path
  - the task is a true development entry point, not just a planning note

### Slice B - Mission Control Smoke Regression Path

- Goal:
  - protect the Team Console `最近 Smoke` card with automation
  - cover `runtime report -> server read path -> web surface -> smoke check`
- Primary write scope:
  - `/Users/ling/codeHome/myOpenclaw/apps/web/src/**`
  - `/Users/ling/codeHome/myOpenclaw/apps/web/e2e/**`
  - `/Users/ling/codeHome/myOpenclaw/docs/**`
- Current focus:
  - reuse the existing live browser smoke path first
  - check at least card presence, latest completion time or empty-state copy, and lane-level status
  - keep smoke result separate from memory governance
- Exit criteria:
  - automation stably covers the latest smoke card
  - the check is verified against real runtime data
  - docs explain where operators should look and which regression path protects it

### Slice C - Daily-use Operator Polish

- Goal:
  - keep tightening daily operator ergonomics
  - make smoke results, queue truth, task detail, and Docs & Memory boundaries clearer
- Primary write scope:
  - `/Users/ling/codeHome/myOpenclaw/docs/**`
  - `/Users/ling/codeHome/myOpenclaw/apps/web/src/views/**`
- Current focus:
  - keep the Team Console smoke story legible for operators
  - preserve the current multi-lane smoke path
  - avoid brittle checks that overfit the current layout
- Exit criteria:
  - operators can directly see the latest smoke result
  - existing Team Console semantics and multi-lane smoke behavior do not regress
  - docs and actual UI stay aligned

## Main Rollout Reserved Scope

- `/Users/ling/codeHome/myOpenclaw/packages/shared/src/index.ts`
- cross-system synchronization docs
- real task brief ownership, queue-flow transitions, smoke closeout, and final verification

## Current Default Order

1. create the real task that owns latest smoke regression
2. wire the latest-smoke card into live browser or e2e regression
3. tighten docs and operator guidance around that path
4. rerun verification and close the round from the main rollout
