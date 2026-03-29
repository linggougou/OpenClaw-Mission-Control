import { appendFile, mkdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import {
  OperationDetailSchema,
  type OperationDetail,
  type OperationStatus,
  type OperationStepStatus,
  type OperationType
} from "@openclaw-mission-control/shared";

const DEFAULT_OPERATION_LOG_PATH = path.join(
  homedir(),
  ".openclaw",
  "mission-control",
  "operations.jsonl"
);

function resolveOperationLogPath() {
  return process.env.MISSION_CONTROL_OPERATION_LOG_PATH ?? DEFAULT_OPERATION_LOG_PATH;
}

function createStepId(operationId: string, key: string) {
  const normalized = key.replace(/[^a-zA-Z0-9_]+/g, "_");
  return `${operationId}_${normalized}`;
}

function isTerminalStatus(status: OperationStatus | OperationStepStatus) {
  return ["succeeded", "failed", "cancelled"].includes(status);
}

export async function appendOperationRecord(input: {
  operationId: string;
  type: OperationType;
  status: OperationStatus;
  summary: string;
  steps: Array<{
    key: string;
    label: string;
    status: OperationStepStatus;
    detail?: string;
    startedAt?: string;
    finishedAt?: string;
  }>;
  triggeredBy?: string;
  agentId?: string;
  sessionId?: string;
  revisionId?: string;
  startedAt?: string;
  finishedAt?: string;
  nextStep?: string;
  error?: string;
}) {
  const now = new Date().toISOString();
  const startedAt = input.startedAt ?? now;
  const finishedAt =
    input.finishedAt ??
    (isTerminalStatus(input.status) ? now : null);

  const steps = input.steps.map((step) => {
    const stepStartedAt = step.startedAt ?? startedAt;
    const stepFinishedAt =
      step.finishedAt ??
      (isTerminalStatus(step.status) ? now : null);

    return {
      stepId: createStepId(input.operationId, step.key),
      key: step.key,
      label: step.label,
      status: step.status,
      startedAt: stepStartedAt,
      finishedAt: stepFinishedAt,
      ...(step.detail ? { detail: step.detail } : {})
    };
  });

  const operation = OperationDetailSchema.parse({
    operationId: input.operationId,
    type: input.type,
    status: input.status,
    triggeredBy: input.triggeredBy ?? "值班控制台",
    agentId: input.agentId ?? null,
    sessionId: input.sessionId ?? null,
    revisionId: input.revisionId ?? null,
    startedAt,
    finishedAt,
    summary: input.summary,
    ...(input.nextStep ? { nextStep: input.nextStep } : {}),
    ...(input.error ? { error: input.error } : {}),
    steps
  });

  const logPath = resolveOperationLogPath();
  await mkdir(path.dirname(logPath), { recursive: true });
  await appendFile(logPath, `${JSON.stringify(operation)}\n`, "utf8");
  return operation;
}

export async function readPersistedOperations(limit = 120) {
  const logPath = resolveOperationLogPath();

  try {
    const raw = await readFile(logPath, "utf8");
    const byOperationId = new Map<string, OperationDetail>();

    for (const line of raw.split("\n")) {
      const trimmed = line.trim();

      if (!trimmed) {
        continue;
      }

      try {
        const payload = JSON.parse(trimmed) as unknown;
        const parsed = OperationDetailSchema.safeParse(payload);

        if (!parsed.success) {
          continue;
        }

        const current = byOperationId.get(parsed.data.operationId);

        if (!current) {
          byOperationId.set(parsed.data.operationId, parsed.data);
          continue;
        }

        const currentRank = current.finishedAt ?? current.startedAt;
        const nextRank = parsed.data.finishedAt ?? parsed.data.startedAt;

        if (nextRank.localeCompare(currentRank) > 0) {
          byOperationId.set(parsed.data.operationId, parsed.data);
        }
      } catch {
        continue;
      }
    }

    return [...byOperationId.values()]
      .sort((left, right) => right.startedAt.localeCompare(left.startedAt))
      .slice(0, limit);
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error ? String(error.code) : null;

    if (code === "ENOENT") {
      return [];
    }

    throw error;
  }
}

export async function readOperationById(operationId: string) {
  const operations = await readPersistedOperations(600);
  return operations.find((item) => item.operationId === operationId) ?? null;
}
