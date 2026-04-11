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

export const DailyDigestArchiveListItemSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  summary: z.string(),
  publishedAt: z.string(),
  editionLabel: z.string(),
  readingTimeMinutes: z.number().int().min(1),
  sourceLabels: z.array(z.string()),
  keyTopics: z.array(z.string()),
  dateline: z.string()
});
export type DailyDigestArchiveListItem = z.infer<typeof DailyDigestArchiveListItemSchema>;

export const DailyDigestArchiveSourceSchema = z.object({
  id: z.string(),
  label: z.string(),
  itemCount: z.number().int().nonnegative()
});
export type DailyDigestArchiveSource = z.infer<typeof DailyDigestArchiveSourceSchema>;

export const DailyDigestReferenceSchema = z.object({
  id: z.string().trim().min(1).optional(),
  url: z.string().url(),
  title: z.string().trim().min(1).optional(),
  sourceId: z.string().trim().min(1).optional(),
  sourceLabel: z.string().trim().min(1).optional()
});
export type DailyDigestReference = z.infer<typeof DailyDigestReferenceSchema>;

export const DailyDigestArchiveDetailSchema = DailyDigestArchiveListItemSchema.extend({
  markdown: z.string(),
  sources: z.array(DailyDigestArchiveSourceSchema),
  references: z
    .array(DailyDigestReferenceSchema)
    .optional()
    .default([])
});
export type DailyDigestArchiveDetail = z.infer<typeof DailyDigestArchiveDetailSchema>;

export const DailyDigestArchiveListDataSchema = z.object({
  items: z.array(DailyDigestArchiveListItemSchema)
});
export type DailyDigestArchiveListData = z.infer<typeof DailyDigestArchiveListDataSchema>;

export const DailyDigestArchiveListResponseSchema = createApiResponseSchema(
  DailyDigestArchiveListDataSchema
);
export type DailyDigestArchiveListResponse = z.infer<
  typeof DailyDigestArchiveListResponseSchema
>;

export const DailyDigestArchiveDetailResponseSchema = createApiResponseSchema(
  DailyDigestArchiveDetailSchema
);
export type DailyDigestArchiveDetailResponse = z.infer<
  typeof DailyDigestArchiveDetailResponseSchema
>;

export const DailyDigestArchiveImportRequestSchema = z.object({
  digest: DailyDigestArchiveDetailSchema
});
export type DailyDigestArchiveImportRequest = z.infer<
  typeof DailyDigestArchiveImportRequestSchema
>;

export const DailyDigestArchiveImportResultSchema = z.object({
  digestId: z.string(),
  slug: z.string(),
  archiveFile: z.string(),
  storedAt: z.string()
});
export type DailyDigestArchiveImportResult = z.infer<
  typeof DailyDigestArchiveImportResultSchema
>;

export const DailyDigestArchiveImportResponseSchema = createApiResponseSchema(
  DailyDigestArchiveImportResultSchema
);
export type DailyDigestArchiveImportResponse = z.infer<
  typeof DailyDigestArchiveImportResponseSchema
>;

export const PaginationMetaSchema = z.object({
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  totalItems: z.number().int().nonnegative(),
  totalPages: z.number().int().min(1)
});
export type PaginationMeta = z.infer<typeof PaginationMetaSchema>;

export const AuditKindFilterSchema = z.enum([
  "all",
  "config",
  "session",
  "system"
]);
export type AuditKindFilter = z.infer<typeof AuditKindFilterSchema>;

export const AuditResultFilterSchema = z.enum([
  "all",
  "succeeded",
  "attention",
  "failed"
]);
export type AuditResultFilter = z.infer<typeof AuditResultFilterSchema>;

export const AuditListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(50).optional().default(12),
  kind: AuditKindFilterSchema.optional(),
  result: AuditResultFilterSchema.optional(),
  query: z.string().trim().optional(),
  agentId: z.string().trim().min(1).optional()
});
export type AuditListQuery = z.infer<typeof AuditListQuerySchema>;

