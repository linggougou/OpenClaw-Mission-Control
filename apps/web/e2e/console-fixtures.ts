import type { Page } from "@playwright/test";
import type {
  AgentChangeState,
  AgentDiffResult,
  AgentMemoryView,
  AgentRecord,
  AgentRevisionDetail,
  AgentRevisionSummary,
  AgentValidateResult,
  ApprovalHistoryEntry,
  ApprovalRule,
  ApprovalSettings,
  ApprovalTemplate,
  AuditEvent,
  CliPathSettings,
  MemoryHealth,
  MemoryOverview,
  OperationDetail,
  OperatorProfile,
  RestartStrategy,
  SessionApprovalDecision,
  SessionRecord,
  SettingGroup,
  SystemSummary
} from "@openclaw-mission-control/shared";
import {
  agents as seedAgents,
  auditEvents as seedAuditEvents,
  buildSystemSummary,
  sessions as seedSessions,
  settingGroups as seedSettingGroups
} from "../../server/src/mock-data";

function clone<T>(input: T): T {
  return JSON.parse(JSON.stringify(input)) as T;
}

function ok<T>(requestId: string, data: T) {
  return {
    ok: true as const,
    requestId,
    data
  };
}

function paginate<T>(items: T[], page: number, pageSize: number) {
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * pageSize;

  return {
    items: items.slice(startIndex, startIndex + pageSize),
    pagination: {
      page: currentPage,
      pageSize,
      totalItems,
      totalPages
    }
  };
}

function eventStream(events: unknown[]) {
  return events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("");
}

function buildApprovalTemplateLabel(scope: string, note: string) {
  if (scope && note) {
    return `${scope} · ${note.slice(0, 16)}`;
  }

  if (scope) {
    return scope;
  }

  if (note) {
    return note.slice(0, 24);
  }

  return "审批模板";
}

function buildApprovalHistorySummary(
  decision: SessionApprovalDecision,
  scope: string,
  note: string
) {
  const decisionLabel = decision === "approved" ? "已批准" : "已驳回";

  return [decisionLabel, scope ? `范围：${scope}` : null, note ? `说明：${note}` : null]
    .filter(Boolean)
    .join("，");
}

function normalizeApprovalText(input?: string | null) {
  return input?.trim() ?? "";
}

function upsertApprovalTemplate(templates: ApprovalTemplate[], template: ApprovalTemplate) {
  const existingIndex = templates.findIndex(
    (item) => item.scope === template.scope && item.note === template.note
  );

  if (existingIndex >= 0) {
    const existing = templates[existingIndex]!;
    const refreshedTemplate: ApprovalTemplate = {
      ...existing,
      label: template.label,
      usageCount: existing.usageCount + 1,
      updatedAt: template.updatedAt
    };

    return [
      refreshedTemplate,
      ...templates.slice(0, existingIndex),
      ...templates.slice(existingIndex + 1)
    ].slice(0, 8);
  }

  return [template, ...templates].slice(0, 8);
}

function appendApprovalHistory(history: ApprovalHistoryEntry[], entry: ApprovalHistoryEntry) {
  return [entry, ...history].slice(0, 20);
}

function seedApprovalRules(): ApprovalRule[] {
  return [
    {
      id: "approval_rule_export_ok",
      label: "导出范围确认后放行",
      topic: "export_permission",
      decision: "approved",
      scope: "导出任务",
      note: "已确认导出范围，允许继续执行。",
      updatedAt: "2026-03-20T10:19:00.000Z"
    },
    {
      id: "approval_rule_restart_reject",
      label: "恢复条件不足先驳回",
      topic: "restart_verify",
      decision: "rejected",
      scope: "恢复验证",
      note: "请先补齐验证前提，再继续执行。",
      updatedAt: "2026-03-20T10:19:00.000Z"
    }
  ];
}

