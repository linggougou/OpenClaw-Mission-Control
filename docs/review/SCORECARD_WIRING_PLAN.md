# Scorecard Wiring Plan V1

> Mirror source: `/Users/ling/.openclaw/workspace/review/SCORECARD_WIRING_PLAN.md`

**Goal:** Define the minimum V1 data flow for review results so OpenClaw task files, Memory Hub storage, and Mission Control read models each own one clear part of the review lifecycle.

**Architecture:** OpenClaw remains the runtime and task-truth plane, Memory Hub becomes the durable review-history plane, and Mission Control becomes the operator-facing projection plane. V1 keeps the flow deliberately small: task files hand off a review package, review workers emit a scorecard bundle, Memory Hub stores the canonical review record, and Mission Control reads a denormalized view for list/detail screens.

**Tech Stack:** Markdown specs, OpenClaw queue files, Memory Hub storage/read models, Mission Control read adapters.

---

## 1. V1 Data Flow

The minimum V1 path is:

1. A task in OpenClaw reaches `review` and emits a review package.
2. The review package is evaluated against the active rubric and scorecard schema.
3. The review run produces `scorecard.json` and `verdict.md`.
4. Memory Hub stores the review record as durable machine memory.
5. Mission Control reads a projection of that review record for operator views.

The key rule is that each step has one owner:

- OpenClaw owns execution context and task handoff files.
- Memory Hub owns canonical review history.
- Mission Control owns operator-facing read models.

## 2. What Belongs In OpenClaw

OpenClaw task files should hold only the working context needed to run and repeat the review:

- task brief and owner context
- the artifact list under review
- the latest self-check summary from the generator
- verifier input and evidence pointers
- known risks, blockers, and follow-up questions
- state transitions such as `doing -> review -> done`

OpenClaw should not become the long-term review archive. It can keep the task-facing trace and the latest handoff, but it should not be the canonical store for review history, reviewer judgments, or operator-facing analytics.

## 3. What Belongs In Memory Hub

Memory Hub should store the durable review record and the history needed for recall, audits, and future analysis:

- `scorecard.json` as the canonical structured review artifact
- `verdict.md` as the human-readable explanation paired with that record
- hard gate outcomes
- dimension scores and reasons
- penalties and evidence references
- reviewer-role outcomes
- reviewed timestamp and task linkage
- links back to task artifacts and supporting evidence

Memory Hub should treat each review run as an immutable event. If a task is revised and reviewed again, the later run should be stored as a new review record linked to the same task, not as an overwrite of the earlier judgment.

## 4. What Belongs In Mission Control Read Models

Mission Control should not read task files directly as its primary review source. Instead it should consume a projection that is shaped for operators:

- review list rows by task, lane, verdict, and timestamp
- review detail views with score breakdown and required fixes
- evidence summaries and failure reasons
- review-history views for repeated attempts on the same task
- source-health or availability indicators for the review projection

Mission Control read models can be denormalized and lossy as long as they remain explainable. They are for fast operator use, not as the source of truth.

## 5. Minimum Contract Surface

V1 only needs four contract surfaces to stay stable:

### 5.1 Review Request Payload

The review request needs enough information to reproduce the review decision:

- `task_id`
- `lane`
- `review_level`
- `rubric_id`
- `artifact_refs`
- `brief_ref` or equivalent task brief pointer
- `self_check_ref` or equivalent generator summary pointer
- `verifier_evidence_refs` or equivalent verifier evidence pointers
- `known_risks`

### 5.2 Scorecard Payload

The scorecard payload is the canonical structured result and should stay aligned with `SCORECARD_SCHEMA.md`.

### 5.3 Verdict Payload

The verdict payload should be the smallest consumable summary:

- `review_id`
- `task_id`
- `verdict`
- `required_fixes`
- `nice_to_have`
- `reviewed_at`

### 5.4 Read Surfaces For Mission Control

Mission Control needs at least:

- a review list surface
- a review detail surface
- a task-linked review history surface

Those surfaces should expose enough evidence to justify the verdict without requiring raw queue-file inspection.

## 6. Storage Boundaries

The storage boundary for V1 should be simple:

- OpenClaw task files remain the execution-side working set.
- Memory Hub becomes the durable review record store.
- Mission Control stores only read models, cacheable projections, and UI-oriented metadata.

Do not place canonical review history in Mission Control SQLite. Do not promote task files into the long-term review archive. Do not store review state in multiple systems as if they were all equally authoritative.

## 7. Implementation Guardrails

- Keep `review_id` stable and unique per review run.
- Keep `task_id` stable across retries and revisions.
- Preserve evidence references as stable links, not prose-only notes.
- Treat `verdict.md` as a derivative rendering, not the source of truth.
- Keep the mirror doc semantically aligned with this file.

## 8. Open Questions Deferred To Implementation

These are intentionally out of scope for the V1 wiring plan:

- exact Memory Hub table names
- whether Mission Control read models are file-backed or service-backed in the first slice
- the full retry/version chain for review attempts beyond task-level grouping
- UI copy and layout details for the review screens

## 9. 2026-03-31 Bootstrap Slice

This round only lands the first executable contract layer:

- shared schemas for `review request / scorecard / verdict / review record`
- Memory Hub `review_records` storage plus create/list/detail endpoints
- Mission Control server-side proxy for create/list/detail

Still intentionally deferred:

- OpenClaw runtime emitting review records automatically
- Mission Control web review list/detail UI
- richer workflow automation across `review.verifier / review.strict_judge / review.chief`
