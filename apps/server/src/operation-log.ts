import {
  OperationDetailSchema,
  type OperationDetail,
  type OperationStatus,
  type OperationStepStatus,
  type OperationType
} from "@openclaw-mission-control/shared";
import { createOperationsRepository } from "./storage/repositories/operations-repository.js";

const operationsRepositoryCache = new Map<
  string,
  ReturnType<typeof createOperationsRepository>
>();

function getOperationsRepository() {
  const filename = process.env.MISSION_CONTROL_DB_PATH ?? "__default__";
  const existing = operationsRepositoryCache.get(filename);

  if (existing) {
    return existing;
  }

  const repo = createOperationsRepository(
    process.env.MISSION_CONTROL_DB_PATH ? { filename: process.env.MISSION_CONTROL_DB_PATH } : undefined
  );
  operationsRepositoryCache.set(filename, repo);
  return repo;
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
  return getOperationsRepository().append(operation);
}

export async function readPersistedOperations(limit = 120) {
  return getOperationsRepository().list(limit);
}

export async function readOperationById(operationId: string) {
  return getOperationsRepository().getById(operationId);
}