export const AuditListDataSchema = z.object({
  items: z.array(AuditEventSchema),
  pagination: PaginationMetaSchema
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

export const OperatorProfileSchema = z.object({
  name: z.string().trim().min(1).max(40),
  updatedAt: z.string()
});
export type OperatorProfile = z.infer<typeof OperatorProfileSchema>;

export const OperatorProfileUpdateRequestSchema = z.object({
  name: z.string().trim().min(1, "值班人名称不能为空。").max(40, "值班人名称不能超过 40 个字符。")
});
export type OperatorProfileUpdateRequest = z.infer<
  typeof OperatorProfileUpdateRequestSchema
>;

export const OperatorProfileResponseSchema =
  createApiResponseSchema(OperatorProfileSchema);
export type OperatorProfileResponse = z.infer<typeof OperatorProfileResponseSchema>;

export const CliPathValueSchema = z
  .string()
  .trim()
  .min(1, "CLI 路径不能为空。")
  .max(240, "CLI 路径不能超过 240 个字符。");

export const CliPathSettingsSchema = z.object({
  cliPath: CliPathValueSchema.nullable(),
  updatedAt: z.string()
});
export type CliPathSettings = z.infer<typeof CliPathSettingsSchema>;

export const CliPathSettingsUpdateRequestSchema = z.object({
  cliPath: CliPathValueSchema.nullable()
});
export type CliPathSettingsUpdateRequest = z.infer<
  typeof CliPathSettingsUpdateRequestSchema
>;

export const CliPathSettingsResponseSchema =
  createApiResponseSchema(CliPathSettingsSchema);
export type CliPathSettingsResponse = z.infer<typeof CliPathSettingsResponseSchema>;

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

export const SessionApprovalDecisionSchema = z.enum(["approved", "rejected"]);
export type SessionApprovalDecision = z.infer<typeof SessionApprovalDecisionSchema>;

export const SessionApprovalRequestSchema = z.object({
  decision: SessionApprovalDecisionSchema,
  scope: z.string().trim().min(1).optional(),
  note: z.string().trim().min(1).optional()
});
export type SessionApprovalRequest = z.infer<typeof SessionApprovalRequestSchema>;

export const SessionApprovalResultSchema = z.object({
  sessionId: z.string(),
  sessionKey: z.string(),
  runId: z.string(),
  status: z.enum(["started", "in_flight", "ok", "error"]),
  decision: SessionApprovalDecisionSchema,
  operationId: z.string(),
  message: z.string()
});
export type SessionApprovalResult = z.infer<typeof SessionApprovalResultSchema>;

export const SessionApprovalResponseSchema = createApiResponseSchema(
  SessionApprovalResultSchema
);
export type SessionApprovalResponse = z.infer<typeof SessionApprovalResponseSchema>;

export const ApprovalTemplateSchema = z.object({
  id: z.string(),
  label: z.string(),
  scope: z.string(),
  note: z.string(),
  usageCount: z.number().int().nonnegative(),
  updatedAt: z.string()
});
export type ApprovalTemplate = z.infer<typeof ApprovalTemplateSchema>;

export const ApprovalRuleTopicSchema = z.enum([
  "export_permission",
  "restart_verify",
  "config_release",
  "approval_policy",
  "general"
]);
export type ApprovalRuleTopic = z.infer<typeof ApprovalRuleTopicSchema>;

export const ApprovalRuleSchema = z.object({
  id: z.string(),
  label: z.string(),
  topic: ApprovalRuleTopicSchema,
  decision: SessionApprovalDecisionSchema,
  scope: z.string(),
  note: z.string(),
  usageCount: z.number().int().nonnegative().default(0),
  lastMatchedAt: z.string().nullable().default(null),
  updatedAt: z.string()
});
export type ApprovalRule = z.infer<typeof ApprovalRuleSchema>;

export const ApprovalHistoryEntrySchema = z.object({
  id: z.string(),
  operationId: z.string(),
  sessionId: z.string(),
  sessionKey: z.string(),
  sessionTitle: z.string(),
  agentId: z.string(),
  agentName: z.string(),
  actor: z.string(),
  decision: SessionApprovalDecisionSchema,
  scope: z.string(),
  note: z.string(),
  summary: z.string(),
  createdAt: z.string()
});
export type ApprovalHistoryEntry = z.infer<typeof ApprovalHistoryEntrySchema>;

export const ApprovalSettingsSchema = z.object({
  updatedAt: z.string(),
  templates: z.array(ApprovalTemplateSchema),
  history: z.array(ApprovalHistoryEntrySchema),
  rules: z.array(ApprovalRuleSchema).default([]),
  archivedRules: z.array(ApprovalRuleSchema).default([])
});
export type ApprovalSettings = z.infer<typeof ApprovalSettingsSchema>;

export const ApprovalSettingsResponseSchema = createApiResponseSchema(
  ApprovalSettingsSchema
);
export type ApprovalSettingsResponse = z.infer<typeof ApprovalSettingsResponseSchema>;

export const ApprovalTemplateInputSchema = z.object({
  id: z.string().trim().min(1).optional(),
  label: z.string().trim().min(1, "模板名称不能为空。").max(40, "模板名称不能超过 40 个字符。"),
  scope: z.string().trim().min(1, "审批范围不能为空。").max(80, "审批范围不能超过 80 个字符。"),
  note: z.string().trim().min(1, "审批说明不能为空。").max(160, "审批说明不能超过 160 个字符。")
});
export type ApprovalTemplateInput = z.infer<typeof ApprovalTemplateInputSchema>;

export const ApprovalRuleInputSchema = z.object({
  id: z.string().trim().min(1).optional(),
  label: z.string().trim().min(1, "规则名称不能为空。").max(40, "规则名称不能超过 40 个字符。"),
  topic: ApprovalRuleTopicSchema,
  decision: SessionApprovalDecisionSchema,
  scope: z.string().trim().min(1, "推荐范围不能为空。").max(80, "推荐范围不能超过 80 个字符。"),
  note: z.string().trim().min(1, "推荐说明不能为空。").max(160, "推荐说明不能超过 160 个字符。"),
  usageCount: z.number().int().nonnegative().optional(),
  lastMatchedAt: z.string().nullable().optional()
});
export type ApprovalRuleInput = z.infer<typeof ApprovalRuleInputSchema>;

export const ApprovalSettingsUpdateRequestSchema = z.object({
  templates: z.array(ApprovalTemplateInputSchema).max(12, "审批模板最多保留 12 条。"),
  rules: z.array(ApprovalRuleInputSchema).max(16, "审批规则最多保留 16 条。").optional(),
  archivedRules: z
    .array(ApprovalRuleInputSchema)
    .max(24, "归档规则最多保留 24 条。")
    .optional()
});
export type ApprovalSettingsUpdateRequest = z.infer<
  typeof ApprovalSettingsUpdateRequestSchema
>;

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

export const AgentSnapshotSchema = z.object({
  model: z.string(),
  workspace: z.string()
});
export type AgentSnapshot = z.infer<typeof AgentSnapshotSchema>;

export const AgentRevisionSummarySchema = z.object({
  revisionId: z.string(),
  label: z.string(),
  source: z.enum(["seed", "sync", "apply", "rollback"]),
  createdAt: z.string()
});
export type AgentRevisionSummary = z.infer<typeof AgentRevisionSummarySchema>;

export const AgentRevisionSchema = AgentRevisionSummarySchema.extend({
  snapshot: AgentSnapshotSchema
});
export type AgentRevision = z.infer<typeof AgentRevisionSchema>;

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
  operationId: z.string(),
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

export const AgentRevisionDetailSchema = z.object({
  agentId: z.string(),
  revision: AgentRevisionSchema,
  previousRevision: AgentRevisionSummarySchema.nullable(),
  currentRevisionId: z.string(),
  isCurrent: z.boolean(),
  summary: z.object({
    changed: z.number().int().nonnegative()
  }),
  changes: z.array(AgentDiffChangeSchema)
});
export type AgentRevisionDetail = z.infer<typeof AgentRevisionDetailSchema>;

export const AgentRevisionDetailResponseSchema = createApiResponseSchema(
  AgentRevisionDetailSchema
);
export type AgentRevisionDetailResponse = z.infer<
  typeof AgentRevisionDetailResponseSchema
>;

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

export const AgentRestartVerifyRequestSchema = z.object({
  restartOperationId: z.string().trim().min(1).optional()
});
export type AgentRestartVerifyRequest = z.infer<
  typeof AgentRestartVerifyRequestSchema
>;

export const AgentRestartVerifyResultSchema = z.object({
  operationId: z.string(),
  status: z.enum(["succeeded", "failed"]),
  verdict: z.enum(["pass", "fail", "timeout", "unknown"]),
  sessionId: z.string(),
  sessionKey: z.string(),
  runId: z.string().nullable(),
  responsePreview: z.string().optional(),
  nextStep: z.string(),
  message: z.string()
});
export type AgentRestartVerifyResult = z.infer<
  typeof AgentRestartVerifyResultSchema
>;

export const AgentRestartVerifyResponseSchema = createApiResponseSchema(
  AgentRestartVerifyResultSchema
);
export type AgentRestartVerifyResponse = z.infer<
  typeof AgentRestartVerifyResponseSchema
>;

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
  "approval.resolve",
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

export const OperationListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(50).optional().default(10),
  type: z.union([z.literal("all"), OperationTypeSchema]).optional(),
  status: z.union([z.literal("all"), OperationStatusSchema]).optional(),
  query: z.string().trim().optional(),
  agentId: z.string().trim().min(1).optional()
});
export type OperationListQuery = z.infer<typeof OperationListQuerySchema>;

