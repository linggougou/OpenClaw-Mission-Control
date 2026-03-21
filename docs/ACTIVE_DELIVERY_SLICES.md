# Active Delivery Slices

## Purpose

This document fixes the current parallel delivery slices, write boundaries, and acceptance targets.

Any change to this file should also update:

- `/Users/ling/.openclaw/workspace/ACTIVE_DELIVERY_SLICES.md`

## Slice Overview

### Slice A - Memory Hub Recall Explainability

- Goal:
  - make the lineage between canonical memory and recall stable and inspectable
  - let recall detail explain why an item matched, where it came from, and what canonical stages shaped it
- Primary write scope:
  - `/Users/ling/codeHome/myOpenclaw/apps/memory-hub/src/**`
  - `/Users/ling/codeHome/myOpenclaw/apps/memory-hub/sql/**`
- Current focus:
  - enrich recall detail provenance / trace / source metadata
  - make recall items relate more cleanly to canonical entities, promotions, and ingestion events
  - strengthen explainability inside Memory Hub without changing the public shared contract yet
- Exit criteria:
  - recall detail carries meaningfully richer explainability
  - seed and postgres providers remain semantically aligned enough for this round
  - current search / recall / promotion read paths do not regress

### Slice B - OpenClaw Trace Discipline

- Goal:
  - tighten the OpenClaw event contract into a production-usable trace/provenance entry point
  - preserve the rule: file memory first, Memory Hub as best-effort dual write
- Primary write scope:
  - `/Users/ling/.openclaw/company/90_ops/scripts/**`
  - `/Users/ling/.openclaw/company/90_ops/sop/**`
  - `/Users/ling/.openclaw/workspace/**`
  - `/Users/ling/.openclaw/workspaces/*/memory/**`
- Current focus:
  - strengthen trace fields for `decision / fix / handoff / issue / session_summary / task_state_change`
  - formalize low-noise reference fields such as stable keys, source refs, artifact refs, and task refs
  - update lane SOPs so agents pass references instead of full text
- Exit criteria:
  - current closeout flow remains idempotent
  - payloads are more explainability-ready without becoming noisy
  - file close-out still succeeds when the hub is unavailable

### Slice C - Mission Control Recall Surfaces

- Goal:
  - surface recall explainability and promotion provenance more clearly in the operator UI
  - let the console answer “why was this recalled?” and “where did this memory come from?”
- Primary write scope:
  - `/Users/ling/codeHome/myOpenclaw/apps/web/src/**`
- Current focus:
  - improve recall detail rendering in Docs and Memory / Agent Memory
  - make reviewed promotion detail and provenance easier to read and navigate
  - preserve the existing pending review flow
- Exit criteria:
  - recall detail becomes meaningfully more explainable in the UI
  - promotion provenance has a clearer display path
  - local_projection vs remote_hub state stays explicit in the UI

## Main Rollout Reserved Scope

- `/Users/ling/codeHome/myOpenclaw/packages/shared/src/index.ts`
- cross-system synchronization docs
- integration, verification, and conflict resolution

## Current Default Order

1. strengthen recall explainability foundations in Slice A
2. tighten OpenClaw trace / event discipline in Slice B
3. attach fuller explainability surfaces to the UI in Slice C
4. keep shared contracts, integration, verification, and final stitching in the main rollout
