# API Contracts

## 1. Purpose

This document defines the product-facing API boundary for OpenClaw Mission Control.

The goal is not to mirror raw OpenClaw Gateway methods one-to-one. The goal is to expose a stable BFF contract that the web app can build against while the backend remains free to adapt to OpenClaw protocol details.

## 2. API Design Principles

- The browser talks only to Mission Control APIs.
- All responses use one consistent envelope.
- Contracts are operator-oriented, not raw protocol dumps.
- Protected writes require local token auth.
- Desired state and observed state are returned separately where relevant.
- Partial data must be explicit and machine-readable.

## 3. Base Conventions

### Base Path

- `/api`

### Content Type

- Request: `application/json`
- Response: `application/json`

### Auth

Protected endpoints require one of:

- `x-local-token: <token>`
- `Authorization: Bearer <token>`

### Standard Response Envelope

```json
{
  "ok": true,
  "requestId": "req_01JY9SM1C3M7M8RA2ZV5Q9F2QW",
  "data": {}
}
```

### Standard Error Envelope

```json
{
  "ok": false,
  "requestId": "req_01JY9SM1C3M7M8RA2ZV5Q9F2QW",
  "error": {
    "code": "CONFIG_CONFLICT",
    "message": "The agent config changed since this draft was created.",
    "details": {
      "agentId": "research-chief",
      "baseRevisionId": "rev_01JY9RQ5DM53WQ7C5M0J53YTDN"
    }
  }
}
```

## 4. Shared Status Enums

### Agent Status

- `online-idle`
- `online-running`
- `degraded`
- `disconnected`
- `restarting`
- `pending-apply`
- `config-error`

### Operation Status

- `queued`
- `running`
- `succeeded`
- `failed`
- `cancelled`

### Restart Strategy Type

- `manual`
- `systemd`
- `custom_command`

### Data Source Status

- `connected`
- `partial`
- `not_connected`

## 5. System Endpoints

### `GET /api/system/summary`

Returns the current operator summary for the Command Deck.

#### Response Shape

```json
{
  "ok": true,
  "requestId": "req_...",
  "data": {
    "gateway": {
      "status": "connected",
      "url": "ws://127.0.0.1:18789",
      "lastHeartbeatAt": "2026-03-16T01:03:14.000Z",
      "latencyMs": 44
    },
    "openclawService": {
      "status": "healthy",
      "restartStrategy": "systemd",
      "lastRestartAt": "2026-03-15T20:12:09.000Z"
    },
    "counts": {
      "agentsTotal": 8,
      "agentsHealthy": 6,
      "agentsAttention": 2,
      "sessionsRunning": 3,
      "operationsPending": 1
    },
    "highlights": [
      {
        "id": "hl_1",
        "severity": "warn",
        "title": "Pandas Lab is waiting for approval",
        "actionLabel": "Open session",
        "actionTarget": "/chat?sessionId=sess_123"
      }
    ],
    "sources": {
      "gateway": "connected",
      "config": "connected",
      "usage": "partial",
      "memory": "not_connected"
    }
  }
}
```

The `sources.memory` field should describe Memory Hub connectivity, not only file-backed memory visibility. Valid examples include:

- `connected`: Mission Control can query Memory Hub successfully
- `partial`: read-only file-backed memory is available but the full Memory Hub is not fully connected
- `not_connected`: no memory source is currently reachable

## 6. Agent Endpoints

### `GET /api/agents`

Returns normalized cards for the agent roster.

#### Query Parameters

- `q`: search text
- `status`: one or more agent statuses
- `model`: filter by model id
- `workspace`: filter by workspace
- `withPendingDrafts`: `true` or `false`

#### Response Shape

```json
{
  "ok": true,
  "requestId": "req_...",
  "data": {
    "items": [
      {
        "agentId": "research-chief",
        "name": "Research Chief",
        "role": "Primary planner and synthesis lead",
        "status": "online-running",
        "desired": {
          "model": "gpt-5.4",
          "workspace": "/workspaces/main",
          "runtime": "openclaw"
        },
        "observed": {
          "currentSessionId": "sess_rc_2042",
          "currentTaskLabel": "Compare provider latency",
          "lastHeartbeatAt": "2026-03-16T01:02:55.000Z",
          "recentErrorCount": 0
        },
        "draftState": {
          "hasDraft": true,
          "updatedAt": "2026-03-16T00:41:08.000Z"
        }
      }
    ]
  }
}
```

### `GET /api/agents/:agentId`