export const OperationListDataSchema = z.object({
  items: z.array(OperationDetailSchema),
  pagination: PaginationMetaSchema
});
export const OperationListResponseSchema = createApiResponseSchema(
  OperationListDataSchema
);
export type OperationListResponse = z.infer<typeof OperationListResponseSchema>;

export const QueueTaskStateSchema = z.enum([
  "inbox",
  "doing",
  "blocked",
  "review",
  "done"
]);
export type QueueTaskState = z.infer<typeof QueueTaskStateSchema>;

export const QueueTaskHandoffSchema = z.object({
  title: z.string(),
  body: z.string(),
  meta: z.string()
});
export type QueueTaskHandoff = z.infer<typeof QueueTaskHandoffSchema>;

export const QueueTaskSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  path: z.string(),
  state: QueueTaskStateSchema,
  owner: z.string().nullable(),
  blocker: z.string().nullable(),
  nextAction: z.string().nullable(),
  detailPath: z.string(),
  handoff: QueueTaskHandoffSchema.nullable(),
  updatedAt: z.string()
});
export type QueueTaskSummary = z.infer<typeof QueueTaskSummarySchema>;

export const QueueTaskStateHistoryEntrySchema = z.object({
  entry: z.string()
});
export type QueueTaskStateHistoryEntry = z.infer<
  typeof QueueTaskStateHistoryEntrySchema
>;

export const QueueTaskReviewNoteSchema = z.object({
  entry: z.string()
});
export type QueueTaskReviewNote = z.infer<typeof QueueTaskReviewNoteSchema>;

export const QueueTaskCloseoutSummarySchema = z.object({
  summary: z.string().nullable(),
  nextStep: z.string().nullable(),
  notes: z.array(z.string())
});
export type QueueTaskCloseoutSummary = z.infer<
  typeof QueueTaskCloseoutSummarySchema
>;

export const QueueTaskDetailSchema = QueueTaskSummarySchema.extend({
  stateHistory: z.array(QueueTaskStateHistoryEntrySchema),
  reviewNotes: z.array(QueueTaskReviewNoteSchema),
  closeoutSummary: QueueTaskCloseoutSummarySchema.nullable()
});
export type QueueTaskDetail = z.infer<typeof QueueTaskDetailSchema>;

export const QueueTaskDetailResponseSchema = createApiResponseSchema(
  QueueTaskDetailSchema
);
export type QueueTaskDetailResponse = z.infer<typeof QueueTaskDetailResponseSchema>;

export const TeamSmokeStatusSchema = z.enum(["running", "passed", "failed"]);
export type TeamSmokeStatus = z.infer<typeof TeamSmokeStatusSchema>;

export const TeamSmokeBootstrapStatusSchema = z.enum([
  "pending",
  "skipped",
  "passed",
  "failed"
]);
export type TeamSmokeBootstrapStatus = z.infer<
  typeof TeamSmokeBootstrapStatusSchema
>;

export const TeamSmokeLaneObservationSchema = z.object({
  agentName: z.string(),
  workflowState: QueueTaskStateSchema,
  workflowLabel: z.string(),
  hasActiveTask: z.boolean(),
  queueTaskCount: z.number().int().nonnegative(),
  reviewBacklogCount: z.number().int().nonnegative()
});
export type TeamSmokeLaneObservation = z.infer<
  typeof TeamSmokeLaneObservationSchema
>;

export const TeamSmokeLaneResultSchema = z.object({
  lane: z.string(),
  status: TeamSmokeStatusSchema,
  step: z.string(),
  message: z.string(),
  observation: TeamSmokeLaneObservationSchema.nullable(),
  observationError: z.string()
});
export type TeamSmokeLaneResult = z.infer<typeof TeamSmokeLaneResultSchema>;

export const TeamSmokeFailureSchema = z.object({
  lane: z.string().nullable(),
  step: z.string(),
  message: z.string()
});
export type TeamSmokeFailure = z.infer<typeof TeamSmokeFailureSchema>;

