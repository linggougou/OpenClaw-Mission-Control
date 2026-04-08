import type { FastifyBaseLogger, FastifyReply } from "fastify";
import { appendAuditEvent, appendOperationRecord } from "../app/server-utils.js";
import { invalidateReadModelCache } from "../openclaw-read-model.js";

type SessionRequestLike = {
  log: Pick<FastifyBaseLogger, "error">;
};

type SessionReplyLike = Pick<FastifyReply, "code">;

type SessionOperationRecord = Parameters<typeof appendOperationRecord>[0];
type SessionAuditEvent = Parameters<typeof appendAuditEvent>[0];

type SessionRouteEffectDeps = {
  appendOperationRecord?: (input: SessionOperationRecord) => Promise<unknown>;
  appendAuditEvent?: (input: SessionAuditEvent) => Promise<unknown>;
  invalidateReadModelCache?: () => void;
};

type SessionActionSuccessEnvelope<TResponse> = {
  response: TResponse;
  operationRecord?: SessionOperationRecord;
  auditEvent?: SessionAuditEvent;
  shouldInvalidateReadModel?: boolean;
  afterPersist?: () => Promise<void> | void;
};

type SessionActionFailureEnvelope = {
  operationRecord?: SessionOperationRecord;
  auditEvent?: SessionAuditEvent;
  afterPersist?: () => Promise<void> | void;
};

async function persistSessionActionRecords(input: {
  request: SessionRequestLike;
  operationRecord?: SessionOperationRecord;
  auditEvent?: SessionAuditEvent;
  deps?: SessionRouteEffectDeps;
}) {
  const appendOperationRecordImpl = input.deps?.appendOperationRecord ?? appendOperationRecord;
  const appendAuditEventImpl = input.deps?.appendAuditEvent ?? appendAuditEvent;

  if (input.operationRecord) {
    await appendOperationRecordImpl(input.operationRecord).catch((operationError) => {
      input.request.log.error(operationError);
    });
  }

  if (input.auditEvent) {
    await appendAuditEventImpl(input.auditEvent).catch((auditError) => {
      input.request.log.error(auditError);
    });
  }
}

export async function finalizeSessionActionSuccess(input: {
  request: SessionRequestLike;
  operationRecord?: SessionOperationRecord;
  auditEvent?: SessionAuditEvent;
  shouldInvalidateReadModel?: boolean;
  deps?: SessionRouteEffectDeps;
}) {
  await persistSessionActionRecords(input);

  if (input.shouldInvalidateReadModel ?? true) {
    const invalidateReadModelCacheImpl =
      input.deps?.invalidateReadModelCache ?? invalidateReadModelCache;
    invalidateReadModelCacheImpl();
  }
}

export async function finalizeSessionActionFailure(input: {
  request: SessionRequestLike;
  reply: SessionReplyLike;
  error: unknown;
  failureMessage: string;
  operationRecord?: SessionOperationRecord;
  auditEvent?: SessionAuditEvent;
  deps?: SessionRouteEffectDeps;
}) {
  input.request.log.error(input.error);
  await persistSessionActionRecords(input);

  return input.reply.code(502).send({
    ok: false,
    message: input.failureMessage
  });
}

export async function executeSessionActionWithEffects<TActionResult, TResponse>(input: {
  request: SessionRequestLike;
  reply: SessionReplyLike;
  action: () => Promise<TActionResult>;
  onSuccess: (result: TActionResult) => Promise<SessionActionSuccessEnvelope<TResponse>>;
  onFailure: (error: unknown) => Promise<SessionActionFailureEnvelope>;
  failureMessage: string;
  deps?: SessionRouteEffectDeps;
}) {
  try {
    const actionResult = await input.action();
    const successEnvelope = await input.onSuccess(actionResult);

    await persistSessionActionRecords({
      request: input.request,
      ...(successEnvelope.operationRecord
        ? { operationRecord: successEnvelope.operationRecord }
        : {}),
      ...(successEnvelope.auditEvent ? { auditEvent: successEnvelope.auditEvent } : {}),
      ...(input.deps ? { deps: input.deps } : {})
    });

    if (successEnvelope.afterPersist) {
      await successEnvelope.afterPersist();
    }

    if (successEnvelope.shouldInvalidateReadModel ?? true) {
      const invalidateReadModelCacheImpl =
        input.deps?.invalidateReadModelCache ?? invalidateReadModelCache;
      invalidateReadModelCacheImpl();
    }

    return successEnvelope.response;
  } catch (error) {
    input.request.log.error(error);
    const failureEnvelope = await input.onFailure(error);

    await persistSessionActionRecords({
      request: input.request,
      ...(failureEnvelope.operationRecord
        ? { operationRecord: failureEnvelope.operationRecord }
        : {}),
      ...(failureEnvelope.auditEvent ? { auditEvent: failureEnvelope.auditEvent } : {}),
      ...(input.deps ? { deps: input.deps } : {})
    });

    if (failureEnvelope.afterPersist) {
      await failureEnvelope.afterPersist();
    }

    return input.reply.code(502).send({
      ok: false,
      message: input.failureMessage
    });
  }
}
