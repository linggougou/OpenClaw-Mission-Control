import type {
  ApprovalHistoryEntry,
  ApprovalRule,
  ApprovalRuleTopic,
  AgentMemoryView,
  DataSourceStatus,
  MemoryProviderMode,
  MemoryRecallDetail
} from "@openclaw-mission-control/shared";
import type {
  AgentRevisionCompareMode,
  AgentRevisionDetail,
  AgentRevisionSummary,
  AgentSnapshot,
  AuditEvent,
  LiveSessionOutput,
  OperationDetail,
  OperationStepStatus,
  OperationStreamState,
  RestartStrategyType,
  RestartVerificationResult,
  SessionApprovalDecision,
  SessionApprovalState,
  SessionRecord,
  SessionStreamState,
  Tone
} from "./console-types";

export function toneClassName(tone: Tone) {
  return `tone-chip ${tone}`;
}

export function diffLineClassName(line: string) {
  if (line.startsWith("+")) {
    return "diff-line add";
  }

  if (line.startsWith("-")) {
    return "diff-line remove";
  }

  return "diff-line context";
}

export function getSessionStreamMeta(state: SessionStreamState) {
  switch (state) {
    case "live":
      return {
        tone: "mint" as const,
        label: "增量流在线",
        shortLabel: "在线"
      };
    case "fallback":
      return {
        tone: "amber" as const,
        label: "轮询同步",
        shortLabel: "轮询"
      };
    case "connecting":
      return {
        tone: "amber" as const,
        label: "增量流连接中",
        shortLabel: "连接中"
      };
    default:
      return {
        tone: "dark" as const,
        label: "会话流离线",
        shortLabel: "离线"
      };
  }
}

export function getOperationStreamMeta(state: OperationStreamState) {
  switch (state) {
    case "live":
      return {
        tone: "mint" as const,
        label: "操作流水在线",
        shortLabel: "在线"
      };
    case "fallback":
      return {
        tone: "amber" as const,
        label: "操作流水异常",
        shortLabel: "异常"
      };
    case "connecting":
      return {
        tone: "amber" as const,
        label: "正在连接操作流水",
        shortLabel: "连接中"
      };
    default:
      return {
        tone: "dark" as const,
        label: "未跟踪操作流水",
        shortLabel: "离线"
      };
  }
}

export function getDataSourceStatusMeta(status: DataSourceStatus) {
  switch (status) {
    case "connected":
      return {
        tone: "mint" as const,
        label: "Memory Hub 在线",
        description: "当前已经接入正式记忆源，召回与解释来自独立 memory plane。"
      };
    case "partial":
      return {
        tone: "amber" as const,
        label: "桥接模式",
        description: "当前先用会话、审计和文件投影出只读记忆视图，适合先做界面和流程联调。"
      };
    default:
      return {
        tone: "rust" as const,
        label: "未接通",
        description: "当前没有可用的 memory source，面板只能展示空态。"
      };
  }
}

export function getMemoryProviderModeMeta(mode?: MemoryProviderMode | null) {
  switch (mode) {
    case "remote_hub":
      return {
        tone: "mint" as const,
        label: "Remote Hub",
        description: "当前已经通过独立 Memory Hub 提供记忆查询和召回。"
      };
    default:
      return {
        tone: "amber" as const,
        label: "Local Projection",
        description: "当前仍由 Mission Control 本地桥接会话、审计和文件投影出记忆视图。"
      };
  }
}

export function getMemoryLoopStatusLabel(
  status: AgentMemoryView["openLoops"][number]["status"]
) {
  switch (status) {
    case "blocked":
      return "已阻塞";
    case "watch":
      return "观察中";
    default:
      return "待推进";
  }
}

export function getMemoryLayerLabel(layer: AgentMemoryView["sourceHealth"][number]["layer"]) {
  switch (layer) {
    case "working":
      return "热记忆";
    case "episodic":
      return "情景记忆";
    case "semantic":
      return "语义记忆";
    default:
      return "冷记忆";
  }
}