Returns a single operator-grade agent detail view.

#### Response Shape

```json
{
  "ok": true,
  "requestId": "req_...",
  "data": {
    "agentId": "research-chief",
    "name": "Research Chief",
    "status": "online-running",
    "statusReason": "Agent is connected, running one session, and has no recent runtime errors.",
    "desired": {
      "configVersion": "cfg_2026_03_16_01",
      "model": "gpt-5.4",
      "workspace": "/workspaces/main",
      "tools": ["web", "docs", "python"],
      "promptSummary": "Strategic synthesis, coordination, and final answer shaping."
    },
    "observed": {
      "presence": "connected",
      "lastHeartbeatAt": "2026-03-16T01:02:55.000Z",
      "currentSession": {
        "sessionId": "sess_rc_2042",
        "title": "Weekly operations review",
        "messageCount": 38
      },
      "recentErrors": []
    },
    "draft": {
      "hasDraft": true,
      "draftId": "draft_01",
      "updatedAt": "2026-03-16T00:41:08.000Z"
    },
    "revisions": [
      {
        "revisionId": "rev_01",
        "label": "Switch model to gpt-5.4",
        "createdAt": "2026-03-16T00:40:20.000Z",
        "status": "ready"
      }
    ]
  }
}
```

Future versions should extend the agent detail payload with an optional `memory` block rather than forcing the frontend to join memory data manually.

### `POST /api/agents`

Creates a new agent draft and an initial revision candidate.

#### Request Shape

```json
{
  "name": "Design Desk",
  "agentId": "design-desk",
  "role": "UI and prototype generation",
  "model": "gpt-5.4-mini",
  "workspace": "/workspaces/design",
  "tools": ["docs", "image"],
  "prompt": "Create interface systems and high-quality product specs."
}
```

### `PATCH /api/agents/:agentId/draft`

Updates the editable draft for one agent.

#### Request Shape

```json
{
  "baseRevisionId": "rev_01",
  "changes": {
    "model": "gpt-5.4",
    "tools": ["web", "docs", "python", "image"]
  }
}
```

### `POST /api/agents/:agentId/validate`

Validates the draft against schema rules and product rules.

#### Response Shape

```json
{
  "ok": true,
  "requestId": "req_...",
  "data": {
    "valid": false,
    "issues": [
      {
        "path": "workspace",
        "severity": "error",
        "message": "Workspace path is not readable by the server."
      }
    ],
    "warnings": [
      {
        "path": "tools",
        "severity": "warn",
        "message": "Image tool is enabled but no image-capable workflow is configured."
      }
    ]
  }
}
```

### `GET /api/agents/:agentId/diff`

Returns a human-readable and machine-readable diff between base revision and current draft.

#### Response Shape

```json
{
  "ok": true,
  "requestId": "req_...",
  "data": {
    "baseRevisionId": "rev_01",
    "draftId": "draft_01",
    "restartImpact": {
      "required": true,
      "reason": "Gateway-facing runtime fields changed."
    },
    "summary": {
      "added": 1,
      "changed": 2,
      "removed": 0
    },
    "changes": [
      {
        "path": "model",
        "kind": "changed",
        "before": "gpt-5.4-mini",
        "after": "gpt-5.4"
      }
    ]
  }
}
```

### `POST /api/agents/:agentId/apply`

Executes the release pipeline for a draft.

#### Request Shape

```json
{
  "draftId": "draft_01",
  "baseRevisionId": "rev_01",
  "label": "Upgrade primary model and add image support",
  "restartMode": "auto"
}
```

#### Response Shape

```json
{
  "ok": true,
  "requestId": "req_...",
  "data": {
    "operationId": "op_01JY9V2ZJ1J5B1RG2QF2G4K3R2",
    "status": "running",
    "nextStep": "apply_config"
  }
}
```

### `POST /api/agents/:agentId/rollback`

Rolls back to a previous successful revision.

#### Request Shape

```json
{
  "targetRevisionId": "rev_00",
  "reason": "Revert unstable model upgrade"
}
```

## 7. Memory Endpoints

Memory remains a Mission Control API concern from the browser's perspective. The browser should never talk directly to Redis, Postgres, or any memory service.

### `GET /api/memory/overview`

Returns platform-level memory health and queue status.

Suggested response highlights:

- source connectivity
- indexing freshness
- recent promotion volume
- recent recall volume
- warning banners for disconnected or degraded memory sources

### `GET /api/agents/:agentId/memory`

