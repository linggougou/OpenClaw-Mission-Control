import { z } from "zod";

export const appVersion = "0.1.0";
export const missionControlName = "openclaw-mission-control";
export const defaultEnvironmentId = "local-primary";

export const ToneSchema = z.enum(["teal", "amber", "rust", "mint", "dark"]);
export type Tone = z.infer<typeof ToneSchema>;

export const AgentStatusSchema = z.enum([
  "online-idle",
  "online-running",
  "degraded",
  "disconnected",
  "restarting",
  "pending-apply",
  "config-error"
]);

export type AgentStatus = z.infer<typeof AgentStatusSchema>;
export const agentStatuses = AgentStatusSchema.options;

export const GatewayStatusSchema = z.enum([
  "connected",
  "connecting",
  "disconnected",
  "not_connected"
]);

export const AppHealthSchema = z.object({
  service: z.literal(missionControlName),
  version: z.string(),
  status: z.enum(["ok", "degraded"]),
  timestamp: z.string(),
  environmentId: z.string(),
  gateway: z.object({
    status: GatewayStatusSchema,
    url: z.string()
  })
});

export type AppHealth = z.infer<typeof AppHealthSchema>;

export const SystemSignalSchema = z.object({
  label: z.string(),
  value: z.string(),
  tone: ToneSchema,
  note: z.string()
});

export type SystemSignal = z.infer<typeof SystemSignalSchema>;

export const ReleaseQueueItemSchema = z.object({
  title: z.string(),
  tone: ToneSchema,
  badge: z.string(),
  detail: z.string()
});

export type ReleaseQueueItem = z.infer<typeof ReleaseQueueItemSchema>;

export const IncidentItemSchema = z.object({
  id: z.string(),
  level: z.string(),
  tone: ToneSchema,
  title: z.string(),
  target: z.string(),
  owner: z.string(),
  age: z.string(),
  nextAction: z.string()
});

export type IncidentItem = z.infer<typeof IncidentItemSchema>;

export const WatchItemSchema = z.object({
  agentId: z.string(),
  focus: z.string(),
  tone: ToneSchema,
  heartbeat: z.string(),
  owner: z.string()
});

export type WatchItem = z.infer<typeof WatchItemSchema>;

export const AgentRecordSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.string(),
  model: z.string(),
  workspace: z.string(),
  status: AgentStatusSchema,
  draftState: z.string(),
  summary: z.string(),
  lastSeen: z.string(),
  owner: z.string(),
  desiredState: z.string(),
  observedState: z.string(),
  releaseStage: z.string(),
  restartPlan: z.string(),
  riskNote: z.string(),
  recentSignals: z.array(z.string()),
  pendingDiff: z.array(z.string()).optional()
});

export type AgentRecord = z.infer<typeof AgentRecordSchema>;

export const SessionSpeakerSchema = z.enum(["operator", "assistant", "tool"]);
export type SessionSpeaker = z.infer<typeof SessionSpeakerSchema>;

export const SessionMessageSchema = z.object({
  id: z.string(),
  speaker: SessionSpeakerSchema,
  label: z.string(),
  body: z.string(),
  meta: z.string()
});

export type SessionMessage = z.infer<typeof SessionMessageSchema>;

export const SessionToolEventSchema = z.object({
  name: z.string(),
  result: z.string(),
  tone: ToneSchema,
  detail: z.string()
});

export type SessionToolEvent = z.infer<typeof SessionToolEventSchema>;

export const SessionRecordSchema = z.object({
  id: z.string(),
  sessionKey: z.string(),
  agentId: z.string(),
  title: z.string(),
  statusLabel: z.string(),
  tone: ToneSchema,
  startedAt: z.string(),
  updatedAtMs: z.number().int().nonnegative(),
  operator: z.string(),
  summary: z.string(),
  messages: z.array(SessionMessageSchema),
  toolEvents: z.array(SessionToolEventSchema),
  guidance: z.array(z.string())
});

export type SessionRecord = z.infer<typeof SessionRecordSchema>;

export const AuditEventSchema = z.object({
  id: z.string().optional(),
  operationId: z.string().optional(),
  kind: z.string().optional(),
  occurredAt: z.string().optional(),
  time: z.string(),
  title: z.string(),
  actor: z.string(),
  target: z.string(),
  result: z.string(),
  tone: ToneSchema,
  detail: z.string(),
  sessionId: z.string().optional(),
  sessionKey: z.string().optional(),
  agentId: z.string().optional(),
  runId: z.string().optional(),
  messagePreview: z.string().optional()
});