export function getMemoryItemTypeLabel(
  type: MemoryRecallDetail["selectedItems"][number]["itemType"]
) {
  switch (type) {
    case "working_summary":
      return "工作摘要";
    case "open_loop":
      return "Open Loop";
    case "episode":
      return "Episode";
    case "artifact":
      return "Artifact";
    case "recall":
      return "Recall";
    default:
      return "事实";
  }
}

export function getMemoryFactTone(
  confidence: AgentMemoryView["stableFacts"][number]["confidence"]
): Tone {
  if (confidence >= 0.85) {
    return "mint";
  }

  if (confidence >= 0.7) {
    return "teal";
  }

  return "amber";
}

export function formatDateTimeLabel(value?: string | null) {
  if (!value) {
    return "尚未索引";
  }

  const timestamp = Date.parse(value);

  if (Number.isNaN(timestamp)) {
    return value;
  }

  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(new Date(timestamp));
}

export function getLiveOutputMeta(output: LiveSessionOutput) {
  switch (output.state) {
    case "delta":
      return {
        title: "智能体正在输出",
        note: "增量流"
      };
    case "final":
      return {
        title: "智能体已完成本轮输出",
        note: output.stopReason ? `结束原因：${output.stopReason}` : "等待正式记录同步"
      };
    case "aborted":
      return {
        title: "当前回合已停止",
        note: output.stopReason ? `结束原因：${output.stopReason}` : "运行已中止"
      };
    default:
      return {
        title: "当前回合返回错误",
        note: output.errorMessage ?? "请稍后查看审计和会话正式记录"
      };
  }
}

export function getAuditEventKey(event: AuditEvent) {
  return (
    event.id ??
    event.operationId ??
    [event.time, event.title, event.target, event.result].join("|")
  );
}

export function getOperationStatusMeta(status: OperationStepStatus) {
  switch (status) {
    case "queued":
      return {
        tone: "dark" as const,
        label: "排队中"
      };
    case "running":
      return {
        tone: "teal" as const,
        label: "运行中"
      };
    case "failed":
      return {
        tone: "rust" as const,
        label: "失败"
      };
    case "cancelled":
      return {
        tone: "amber" as const,
        label: "已取消"
      };
    default:
      return {
        tone: "mint" as const,
        label: "成功"
      };
  }
}

export function isTerminalOperationStatus(status: OperationStepStatus) {
  return ["succeeded", "failed", "cancelled"].includes(status);
}

export function getRestartStrategyLabel(type: RestartStrategyType) {
  switch (type) {
    case "systemd":
      return "systemd";
    case "custom_command":
      return "自定义命令";
    default:
      return "人工重启";
  }
}

export function getRestartVerificationVerdictLabel(
  verdict: RestartVerificationResult["verdict"]
) {
  switch (verdict) {
    case "pass":
      return "通过";
    case "fail":
      return "失败";
    case "timeout":
      return "超时";
    default:
      return "未识别";
  }
}

export function isApprovalSignal(text: string) {
  const normalized = text.toLowerCase();
  return (
    text.includes("审批") ||
    text.includes("批准") ||
    text.includes("驳回") ||
    text.includes("放行") ||
    text.includes("阻塞") ||
    text.includes("拦截") ||
    normalized.includes("approval")
  );
}

