# Next Development Plan

## Purpose

This document turns the current architecture decision into the next executable delivery plan for both `OpenClaw` and `Mission Control`.

It is not a long-range vision document. It is the default execution plan for the next 3 to 6 weeks. Any change to this plan should be synchronized with:

- `/Users/ling/.openclaw/workspace/NEXT_DEVELOPMENT_PLAN.md`

The active parallel work slices for the current round live here:

- `/Users/ling/.openclaw/workspace/ACTIVE_DELIVERY_SLICES.md`
- `/Users/ling/codeHome/myOpenclaw/docs/ACTIVE_DELIVERY_SLICES.md`

## Current Stage Goal

The goal of this stage is no longer just “finish the memory system”.

It is now:

- turn `OpenClaw` from “a multi-agent runtime” into “a real agent-team operating model”

That means the next phase is about more than recall and provenance. It is about:

- locking a team collaboration protocol
- locking a shared task state machine
- locking `main` delegation, escalation, and approval boundaries
- locking context budgets, recall discipline, and session closeout rules
- running at least one real production lane end to end
- turning `Mission Control` into a real team console

## Current Baseline

The following foundation is already in place:

- `OpenClaw` has a defined one-person-company runtime architecture, queue discipline, file truth, and low-token context strategy
- `Mission Control` already exposes memory read contracts, Agent Memory surfaces, and Docs and Memory views
- `Memory Hub` already exists as a standalone service boundary with:
  - `seed` provider
  - `postgres` provider
  - Postgres schema
  - bootstrap scripts
  - first-pass moderation and provenance support
- the first real memory loops are already working:
  - `OpenClaw` can emit structured ingestion events
  - `Memory Hub` can compact journal rows into canonical memory and promotions
  - `Mission Control` can review, inspect, and explain promotion lineage
- storage ownership has already been fixed:
  - `OpenClaw` = runtime + file truth
  - `Mission Control` = `SQLite`
  - `Memory Hub` = `Postgres + pgvector`

## Delivery Strategy

The next phase should not expand the concept surface further. It should turn the current foundation into a working agent-team loop.

Default priority order:

1. lock the `Agent Team Protocol`
2. lock the `workflow state machine + main delegation/escalation/approval rules`
3. lock `context budgets + recall discipline + handoff compression rules`
4. run a real `builder` lane end to end
5. turn `Mission Control` into a team workflow / governance console
6. extend the same operating model to `ops / revenue / finance / main`
7. use real metrics to decide whether `Redis` is justified

Explicitly deferred:

- no `Neo4j` in this phase
- no `Elasticsearch` in this phase
- no canonical memory in `Mission Control SQLite`
- no attempt to turn `OpenClaw` into the machine-memory primary store

## Phase 1 - Agent Team Protocol

### Goal

Standardize the collaboration artifacts that agents use to coordinate so the system stops relying on long shared chat context.

### Main Work

- define the five core artifacts:
  - `brief`
  - `delta`
  - `handoff`
  - `approval`
  - `closeout`
- define for each artifact:
  - required fields
  - token budgets
  - artifact-ref rules
  - what must be passed by reference vs inline summary
- add templates and wire them into lane SOPs

### Exit Criteria

- the builder lane can run directly against the templates
- agent-to-agent coordination defaults to summaries plus references
- protocol discipline clearly reduces cross-agent context bloat

## Phase 2 - Workflow State And Delegation

### Goal

Turn task progression, blockers, review, approval, and escalation into one shared operating rule.

### Main Work

- define the shared states:
  - `inbox`
  - `doing`
  - `blocked`
  - `review`
  - `done`
- define `main` responsibilities:
  - when to route to a specialist
  - when work must escalate back
  - when approval is mandatory
- lock the queue semantics and task document fields

### Exit Criteria

- flow rules are clear and consistent for `main / ops / builder / revenue / finance`
- one real builder task can move through the state model cleanly
- blocked / review / approval-waiting no longer depend on ad hoc human interpretation

## Phase 3 - Context Discipline And Recall Budget

### Goal

Turn “agents get worse when context gets too long” from an emergent failure mode into an explicit operating constraint.

### Main Work

