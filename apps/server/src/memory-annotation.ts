import type { MemoryReference, MemoryScopeType } from "@openclaw-mission-control/shared";

const ALLOWED_TARGET_TYPES = new Set<MemoryScopeType>([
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

const ALLOWED_ANNOTATION_TYPES = new Set([
  "note",
  "pin",
  "hide",
  "risk_flag",
  "merge_hint"
] as const);

export type MemoryAnnotationRequest = {
  agentId: string;
  targetType: MemoryScopeType;
  targetId: string;
  targetLabel: string;
  annotationType: (typeof ALLOWED_ANNOTATION_TYPES extends Set<infer T> ? T : never);
  body?: string;
};

function isRecord(input: unknown): input is Record<string, unknown> {
  return typeof input === "object" && input !== null;
}

function readTrimmedString(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

export function parseMemoryAnnotationRequest(
  input: unknown
): { ok: true; data: MemoryAnnotationRequest } | { ok: false; message: string } {
  if (!isRecord(input)) {
    return { ok: false, message: "请求体不合法。" };
  }

  const agentId = readTrimmedString(input.agentId);
  const targetType = readTrimmedString(input.targetType);
  const targetId = readTrimmedString(input.targetId);
  const targetLabel = readTrimmedString(input.targetLabel);
  const annotationType = readTrimmedString(input.annotationType);
  const body = readTrimmedString(input.body);

  if (!agentId) {
    return { ok: false, message: "agentId 不能为空。" };
  }

  if (!targetType || !ALLOWED_TARGET_TYPES.has(targetType as MemoryScopeType)) {
    return { ok: false, message: "targetType 不合法。" };
  }

  if (!targetId) {
    return { ok: false, message: "targetId 不能为空。" };
  }

  if (!targetLabel) {
    return { ok: false, message: "targetLabel 不能为空。" };
  }

  if (
    !annotationType ||
    !ALLOWED_ANNOTATION_TYPES.has(
      annotationType as (typeof ALLOWED_ANNOTATION_TYPES extends Set<infer T> ? T : never)
    )
  ) {
    return { ok: false, message: "annotationType 不合法。" };
  }

  return {
    ok: true,
    data: {
      agentId,
      targetType: targetType as MemoryScopeType,
      targetId,
      targetLabel,
      annotationType: annotationType as MemoryAnnotationRequest["annotationType"],
      ...(body ? { body } : {})
    }
  };
}

export function toMemoryReference(input: Pick<MemoryAnnotationRequest, "targetType" | "targetId" | "targetLabel">): MemoryReference {
  return {
    entityType: input.targetType,
    entityId: input.targetId,
    label: input.targetLabel
  };
}