function buildRevisionDetail(
  agentId: string,
  revisions: AgentRevisionSummary[],
  snapshots: Map<string, { model: string; workspace: string }>,
  revisionId: string
): AgentRevisionDetail {
  const revisionIndex = revisions.findIndex((revision) => revision.revisionId === revisionId);
  const revision = revisions[revisionIndex]!;
  const previousRevision = revisionIndex > 0 ? revisions[revisionIndex - 1]! : null;
  const currentRevisionId = revisions[revisions.length - 1]!.revisionId;
  const currentSnapshot = snapshots.get(currentRevisionId)!;
  const revisionSnapshot = snapshots.get(revisionId)!;
  const changes =
    !previousRevision
      ? []
      : (["model", "workspace"] as const)
          .filter(
            (field) =>
              snapshots.get(previousRevision.revisionId)?.[field] !== revisionSnapshot[field]
          )
          .map((field) => ({
            path: field,
            kind: "changed" as const,
            before: snapshots.get(previousRevision.revisionId)?.[field] ?? "",
            after: revisionSnapshot[field]
          }));

  return {
    agentId,
    revision: {
      ...revision,
      snapshot: revisionSnapshot
    },
    previousRevision,
    currentRevisionId,
    isCurrent: revisionId === currentRevisionId,
    summary: {
      changed: changes.length
    },
    changes
  };
}

function createOperation(input: {
  operationId: string;
  type: OperationDetail["type"];
  status: OperationDetail["status"];
  summary: string;
  nextStep?: string;
  agentId?: string | null;
  sessionId?: string | null;
  revisionId?: string | null;
}): OperationDetail {
  const startedAt = "2026-03-20T10:30:00.000Z";

  return {
    operationId: input.operationId,
    type: input.type,
    status: input.status,
    triggeredBy: "Ling",
    agentId: input.agentId ?? null,
    sessionId: input.sessionId ?? null,
    revisionId: input.revisionId ?? null,
    startedAt,
    finishedAt: input.status === "running" ? null : startedAt,
    summary: input.summary,
    nextStep: input.nextStep,
    steps: [
      {
        stepId: `${input.operationId}_step_1`,
        key: "done",
        label: input.summary,
        status: input.status,
        startedAt,
        finishedAt: input.status === "running" ? null : startedAt,
        detail: input.nextStep
      }
    ]
  };
}

export type ConsoleMockState = ReturnType<typeof createConsoleMockState>;

