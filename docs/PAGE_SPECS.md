# Page Specs

## 1. Purpose

This document turns the information architecture into buildable page-level specifications.

It focuses on:

- core module planning
- page goals
- key content blocks
- primary interactions
- MVP and post-MVP boundaries

## 2. Core Module Plan

The product should be organized into these core modules.

### Module 1: Command Deck

Purpose:

- give one-screen operational clarity
- summarize risk, health, and pending actions

Core features:

- gateway health
- service health
- agent status totals
- running session totals
- recent failures
- pending apply and restart actions
- quick jump cards

MVP status:

- required

### Module 2: Agents

Purpose:

- make the agent roster visible, searchable, and manageable

Core features:

- roster list
- filters and search
- status chips
- draft state badges
- quick actions
- entry to detail, chat, and edit

MVP status:

- required

### Module 3: Agent Detail

Purpose:

- make one agent deeply inspectable and editable

Core features:

- desired versus observed
- config summary
- runtime status
- recent errors
- revision history
- draft editor entry

MVP status:

- required

### Module 4: Chat And Sessions

Purpose:

- provide parity with OpenClaw's built-in web chat inside the operator workflow

Core features:

- session list
- conversation panel
- message composer
- streaming output
- tool event cards
- abort control

MVP status:

- required

### Module 5: Config Release Pipeline

Purpose:

- make configuration changes safe and explainable

Core features:

- draft editing
- validation
- diff preview
- apply pipeline
- restart decision
- rollback path

MVP status:

- required

### Module 6: Audit

Purpose:

- preserve traceability and postmortem clarity

Core features:

- timeline
- filters
- operation detail
- revision links
- error context

MVP status:

- required

### Module 7: Settings

Purpose:

- make environment wiring and safety posture visible and controllable

Core features:

- gateway connection
- auth state
- restart strategy
- safety gates
- source wiring checklist

MVP status:

- required

### Module 8: Collaboration

Purpose:

- reveal cross-agent workflow and delegation

Core features:

- parent-child session chain
- handoff visualization
- blocker detection

MVP status:

- post-MVP

### Module 9: Tasks And Approvals

Purpose:

- show work queue and decision bottlenecks

Core features:

- task board
- approval queue
- cron surfaces
- action-required list

MVP status:

- post-MVP

### Module 10: Docs, Memory, And Usage

Purpose:

- support knowledge maintenance and cost visibility

Core features:

- docs workspace
- memory workspace
- usage by agent and session
- context pressure

MVP status:

- post-MVP

## 3. Page Specifications

## `Command Deck`

### Goal

Answer:

"Is the system healthy, and where do I need to look first?"

### Required Sections

- hero status strip
- system scorecards
- agent health matrix
- live activity feed
- pending changes panel
- quick actions rail

### Critical Interactions

- open degraded agents
- open failed operations
- jump to active sessions

### Empty State Rules

- if Gateway is disconnected, do not show fake zero counts
- instead show the last successful sync timestamp and reconnect guidance

## `Agents`

### Goal

Make the full roster manageable at a glance.

### Required Sections

- filter bar
- roster table or card grid
- status legend
- quick action controls

### Critical Interactions

- search by agent id or role
- filter by model, workspace, and status
- open detail in one click
- open chat in one click

## `Agent Detail`

### Goal

Turn one agent into a controllable operating surface.

### Required Sections

- header with identity, status, and quick actions
- desired versus observed split
- current session card
- recent errors card
- config and revisions section
- audit preview section

### Critical Interactions

- open draft editor
- validate current draft
- preview diff
- apply revision
- rollback

### Interaction Constraint

- never mix desired values and observed values in one unlabeled list

## `Chat And Sessions`

### Goal

Allow conversation, observation, and interruption in one place.

### Required Sections

- agent and session switcher
- conversation stream
- tool event lane
- composer
- session metadata sidebar

### Critical Interactions

- send message
- stop generation
- create new session
- inspect tool activity

## `Audit`

### Goal

Explain what happened and in what order.

### Required Sections

- timeline list
- severity and type filters
- operation summary panel
- revision detail preview

### Critical Interactions

- filter by agent
- filter by event type
- jump to operation detail
- jump to related agent

## `Settings`

### Goal

Make operational wiring and risk posture explicit.

### Required Sections

- gateway connection card
- data source checklist
- local token auth card
- restart strategy card
- safety gate card

### Critical Interactions

- test connection
- update restart strategy
- inspect missing connectors

## 4. Cross-Page Interaction Rules

- every major page must expose a jump back to the owning agent
- major write actions must always provide immediate audit visibility
- loading states should preserve layout and prevent control jumping
- error messages should explain next action, not only failure reason
- success states should distinguish `saved draft`, `applied`, and `fully live`

## 5. Prototype Mapping

The static prototype should include these pages:

- `index.html` shell
- `command-deck.html`
- `agents.html`
- `agent-detail.html`
- `chat.html`
- `audit.html`
- `settings.html`

This prototype set is enough to demonstrate the MVP story without building the full application first.
