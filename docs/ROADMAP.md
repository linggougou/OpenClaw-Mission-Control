# Roadmap

## 1. Delivery Strategy

The project should be delivered in layers. Each layer must produce a usable operator improvement rather than a purely technical milestone.

All future persistence work should remain aligned with [System Boundaries And Storage Strategy](./SYSTEM_BOUNDARIES_AND_STORAGE_STRATEGY.md).
The current 3-to-6 week execution order is defined in [Next Development Plan](./NEXT_DEVELOPMENT_PLAN.md).

## 2. Phase 0: Project Foundation

### Goal

Lock product definition and execution scope.

### Deliverables

- Product requirements document
- Information architecture
- Roadmap and milestone agreement
- Tech architecture direction
- Initial repository conventions

### Exit Criteria

- Scope is approved
- MVP boundary is explicit
- Page structure is stable enough to start technical design

## 3. Phase 1: Operator Baseline

### Goal

Provide a trustworthy read-side control console.

### Scope

- Gateway connectivity
- Command Deck
- Agent list
- Agent detail overview
- Chat and session visibility
- Audit timeline skeleton
- Settings and wiring status

### Exit Criteria

- Operator can connect to OpenClaw and see all agents
- Operator can identify degraded or disconnected agents quickly
- Operator can open a session and message an agent
- Operator can understand missing versus connected data sources

## 4. Phase 2: Safe Agent Change Loop

### Goal

Turn the product into a real write-capable operator console.

### Scope

- Agent create, edit, duplicate, delete
- Config validation
- Diff preview
- Config revision tracking
- Apply pipeline
- Restart adapter integration
- Restart result visibility
- Rollback support

### Exit Criteria

- Operator can complete a routine agent change end to end without SSH
- The product can explain whether a restart was required
- Every change is auditable
- Failed changes can be investigated and rolled back

## 5. Phase 3: Runtime Operations Expansion

### Goal

Expand from core control into daily OpenClaw operations.

### Scope

- Collaboration surface
- Tasks and approvals
- Usage and cost
- Health alerts and action queue
- Docs and memory
- Memory Hub read integration
- Recall explainability and memory source health

### Exit Criteria

- Operators can understand cross-agent workflows
- Operators can trace task and approval blockers
- Operators can identify cost or context-risk hotspots
- Operators can inspect what an agent remembers and why a memory was recalled

## 6. Phase 4: Team-Grade Operations

### Goal

Support a more mature operating model.

### Scope

- Multiple environment support
- Stronger permission controls
- Notifications and escalation
- Templates and batch operations
- Scheduled actions and automation hooks

### Exit Criteria

- The product supports team workflows without becoming a generic platform
- High-risk actions remain explainable and controllable

## 7. Product Priorities

The project priorities are:

1. Safe operator workflow
2. Correct runtime understanding
3. Chat parity with OpenClaw built-ins
4. Change traceability
5. Expanded operating surfaces

## 8. Known Risks

- Config schema drift between OpenClaw versions
- Ambiguous restart semantics across deployment methods
- Inconsistent state between desired config and runtime observation
- Long-lived websocket reliability
- Scope creep into a full generic platform

## 9. Mitigation Strategy

- Keep official-first adapters thin
- Make restart behavior explicit and configurable
- Version config revisions and protect writes with revision checks
- Build the product around one core loop before adding peripheral surfaces
- Treat optional data as degradable, not mandatory

## 10. Immediate Next Steps

The next project document should define:

- Technical architecture
- Repository layout
- Runtime adapters
- Data model for config revisions, operations, and audit
- MVP implementation slices

The memory and knowledge-system direction is defined in [Memory Hub Architecture](./MEMORY_HUB_ARCHITECTURE.md).