export function createConsoleMockState() {
  const agents = clone(seedAgents) as AgentRecord[];
  const sessions = clone(seedSessions) as SessionRecord[];
  const auditEvents = clone(seedAuditEvents) as AuditEvent[];
  const settingGroups = clone(seedSettingGroups) as SettingGroup[];
  const summary = clone(buildSystemSummary()) as SystemSummary;
  const operatorProfile: OperatorProfile = {
    name: "Ling",
    updatedAt: "2026-03-20 18:20"
  };
  const restartStrategy: RestartStrategy = {
    type: "systemd",
    serviceName: "openclaw.service",
    healthCheckTimeoutMs: 45_000,
    updatedAt: "2026-03-20 18:20"
  };
  const cliPathSettings: CliPathSettings = {
    cliPath: null,
    updatedAt: "2026-03-20 18:20"
  };
  const revisionSnapshots = new Map<string, { model: string; workspace: string }>([
    ["rev_rc_000", { model: "gpt-5.3", workspace: "/srv/openclaw/research-legacy" }],
    ["rev_rc_001", { model: "gpt-5.3", workspace: "/srv/openclaw/research" }],
    ["rev_ops_001", { model: "gpt-5.3-mini", workspace: "/srv/openclaw/ops" }],
    ["rev_pd_001", { model: "gpt-5.4", workspace: "/srv/openclaw/data" }]
  ]);
  const changeStates = new Map<string, AgentChangeState>([
    [
      "research-chief",
      {
        agentId: "research-chief",
        draft: {
          draftId: "draft_rc_001",
          baseRevisionId: "rev_rc_001",
          updatedAt: "2026-03-20T10:20:00.000Z",
          changes: {
            model: "gpt-5.4",
            workspace: "/srv/openclaw/research"
          }
        },
        revisions: [
          {
            revisionId: "rev_rc_000",
            label: "历史基线",
            source: "seed",
            createdAt: "2026-03-19T18:00:00.000Z"
          },
          {
            revisionId: "rev_rc_001",
            label: "当前线上版",
            source: "seed",
            createdAt: "2026-03-20T09:00:00.000Z"
          }
        ]
      }
    ],
    [
      "ops-watch",
      {
        agentId: "ops-watch",
        draft: null,
        revisions: [
          {
            revisionId: "rev_ops_001",
            label: "线上版本",
            source: "seed",
            createdAt: "2026-03-20T09:00:00.000Z"
          }
        ]
      }
    ],
    [
      "pandas-lab",
      {
        agentId: "pandas-lab",
        draft: null,
        revisions: [
          {
            revisionId: "rev_pd_001",
            label: "线上版本",
            source: "seed",
            createdAt: "2026-03-20T09:00:00.000Z"
          }
        ]
      }
    ]
  ]);
  const operations = new Map<string, OperationDetail>([
    [
      "op_seed_apply",
      createOperation({
        operationId: "op_seed_apply",
        type: "apply",
        status: "succeeded",
        summary: "研究总控的历史发布已经闭环。",
        nextStep: "observe",
        agentId: "research-chief",
        revisionId: "rev_rc_001"
      })
    ],
    [
      "op_failure_001",
      createOperation({
        operationId: "op_failure_001",
        type: "validate",
        status: "failed",
        summary: "流程守门员草稿校验失败。",
        nextStep: "fix-config",
        agentId: "workflow-gate"
      })
    ]
  ]);
  const agentMemoryById = new Map<string, AgentMemoryView>(
    agents.map((agent) => [
      agent.id,
      {
        agentId: agent.id,
        name: agent.name,
        sourceStatus: "partial",
        workingSummary: `${agent.name} 当前以值班闭环为主，重点是状态确认与后续动作。`,
        lastIndexedAt: "2026-03-20T10:18:00.000Z",
        openLoops: [],
        recentEpisodes: [],
        stableFacts: [],
        recentRecalls: [],
        sourceHealth: []
      }
    ])
  );
  const memoryOverview: MemoryOverview = {
    providerMode: "local_projection",
    status: "partial",
    counts: {
      agentsWithMemory: agents.length,
      openLoops: 3,
      episodes: 6,
      facts: 8,
      recalls: 2
    },
    sourceHealth: [],
    highlights: []
  };
  const memoryHealth: MemoryHealth = {
    providerMode: "local_projection",
    status: "partial",
    checkedAt: "2026-03-20T10:18:00.000Z",
    endpoint: null,
    note: "浏览器 E2E 使用 API mock，不接真实 Memory Hub。",
    probes: []
  };
  const approvalSettings: ApprovalSettings = {
    updatedAt: "2026-03-20T10:19:00.000Z",
    templates: [
      {
        id: "approval_tpl_export_ok",
        label: "导出任务 · 已确认导出范围",
        scope: "导出任务",
        note: "已确认导出范围，允许继续执行。",
        usageCount: 3,
        updatedAt: "2026-03-20T10:19:00.000Z"
      },
      {
        id: "approval_tpl_restart_ok",
        label: "重启窗口 · 已确认恢复窗口",
        scope: "重启窗口",
        note: "已确认恢复窗口，允许继续执行。",
        usageCount: 2,
        updatedAt: "2026-03-20T10:19:00.000Z"
      }
    ],
    history: [
      {
        id: "approval_hist_seed_001",
        operationId: "op_seed_apply",
        sessionId: "sess_rc_120",
        sessionKey: "agent:research-chief:main",
        sessionTitle: "发布前验证草稿",
        agentId: "research-chief",
        agentName: "研究总控",
        actor: "Ling",
        decision: "approved",
        scope: "重启窗口",
        note: "已确认恢复窗口，允许继续执行。",
        summary: "已批准，范围：重启窗口，说明：已确认恢复窗口，允许继续执行。",
        createdAt: "2026-03-20T10:19:00.000Z"
      }
    ],
    rules: seedApprovalRules()
  };
  const consoleStreamMode: "live" | "fallback" = "live";

  const workflowGateFailureEvent = auditEvents.find(
    (event) => event.target === "workflow-gate" && event.result === "阻塞"
  );

  if (workflowGateFailureEvent) {
    workflowGateFailureEvent.operationId = "op_failure_001";
    workflowGateFailureEvent.kind = "agent.validate";
    workflowGateFailureEvent.agentId = "workflow-gate";
  }

  return {
    agents,
    sessions,
    auditEvents,
    settingGroups,
    summary,
    operatorProfile,
    restartStrategy,
    cliPathSettings,
    revisionSnapshots,
    changeStates,
    operations,
    agentMemoryById,
    memoryOverview,
    memoryHealth,
    approvalSettings,
    consoleStreamMode
  };
}