export const TeamSmokeBootstrapSchema = z.object({
  status: TeamSmokeBootstrapStatusSchema,
  message: z.string()
});
export type TeamSmokeBootstrap = z.infer<typeof TeamSmokeBootstrapSchema>;

export const TeamSmokeLatestReportSchema = z.object({
  reportPath: z.string(),
  startedAt: z.string(),
  finishedAt: z.string(),
  status: TeamSmokeStatusSchema,
  lanes: z.array(z.string()),
  skipBootstrap: z.boolean(),
  databaseUrl: z.string(),
  hubUrl: z.string(),
  serverUrl: z.string(),
  webUrl: z.string(),
  bootstrap: TeamSmokeBootstrapSchema,
  laneResults: z.array(TeamSmokeLaneResultSchema),
  failure: TeamSmokeFailureSchema.nullable()
});
export type TeamSmokeLatestReport = z.infer<typeof TeamSmokeLatestReportSchema>;

export const TeamSmokeReportSummarySchema = z.object({
  reportPath: z.string(),
  startedAt: z.string(),
  finishedAt: z.string(),
  status: TeamSmokeStatusSchema,
  lanes: z.array(z.string()),
  failure: TeamSmokeFailureSchema.nullable()
});
export type TeamSmokeReportSummary = z.infer<typeof TeamSmokeReportSummarySchema>;

export const TeamSmokeLatestReportResponseSchema = createApiResponseSchema(
  TeamSmokeLatestReportSchema.nullable()
);
export type TeamSmokeLatestReportResponse = z.infer<
  typeof TeamSmokeLatestReportResponseSchema
>;

export const TeamSmokeRecentReportsResponseSchema = createApiResponseSchema(
  z.array(TeamSmokeReportSummarySchema)
);
export type TeamSmokeRecentReportsResponse = z.infer<
  typeof TeamSmokeRecentReportsResponseSchema
>;

export const OperationStreamStatusEventSchema = z.object({
  type: z.literal("stream-status"),
  state: SessionStreamStatusSchema,
  message: z.string().optional()
});
export type OperationStreamStatusEvent = z.infer<
  typeof OperationStreamStatusEventSchema
>;

export const OperationStreamOperationEventSchema = z.object({
  type: z.literal("operation"),
  operation: OperationDetailSchema
});
export type OperationStreamOperationEvent = z.infer<
  typeof OperationStreamOperationEventSchema
>;

export const OperationStreamErrorEventSchema = z.object({
  type: z.literal("error"),
  message: z.string()
});
export type OperationStreamErrorEvent = z.infer<
  typeof OperationStreamErrorEventSchema
>;

export const OperationStreamEventSchema = z.discriminatedUnion("type", [
  OperationStreamStatusEventSchema,
  OperationStreamOperationEventSchema,
  OperationStreamErrorEventSchema
]);
export type OperationStreamEvent = z.infer<typeof OperationStreamEventSchema>;

export const ConsoleStreamScopeSchema = z.enum([
  "summary",
  "agents",
  "sessions",
  "audit",
  "operations"
]);
export type ConsoleStreamScope = z.infer<typeof ConsoleStreamScopeSchema>;

export const ConsoleStreamStatusEventSchema = z.object({
  type: z.literal("stream-status"),
  state: SessionStreamStatusSchema,
  message: z.string().optional()
});
export type ConsoleStreamStatusEvent = z.infer<typeof ConsoleStreamStatusEventSchema>;

export const ConsoleStreamRefreshEventSchema = z.object({
  type: z.literal("refresh"),
  scopes: z.array(ConsoleStreamScopeSchema).min(1),
  happenedAt: z.string()
});
export type ConsoleStreamRefreshEvent = z.infer<typeof ConsoleStreamRefreshEventSchema>;

export const ConsoleStreamErrorEventSchema = z.object({
  type: z.literal("error"),
  message: z.string()
});
export type ConsoleStreamErrorEvent = z.infer<typeof ConsoleStreamErrorEventSchema>;

export const ConsoleStreamEventSchema = z.discriminatedUnion("type", [
  ConsoleStreamStatusEventSchema,
  ConsoleStreamRefreshEventSchema,
  ConsoleStreamErrorEventSchema
]);
export type ConsoleStreamEvent = z.infer<typeof ConsoleStreamEventSchema>;

export const DataSourceStatusSchema = z.enum([
  "connected",
  "partial",
  "not_connected"
]);
export type DataSourceStatus = z.infer<typeof DataSourceStatusSchema>;

export const MemoryProviderModeSchema = z.enum([
  "local_projection",
  "remote_hub"
]);
export type MemoryProviderMode = z.infer<typeof MemoryProviderModeSchema>;

export const MemoryLayerSchema = z.enum([
  "working",
  "episodic",
  "semantic",
  "archive"
]);
export type MemoryLayer = z.infer<typeof MemoryLayerSchema>;

export const MemoryScopeTypeSchema = z.enum([
  "system",
  "agent",
  "session",
  "task",
  "project",
  "document",
  "artifact",
  "incident",
  "channel_account",
  "policy"
]);
export type MemoryScopeType = z.infer<typeof MemoryScopeTypeSchema>;

export const MemoryEntryTypeSchema = z.enum([
  "working_summary",
  "open_loop",
  "episode",
  "fact",
  "artifact",
  "recall"
]);
export type MemoryEntryType = z.infer<typeof MemoryEntryTypeSchema>;

export const MemoryEpisodeKindSchema = z.enum([
  "session",
  "decision",
  "incident",
  "fix",
  "handoff",
  "approval"
]);
export type MemoryEpisodeKind = z.infer<typeof MemoryEpisodeKindSchema>;

export const MemoryOpenLoopStatusSchema = z.enum(["open", "watch", "blocked"]);
export type MemoryOpenLoopStatus = z.infer<typeof MemoryOpenLoopStatusSchema>;