export type AuditEvent = z.infer<typeof AuditEventSchema>;

export const SettingItemSchema = z.object({
  label: z.string(),
  value: z.string(),
  tone: ToneSchema,
  detail: z.string()
});

export type SettingItem = z.infer<typeof SettingItemSchema>;

export const SettingGroupSchema = z.object({
  title: z.string(),
  copy: z.string(),
  items: z.array(SettingItemSchema)
});

export type SettingGroup = z.infer<typeof SettingGroupSchema>;

export const SystemSummarySchema = z.object({
  gateway: z.object({
    status: GatewayStatusSchema,
    url: z.string(),
    lastHeartbeatAt: z.string().nullable(),
    latencyMs: z.number().nullable()
  }),
  openclawService: z.object({
    status: z.enum(["healthy", "degraded"]),
    restartStrategy: z.string(),
    lastRestartAt: z.string().nullable()
  }),
  environment: z.object({
    id: z.string(),
    version: z.string()
  }),
  counts: z.object({
    agentsTotal: z.number().int().nonnegative(),
    agentsHealthy: z.number().int().nonnegative(),
    agentsAttention: z.number().int().nonnegative(),
    sessionsRunning: z.number().int().nonnegative(),
    operationsPending: z.number().int().nonnegative()
  }),
  systemSignals: z.array(SystemSignalSchema),
  incidentQueue: z.array(IncidentItemSchema),
  watchList: z.array(WatchItemSchema),
  releaseQueue: z.array(ReleaseQueueItemSchema)
});

export type SystemSummary = z.infer<typeof SystemSummarySchema>;

const createApiResponseSchema = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z.object({
    ok: z.literal(true),
    requestId: z.string(),
    data: dataSchema
  });

export const SystemSummaryResponseSchema = createApiResponseSchema(SystemSummarySchema);
export type SystemSummaryResponse = z.infer<typeof SystemSummaryResponseSchema>;

export const AgentListDataSchema = z.object({
  items: z.array(AgentRecordSchema)
});
export const AgentListResponseSchema = createApiResponseSchema(AgentListDataSchema);
export type AgentListResponse = z.infer<typeof AgentListResponseSchema>;

export const AgentDetailResponseSchema = createApiResponseSchema(AgentRecordSchema);
export type AgentDetailResponse = z.infer<typeof AgentDetailResponseSchema>;

export const SessionListDataSchema = z.object({
  items: z.array(SessionRecordSchema)
});
export const SessionListResponseSchema = createApiResponseSchema(SessionListDataSchema);
export type SessionListResponse = z.infer<typeof SessionListResponseSchema>;

export const SessionDetailResponseSchema = createApiResponseSchema(SessionRecordSchema);
export type SessionDetailResponse = z.infer<typeof SessionDetailResponseSchema>;

export const AuditListDataSchema = z.object({
  items: z.array(AuditEventSchema)
});
export const AuditListResponseSchema = createApiResponseSchema(AuditListDataSchema);
export type AuditListResponse = z.infer<typeof AuditListResponseSchema>;

export const SettingsConnectivityDataSchema = z.object({
  groups: z.array(SettingGroupSchema)
});
export const SettingsConnectivityResponseSchema = createApiResponseSchema(
  SettingsConnectivityDataSchema
);
export type SettingsConnectivityResponse = z.infer<
  typeof SettingsConnectivityResponseSchema
>;

export const RestartStrategyTypeSchema = z.enum([
  "manual",
  "systemd",
  "custom_command"
]);
export type RestartStrategyType = z.infer<typeof RestartStrategyTypeSchema>;

export const RestartStrategySchema = z.object({
  type: RestartStrategyTypeSchema,
  serviceName: z.string().trim().min(1).optional(),
  command: z.string().trim().min(1).optional(),
  healthCheckTimeoutMs: z.number().int().min(5_000).max(300_000),
  updatedAt: z.string()
}).superRefine((value, context) => {
  if (value.type === "systemd" && !value.serviceName) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: "systemd 策略必须提供 serviceName。",
      path: ["serviceName"]
    });
  }

  if (value.type === "custom_command" && !value.command) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: "custom_command 策略必须提供 command。",
      path: ["command"]
    });
  }
});
export type RestartStrategy = z.infer<typeof RestartStrategySchema>;