export async function installConsoleApiMocks(page: Page, state: ConsoleMockState) {
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const { pathname, searchParams } = url;
    const method = route.request().method();
    const body = route.request().postDataJSON?.() ?? {};

    if (pathname === "/api/console/stream" && method === "GET") {
      const events =
        state.consoleStreamMode === "fallback"
          ? [
              {
                type: "stream-status",
                state: "fallback"
              }
            ]
          : [
              {
                type: "stream-status",
                state: "live"
              }
            ];

      return route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: eventStream(events)
      });
    }

    if (pathname === "/api/system/summary" && method === "GET") {
      return route.fulfill({ json: ok("system_summary", state.summary) });
    }

    if (pathname === "/api/agents" && method === "GET") {
      return route.fulfill({ json: ok("agents", { items: state.agents }) });
    }

    if (pathname === "/api/sessions" && method === "GET") {
      return route.fulfill({ json: ok("sessions", { items: state.sessions }) });
    }

    if (pathname === "/api/audit" && method === "GET") {
      const page = Number(searchParams.get("page") ?? "1");
      const pageSize = Number(searchParams.get("pageSize") ?? "12");
      const query = (searchParams.get("query") ?? "").toLowerCase();
      const agentId = searchParams.get("agentId");
      const filtered = state.auditEvents.filter((event) => {
        if (agentId && event.agentId !== agentId && event.target !== agentId) {
          return false;
        }
        if (!query) {
          return true;
        }
        return JSON.stringify(event).toLowerCase().includes(query);
      });
      return route.fulfill({ json: ok("audit", paginate(filtered, page, pageSize)) });
    }

    if (pathname === "/api/operations" && method === "GET") {
      const page = Number(searchParams.get("page") ?? "1");
      const pageSize = Number(searchParams.get("pageSize") ?? "10");
      const query = (searchParams.get("query") ?? "").toLowerCase();
      const agentId = searchParams.get("agentId");
      const items = [...state.operations.values()]
        .sort((left, right) => right.operationId.localeCompare(left.operationId))
        .filter((operation) => {
          if (agentId && operation.agentId !== agentId) {
            return false;
          }
          if (!query) {
            return true;
          }
          return JSON.stringify(operation).toLowerCase().includes(query);
        });
      return route.fulfill({ json: ok("operations", paginate(items, page, pageSize)) });
    }

    if (pathname === "/api/settings/connectivity" && method === "GET") {
      return route.fulfill({
        json: ok("settings_connectivity", {
          groups: state.settingGroups
        })
      });
    }

    if (pathname === "/api/settings/restart-strategy" && method === "GET") {
      return route.fulfill({ json: ok("restart_strategy", state.restartStrategy) });
    }

    if (pathname === "/api/settings/restart-strategy" && method === "PATCH") {
      state.restartStrategy.type = body.type;
      state.restartStrategy.serviceName = body.serviceName;
      state.restartStrategy.command = body.command;
      state.restartStrategy.healthCheckTimeoutMs = body.healthCheckTimeoutMs;
      state.restartStrategy.updatedAt = "2026-03-20 18:30";
      return route.fulfill({ json: ok("restart_strategy_patch", state.restartStrategy) });
    }

    if (pathname === "/api/settings/cli-path" && method === "GET") {
      return route.fulfill({ json: ok("cli_path_settings", state.cliPathSettings) });
    }

    if (pathname === "/api/settings/cli-path" && method === "PATCH") {
      state.cliPathSettings.cliPath = body.cliPath;
      state.cliPathSettings.updatedAt = "2026-03-20 18:32";
      return route.fulfill({ json: ok("cli_path_settings_patch", state.cliPathSettings) });
    }

    if (pathname === "/api/settings/operator" && method === "GET") {
      return route.fulfill({ json: ok("operator_profile", state.operatorProfile) });
    }

    if (pathname === "/api/settings/operator" && method === "PATCH") {
      state.operatorProfile.name = body.name;
      state.operatorProfile.updatedAt = "2026-03-20 18:31";
      return route.fulfill({ json: ok("operator_profile_patch", state.operatorProfile) });
    }

    if (pathname === "/api/settings/approval" && method === "GET") {
      return route.fulfill({ json: ok("approval_settings", state.approvalSettings) });
    }

    if (pathname === "/api/settings/approval" && method === "PATCH") {
      const now = "2026-03-20T18:35:00.000Z";
      state.approvalSettings = {
        updatedAt: now,
        templates: (body.templates as Array<{
          id?: string;
          label: string;
          scope: string;
          note: string;
        }>).map((template, index) => ({
          id: template.id ?? `approval_tpl_patch_${index + 1}`,
          label: template.label,
          scope: template.scope,
          note: template.note,
          usageCount:
            state.approvalSettings.templates.find((item) => item.id === template.id)
              ?.usageCount ?? 0,
          updatedAt: now
        })),
        history: state.approvalSettings.history,
        rules: (
          (body.rules as Array<{
            id?: string;
            label: string;
            topic: ApprovalRule["topic"];
            decision: ApprovalRule["decision"];
            scope: string;
            note: string;
          }> | undefined) ?? state.approvalSettings.rules
        ).map((rule, index) => ({
          id: rule.id ?? `approval_rule_patch_${index + 1}`,
          label: rule.label,
          topic: rule.topic,
          decision: rule.decision,
          scope: rule.scope,
          note: rule.note,
          updatedAt: now
        }))
      };
      return route.fulfill({ json: ok("approval_settings_patch", state.approvalSettings) });
    }

    if (pathname === "/api/memory/overview" && method === "GET") {
      return route.fulfill({ json: ok("memory_overview", state.memoryOverview) });
    }

    if (pathname === "/api/memory/health" && method === "GET") {
      return route.fulfill({ json: ok("memory_health", state.memoryHealth) });
    }

    if (pathname.startsWith("/api/agents/") && pathname.endsWith("/memory") && method === "GET") {
      const agentId = pathname.split("/")[3]!;
      return route.fulfill({
        json: ok("agent_memory", state.agentMemoryById.get(agentId) ?? null)
      });
    }

    if (pathname.startsWith("/api/memory/recalls/") && method === "GET") {
      return route.fulfill({
        status: 404,
        json: { message: "recall not found" }
      });
    }

    if (pathname.startsWith("/api/memory/search") && method === "GET") {
      return route.fulfill({
        json: ok("memory_search", {
          query: searchParams.get("q") ?? "",
          items: []
        })
      });
    }

    if (pathname.startsWith("/api/agents/") && pathname.endsWith("/change-state") && method === "GET") {
      const agentId = pathname.split("/")[3]!;
      const changeState = state.changeStates.get(agentId) ?? {
        agentId,
        draft: null,
        revisions: []
      };
      return route.fulfill({ json: ok("change_state", changeState) });
    }

    if (pathname.startsWith("/api/agents/") && pathname.includes("/revisions/") && method === "GET") {
      const parts = pathname.split("/");
      const agentId = parts[3]!;
      const revisionId = parts[5]!;
      const changeState = state.changeStates.get(agentId)!;
      const detail = buildRevisionDetail(
        agentId,
        changeState.revisions,
        state.revisionSnapshots,
        revisionId
      );
      return route.fulfill({ json: ok("revision_detail", detail) });
    }

    if (pathname.startsWith("/api/agents/") && pathname.endsWith("/draft") && method === "PATCH") {
      const agentId = pathname.split("/")[3]!;
      const changeState = state.changeStates.get(agentId)!;
      changeState.draft = {
        draftId: "draft_rc_002",
        baseRevisionId: changeState.revisions[changeState.revisions.length - 1]!.revisionId,
        updatedAt: "2026-03-20T10:35:00.000Z",
        changes: body.changes
      };
      return route.fulfill({ json: ok("draft_patch", changeState) });
    }

    if (pathname.startsWith("/api/agents/") && pathname.endsWith("/validate") && method === "POST") {
      const agentId = pathname.split("/")[3]!;
      const changeState = state.changeStates.get(agentId)!;
      const result: AgentValidateResult = {
        valid: true,
        draftId: changeState.draft?.draftId ?? null,
        baseRevisionId: changeState.draft?.baseRevisionId ?? null,
        issues: [],
        warnings: []
      };
      return route.fulfill({ json: ok("validate", result) });
    }

    if (pathname.startsWith("/api/agents/") && pathname.endsWith("/diff") && method === "GET") {
      const agentId = pathname.split("/")[3]!;
      const changeState = state.changeStates.get(agentId)!;
      const draft = changeState.draft;
      const result: AgentDiffResult = {
        draftId: draft?.draftId ?? null,
        baseRevisionId: draft?.baseRevisionId ?? null,
        restartRequired: true,
        restartReason: "模型升级后建议做一次重启验证。",
        summary: {
          added: 0,
          changed: 2,
          removed: 0
        },
        changes: [
          {
            path: "model",
            kind: "changed",
            before: "gpt-5.3",
            after: draft?.changes.model ?? "gpt-5.4"
          },
          {
            path: "workspace",
            kind: "changed",
            before: "/srv/openclaw/research",
            after: draft?.changes.workspace ?? "/srv/openclaw/research"
          }
        ]
      };
      return route.fulfill({ json: ok("diff", result) });
    }

    if (pathname.startsWith("/api/agents/") && pathname.endsWith("/apply") && method === "POST") {
      const agentId = pathname.split("/")[3]!;
      const agent = state.agents.find((item) => item.id === agentId)!;
      const changeState = state.changeStates.get(agentId)!;
      const nextRevisionId = "rev_rc_002";
      const nextOperationId = "op_apply_002";
      agent.model = changeState.draft?.changes.model ?? agent.model;
      agent.workspace = changeState.draft?.changes.workspace ?? agent.workspace;
      agent.status = "pending-apply";
      agent.draftState = "已应用，待验证";
      agent.releaseStage = "应用完成，等待重启验证";
      agent.summary = "草稿已应用，等待执行重启并补验证。";
      state.revisionSnapshots.set(nextRevisionId, {
        model: agent.model,
        workspace: agent.workspace
      });
      changeState.revisions.push({
        revisionId: nextRevisionId,
        label: "值班台应用",
        source: "apply",
        createdAt: "2026-03-20T10:36:00.000Z"
      });
      changeState.draft = null;
      state.operations.set(
        nextOperationId,
        createOperation({
          operationId: nextOperationId,
          type: "apply",
          status: "succeeded",
          summary: "研究总控配置已应用完成。",
          nextStep: "restart",
          agentId,
          revisionId: nextRevisionId
        })
      );
      return route.fulfill({
        json: ok("apply", {
          operationId: nextOperationId,
          status: "succeeded",
          nextStep: "restart",
          revisionId: nextRevisionId,
          restartRequired: true
        })
      });
    }

    if (pathname.startsWith("/api/agents/") && pathname.endsWith("/restart") && method === "POST") {
      const agentId = pathname.split("/")[3]!;
      const operationId = "op_restart_001";
      state.operations.set(
        operationId,
        createOperation({
          operationId,
          type: "restart",
          status: "succeeded",
          summary: "研究总控重启流程已执行。",
          nextStep: "verify",
          agentId
        })
      );
      return route.fulfill({
        json: ok("restart", {
          operationId,
          status: "succeeded",
          restartType: state.restartStrategy.type,
          nextStep: "verify",
          message: "重启指令已发出"
        })
      });
    }

    if (pathname.startsWith("/api/agents/") && pathname.endsWith("/restart-verify") && method === "POST") {
      const agentId = pathname.split("/")[3]!;
      const operationId = "op_restart_verify_001";
      state.operations.set(
        operationId,
        createOperation({
          operationId,
          type: "restart",
          status: "succeeded",
          summary: "研究总控重启后验证已通过。",
          nextStep: "observe",
          agentId
        })
      );
      return route.fulfill({
        json: ok("restart_verify", {
          operationId,
          status: "succeeded",
          verdict: "pass",
          sessionId: "sess_verify_001",
          sessionKey: "agent:research-chief:verify",
          runId: "run_verify_001",
          responsePreview: "VERDICT: PASS",
          nextStep: "observe",
          message: "重启后验证已完成"
        })
      });
    }

    if (pathname.startsWith("/api/agents/") && pathname.endsWith("/rollback") && method === "POST") {
      const agentId = pathname.split("/")[3]!;
      const agent = state.agents.find((item) => item.id === agentId)!;
      const changeState = state.changeStates.get(agentId)!;
      const targetRevisionId = body.targetRevisionId as string;
      const targetRevision = changeState.revisions.find(
        (revision) => revision.revisionId === targetRevisionId
      )!;
      const targetSnapshot = state.revisionSnapshots.get(targetRevisionId)!;
      const operationId = "op_rollback_001";
      const nextRevisionId = "rev_rc_003";

      agent.model = targetSnapshot.model;
      agent.workspace = targetSnapshot.workspace;
      agent.summary = `已回滚到 ${targetRevisionId}，等待重新观察。`;
      agent.draftState = "回滚生成，待观察";
      agent.releaseStage = "回滚完成，待确认";
      agent.restartPlan = "回滚后建议补一个观察会话。";

      state.revisionSnapshots.set(nextRevisionId, {
        model: targetSnapshot.model,
        workspace: targetSnapshot.workspace
      });
      changeState.revisions.push({
        revisionId: nextRevisionId,
        label: `回滚：${body.reason ?? targetRevision.label}`,
        source: "rollback",
        createdAt: "2026-03-20T10:50:00.000Z"
      });
      changeState.draft = null;

      state.operations.set(
        operationId,
        createOperation({
          operationId,
          type: "rollback",
          status: "succeeded",
          summary: `已回滚到 ${targetRevisionId}。`,
          nextStep: "observe",
          agentId,
          revisionId: nextRevisionId
        })
      );

      state.auditEvents.unshift({
        time: "10:50",
        title: "执行修订回滚",
        actor: "值班控制台",
        target: agent.id,
        result: "已回滚",
        tone: "amber",
        detail: `已回滚到 ${targetRevisionId}，生成修订 ${nextRevisionId}。`,
        operationId,
        kind: "agent.rollback",
        agentId: agent.id
      });

      return route.fulfill({
        json: ok("rollback", {
          operationId,
          status: "succeeded",
          revisionId: nextRevisionId,
          targetRevisionId
        })
      });
    }

    if (pathname.startsWith("/api/sessions/") && pathname.endsWith("/approval") && method === "POST") {
      const sessionId = pathname.split("/")[3]!;
      const session = state.sessions.find((item) => item.id === sessionId)!;
      const decision = body.decision as SessionApprovalDecision;
      const scope = normalizeApprovalText(body.scope as string | undefined);
      const note = normalizeApprovalText(body.note as string | undefined);
      const now = "2026-03-20T10:40:00.000Z";
      session.messages.push({
        id: `approval_${decision}`,
        speaker: "operator",
        label: "值班审批",
        body:
          decision === "approved"
            ? "【值班审批】本次受阻动作已批准继续执行。"
            : "【值班审批】本次受阻动作未获批准，请不要继续执行被阻止的动作。",
        meta: "10:40 · 值班台"
      });
      const approvalTemplate: ApprovalTemplate = {
        id: `approval_tpl_${decision}`,
        label: buildApprovalTemplateLabel(scope, note),
        scope,
        note,
        usageCount: 1,
        updatedAt: now
      };
      const approvalHistoryEntry: ApprovalHistoryEntry = {
        id: `approval_hist_${decision}`,
        operationId: `op_approval_${decision}`,
        sessionId,
        sessionKey: session.sessionKey,
        sessionTitle: session.title,
        agentId: session.agentId,
        agentName:
          state.agents.find((agent) => agent.id === session.agentId)?.name ?? session.agentId,
        actor: "Ling",
        decision,
        scope,
        note,
        summary: buildApprovalHistorySummary(decision, scope, note),
        createdAt: now
      };
      state.approvalSettings = {
        updatedAt: now,
        templates: upsertApprovalTemplate(state.approvalSettings.templates, approvalTemplate),
        history: appendApprovalHistory(state.approvalSettings.history, approvalHistoryEntry),
        rules: state.approvalSettings.rules
      };
      const operationId = `op_approval_${decision}`;
      state.operations.set(
        operationId,
        createOperation({
          operationId,
          type: "approval.resolve",
          status: "succeeded",
          summary: `审批已${decision === "approved" ? "批准" : "驳回"}。`,
          nextStep: "observe",
          agentId: session.agentId,
          sessionId
        })
      );
      return route.fulfill({
        json: ok("approval", {
          sessionId,
          sessionKey: session.sessionKey,
          runId: "run_approval_001",
          status: "ok",
          decision,
          operationId,
          message: decision === "approved" ? "审批已批准回写" : "审批已驳回回写"
        })
      });
    }

    if (pathname.startsWith("/api/sessions/") && pathname.endsWith("/stream") && method === "GET") {
      const sessionId = pathname.split("/")[3]!;
      return route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: eventStream([
          {
            type: "stream-status",
            state: "live"
          },
          {
            type: "session",
            sessionId,
            updatedAtMs: Date.now()
          }
        ])
      });
    }

    if (pathname.startsWith("/api/operations/") && pathname.endsWith("/stream") && method === "GET") {
      const operationId = pathname.split("/")[3]!;
      return route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: eventStream([
          {
            type: "stream-status",
            state: "live"
          },
          {
            type: "operation",
            operation: state.operations.get(operationId) ??
              createOperation({
                operationId,
                type: "apply",
                status: "succeeded",
                summary: "操作已完成。",
                nextStep: "observe"
              })
          }
        ])
      });
    }

    return route.fulfill({
      status: 404,
      json: {
        message: `Unhandled mock route: ${method} ${pathname}`
      }
    });
  });
}
