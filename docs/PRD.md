# Product Requirements Document

## 1. Product Name

OpenClaw Mission Control

## 2. Product Statement

OpenClaw Mission Control is a local-first web control center for OpenClaw operators. It unifies agent configuration, runtime status, session interaction, and change operations into one operator-grade console.

This product is not a generic agent platform and not a cosmetic clone of the built-in OpenClaw web UI. It exists to solve the operating problems that appear once OpenClaw is running real work across multiple agents.

## 3. Problem Statement

OpenClaw can already run agents and expose chat and control functionality, but operators still face several recurring problems:

- It is hard to see the health of all agents in one place
- It is hard to tell whether a configuration change has actually taken effect
- It is easy to confuse "online" with "healthy"
- It is painful to trace who changed what and why a restart happened
- It is difficult to operate multiple agents safely without falling back to SSH or raw files

The product must make OpenClaw easier to operate, not just easier to inspect.

## 4. Target Users

- Solo builders who run OpenClaw locally and need one reliable control console
- Small teams that share one or more OpenClaw environments
- Agent builders who need to create and tune agents repeatedly
- Operators who need runtime visibility, release safety, and traceability

## 5. Jobs To Be Done

- When I run multiple agents, I want to see which ones are healthy, active, blocked, or disconnected so I can act quickly.
- When I change an agent, I want to preview the impact and know whether the change was applied and whether a restart was required.
- When an agent appears stuck, I want to inspect its current and recent sessions, tools, and errors without leaving the console.
- When I need to talk to an agent, I want chat parity with the built-in OpenClaw UI inside the same operator workflow.
- When something breaks, I want a timeline of configuration changes, restarts, errors, and operator actions so I can debug and recover.

## 6. Product Positioning

The product should be positioned as an operator console built on top of OpenClaw:

- Not only a chat UI
- Not only a settings editor
- Not only an observability dashboard
- A control plane for OpenClaw operations

Its core promise is:

"See clearly, change safely, verify quickly, and recover confidently."

## 7. Product Principles

- Official-first: Prefer official OpenClaw Gateway, config, session, and chat capabilities over reverse-engineered behavior.
- Local-first: Optimize for local or trusted-network deployment before public SaaS concerns.
- Safe-by-default: Read-only by default on first connect, gated writes, explicit restart control, and audit for all risky operations.
- Agent-first: The main object in the UI is the agent, not a raw config tree or raw session list.
- Desired-versus-observed: Always separate intended configuration from current runtime reality.
- Explainable state: Every major status should be computable and explainable to the operator.
- Graceful degradation: Missing optional data sources should degrade a surface, not collapse the product.

## 8. Product Boundaries

### In Scope

- OpenClaw Gateway connection and runtime status visualization
- Agent list, agent detail, create/edit/duplicate/delete flows
- Chat parity with the built-in OpenClaw web experience
- Config validation, diff preview, apply, restart orchestration, and rollback support
- Session visibility, collaboration visibility, and runtime drill-down
- Audit history, operation logs, and versioned config revisions
- Optional visibility into docs, memory, tasks, approvals, and usage once the core loop is stable

### Out of Scope For V1

- Building a new agent runtime engine
- Multi-tenant SaaS hosting
- Complex RBAC and enterprise permissioning
- External provider account provisioning
- Editing secrets in plain text from the browser
- Replacing all OpenClaw-native experiences on day one

## 9. Core Domain Model

- Gateway: the OpenClaw control-plane connection
- Agent: the primary managed unit
- Session: message and execution context for one agent interaction
- Channel: message delivery and integration surface
- Config Revision: a versioned snapshot of desired state
- Operation: apply, restart, rollback, or other write-side action
- Audit Event: immutable record of a meaningful operator or system event
- Workspace: the file and execution context associated with an agent
- Docs and Memory: operator-visible knowledge surfaces attached to agents

## 10. Core User Scenarios

### Scenario A: First Connection

The operator connects the console to an existing OpenClaw environment and immediately sees:

- Whether Gateway is reachable
- Which agents exist
- Which signals are fully connected
- Which data sources are missing but non-blocking

### Scenario B: Runtime Triage

The operator notices a problem and needs to answer:

- Which agent is affected
- Whether it is idle, running, degraded, or disconnected
- Which session or tool call it is currently in
- Whether the problem is config-related, runtime-related, or dependency-related

