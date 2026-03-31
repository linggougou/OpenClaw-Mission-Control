# Active Delivery Slices

## Purpose

This document fixes the current parallel delivery slices, write boundaries, and acceptance targets.

The goal of this round is to take the landed review-record contract
and move it into a minimal operator-facing Mission Control web surface,
so `review request / scorecard / verdict` first show up inside the live console.

Any change to this file should also update:

- `/Users/ling/.openclaw/workspace/ACTIVE_DELIVERY_SLICES.md`

## Slice Overview

### Slice A - Review Surface Real Task

- Goal:
  - create a new real task that owns review surface bootstrap
  - make that task itself move through `inbox -> doing -> review -> done`
- Primary write scope:
  - `/Users/ling/.openclaw/workspace/review/**`
  - `/Users/ling/.openclaw/company/queues/**`
- Current focus:
  - create a real task for “review surface bootstrap”
  - choose the first UI landing zone for review list/detail without spawning a heavy new module
  - continue using `task_lifecycle.mjs` for real handoff, review, and closeout
- Exit criteria:
  - at least one real task explicitly owns review surface bootstrap
  - the task file captures the implementation cut, verification path, and next extension point
  - the task is a true development entry point, not just a planning note

### Slice B - Review Surface Wiring

- Goal:
  - connect the existing review-record contract to Mission Control web
  - produce the first operator-facing review list/detail surface
- Primary write scope:
  - `/Users/ling/codeHome/myOpenclaw/apps/web/src/**`
  - `/Users/ling/codeHome/myOpenclaw/apps/server/src/**`
  - `/Users/ling/codeHome/myOpenclaw/docs/**`
- Current focus:
  - reuse an existing screen instead of starting a new page system
  - keep UI consuming the already-landed server proxy, not a second ad hoc contract
  - make review list/detail readable and drillable with minimal chrome
- Exit criteria:
  - at least one Mission Control web surface displays review record list/detail
  - the existing team console / memory surfaces do not regress
  - the minimal UI + API path has verification

### Slice C - Review Plane Forward Path

- Goal:
  - tighten the boundary for the next `OpenClaw review emission` slice
  - avoid web work forcing a premature rewrite of emission protocol
- Primary write scope:
  - `/Users/ling/.openclaw/workspace/review/**`
  - `/Users/ling/codeHome/myOpenclaw/docs/review/**`
- Current focus:
  - document that the current review surface only consumes canonical review records
  - lock the ids / refs / status semantics that OpenClaw emission must reuse next
- Exit criteria:
  - both systems describe the current implemented slice and the next emission boundary consistently
  - review surface and review emission are still cleanly separated

## Main Rollout Reserved Scope

- cross-system synchronization docs
- real task brief ownership, queue-flow transitions, and final verification
- the next review-plane boundary decision

## Current Default Order

1. create the real task that owns review surface bootstrap
2. wire review record list/detail into Mission Control web
3. document the next OpenClaw review emission boundary
4. close the round after a main-rollout review of scope, mirrors, and next-step viability
