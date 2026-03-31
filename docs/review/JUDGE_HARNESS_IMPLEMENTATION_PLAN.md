# Judge Harness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task.

**Goal:** Turn the existing review policy, lane rubrics, anti-slop penalties, and scorecard contract into a practical `judge-harness` V1 that can later plug into the current `doing -> review -> done` workflow.

**Architecture:** Keep a platform-neutral review core in the repository docs, add a Codex-facing `judge-harness` skill as the first executable adapter, and define one explicit workflow-integration layer plus one scorecard wiring layer. V1 focuses on protocol, trigger rules, and data flow instead of full backend/UI implementation.

**Tech Stack:** Markdown specs, Codex local skills, OpenClaw task workflow docs, Mission Control/Memory Hub integration design docs.

---

## Task 1: Judge Harness Core

**Files:**
- Create: `/Users/ling/.codex/skills/judge-harness/SKILL.md`
- Create: `/Users/ling/.codex/skills/judge-harness/references/review-core.md`
- Create: `/Users/ling/.codex/skills/judge-harness/references/scorecard-output.md`

- [ ] **Step 1: Define the exact V1 scope**

Capture the non-negotiable V1 flow:
- generator submits artifact package
- verifier checks hard gates
- strict judge scores quality
- anti-slop judge scores AI-slop penalties when required
- chief reviewer issues `PASS / REVISE / REJECT`

- [ ] **Step 2: Write the skill trigger and workflow**

In `SKILL.md`, define:
- when the skill should trigger
- when not to use it
- required inputs
- expected outputs
- role boundaries
- escalation/return rules

- [ ] **Step 3: Split heavy detail into references**

Move stable detail out of `SKILL.md`:
- `review-core.md`: role duties, review levels, trigger matrix
- `scorecard-output.md`: output bundle, required fields, verdict semantics

- [ ] **Step 4: Validate the skill draft**

Check that:
- the description says when to use the skill, not how it works
- `SKILL.md` stays concise
- references are one level deep and clearly linked
- the skill matches the review docs already in `/Users/ling/.openclaw/workspace/review/`

## Task 2: Review Workflow Integration

**Files:**
- Create: `/Users/ling/.openclaw/workspace/review/REVIEW_WORKFLOW_INTEGRATION.md`
- Create: `/Users/ling/codeHome/myOpenclaw/docs/review/REVIEW_WORKFLOW_INTEGRATION.md`
- Modify: `/Users/ling/.openclaw/workspace/review/README.md`
- Modify: `/Users/ling/codeHome/myOpenclaw/docs/review/README.md`

- [ ] **Step 1: Map review-plane stages to current workflow**

Define how internal review phases map to current external states:
- `review.verifier`
- `review.strict_judge`
- `review.anti_slop_judge`
- `review.chief`

- [ ] **Step 2: Define return rules**

Explicitly map:
- `PASS -> done`
- `REVISE -> doing`
- `REJECT -> doing | blocked`

Also define:
- which task levels require which review roles
- when human approval is still required

- [ ] **Step 3: Define artifact contract between execution and review**

Specify the minimum handoff from generator to review plane:
- brief
- artifact refs
- self-check summary
- verifier evidence
- known risks

- [ ] **Step 4: Sync mirrors and README entry points**

Ensure both systems point to the same workflow integration doc and clearly state mirror-update requirements.

## Task 3: Scorecard Wiring Plan

**Files:**
- Create: `/Users/ling/.openclaw/workspace/review/SCORECARD_WIRING_PLAN.md`
- Create: `/Users/ling/codeHome/myOpenclaw/docs/review/SCORECARD_WIRING_PLAN.md`
- Modify: `/Users/ling/.openclaw/workspace/review/SCORECARD_SCHEMA.md`
- Modify: `/Users/ling/codeHome/myOpenclaw/docs/review/SCORECARD_SCHEMA.md`

- [ ] **Step 1: Define the minimum system data flow**

Document the V1 path:
- OpenClaw task/workflow emits review package
- Memory Hub stores scorecard/verdict/penalty/evidence
- Mission Control reads and renders operator-facing review results

- [ ] **Step 2: Define storage boundaries**

Clarify which pieces belong in:
- OpenClaw runtime/task files
- Memory Hub
- Mission Control read models

- [ ] **Step 3: Define the first contract surface**

Specify the minimal contract needed later for implementation:
- review request payload
- scorecard payload
- verdict payload
- list/detail read surfaces for Mission Control

- [ ] **Step 4: Tighten schema notes**

Update `SCORECARD_SCHEMA.md` only where needed to support:
- stable ids
- reviewer role outputs
- penalty evidence refs
- state-machine consumption

## Task 4: Main-Rollout Integration

**Files:**
- Modify: `/Users/ling/.openclaw/company/queues/doing/TASK-2026-03-29-020-judge-harness-skill-draft.md`
- Modify: `/Users/ling/.openclaw/workspace/ACTIVE_DELIVERY_SLICES.md`
- Modify: `/Users/ling/codeHome/myOpenclaw/docs/ACTIVE_DELIVERY_SLICES.md`

- [ ] **Step 1: Review each independent deliverable**

Run a main-rollout review for:
- scope compliance
- mirror sync
- overlap/conflict detection

- [ ] **Step 2: Integrate final wording and shared terms**

Normalize:
- review-level labels
- role names
- verdict semantics
- scorecard field names

- [ ] **Step 3: Close the task**

Update:
- state history
- delta
- handoff
- review notes
- closeout

## Verification

- `git diff --check` on every edited doc/skill file
- verify both mirror trees stay aligned:
  - `/Users/ling/.openclaw/workspace/review/**`
  - `/Users/ling/codeHome/myOpenclaw/docs/review/**`
- manually inspect `SKILL.md` for trigger quality and concise structure
- main-rollout review confirms the three outputs can be implemented later without schema ambiguity