export const MemoryReferenceSchema = z.object({
  entityType: MemoryScopeTypeSchema,
  entityId: z.string(),
  label: z.string()
});
export type MemoryReference = z.infer<typeof MemoryReferenceSchema>;

export const MemorySourceHealthSchema = z.object({
  sourceId: z.string(),
  label: z.string(),
  layer: MemoryLayerSchema,
  status: DataSourceStatusSchema,
  lastUpdatedAt: z.string().nullable(),
  note: z.string()
});
export type MemorySourceHealth = z.infer<typeof MemorySourceHealthSchema>;

export const MemoryOverviewHighlightSchema = z.object({
  id: z.string(),
  tone: ToneSchema,
  title: z.string(),
  detail: z.string(),
  actionLabel: z.string().optional(),
  actionTarget: z.string().optional()
});
export type MemoryOverviewHighlight = z.infer<typeof MemoryOverviewHighlightSchema>;

export const MemoryOpenLoopSchema = z.object({
  id: z.string(),
  title: z.string(),
  status: MemoryOpenLoopStatusSchema,
  tone: ToneSchema,
  owner: z.string(),
  updatedAt: z.string(),
  nextAction: z.string(),
  relatedEntities: z.array(MemoryReferenceSchema)
});
export type MemoryOpenLoop = z.infer<typeof MemoryOpenLoopSchema>;

export const MemoryEpisodeSchema = z.object({
  id: z.string(),
  kind: MemoryEpisodeKindSchema,
  title: z.string(),
  summary: z.string(),
  tone: ToneSchema,
  occurredAt: z.string(),
  sourceLayer: MemoryLayerSchema,
  relatedEntities: z.array(MemoryReferenceSchema)
});
export type MemoryEpisode = z.infer<typeof MemoryEpisodeSchema>;

export const MemoryFactSchema = z.object({
  id: z.string(),
  title: z.string(),
  summary: z.string(),
  confidence: z.number().min(0).max(1),
  sourceLayer: MemoryLayerSchema,
  updatedAt: z.string(),
  relatedEntities: z.array(MemoryReferenceSchema)
});
export type MemoryFact = z.infer<typeof MemoryFactSchema>;

export const MemorySearchItemSchema = z.object({
  itemId: z.string(),
  itemType: MemoryEntryTypeSchema,
  title: z.string(),
  summary: z.string(),
  score: z.number().min(0).max(1),
  layer: MemoryLayerSchema,
  sourceLabel: z.string(),
  updatedAt: z.string(),
  relatedEntities: z.array(MemoryReferenceSchema),
  actionTarget: z.string().optional()
});
export type MemorySearchItem = z.infer<typeof MemorySearchItemSchema>;

export const MemoryRecallFactorSchema = z.object({
  label: z.string(),
  weight: z.number().min(0).max(1),
  reason: z.string()
});
export type MemoryRecallFactor = z.infer<typeof MemoryRecallFactorSchema>;

export const MemoryRecallPreviewSchema = z.object({
  recallId: z.string(),
  title: z.string(),
  summary: z.string(),
  selectedCount: z.number().int().nonnegative(),
  createdAt: z.string()
});
export type MemoryRecallPreview = z.infer<typeof MemoryRecallPreviewSchema>;

export const MemoryContextPackSummarySchema = z.object({
  budgetTokens: z.number().int().positive(),
  includedSections: z.array(z.string()),
  omittedNotes: z.array(z.string()),
  guidance: z.string()
});
export type MemoryContextPackSummary = z.infer<typeof MemoryContextPackSummarySchema>;

export const MemoryRecallDetailSchema = z.object({
  recallId: z.string(),
  query: z.string(),
  scope: MemoryReferenceSchema,
  status: DataSourceStatusSchema,
  createdAt: z.string(),
  rankingFactors: z.array(MemoryRecallFactorSchema),
  selectedItems: z.array(MemorySearchItemSchema),
  suppressedItems: z.array(MemorySearchItemSchema),
  finalContextPack: MemoryContextPackSummarySchema
});
export type MemoryRecallDetail = z.infer<typeof MemoryRecallDetailSchema>;

export const MemoryOverviewCountsSchema = z.object({
  agentsWithMemory: z.number().int().nonnegative(),
  openLoops: z.number().int().nonnegative(),
  episodes: z.number().int().nonnegative(),
  facts: z.number().int().nonnegative(),
  recalls: z.number().int().nonnegative()
});
export type MemoryOverviewCounts = z.infer<typeof MemoryOverviewCountsSchema>;

export const MemoryOverviewSchema = z.object({
  providerMode: MemoryProviderModeSchema,
  status: DataSourceStatusSchema,
  counts: MemoryOverviewCountsSchema,
  sourceHealth: z.array(MemorySourceHealthSchema),
  highlights: z.array(MemoryOverviewHighlightSchema)
});
export type MemoryOverview = z.infer<typeof MemoryOverviewSchema>;

export const MemoryHealthProbeSchema = z.object({
  probeId: z.string(),
  label: z.string(),
  status: DataSourceStatusSchema,
  detail: z.string(),
  checkedAt: z.string(),
  latencyMs: z.number().int().nonnegative().nullable(),
  target: z.string().nullable()
});
export type MemoryHealthProbe = z.infer<typeof MemoryHealthProbeSchema>;

export const MemoryHealthSchema = z.object({
  providerMode: MemoryProviderModeSchema,
  status: DataSourceStatusSchema,
  checkedAt: z.string(),
  endpoint: z.string().nullable(),
  note: z.string(),
  probes: z.array(MemoryHealthProbeSchema)
});
export type MemoryHealth = z.infer<typeof MemoryHealthSchema>;

