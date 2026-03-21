# Data Model

## 1. Purpose

This document defines the product-owned domain model and SQLite storage model for OpenClaw Mission Control.

The key constraint is simple:

OpenClaw owns runtime truth. Mission Control owns drafts, revisions, operations, audit, and operator-side metadata.

Future memory integration follows the same rule:

- Memory Hub owns canonical machine memory
- Mission Control stores memory-facing projections, annotations, moderation state, and sync metadata only when those records are product-owned

## 2. Domain Entities

### GatewayConnection

Represents the server's connection state to one OpenClaw Gateway.

Key fields:

- `environmentId`
- `url`
- `status`
- `lastHeartbeatAt`
- `latencyMs`

### AgentView

Operator-facing projection of one agent.

Key fields:

- `agentId`
- `name`
- `role`
- `status`
- `statusReason`
- `desired`
- `observed`
- `draftState`

### ConfigDraft

Editable working copy for an agent change.

Key fields:

- `draftId`
- `agentId`
- `baseRevisionId`
- `payloadJson`
- `updatedAt`
- `updatedBy`

### ConfigRevision

Immutable snapshot representing a candidate or completed change.

Key fields:

- `revisionId`
- `agentId`
- `baseRevisionId`
- `label`
- `payloadJson`
- `diffSummaryJson`
- `createdAt`
- `createdBy`
- `status`

### Operation

Tracks the lifecycle of a validation, apply, restart, or rollback run.

Key fields:

- `operationId`
- `agentId`
- `type`
- `status`
- `triggeredBy`
- `startedAt`
- `finishedAt`
- `contextJson`

### OperationStep

Tracks detailed progress inside one operation.

Key fields:

- `operationStepId`
- `operationId`
- `key`
- `label`
- `status`
- `startedAt`
- `finishedAt`
- `detailsJson`

### AuditEvent

Immutable event for operator review and debugging.

Key fields:

- `auditEventId`
- `timestamp`
- `actorType`
- `actorId`
- `entityType`
- `entityId`
- `eventType`
- `severity`
- `summary`
- `detailsJson`

### Setting

Persisted product-owned settings.

Key fields:

- `key`
- `valueJson`
- `updatedAt`

### MemorySummaryView

Operator-facing projection of memory state for an agent or entity.

Key fields:

- `scopeType`
- `scopeId`
- `workingSummary`
- `openLoopCount`
- `recentEpisodeCount`
- `stableFactCount`
- `sourceStatus`
- `lastIndexedAt`

### MemoryAnnotation

Operator-owned annotation or moderation decision attached to a memory object.

Key fields:

- `memoryAnnotationId`
- `targetType`
- `targetId`
- `annotationType`
- `body`
- `createdAt`
- `createdBy`

### MemorySyncState

Tracks synchronization and freshness for external memory providers.

Key fields:

- `providerKey`
- `status`
- `lastSuccessfulSyncAt`
- `lastCursor`
- `detailsJson`

## 3. Lifecycle Enums

### Revision Status

- `draft`
- `ready`
- `applied`
- `superseded`
- `rolled_back`
- `failed`

### Operation Type

- `validate`
- `apply`
- `restart`
- `rollback`

### Operation Status

- `queued`
- `running`
- `succeeded`
- `failed`
- `cancelled`

### Audit Severity

- `info`
- `warn`
- `action-required`
- `error`

## 4. SQLite Tables

## `config_drafts`

Stores one mutable draft per agent per environment.

Columns:

- `id` TEXT PRIMARY KEY
- `environment_id` TEXT NOT NULL
- `agent_id` TEXT NOT NULL
- `base_revision_id` TEXT
- `payload_json` TEXT NOT NULL
- `updated_by` TEXT
- `created_at` TEXT NOT NULL
- `updated_at` TEXT NOT NULL

Indexes:

- unique on (`environment_id`, `agent_id`)

## `config_revisions`

Stores immutable revision snapshots.