export const RestartStrategyUpdateRequestSchema = z.object({
  type: RestartStrategyTypeSchema,
  serviceName: z.string().trim().min(1).optional(),
  command: z.string().trim().min(1).optional(),
  healthCheckTimeoutMs: z.number().int().min(5_000).max(300_000).optional()
}).superRefine((value, context) => {
  if (value.type === "systemd" && !value.serviceName) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: "systemd 策略必须提供 serviceName。",
      path: ["serviceName"]
    });
  }

  if (value.type === "custom_command" && !value.command) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: "custom_command 策略必须提供 command。",
      path: ["command"]
    });
  }
});
export type RestartStrategyUpdateRequest = z.infer<
  typeof RestartStrategyUpdateRequestSchema
>;

export const RestartStrategyResponseSchema =
  createApiResponseSchema(RestartStrategySchema);
export type RestartStrategyResponse = z.infer<typeof RestartStrategyResponseSchema>;

export const ThinkingLevelSchema = z.enum([
  "off",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh"
]);
export type ThinkingLevel = z.infer<typeof ThinkingLevelSchema>;

export const ChatSendRequestSchema = z.object({
  message: z.string().trim().min(1, "消息不能为空。"),
  thinking: ThinkingLevelSchema.optional()
});
export type ChatSendRequest = z.infer<typeof ChatSendRequestSchema>;

export const ChatSendResultSchema = z.object({
  sessionId: z.string(),
  sessionKey: z.string(),
  runId: z.string(),
  status: z.enum(["started", "in_flight", "ok", "error"]),
  operationId: z.string().optional()
});
export type ChatSendResult = z.infer<typeof ChatSendResultSchema>;

export const ChatSendResponseSchema = createApiResponseSchema(ChatSendResultSchema);
export type ChatSendResponse = z.infer<typeof ChatSendResponseSchema>;

export const ChatAbortRequestSchema = z.object({
  runId: z.string().trim().min(1).optional()
});
export type ChatAbortRequest = z.infer<typeof ChatAbortRequestSchema>;

export const ChatAbortResultSchema = z.object({
  sessionId: z.string(),
  sessionKey: z.string(),
  aborted: z.boolean(),
  runIds: z.array(z.string()),
  operationId: z.string().optional()
});
export type ChatAbortResult = z.infer<typeof ChatAbortResultSchema>;

export const ChatAbortResponseSchema = createApiResponseSchema(ChatAbortResultSchema);
export type ChatAbortResponse = z.infer<typeof ChatAbortResponseSchema>;

export const SessionCreateResultSchema = z.object({
  previousSessionId: z.string(),
  sessionId: z.string(),
  sessionKey: z.string(),
  operationId: z.string().optional()
});
export type SessionCreateResult = z.infer<typeof SessionCreateResultSchema>;

export const SessionCreateResponseSchema = createApiResponseSchema(
  SessionCreateResultSchema
);
export type SessionCreateResponse = z.infer<typeof SessionCreateResponseSchema>;

export const SessionStreamChatStateSchema = z.enum([
  "delta",
  "final",
  "aborted",
  "error"
]);
export type SessionStreamChatState = z.infer<typeof SessionStreamChatStateSchema>;

export const SessionStreamStatusSchema = z.enum([
  "connecting",
  "live",
  "fallback",
  "offline"
]);
export type SessionStreamStatus = z.infer<typeof SessionStreamStatusSchema>;

export const SessionStreamStatusEventSchema = z.object({
  type: z.literal("stream-status"),
  state: SessionStreamStatusSchema,
  message: z.string().optional()
});
export type SessionStreamStatusEvent = z.infer<typeof SessionStreamStatusEventSchema>;

export const SessionStreamSessionEventSchema = z.object({
  type: z.literal("session"),
  sessionId: z.string(),
  updatedAtMs: z.number().int().nonnegative()
});
export type SessionStreamSessionEvent = z.infer<typeof SessionStreamSessionEventSchema>;

