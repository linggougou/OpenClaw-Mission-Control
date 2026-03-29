# Active Delivery Slices

## Purpose

This document fixes the current parallel delivery slices, write boundaries, and acceptance targets.

The goal of this round is to take the already-written review policy, rubrics,
anti-slop rules, and scorecard contract
and move them toward an executable judge-harness draft,
so `doing -> review -> done` stops depending on generator self-approval.

Any change to this file should also update:

- `/Users/ling/.openclaw/workspace/ACTIVE_DELIVERY_SLICES.md`

## Slice Overview

### Slice A - Review Harness Real Task

- Goal:
  - create a new real task that owns the judge-harness draft
  - make that task itself move through `inbox -> doing -> review -> done`
- Primary write scope:
  - `/Users/ling/.openclaw/workspace/review/**`
  - `/Users/ling/.openclaw/company/queues/**`
- Current focus:
  - create a real task for the “judge harness skill draft”
  - pin the minimum V1 boundary across skill, state machine, and scorecard
  - continue using `task_lifecycle.mjs` for real handoff, review, and closeout
- Exit criteria:
  - at least one real task explicitly owns the judge-harness draft
  - the task file captures the review-plane objective, scope, and verification path
  - the task is a true development entry point, not just a planning note

### Slice B - Judge Harness Skill Draft

- Goal:
  - organize review policy, rubrics, anti-slop rules, and scorecard into an executable skill draft
  - define the handoff between generator, verifier, strict judge, anti-slop judge, and chief reviewer
- Primary write scope:
  - `/Users/ling/.openclaw/workspace/review/**`
  - `/Users/ling/.codex/skills/**`
  - `/Users/ling/codeHome/myOpenclaw/docs/review/**`
- Current focus:
  - define the skill structure, inputs, outputs, and execution steps
  - keep the platform-neutral core separate from the Codex adapter layer
  - make lane-specific rubrics and anti-slop penalties first-class inputs
- Exit criteria:
  - at least one `judge-harness` skill draft exists
  - docs explain V1 trigger rules, scorecard output, and verdict behavior
  - Codex/Claude reuse boundaries are explicit

### Slice C - Review Workflow Integration

- Goal:
  - align the review plane with the existing five-state task workflow
  - make `review` mean verifier/judge/chief-reviewer work instead of a vague hold state
- Primary write scope:
  - `/Users/ling/codeHome/myOpenclaw/docs/**`
  - `/Users/ling/.openclaw/company/03_delivery/projects/**`
  - `/Users/ling/.openclaw/workspace/**`
- Current focus:
  - define which task classes must enter the judge harness
  - define how `PASS / REVISE / REJECT` map to `done / doing / blocked`
  - prepare the contract for later Memory Hub / Mission Control scorecard surfaces
- Exit criteria:
  - the review plane and the current task workflow have clear boundaries
  - at least one lane-agnostic trigger/return rule set exists
  - both system docs agree on the future wiring direction

## Main Rollout Reserved Scope

- `/Users/ling/codeHome/myOpenclaw/packages/shared/src/index.ts`
- cross-system synchronization docs
- real task brief ownership, queue-flow transitions, smoke closeout, and final verification

## Current Default Order

1. create the real task that owns the judge-harness draft
2. turn review policy, rubrics, anti-slop, and scorecard into a skill draft
3. align the review plane with the existing task-state workflow
4. close the round after a superpowers-aware main-rollout review