export const AgentMemoryViewSchema = z.object({
  agentId: z.string(),
  name: z.string(),
  sourceStatus: DataSourceStatusSchema,
  workingSummary: z.string(),
  lastIndexedAt: z.string().nullable(),
  openLoops: z.array(MemoryOpenLoopSchema),
  recentEpisodes: z.array(MemoryEpisodeSchema),
  stableFacts: z.array(MemoryFactSchema),
  recentRecalls: z.array(MemoryRecallPreviewSchema),
  sourceHealth: z.array(MemorySourceHealthSchema)
});
export type AgentMemoryView = z.infer<typeof AgentMemoryViewSchema>;

export const EntityMemoryViewSchema = z.object({
  entityType: MemoryScopeTypeSchema,
  entityId: z.string(),
  title: z.string(),
  summary: z.string(),
  sourceStatus: DataSourceStatusSchema,
  lastIndexedAt: z.string().nullable(),
  recentEpisodes: z.array(MemoryEpisodeSchema),
  stableFacts: z.array(MemoryFactSchema),
  relatedEntities: z.array(MemoryReferenceSchema),
  sourceHealth: z.array(MemorySourceHealthSchema)
});
export type EntityMemoryView = z.infer<typeof EntityMemoryViewSchema>;

export const MemoryEpisodeListDataSchema = z.object({
  agentId: z.string(),
  items: z.array(MemoryEpisodeSchema)
});
export type MemoryEpisodeListData = z.infer<typeof MemoryEpisodeListDataSchema>;

export const MemorySearchDataSchema = z.object({
  query: z.string(),
  items: z.array(MemorySearchItemSchema)
});
export type MemorySearchData = z.infer<typeof MemorySearchDataSchema>;

export const MemoryAnnotationTypeSchema = z.enum([
  "note",
  "pin",
  "hide",
  "risk_flag",
  "merge_hint"
]);
export type MemoryAnnotationType = z.infer<typeof MemoryAnnotationTypeSchema>;

export const MemoryAnnotationCreateRequestSchema = z.object({
  targetType: MemoryEntryTypeSchema,
  targetId: z.string().trim().min(1),
  annotationType: MemoryAnnotationTypeSchema,
  body: z.string().trim().min(1).optional()
});
export type MemoryAnnotationCreateRequest = z.infer<
  typeof MemoryAnnotationCreateRequestSchema
>;

export const MemoryPromotionDecisionSchema = z.enum(["approved", "rejected"]);
export type MemoryPromotionDecision = z.infer<
  typeof MemoryPromotionDecisionSchema
>;

export const MemoryPromotionStatusSchema = z.enum([
  "pending",
  "approved",
  "rejected"
]);
export type MemoryPromotionStatus = z.infer<typeof MemoryPromotionStatusSchema>;

export const MemoryPromotionDecisionRequestSchema = z.object({
  decision: MemoryPromotionDecisionSchema,
  comment: z.string().trim().min(1).optional()
});
export type MemoryPromotionDecisionRequest = z.infer<
  typeof MemoryPromotionDecisionRequestSchema
>;

export const MemoryPromotionReviewCommandSchema =
  MemoryPromotionDecisionRequestSchema.extend({
    actor: z.string().trim().min(1),
    reviewSource: z.string().trim().min(1).optional()
  });
export type MemoryPromotionReviewCommand = z.infer<
  typeof MemoryPromotionReviewCommandSchema
>;

export const MemoryPromotionItemSchema = z.object({
  promotionKey: z.string().trim().min(1),
  targetType: z.string().trim().min(1),
  targetId: z.string().trim().min(1),
  decision: MemoryPromotionStatusSchema,
  createdAt: z.string(),
  originalEventType: z.string().nullable(),
  originalSource: z.string().nullable(),
  canonicalTarget: z.string().nullable(),
  canonicalId: z.string().nullable(),
  decidedBy: z.string().nullable(),
  decidedAt: z.string().nullable(),
  comment: z.string().nullable(),
  reviewSource: z.string().nullable()
});
export type MemoryPromotionItem = z.infer<
  typeof MemoryPromotionItemSchema
>;

export const MemoryPromotionListDataSchema = z.object({
  providerMode: MemoryProviderModeSchema,
  status: DataSourceStatusSchema,
  note: z.string(),
  items: z.array(MemoryPromotionItemSchema)
});
export type MemoryPromotionListData = z.infer<
  typeof MemoryPromotionListDataSchema
>;

export const MemoryPromotionDetailSchema = MemoryPromotionItemSchema.extend({
  provenance: z.record(z.string(), z.unknown())
});
export type MemoryPromotionDetail = z.infer<typeof MemoryPromotionDetailSchema>;

export const MemoryPromotionReviewResultSchema = z.object({
  promotionKey: z.string().trim().min(1),
  targetType: z.string().trim().min(1),
  targetId: z.string().trim().min(1),
  previousDecision: z.string().trim().min(1),
  decision: z.string().trim().min(1),
  outcome: z.enum(["updated", "noop", "conflict"]),
  decidedBy: z.string().nullable(),
  decidedAt: z.string().nullable(),
  comment: z.string().nullable()
});
export type MemoryPromotionReviewResult = z.infer<
  typeof MemoryPromotionReviewResultSchema
>;

export const MemoryIngestSourceSchema = z.enum([
  "openclaw",
  "mission_control",
  "manual"
]);
export type MemoryIngestSource = z.infer<typeof MemoryIngestSourceSchema>;

export const MemoryReviewLevelSchema = z.enum(["L1", "L2", "L3"]);
export type MemoryReviewLevel = z.infer<typeof MemoryReviewLevelSchema>;

export const MemoryReviewVerdictSchema = z.enum([
  "PASS",
  "REVISE",
  "REJECT"
]);
export type MemoryReviewVerdict = z.infer<typeof MemoryReviewVerdictSchema>;

export const MemoryReviewRecordStatusSchema = z.enum([
  "requested",
  "completed"
]);
export type MemoryReviewRecordStatus = z.infer<
  typeof MemoryReviewRecordStatusSchema