export function extractApprovalScope(text: string) {
  const codeMatch = text.match(/`([^`]+)`/);
  if (codeMatch?.[1]) {
    return codeMatch[1].trim();
  }

  const quoteMatch = text.match(/[“"]([^”"]+)[”"]/);
  if (quoteMatch?.[1]) {
    return quoteMatch[1].trim();
  }

  return null;
}

export function parseApprovalDecision(text: string): SessionApprovalDecision | null {
  if (text.includes("【值班审批】")) {
    if (text.includes("驳回") || text.includes("未获批准")) {
      return "rejected";
    }

    if (text.includes("批准") || text.includes("放行")) {
      return "approved";
    }
  }

  return null;
}

export function getApprovalDecisionLabel(decision: SessionApprovalDecision) {
  return decision === "approved" ? "已批准" : "已驳回";
}

export function getApprovalTopicLabel(topic: ApprovalRuleTopic) {
  switch (topic) {
    case "export_permission":
      return "导出 / 权限";
    case "restart_verify":
      return "重启 / 验证";
    case "config_release":
      return "配置 / 发布";
    case "approval_policy":
      return "审批 / 策略";
    default:
      return "会话确认";
  }
}

export function classifyApprovalTopic(text: string): ApprovalRuleTopic {
  if (/导出|权限|目录|文件|路径/.test(text)) {
    return "export_permission";
  }

  if (/重启|恢复|验证|上线|回退/.test(text)) {
    return "restart_verify";
  }

  if (/配置|发布|应用|草稿|revision/.test(text)) {
    return "config_release";
  }

  if (/审批|放行|驳回|策略|边界/.test(text)) {
    return "approval_policy";
  }

  return "general";
}

export function getApprovalRuleSummary(rule: ApprovalRule) {
  return `${getApprovalDecisionLabel(rule.decision)} · ${rule.scope} · ${rule.note}`;
}

function buildApprovalTopicSource(parts: Array<string | null | undefined>) {
  return parts
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
    .join(" ");
}

function getApprovalTopicForSession(
  session: SessionRecord,
  approvalState: SessionApprovalState
): ApprovalRuleTopic {
  return classifyApprovalTopic(
    buildApprovalTopicSource([
      approvalState.reason,
      approvalState.recommendation,
      approvalState.scope,
      session.title,
      session.summary,
      ...session.guidance,
      ...session.toolEvents.flatMap((event) => [event.result, event.detail])
    ])
  );
}

function getApprovalTopicForHistoryEntry(entry: ApprovalHistoryEntry): ApprovalRuleTopic {
  return classifyApprovalTopic(
    buildApprovalTopicSource([entry.summary, entry.scope, entry.note, entry.sessionTitle])
  );
}

function getApprovalRuleScopeScore(
  ruleScope: string,
  approvalScope: string | null | undefined
) {
  const normalizedRuleScope = ruleScope.trim();
  const normalizedApprovalScope = approvalScope?.trim();

  if (!normalizedRuleScope || !normalizedApprovalScope) {
    return 0;
  }

  if (normalizedRuleScope === normalizedApprovalScope) {
    return 4;
  }

  if (
    normalizedRuleScope.includes(normalizedApprovalScope) ||
    normalizedApprovalScope.includes(normalizedRuleScope)
  ) {
    return 2;
  }

  return 0;
}

function getApprovalRuleHistoryMatches(
  rule: ApprovalRule,
  session: SessionRecord,
  topic: ApprovalRuleTopic,
  approvalHistory: ApprovalHistoryEntry[]
) {
  let sameAgentMatches = 0;
  let sameTopicMatches = 0;

  for (const entry of approvalHistory) {
    if (entry.decision !== rule.decision) {
      continue;
    }

    const entryTopic = getApprovalTopicForHistoryEntry(entry);
    const sameScope =
      entry.scope.trim() === rule.scope.trim() ||
      rule.scope.includes(entry.scope.trim()) ||
      entry.scope.includes(rule.scope.trim());
    const sameNote = entry.note.trim() === rule.note.trim();

    if (!sameScope && !sameNote) {
      continue;
    }

    if (entry.agentId === session.agentId && entryTopic === topic) {
      sameAgentMatches += 1;
      continue;
    }

    if (entryTopic === topic) {
      sameTopicMatches += 1;
    }
  }

  return {
    sameAgentMatches,
    sameTopicMatches
  };
}

type ApprovalRuleSortMeta = {
  topicScore: number;
  sameAgentMatches: number;
  scopeScore: number;
  sameTopicMatches: number;
  usageCount: number;
  lastMatchedAtMs: number;
  updatedAtMs: number;
};

function getApprovalRuleSortMeta(
  rule: ApprovalRule,
  session: SessionRecord,
  approvalState: SessionApprovalState,
  approvalHistory: ApprovalHistoryEntry[]
): ApprovalRuleSortMeta {
  const topic = getApprovalTopicForSession(session, approvalState);
  const scopeScore = getApprovalRuleScopeScore(rule.scope, approvalState.scope);
  const { sameAgentMatches, sameTopicMatches } = getApprovalRuleHistoryMatches(
    rule,
    session,
    topic,
    approvalHistory
  );

  return {
    topicScore: rule.topic === topic ? 2 : 1,
    sameAgentMatches,
    scopeScore,
    sameTopicMatches,
    usageCount: rule.usageCount,
    lastMatchedAtMs: rule.lastMatchedAt ? Date.parse(rule.lastMatchedAt) : 0,
    updatedAtMs: Date.parse(rule.updatedAt)
  };
}

export function getRecommendedApprovalRules(
  session: SessionRecord,
  approvalRules: ApprovalRule[],
  approvalHistory: ApprovalHistoryEntry[],
  limit = 4
) {
  const approvalState = getSessionApprovalState(session);

  if (!approvalState) {
    return [];
  }

  const topic = getApprovalTopicForSession(session, approvalState);

  return [...approvalRules]
    .filter((rule) => rule.topic === topic || rule.topic === "general")
    .sort((left, right) => {
      const leftMeta = getApprovalRuleSortMeta(left, session, approvalState, approvalHistory);
      const rightMeta = getApprovalRuleSortMeta(right, session, approvalState, approvalHistory);

      if (rightMeta.topicScore !== leftMeta.topicScore) {
        return rightMeta.topicScore - leftMeta.topicScore;
      }

      if (rightMeta.sameAgentMatches !== leftMeta.sameAgentMatches) {
        return rightMeta.sameAgentMatches - leftMeta.sameAgentMatches;
      }

      if (rightMeta.scopeScore !== leftMeta.scopeScore) {
        return rightMeta.scopeScore - leftMeta.scopeScore;
      }

      if (rightMeta.sameTopicMatches !== leftMeta.sameTopicMatches) {
        return rightMeta.sameTopicMatches - leftMeta.sameTopicMatches;
      }

      if (rightMeta.usageCount !== leftMeta.usageCount) {
        return rightMeta.usageCount - leftMeta.usageCount;
      }

      if (rightMeta.lastMatchedAtMs !== leftMeta.lastMatchedAtMs) {
        return rightMeta.lastMatchedAtMs - leftMeta.lastMatchedAtMs;
      }

      return rightMeta.updatedAtMs - leftMeta.updatedAtMs;
    })
    .slice(0, limit);
}

export function getApprovalRuleRecommendationHint(
  rule: ApprovalRule,
  session: SessionRecord,
  approvalHistory: ApprovalHistoryEntry[]
) {
  const approvalState = getSessionApprovalState(session);

  if (!approvalState) {
    return "先核对会话里的阻塞点。";
  }

  const topic = getApprovalTopicForSession(session, approvalState);
  const { sameAgentMatches, sameTopicMatches } = getApprovalRuleHistoryMatches(
    rule,
    session,
    topic,
    approvalHistory
  );
  const scopeScore = getApprovalRuleScopeScore(rule.scope, approvalState.scope);

  if (sameAgentMatches > 0) {
    return `同对象最近命中 ${sameAgentMatches} 次。`;
  }

  if (scopeScore >= 4) {
    return "当前审批范围完全对上。";
  }

  if (scopeScore >= 2) {
    return "当前审批范围基本匹配。";
  }

  if (sameTopicMatches > 0) {
    return `同场景最近命中 ${sameTopicMatches} 次。`;
  }

  if (rule.topic === topic) {
    return "当前场景命中。";
  }

  return "通用兜底规则。";
}

export function getSessionApprovalState(session: SessionRecord): SessionApprovalState | null {
  const resolvedMessage = [...session.messages]
    .reverse()
    .find(
      (message) =>
        message.speaker === "operator" && parseApprovalDecision(message.body) !== null
    );

  const evidencePool = [
    session.statusLabel,
    session.summary,
    ...session.guidance,
    ...session.toolEvents.flatMap((event) => [event.result, event.detail]),
    ...session.messages.map((message) => message.body)
  ];
  const scope =
    evidencePool.map((entry) => extractApprovalScope(entry)).find(Boolean) ?? null;
  const recommendation =
    session.guidance.find((guide) => isApprovalSignal(guide)) ??
    "确认动作范围后，决定放行还是要求会话改走替代方案。";

  if (resolvedMessage) {
    return {
      status: "resolved",
      decision: parseApprovalDecision(resolvedMessage.body),
      scope,
      reason: resolvedMessage.body,
      recommendation
    };
  }

  const blockedReason =
    session.toolEvents
      .map((event) => event.detail)
      .find((detail) => isApprovalSignal(detail)) ??
    [...session.messages]
      .reverse()
      .map((message) => message.body)
      .find((body) => isApprovalSignal(body)) ??
    [session.summary, ...session.guidance].find((entry) => isApprovalSignal(entry)) ??
    null;

  if (!blockedReason) {
    return null;
  }

  return {
    status: "blocked",
    decision: null,
    scope,
    reason: blockedReason,
    recommendation
  };
}

export function getOperationTypeLabel(type: OperationDetail["type"]) {
  switch (type) {
    case "draft.patch":
      return "草稿编辑";
    case "validate":
      return "草稿校验";
    case "apply":
      return "配置应用";
    case "restart":
      return "重启流程";
    case "rollback":
      return "版本回滚";
    case "approval.resolve":
      return "审批处理";
    case "chat.send":
      return "发送消息";
    case "chat.abort":
      return "中止运行";
    case "session.new":
      return "创建会话";
    default:
      return type;
  }
}

export function getNextStepLabel(step?: string) {
  switch (step) {
    case "send_message":
      return "继续发送消息";
    case "observe_stream":
      return "继续观察会话输出";
    case "observe":
      return "继续观察运行态";
    case "restart_verify":
      return "发起重启后验证";
    case "manual_restart":
      return "按手册执行人工重启";
    case "manual_restart_verify":
      return "人工重启后补发验证";
    case "manual_inspect":
      return "人工进入会话复核";
    default:
      return step ?? "继续观察运行态";
  }
}

export function getRevisionSourceLabel(source: AgentRevisionSummary["source"]) {
  switch (source) {
    case "seed":
      return "初始化快照";
    case "sync":
      return "外部同步";
    case "apply":
      return "应用草稿";
    case "rollback":
      return "回滚生成";
    default:
      return source;
  }
}

export function getRevisionFieldLabel(path: string) {
  switch (path) {
    case "model":
      return "模型";
    case "workspace":
      return "工作区";
    default:
      return path;
  }
}

export function getRevisionDiffSummary(detail: AgentRevisionDetail | null) {
  if (!detail) {
    return "当前没有可读修订上下文。";
  }

  if (!detail.previousRevision) {
    return "这是首版快照，没有上一版可比。";
  }

  if (detail.summary.changed === 0) {
    return `相对上一版 ${detail.previousRevision.revisionId} 没有字段变化。`;
  }

  return `相对上一版 ${detail.previousRevision.revisionId} 变更了 ${detail.summary.changed} 个字段。`;
}

export function getRevisionCompareModeLabel(mode: AgentRevisionCompareMode) {
  return mode === "current" ? "回滚前先看当前线上版" : "这版相对上一版改了什么";
}

export function buildSnapshotDiffChanges(before: AgentSnapshot, after: AgentSnapshot) {
  const keys: Array<keyof AgentSnapshot> = ["model", "workspace"];
  return keys
    .filter((key) => before[key] !== after[key])
    .map((key) => ({
      path: key,
      kind: "changed" as const,
      before: before[key],
      after: after[key]
    }));
}

export function getCurrentOperationStep(operation: OperationDetail | null) {
  if (!operation) {
    return null;
  }

  return (
    operation.steps.find((step) => step.status === "running") ??
    [...operation.steps]
      .reverse()
      .find((step) => step.status !== "queued") ??
    operation.steps[0] ??
    null
  );
}

export function getFailedOperationStep(operation: OperationDetail | null) {
  if (!operation) {
    return null;
  }

  return [...operation.steps].reverse().find((step) => step.status === "failed") ?? null;
}

export function getOperationStepStats(operation: OperationDetail | null) {
  if (!operation) {
    return null;
  }

  return {
    total: operation.steps.length,
    succeeded: operation.steps.filter((step) => step.status === "succeeded").length,
    running: operation.steps.filter((step) => step.status === "running").length,
    failed: operation.steps.filter((step) => step.status === "failed").length,
    queued: operation.steps.filter((step) => step.status === "queued").length
  };
}

export function getOperationDiagnosis(operation: OperationDetail | null) {
  if (!operation) {
    return null;
  }

  const activeStep = getCurrentOperationStep(operation);
  const failedStep = getFailedOperationStep(operation);
  const rawDetail =
    operation.error ?? failedStep?.detail ?? activeStep?.detail ?? operation.summary;
  const normalized = rawDetail.toLowerCase();

  if (operation.status === "succeeded") {
    return {
      tone: "mint" as const,
      label: "闭环完成",
      summary: activeStep?.detail ?? operation.summary,
      followUp: getNextStepLabel(operation.nextStep)
    };
  }

  if (operation.status === "running") {
    return {
      tone: "teal" as const,
      label: "正在推进",
      summary: activeStep?.detail ?? activeStep?.label ?? operation.summary,
      followUp: getNextStepLabel(operation.nextStep)
    };
  }

  if (operation.status === "cancelled") {
    return {
      tone: "amber" as const,
      label: "已取消",
      summary: rawDetail,
      followUp: "确认是否需要重新发起"
    };
  }

  if (normalized.includes("timeout") || normalized.includes("超时")) {
    return {
      tone: "rust" as const,
      label: "超时未完成",
      summary: rawDetail,
      followUp: getNextStepLabel(operation.nextStep)
    };
  }

  if (normalized.includes("verdict") || normalized.includes("验证")) {
    return {
      tone: "rust" as const,
      label: "验证未通过",
      summary: rawDetail,
      followUp: getNextStepLabel(operation.nextStep)
    };
  }

  if (
    normalized.includes("systemd") ||
    normalized.includes("service") ||
    normalized.includes("restart") ||
    normalized.includes("重启")
  ) {
    return {
      tone: "rust" as const,
      label: "重启执行异常",
      summary: rawDetail,
      followUp: getNextStepLabel(operation.nextStep)
    };
  }

  if (
    normalized.includes("approval") ||
    normalized.includes("审批") ||
    normalized.includes("批准") ||
    normalized.includes("驳回")
  ) {
    return {
      tone: "rust" as const,
      label: "审批处理异常",
      summary: rawDetail,
      followUp: getNextStepLabel(operation.nextStep)
    };
  }

  if (
    normalized.includes("gateway") ||
    normalized.includes("openclaw") ||
    normalized.includes("session") ||
    normalized.includes("会话") ||
    normalized.includes("run")
  ) {
    return {
      tone: "rust" as const,
      label: "网关调用异常",
      summary: rawDetail,
      followUp: getNextStepLabel(operation.nextStep)
    };
  }

  if (
    normalized.includes("draft") ||
    normalized.includes("草稿") ||
    normalized.includes("revision") ||
    normalized.includes("workspace") ||
    normalized.includes("model") ||
    normalized.includes("校验")
  ) {
    return {
      tone: "rust" as const,
      label: "配置变更异常",
      summary: rawDetail,
      followUp: getNextStepLabel(operation.nextStep)
    };
  }

  return {
    tone: "rust" as const,
    label: "需要人工复核",
    summary: rawDetail,
    followUp: getNextStepLabel(operation.nextStep)
  };
}