Columns:

- `id` TEXT PRIMARY KEY
- `environment_id` TEXT NOT NULL
- `agent_id` TEXT NOT NULL
- `base_revision_id` TEXT
- `label` TEXT NOT NULL
- `payload_json` TEXT NOT NULL
- `diff_summary_json` TEXT
- `restart_required` INTEGER NOT NULL DEFAULT 0
- `created_by` TEXT
- `created_at` TEXT NOT NULL
- `status` TEXT NOT NULL

Indexes:

- index on (`environment_id`, `agent_id`, `created_at`)
- index on (`environment_id`, `status`)

## `operations`

Tracks operator-triggered long-running work.

Columns:

- `id` TEXT PRIMARY KEY
- `environment_id` TEXT NOT NULL
- `agent_id` TEXT
- `revision_id` TEXT
- `type` TEXT NOT NULL
- `status` TEXT NOT NULL
- `triggered_by` TEXT
- `context_json` TEXT
- `error_json` TEXT
- `started_at` TEXT NOT NULL
- `finished_at` TEXT

Indexes:

- index on (`environment_id`, `status`)
- index on (`agent_id`, `started_at`)

## `operation_steps`

Tracks operation progress at step level.

Columns:

- `id` TEXT PRIMARY KEY
- `operation_id` TEXT NOT NULL
- `step_key` TEXT NOT NULL
- `label` TEXT NOT NULL
- `status` TEXT NOT NULL
- `details_json` TEXT
- `started_at` TEXT NOT NULL
- `finished_at` TEXT

Indexes:

- unique on (`operation_id`, `step_key`)

## `audit_events`

Append-only timeline storage.

Columns:

- `id` TEXT PRIMARY KEY
- `environment_id` TEXT NOT NULL
- `timestamp` TEXT NOT NULL
- `actor_type` TEXT NOT NULL
- `actor_id` TEXT
- `entity_type` TEXT NOT NULL
- `entity_id` TEXT NOT NULL
- `event_type` TEXT NOT NULL
- `severity` TEXT NOT NULL
- `summary` TEXT NOT NULL
- `details_json` TEXT

Indexes:

- index on (`environment_id`, `timestamp`)
- index on (`entity_type`, `entity_id`, `timestamp`)
- index on (`severity`, `timestamp`)

## 5. Future Memory-Related Product Tables

Mission Control should not mirror the canonical contents of Memory Hub into SQLite. It may, however, persist product-owned metadata around memory workflows.

Recommended future tables:

## `memory_annotations`

Stores operator annotations and moderation notes for memory objects.

Columns:

- `id` TEXT PRIMARY KEY
- `environment_id` TEXT NOT NULL
- `target_type` TEXT NOT NULL
- `target_id` TEXT NOT NULL
- `annotation_type` TEXT NOT NULL
- `body` TEXT
- `created_by` TEXT
- `created_at` TEXT NOT NULL

Indexes:

- index on (`environment_id`, `target_type`, `target_id`)

## `memory_sync_state`

Stores read-model freshness and connectivity state for external memory providers.

Columns:

- `provider_key` TEXT PRIMARY KEY
- `environment_id` TEXT NOT NULL
- `status` TEXT NOT NULL
- `last_successful_sync_at` TEXT
- `last_cursor` TEXT
- `details_json` TEXT
- `updated_at` TEXT NOT NULL

Indexes:

- index on (`environment_id`, `status`)

## `memory_saved_queries`

Stores operator-owned saved searches and filter presets.

Columns:

- `id` TEXT PRIMARY KEY
- `environment_id` TEXT NOT NULL
- `name` TEXT NOT NULL
- `scope_json` TEXT
- `query_json` TEXT NOT NULL
- `created_by` TEXT
- `created_at` TEXT NOT NULL
- `updated_at` TEXT NOT NULL

Indexes:

- index on (`environment_id`, `created_at`)