### Scenario C: Agent Creation

The operator creates a new agent with:

- Name and role
- Workspace and runtime
- Model and tool selection
- Prompt or identity settings
- Safe defaults and validation

### Scenario D: Agent Change And Publish

The operator edits an agent, sees a schema-safe diff, applies the change, and is told:

- Whether the change can hot-apply
- Whether a restart is required
- Whether the change succeeded
- How to roll back if it failed

### Scenario E: Online Messaging

The operator opens an agent conversation, sends messages, watches streaming output, sees tool activity, and switches between sessions without leaving the console.

### Scenario F: Postmortem And Audit

The operator reviews who changed an agent, what changed, when it changed, what restart happened, and whether the outcome matched the intention.

## 11. MVP Scope

The MVP must support the full "inspect -> change -> verify" loop.

### P0 Capabilities

- Connect to OpenClaw Gateway
- Show a system overview and connectivity state
- Show all agents in a searchable list
- Show per-agent detail with desired state and observed state
- Support agent create, edit, duplicate, and delete
- Validate agent configuration before save
- Show config diff preview before apply
- Apply changes and decide whether restart is required
- Execute restart through a configured restart strategy
- Show restart progress and result
- Provide chat parity with built-in OpenClaw web chat for agents
- Show session history and current execution visibility
- Record audit events and config revisions

### P1 Capabilities

- Collaboration view across parent and child sessions
- Tasks and approvals surfaces
- Docs and memory workspace
- Usage, cost, and context pressure
- Batch operations and templates
- Health alerts and action queue

### P2 Capabilities

- Fine-grained permissions
- Multiple OpenClaw environments
- Scheduled operations and automation
- Rich notification routing
- Team review workflows

## 12. Information Architecture Summary

The top-level navigation should be:

- Command Deck
- Agents
- Chat and Sessions
- Collaboration
- Tasks and Approvals
- Docs and Memory
- Usage
- Audit
- Settings

The operator should never need to jump to a separate tool just to complete a normal management workflow.

## 13. Agent Status Model

Agent status must not be binary. The UI should support at least:

- online-idle
- online-running
- degraded
- disconnected
- restarting
- pending-apply
- config-error

Status computation should be based on a combination of:

- Gateway connectivity
- Recent presence or heartbeat
- Session activity
- Recent errors
- Config validation result
- Pending release state
- Restart operation state

## 14. Change Pipeline

The product should treat agent changes as a release pipeline:

edit draft -> validate -> diff preview -> create revision -> apply -> decide restart need -> restart if required -> health check -> success confirmation or rollback

This pipeline is the product's most important workflow. It must be visible, auditable, and safe.

## 15. Security And Safety Requirements

- Read-only mode available and favored on first connect
- Local token authentication for protected operations
- Explicit separation between safe reads and risky writes
- Audited mutation endpoints
- Mask or redact secrets in UI and logs
- No arbitrary restart command execution without explicit configuration
- No silent writes to OpenClaw config without revision tracking

## 16. Non-Functional Requirements

- The UI should remain usable with partially connected data sources
- Realtime state should update without full-page refreshes
- Writes should be resilient to transient Gateway failures
- Concurrent writes should be guarded by revision or hash checks
- Audit history should survive process restarts
- The system should be deployable on a single trusted machine

## 17. Success Metrics

- Time to identify an unhealthy agent is under 10 seconds
- Time to complete a safe config change is under 60 seconds for a routine edit
- At least 80 percent of daily agent operations can be completed without SSH
- Operators can explain the reason for each restart from the audit timeline
- The product reduces "saved but not actually applied" confusion to near zero

## 18. Open Questions

- How much of docs and memory should be editable in MVP versus visible only?
- Should chat target the current active session by default or create a managed default session per agent?
- Which restart strategies need first-class support on day one: systemd, pm2, docker compose, shell command, or more than one?
- How much config editing should be schema-form based versus raw text fallback?
- Should the product support multiple OpenClaw homes in the first public version?

## 19. Source Alignment

This PRD is aligned with:

- OpenClaw Gateway protocol and configuration capabilities
- OpenClaw built-in control and chat surfaces
- The operator-oriented direction demonstrated by the openclaw-control-center reference project
