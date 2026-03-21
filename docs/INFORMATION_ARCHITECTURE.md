# Information Architecture

## 1. Navigation Model

The application should be organized around operator workflows rather than backend resource types.

Primary navigation:

- Command Deck
- Agents
- Chat and Sessions
- Collaboration
- Tasks and Approvals
- Docs and Memory
- Usage
- Audit
- Settings

## 2. Command Deck

### Purpose

Give the operator a one-screen answer to:

"Is OpenClaw healthy right now, and what needs attention first?"

### Core Content

- Gateway connection state
- OpenClaw service state
- Agent health summary
- Running sessions summary
- Recent failures or alerts
- Pending config applies
- Recent restarts
- Quick links into the highest-priority problems

### Primary Actions

- Jump to degraded agents
- Open latest failed operation
- Resume a pending change
- Open the most active or most problematic session

## 3. Agents

### Purpose

Provide a searchable and filterable roster of all managed agents.

### Core Content

- Agent identity and role
- Desired config summary
- Observed runtime summary
- Current status
- Last heartbeat
- Current task or session
- Recent error badge
- Pending change badge

### Primary Actions

- Create agent
- Duplicate agent
- Edit agent
- Disable or delete agent
- Open detail
- Open chat

## 4. Agent Detail

### Purpose

Make one agent fully inspectable and controllable.

### Sections

- Overview
- Config
- Sessions
- Docs
- Memory
- Audit

### Overview Surface

- Desired versus observed state
- Runtime health
- Active session summary
- Recent errors
- Current model, tools, runtime, workspace

### Config Surface

- Structured form editor
- Raw config fallback
- Validation results
- Diff preview
- Revision history
- Apply and rollback actions

### Sessions Surface

- Current session
- Recent sessions
- Latest messages
- Tool activity summary

### Docs And Memory Surface

- Agent-scoped file views
- Working-memory summary
- Recent episodes and open loops
- Long-term facts, preferences, and policies
- Recall explanation and source provenance
- Readable status for missing or disconnected sources

### Audit Surface

- Change history
- Restart history
- Operator actions
- Apply and rollback outcomes

## 5. Chat And Sessions

### Purpose

Offer built-in web-chat parity inside the operator console.

### Core Content

- Agent picker
- Session picker
- Streaming message panel
- Tool-call cards
- History panel
- Abort and retry controls

### Primary Actions

- Send message
- Switch session
- Stop generation
- Inspect tool activity
- Jump to owning agent

## 6. Collaboration

### Purpose

Show how work moves across agents and sessions.

### Core Content

- Parent and child session relationships
- Cross-agent handoff trail
- Current blockers
- Recent delegations
- Collaboration timeline

### Primary Actions

- Follow a handoff chain
- Open any linked session
- Inspect where a workflow is stuck

## 7. Tasks And Approvals

### Purpose

Expose task, approval, and scheduled-work state as operator-visible workflow.

### Core Content

- Current tasks
- Approval queue
- Scheduled jobs and cron state
- Exceptions or action-required items

### Primary Actions

- Open related agent
- Open related session
- Approve or reject, if enabled
- Trace blocked work

## 8. Docs And Memory

### Purpose

Give operators and builders a scoped workspace for agent-attached knowledge.

### Core Content

- Shared docs
- Agent docs
- Working-memory state
- Episodic timeline
- Daily memory
- Long-term memory
- Recall inspector
- Source connectivity state

### Primary Actions

- View file
- Edit file
- Save changes
- Trace the owning agent

## 9. Usage

### Purpose

Explain cost and context pressure in operator language.

### Core Content

- Token usage by time window
- Cost by agent, model, or session
- Context pressure
- Connector status
- Missing-source guidance

### Primary Actions

- Filter by agent
- Open high-cost session
- Trace spikes back to work

## 10. Audit

### Purpose

Provide a durable operational timeline.

### Core Content

- Config changes
- Applies
- Restarts
- Rollbacks
- Failures
- Operator actions
- System warnings

### Primary Actions

- Filter by agent
- Filter by operation type
- Open a revision
- Replay the sequence around a failure

## 11. Settings

### Purpose

Make connectivity, safety gates, and restart behavior understandable and configurable.

### Core Content

- Gateway URL and connection state
- Local auth status
- Read-only and mutation gates
- Restart strategy
- Data-source wiring checklist
- Risk summary

### Primary Actions

- Test connection
- Configure token auth
- Set restart adapter
- Review safety posture

## 12. Cross-Cutting UX Rules

- All risky actions must clearly show preconditions and expected impact.
- Missing data should render as "not connected" or "not available", never as fake zero values.
- Search, filter, and jump navigation must be present in every operator-heavy surface.
- Desired state and observed state should never be mixed into one unlabeled card.
- Empty states should tell the operator what is missing and what to do next.

## 13. MVP Screen Set

The MVP should implement:

- Command Deck
- Agents
- Agent Detail
- Chat and Sessions
- Audit
- Settings

The remaining surfaces can be introduced after the inspect-change-verify loop is solid.