- define default context budgets for `main / ops / builder / revenue / finance`
- lock maximum sizes and reference-first rules for handoff / delta / brief artifacts
- add top-k, layered recall, and deduplication rules to the recall path
- lock a “stage end means closeout / summary / new session” discipline
- make `main` consume specialist summaries by default instead of replaying raw long-form reasoning

### Exit Criteria

- cross-agent coordination no longer defaults to forwarding full transcripts
- context volume trends down for comparable tasks
- task recovery relies more on task files, memory hits, and summaries than transcript replay

## Phase 4 - Builder Lane End-To-End

### Goal

Turn the software delivery lane into a real usable agent-team production lane.

### Main Work

- run one real builder task through:
  - intake
  - brief
  - doing
  - handoff
  - review
  - closeout
- validate that `OpenClaw -> Memory Hub -> Mission Control` all show a consistent state story
- validate recall / provenance / promotion on a real task instead of synthetic smoke only

### Exit Criteria

- at least one real builder task reaches `done`
- recent state can be recovered without replaying long chat history
- the operator console can clearly show owner, state, handoff, and governance status

## Phase 5 - Mission Control Team Console

### Goal

Turn `Mission Control` from a memory viewer into a team workflow and governance console.

### Main Work

- add workflow / team views
- add owner, state, blocked reason, and recent handoff surfaces
- tie promotion / annotation / explainability into workflow state
- add core governance actions:
  - approve
  - reject
  - hide
  - pin
  - merge

### Exit Criteria

- operators can clearly distinguish:
  - active work
  - blocked work
  - approval waits
  - memory governance work
- workflow views do not regress the current memory surfaces

## Phase 6 - Expand To More Lanes

### Goal

Extend the builder-first operating model to `ops / revenue / finance / main`.

### Main Work

- reuse the same protocol and state model for:
  - operations work
  - content production work
  - finance/governance work
  - main handoff work
- add lane SOP and closeout rules where needed

### Exit Criteria

- at least three lanes share the same protocol and state machine
- handoff and recall semantics stay aligned across lanes

## Phase 7 - Metrics, Regression, And Working Memory Evaluation

### Goal

Add the observability and regression discipline needed for formal use, then decide whether `Redis` is worth the cost.

### Main Work

- measure:
  - ingest success rate
  - compaction latency
  - recall latency
  - context-pack token size
  - promotion flow time
- add end-to-end smoke coverage and key regressions
- decide which state families, if any, deserve working-memory treatment

### Exit Criteria

- there is a repeatable builder-lane regression path
- Redis adoption is backed by real metrics instead of intuition

## Responsibilities By System

### OpenClaw

Next focus:

- agent-team collaboration protocol
- task state machine and delegation rules
- file-truth and closeout governance
- lane-specific structured outputs

### Mission Control

Next focus:

- workflow / team console surfaces
- owner / blocked / review / approval visibility
- memory governance and explainability visualization

### Memory Hub

Next focus:

- alignment between canonical memory and workflow state
- stable provenance, promotion, and recall explainability
- traceable support for the builder end-to-end lane

## Immediate Top 5

1. write and lock the `Agent Team Protocol`
2. write and lock the `workflow state machine + main delegation/approval rules`
3. write and lock `context budgets + recall discipline + handoff compression rules`
4. run one real `builder` task end to end
5. upgrade `Mission Control` into a team workflow / governance console
6. use real regression and metrics to decide whether `Redis` is warranted

## Guardrails

- do not let agent coordination drift back toward forwarding full transcripts
- do not let recall overfill prompts with low-signal “maybe relevant” memory
- do not let long sessions continue indefinitely; enforce summary / closeout / new-session discipline
- do not expand too many lanes before one real builder flow is stable
- do not complicate working memory before workflow state is stable
- do not let `Mission Control` become runtime truth

## Synchronization Requirement

Any change to this plan should also update:

- `/Users/ling/.openclaw/workspace/NEXT_DEVELOPMENT_PLAN.md`
- `/Users/ling/.openclaw/workspace/SYSTEM_BOUNDARIES_AND_STORAGE_STRATEGY.md`
- `/Users/ling/codeHome/myOpenclaw/docs/SYSTEM_BOUNDARIES_AND_STORAGE_STRATEGY.md`