>;

export const MemoryReviewRoleStatusSchema = z.enum([
  "pass",
  "revise",
  "reject",
  "skipped"
]);
export type MemoryReviewRoleStatus = z.infer<
  typeof MemoryReviewRoleStatusSchema
>;

export const MemoryReviewRoleOutcomeSchema = z.object({
  status: MemoryReviewRoleStatusSchema,
  reason: z.string().trim().min(1).optional()
});
export type MemoryReviewRoleOutcome = z.infer<
  typeof MemoryReviewRoleOutcomeSchema
>;

export const MemoryReviewersSchema = z.object({
  verifier: MemoryReviewRoleOutcomeSchema.optional(),
  strict_judge: MemoryReviewRoleOutcomeSchema.optional(),
  anti_slop_judge: MemoryReviewRoleOutcomeSchema.optional(),
  chief_reviewer: MemoryReviewRoleOutcomeSchema.optional()
});
export type MemoryReviewers = z.infer<typeof MemoryReviewersSchema>;

export const MemoryReviewHardGateStatusSchema = z.enum([
  "pass",
  "fail",
  "skipped"
]);
export type MemoryReviewHardGateStatus = z.infer<
  typeof MemoryReviewHardGateStatusSchema
>;

export const MemoryReviewHardGateSchema = z.object({
  id: z.string().trim().min(1),
  status: MemoryReviewHardGateStatusSchema,
  evidence: z.string().trim().min(1)
});
export type MemoryReviewHardGate = z.infer<typeof MemoryReviewHardGateSchema>;

export const MemoryReviewDimensionSchema = z.object({
  id: z.string().trim().min(1),
  score: z.number(),
  maxScore: z.number().positive(),
  reason: z.string().trim().min(1),
  evidenceRefs: z.array(z.string().trim().min(1)).default([])
});
export type MemoryReviewDimension = z.infer<typeof MemoryReviewDimensionSchema>;

export const MemoryReviewPenaltySeveritySchema = z.enum([
  "light",
  "medium",
  "severe"
]);
export type MemoryReviewPenaltySeverity = z.infer<
  typeof MemoryReviewPenaltySeveritySchema
>;

export const MemoryReviewPenaltySchema = z.object({
  id: z.string().trim().min(1),
  severity: MemoryReviewPenaltySeveritySchema,
  deduction: z.number().nonnegative(),
  reason: z.string().trim().min(1),
  evidenceRefs: z.array(z.string().trim().min(1)).default([])
});
export type MemoryReviewPenalty = z.infer<typeof MemoryReviewPenaltySchema>;

export const MemoryReviewTotalsSchema = z.object({
  rawScore: z.number(),
  penaltyTotal: z.number().nonnegative(),
  finalScore: z.number()
});
export type MemoryReviewTotals = z.infer<typeof MemoryReviewTotalsSchema>;

export const MemoryReviewRequestSchema = z.object({
  reviewId: z.string().trim().min(1),
  taskId: z.string().trim().min(1),
  lane: z.string().trim().min(1),
  reviewLevel: MemoryReviewLevelSchema,
  rubricId: z.string().trim().min(1),
  artifactRefs: z.array(z.string().trim().min(1)).min(1),
  briefRef: z.string().trim().min(1).optional(),
  selfCheckRef: z.string().trim().min(1).optional(),
  verifierEvidenceRefs: z.array(z.string().trim().min(1)).default([]),
  knownRisks: z.array(z.string().trim().min(1)).default([])
});
export type MemoryReviewRequest = z.infer<typeof MemoryReviewRequestSchema>;

export const MemoryReviewVerdictSummarySchema = z.object({
  reviewId: z.string().trim().min(1),
  taskId: z.string().trim().min(1),
  verdict: MemoryReviewVerdictSchema,
  requiredFixes: z.array(z.string().trim().min(1)).default([]),
  niceToHave: z.array(z.string().trim().min(1)).default([]),
  reviewedAt: z.string()
});
export type MemoryReviewVerdictSummary = z.infer<
  typeof MemoryReviewVerdictSummarySchema
>;

export const MemoryReviewScorecardSchema = z.object({
  reviewId: z.string().trim().min(1),
  taskId: z.string().trim().min(1),
  lane: z.string().trim().min(1),
  reviewLevel: MemoryReviewLevelSchema,
  rubricId: z.string().trim().min(1),
  artifactRefs: z.array(z.string().trim().min(1)).min(1),
  hardGates: z.array(MemoryReviewHardGateSchema),
  dimensions: z.array(MemoryReviewDimensionSchema),
  penalties: z.array(MemoryReviewPenaltySchema),
  totals: MemoryReviewTotalsSchema,
  verdict: MemoryReviewVerdictSchema,
  requiredFixes: z.array(z.string().trim().min(1)).default([]),
  niceToHave: z.array(z.string().trim().min(1)).default([]),
  reviewers: MemoryReviewersSchema,
  reviewedAt: z.string()
});
export type MemoryReviewScorecard = z.infer<
  typeof MemoryReviewScorecardSchema
>;

export const MemoryReviewRecordSaveCommandSchema = z.object({
  request: MemoryReviewRequestSchema,
  scorecard: MemoryReviewScorecardSchema.optional(),
  verdict: MemoryReviewVerdictSummarySchema.optional(),
  verdictMarkdown: z.string().trim().min(1).optional(),
  source: MemoryIngestSourceSchema.default("manual")
});
export type MemoryReviewRecordSaveCommand = z.infer<
  typeof MemoryReviewRecordSaveCommandSchema
>;