export const SessionStreamChatEventSchema = z.object({
  type: z.literal("chat"),
  sessionId: z.string(),
  sessionKey: z.string(),
  runId: z.string(),
  seq: z.number().int().nonnegative(),
  state: SessionStreamChatStateSchema,
  text: z.string().optional(),
  errorMessage: z.string().optional(),
  stopReason: z.string().optional()
});
export type SessionStreamChatEvent = z.infer<typeof SessionStreamChatEventSchema>;

export const SessionStreamRemovedEventSchema = z.object({
  type: z.literal("removed"),
  sessionId: z.string()
});
export type SessionStreamRemovedEvent = z.infer<typeof SessionStreamRemovedEventSchema>;

export const SessionStreamErrorEventSchema = z.object({
  type: z.literal("error"),
  message: z.string()
});
export type SessionStreamErrorEvent = z.infer<typeof SessionStreamErrorEventSchema>;

export const SessionStreamEventSchema = z.discriminatedUnion("type", [
  SessionStreamStatusEventSchema,
  SessionStreamSessionEventSchema,
  SessionStreamChatEventSchema,
  SessionStreamRemovedEventSchema,
  SessionStreamErrorEventSchema
]);
export type SessionStreamEvent = z.infer<typeof SessionStreamEventSchema>;

export const AgentDraftChangesSchema = z
  .object({
    model: z.string().trim().min(1).optional(),
    workspace: z.string().trim().min(1).optional()
  })
  .refine(
    (value) =>
      typeof value.model === "string" ||
      typeof value.workspace === "string",
    "至少需要提交一个变更字段。"
  );
export type AgentDraftChanges = z.infer<typeof AgentDraftChangesSchema>;

export const AgentDraftPatchRequestSchema = z.object({
  baseRevisionId: z.string().trim().min(1).optional(),
  changes: AgentDraftChangesSchema
});
export type AgentDraftPatchRequest = z.infer<typeof AgentDraftPatchRequestSchema>;

export const AgentDraftSchema = z.object({
  draftId: z.string(),
  baseRevisionId: z.string(),
  updatedAt: z.string(),
  changes: AgentDraftChangesSchema
});
export type AgentDraft = z.infer<typeof AgentDraftSchema>;

export const AgentRevisionSummarySchema = z.object({
  revisionId: z.string(),
  label: z.string(),
  source: z.enum(["seed", "sync", "apply", "rollback"]),
  createdAt: z.string()
});
export type AgentRevisionSummary = z.infer<typeof AgentRevisionSummarySchema>;

export const AgentChangeStateSchema = z.object({
  agentId: z.string(),
  draft: AgentDraftSchema.nullable(),
  revisions: z.array(AgentRevisionSummarySchema)
});
export type AgentChangeState = z.infer<typeof AgentChangeStateSchema>;

export const AgentChangeStateResponseSchema = createApiResponseSchema(
  AgentChangeStateSchema
);
export type AgentChangeStateResponse = z.infer<typeof AgentChangeStateResponseSchema>;

export const AgentValidationIssueSchema = z.object({
  path: z.string(),
  severity: z.enum(["error", "warn"]),
  message: z.string()
});
export type AgentValidationIssue = z.infer<typeof AgentValidationIssueSchema>;

export const AgentValidateResultSchema = z.object({
  valid: z.boolean(),
  draftId: z.string().nullable(),
  baseRevisionId: z.string().nullable(),
  issues: z.array(AgentValidationIssueSchema),
  warnings: z.array(AgentValidationIssueSchema)
});
export type AgentValidateResult = z.infer<typeof AgentValidateResultSchema>;

export const AgentValidateResponseSchema = createApiResponseSchema(
  AgentValidateResultSchema
);
export type AgentValidateResponse = z.infer<typeof AgentValidateResponseSchema>;

export const AgentDiffChangeSchema = z.object({
  path: z.string(),
  kind: z.literal("changed"),
  before: z.string(),
  after: z.string()
});
export type AgentDiffChange = z.infer<typeof AgentDiffChangeSchema>;

export const AgentDiffResultSchema = z.object({
  draftId: z.string().nullable(),
  baseRevisionId: z.string().nullable(),
  restartRequired: z.boolean(),
  restartReason: z.string(),
  summary: z.object({
    added: z.number().int().nonnegative(),
    changed: z.number().int().nonnegative(),
    removed: z.number().int().nonnegative()
  }),
  changes: z.array(AgentDiffChangeSchema)
});
export type AgentDiffResult = z.infer<typeof AgentDiffResultSchema>;