Returns the operator-grade memory view for one agent.

Suggested response sections:

- working summary
- open loops
- recent episodes
- stable facts and preferences
- recall highlights
- source health

### `GET /api/agents/:agentId/memory/episodes`

Returns recent episodic memory objects for one agent with filters by time window, project, or severity.

### `GET /api/entities/:entityType/:entityId/memory`

Returns memory associated with one entity such as a task, project, document, artifact, channel account, or incident.

### `GET /api/memory/search`

Provides unified search across file-backed docs, episodic memory, semantic memory, and artifact metadata.

Suggested response shape:

- matched items
- item type
- score
- source
- related entities
- snippet or summary

### `GET /api/memory/recalls/:recallId`

Returns a recall explanation object for operator debugging.

Suggested response sections:

- query intent
- recalled items
- ranking factors
- suppressed items
- final context pack summary

### `POST /api/memory/annotations`

Creates an operator annotation, label, or moderation note against a memory object.

### `POST /api/memory/promotions/:candidateId/approve`

Approves a candidate promotion into long-term semantic memory.

### `POST /api/memory/promotions/:candidateId/reject`

Rejects a candidate promotion into long-term semantic memory.

## 8. Session And Chat Endpoints

### `GET /api/sessions`

Returns normalized session list items.

#### Query Parameters

- `agentId`
- `state`
- `q`
- `page`
- `pageSize`

### `GET /api/sessions/:sessionId`

Returns one session detail with recent messages, tool events, and status.

### `POST /api/chat/send`

Sends a message to an agent session.

#### Request Shape

```json
{
  "agentId": "research-chief",
  "sessionId": "sess_rc_2042",
  "message": "Summarize the three biggest production risks from today's timeline.",
  "createSessionIfMissing": true
}
```

### `POST /api/chat/abort`

Stops the current generation for a session if supported.

#### Request Shape

```json
{
  "sessionId": "sess_rc_2042"
}
```

## 9. Audit And Operations Endpoints

### `GET /api/audit`

Returns timeline items for operator review.

#### Query Parameters

- `agentId`
- `type`
- `severity`
- `page`
- `pageSize`

### `GET /api/operations/:operationId`

Returns step-by-step status for one operation.

#### Response Shape

```json
{
  "ok": true,
  "requestId": "req_...",
  "data": {
    "operationId": "op_01...",
    "type": "apply",
    "status": "running",
    "agentId": "research-chief",
    "startedAt": "2026-03-16T01:05:04.000Z",
    "steps": [
      {
        "stepId": "step_validate",
        "label": "Validate draft",
        "status": "succeeded"
      },
      {
        "stepId": "step_apply",
        "label": "Apply config",
        "status": "running"
      }
    ]
  }
}
```

## 10. Settings Endpoints

### `GET /api/settings/connectivity`

Returns environment connectivity and data-source wiring status.

### `PATCH /api/settings/restart-strategy`

Changes restart-strategy configuration.

#### Request Shape

```json
{
  "type": "systemd",
  "serviceName": "openclaw.service",
  "healthCheckTimeoutMs": 45000
}
```

## 11. WebSocket Contracts

The browser subscribes to one Mission Control WebSocket and receives normalized events.

### Event Envelope

```json
{
  "event": "agent.status_changed",
  "sentAt": "2026-03-16T01:07:44.000Z",
  "payload": {}
}
```

### Initial Event Set

- `system.summary_updated`
- `agent.status_changed`
- `agent.draft_updated`
- `session.updated`
- `chat.message_stream`
- `chat.run_finished`
- `operation.updated`
- `audit.event_created`
- `memory.summary_updated`
- `memory.source_status_changed`
- `memory.annotation_created`

## 12. Protected Operation List

The following endpoints must require local token auth:

- `POST /api/agents`
- `PATCH /api/agents/:agentId/draft`
- `POST /api/agents/:agentId/validate`
- `POST /api/agents/:agentId/apply`
- `POST /api/agents/:agentId/rollback`
- `POST /api/chat/send`
- `POST /api/chat/abort`
- `POST /api/memory/annotations`
- `POST /api/memory/promotions/:candidateId/approve`
- `POST /api/memory/promotions/:candidateId/reject`
- `PATCH /api/settings/restart-strategy`

## 13. Versioning Strategy

- Start with unversioned internal APIs while the product is pre-release.
- Once the frontend and backend contracts stabilize, introduce `/api/v1`.
- Contract changes that affect the browser must go through shared schema updates first.