For the canonical memory-plane schema, see [Memory Hub Architecture](./MEMORY_HUB_ARCHITECTURE.md).

## `settings`

Stores server-local settings.

Columns:

- `key` TEXT PRIMARY KEY
- `value_json` TEXT NOT NULL
- `updated_at` TEXT NOT NULL

## `ui_preferences`

Optional persisted preferences for future use.

Columns:

- `id` TEXT PRIMARY KEY
- `scope` TEXT NOT NULL
- `owner_id` TEXT
- `value_json` TEXT NOT NULL
- `updated_at` TEXT NOT NULL

## 6. Entity Relationships

```mermaid
erDiagram
    CONFIG_DRAFTS ||--o| CONFIG_REVISIONS : "starts from"
    CONFIG_REVISIONS ||--o{ OPERATIONS : "triggers"
    OPERATIONS ||--o{ OPERATION_STEPS : "contains"
    CONFIG_REVISIONS ||--o{ AUDIT_EVENTS : "described by"
    OPERATIONS ||--o{ AUDIT_EVENTS : "emits"
```

## 7. Projection Objects

Not every frontend object should be stored directly. Several important contracts are computed projections.

### `SystemSummary`

Built from:

- gateway connection status
- environment settings
- live agent and session projections
- latest operation states

### `AgentListItem`

Built from:

- live config source
- live status and presence
- current session state
- local draft existence

### `AgentDetailView`

Built from:

- agent config source
- observed runtime signals
- local draft and revision history
- latest audit items

## 8. Revision Rules

- A draft is mutable.
- A revision is immutable.
- A revision always belongs to one agent and one environment.
- A successful apply marks one revision as `applied`.
- The previously applied revision becomes `superseded`.
- A rollback creates a new operation and can mark the reverted-to revision as active again without mutating its original contents.

## 9. Operation Rules

- Every apply creates an `apply` operation.
- If restart is required, the apply operation may spawn or link to a `restart` operation.
- Validation can be represented as a standalone `validate` operation when the user requests explicit validation.
- Rollback creates a `rollback` operation and must emit corresponding audit events.

## 10. Audit Event Taxonomy

Suggested event types:

- `draft.created`
- `draft.updated`
- `draft.validation_failed`
- `revision.created`
- `apply.started`
- `apply.succeeded`
- `apply.failed`
- `restart.required`
- `restart.started`
- `restart.succeeded`
- `restart.failed`
- `rollback.started`
- `rollback.succeeded`
- `rollback.failed`
- `session.message_sent`
- `settings.restart_strategy_updated`

## 11. Environment Model

The MVP supports one environment, but the schema should carry `environment_id` now to avoid painful retrofits later.

Suggested default:

- `environment_id = "local-primary"`

## 12. Fields That Must Stay Out Of SQLite

Avoid persisting these by default:

- full raw Gateway event streams
- full session transcript copies
- provider secrets
- unredacted tokens
- arbitrary server command output

If they are ever stored, they need explicit product justification and a stronger retention policy.

## 13. Suggested Migration Order

1. `settings`
2. `config_drafts`
3. `config_revisions`
4. `operations`
5. `operation_steps`
6. `audit_events`
7. `ui_preferences`
8. `memory_annotations`
9. `memory_sync_state`
10. `memory_saved_queries`

## 14. Example Apply Sequence

1. User updates draft for `research-chief`
2. Draft row in `config_drafts` is updated
3. Validation succeeds
4. New row in `config_revisions` is created with status `ready`
5. New row in `operations` is created with type `apply`
6. Rows in `operation_steps` are inserted for validate, apply, restart-check, health-check
7. Audit events are appended during the flow
8. On success, revision becomes `applied`
9. Draft is retained for continuity or cleared based on product policy

## 15. Recommended Retention Policy

- keep all audit events for the lifetime of the environment unless storage pressure becomes real
- keep all revisions until explicit cleanup tooling exists
- keep only active drafts
- keep operation steps for all protected operations