export const AgentDiffResponseSchema = createApiResponseSchema(AgentDiffResultSchema);
export type AgentDiffResponse = z.infer<typeof AgentDiffResponseSchema>;

export const AgentApplyRequestSchema = z.object({
  draftId: z.string().trim().min(1).optional(),
  label: z.string().trim().min(1).optional(),
  restartMode: z.enum(["auto", "manual"]).optional()
});
export type AgentApplyRequest = z.infer<typeof AgentApplyRequestSchema>;

export const AgentApplyResultSchema = z.object({
  operationId: z.string(),
  status: z.enum(["running", "succeeded", "failed"]),
  nextStep: z.string(),
  revisionId: z.string().optional(),
  restartRequired: z.boolean()
});
export type AgentApplyResult = z.infer<typeof AgentApplyResultSchema>;

export const AgentApplyResponseSchema = createApiResponseSchema(AgentApplyResultSchema);
export type AgentApplyResponse = z.infer<typeof AgentApplyResponseSchema>;

export const AgentRollbackRequestSchema = z.object({
  targetRevisionId: z.string().trim().min(1),
  reason: z.string().trim().min(1).optional()
});
export type AgentRollbackRequest = z.infer<typeof AgentRollbackRequestSchema>;

export const AgentRollbackResultSchema = z.object({
  operationId: z.string(),
  status: z.enum(["running", "succeeded", "failed"]),
  revisionId: z.string(),
  targetRevisionId: z.string()
});
export type AgentRollbackResult = z.infer<typeof AgentRollbackResultSchema>;

export const AgentRollbackResponseSchema = createApiResponseSchema(
  AgentRollbackResultSchema
);
export type AgentRollbackResponse = z.infer<typeof AgentRollbackResponseSchema>;

export const AgentRestartRequestSchema = z.object({
  mode: z.enum(["auto", "manual"]).optional(),
  reason: z.string().trim().min(1).optional()
});
export type AgentRestartRequest = z.infer<typeof AgentRestartRequestSchema>;

export const AgentRestartResultSchema = z.object({
  operationId: z.string(),
  status: z.enum(["running", "succeeded", "failed"]),
  restartType: RestartStrategyTypeSchema,
  nextStep: z.string(),
  message: z.string()
});
export type AgentRestartResult = z.infer<typeof AgentRestartResultSchema>;

export const AgentRestartResponseSchema = createApiResponseSchema(
  AgentRestartResultSchema
);
export type AgentRestartResponse = z.infer<typeof AgentRestartResponseSchema>;

export const OperationStepStatusSchema = z.enum([
  "queued",
  "running",
  "succeeded",
  "failed",
  "cancelled"
]);
export type OperationStepStatus = z.infer<typeof OperationStepStatusSchema>;

export const OperationStatusSchema = OperationStepStatusSchema;
export type OperationStatus = z.infer<typeof OperationStatusSchema>;

export const OperationTypeSchema = z.enum([
  "draft.patch",
  "validate",
  "apply",
  "restart",
  "rollback",
  "chat.send",
  "chat.abort",
  "session.new"
]);
export type OperationType = z.infer<typeof OperationTypeSchema>;

export const OperationStepSchema = z.object({
  stepId: z.string(),
  key: z.string(),
  label: z.string(),
  status: OperationStepStatusSchema,
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
  detail: z.string().optional()
});
export type OperationStep = z.infer<typeof OperationStepSchema>;

export const OperationDetailSchema = z.object({
  operationId: z.string(),
  type: OperationTypeSchema,
  status: OperationStatusSchema,
  triggeredBy: z.string(),
  agentId: z.string().nullable(),
  sessionId: z.string().nullable(),
  revisionId: z.string().nullable(),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
  summary: z.string(),
  nextStep: z.string().optional(),
  error: z.string().optional(),
  steps: z.array(OperationStepSchema)
});
export type OperationDetail = z.infer<typeof OperationDetailSchema>;

export const OperationDetailResponseSchema = createApiResponseSchema(
  OperationDetailSchema
);
export type OperationDetailResponse = z.infer<typeof OperationDetailResponseSchema>;