export const MemoryReviewListItemSchema = z.object({
  reviewId: z.string().trim().min(1),
  taskId: z.string().trim().min(1),
  lane: z.string().trim().min(1),
  reviewLevel: MemoryReviewLevelSchema,
  rubricId: z.string().trim().min(1),
  status: MemoryReviewRecordStatusSchema,
  verdict: MemoryReviewVerdictSchema.nullable(),
  source: MemoryIngestSourceSchema,
  createdAt: z.string(),
  reviewedAt: z.string().nullable()
});
export type MemoryReviewListItem = z.infer<typeof MemoryReviewListItemSchema>;

export const MemoryReviewListDataSchema = z.object({
  providerMode: MemoryProviderModeSchema,
  status: DataSourceStatusSchema,
  note: z.string(),
  items: z.array(MemoryReviewListItemSchema)
});
export type MemoryReviewListData = z.infer<typeof MemoryReviewListDataSchema>;

export const MemoryReviewRecordSchema = z.object({
  reviewId: z.string().trim().min(1),
  taskId: z.string().trim().min(1),
  lane: z.string().trim().min(1),
  reviewLevel: MemoryReviewLevelSchema,
  rubricId: z.string().trim().min(1),
  status: MemoryReviewRecordStatusSchema,
  source: MemoryIngestSourceSchema,
  request: MemoryReviewRequestSchema,
  scorecard: MemoryReviewScorecardSchema.nullable(),
  verdict: MemoryReviewVerdictSummarySchema.nullable(),
  verdictMarkdown: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  reviewedAt: z.string().nullable()
});
export type MemoryReviewRecord = z.infer<typeof MemoryReviewRecordSchema>;

export const MemoryIngestEventTypeSchema = z.enum([
  "session_summary",
  "decision",
  "issue",
  "fix",
  "handoff",
  "task_state_change",
  "operator_apply",
  "operator_rollback",
  "operator_restart",
  "operator_validation",
  "operator_approval",
  "operator_annotation"
]);
export type MemoryIngestEventType = z.infer<typeof MemoryIngestEventTypeSchema>;

export const MemoryIngestEventSchema = z.object({
  eventId: z.string().trim().min(1),
  idempotencyKey: z.string().trim().min(1).optional(),
  eventType: MemoryIngestEventTypeSchema,
  source: MemoryIngestSourceSchema,
  scope: MemoryReferenceSchema,
  title: z.string().trim().min(1),
  summary: z.string().trim().min(1),
  occurredAt: z.string(),
  relatedEntities: z.array(MemoryReferenceSchema).default([]),
  tags: z.array(z.string().trim().min(1)).default([]),
  payload: z.record(z.string(), z.unknown()).default({})
});
export type MemoryIngestEvent = z.infer<typeof MemoryIngestEventSchema>;

export const MemoryIngestRequestSchema = z.object({
  events: z.array(MemoryIngestEventSchema).min(1)
});
export type MemoryIngestRequest = z.infer<typeof MemoryIngestRequestSchema>;

export const MemoryIngestResultSchema = z.object({
  providerId: z.string(),
  accepted: z.number().int().nonnegative(),
  inserted: z.number().int().nonnegative(),
  duplicateCount: z.number().int().nonnegative(),
  storedAt: z.string(),
  warnings: z.array(z.string())
});
export type MemoryIngestResult = z.infer<typeof MemoryIngestResultSchema>;

export const MemoryOverviewResponseSchema = createApiResponseSchema(
  MemoryOverviewSchema
);
export type MemoryOverviewResponse = z.infer<typeof MemoryOverviewResponseSchema>;

export const AgentMemoryResponseSchema = createApiResponseSchema(
  AgentMemoryViewSchema
);
export type AgentMemoryResponse = z.infer<typeof AgentMemoryResponseSchema>;

export const MemoryEpisodeListResponseSchema = createApiResponseSchema(
  MemoryEpisodeListDataSchema
);
export type MemoryEpisodeListResponse = z.infer<
  typeof MemoryEpisodeListResponseSchema
>;

export const EntityMemoryResponseSchema = createApiResponseSchema(
  EntityMemoryViewSchema
);
export type EntityMemoryResponse = z.infer<typeof EntityMemoryResponseSchema>;

export const MemorySearchResponseSchema = createApiResponseSchema(
  MemorySearchDataSchema
);
export type MemorySearchResponse = z.infer<typeof MemorySearchResponseSchema>;

export const MemoryRecallResponseSchema = createApiResponseSchema(
  MemoryRecallDetailSchema
);
export type MemoryRecallResponse = z.infer<typeof MemoryRecallResponseSchema>;

export const MemoryHealthResponseSchema = createApiResponseSchema(
  MemoryHealthSchema
);
export type MemoryHealthResponse = z.infer<typeof MemoryHealthResponseSchema>;

export const MemoryIngestResponseSchema = createApiResponseSchema(
  MemoryIngestResultSchema
);
export type MemoryIngestResponse = z.infer<typeof MemoryIngestResponseSchema>;

export const MemoryPromotionListResponseSchema = createApiResponseSchema(
  MemoryPromotionListDataSchema
);
export type MemoryPromotionListResponse = z.infer<
  typeof MemoryPromotionListResponseSchema
>;

export const MemoryPromotionReviewResponseSchema = createApiResponseSchema(
  MemoryPromotionReviewResultSchema
);
export type MemoryPromotionReviewResponse = z.infer<
  typeof MemoryPromotionReviewResponseSchema
>;

export const MemoryPromotionDetailResponseSchema = createApiResponseSchema(
  MemoryPromotionDetailSchema
);
export type MemoryPromotionDetailResponse = z.infer<
  typeof MemoryPromotionDetailResponseSchema
>;

export const MemoryReviewListResponseSchema = createApiResponseSchema(
  MemoryReviewListDataSchema
);
export type MemoryReviewListResponse = z.infer<
  typeof MemoryReviewListResponseSchema
>;

export const MemoryReviewRecordResponseSchema = createApiResponseSchema(
  MemoryReviewRecordSchema
);
export type MemoryReviewRecordResponse = z.infer<
  typeof MemoryReviewRecordResponseSchema
>;
