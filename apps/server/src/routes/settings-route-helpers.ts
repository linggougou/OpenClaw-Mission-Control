import type { FastifyBaseLogger, FastifyReply } from "fastify";
import { createOperationId } from "../audit-log.js";
import { appendAuditEvent } from "../app/server-utils.js";

type ValidationIssue = {
  message: string;
};

type SafeParseResult<TBody> =
  | {
      success: true;
      data: TBody;
    }
  | {
      success: false;
      error: {
        issues: ValidationIssue[];
      };
    };

type SafeParseSchema<TBody> = {
  safeParse(input: unknown): SafeParseResult<TBody>;
};

type SettingsRequestLike = {
  body?: unknown;
  log: Pick<FastifyBaseLogger, "error">;
};

type SettingsReplyLike = Pick<FastifyReply, "code">;

type SettingsAuditEvent = Parameters<typeof appendAuditEvent>[0];

type SettingsRouteDeps = {
  createOperationId?: () => string;
  appendAuditEvent?: (input: SettingsAuditEvent) => Promise<unknown>;
};

type SettingsRouteLifecycleContext<TData> = {
  data: TData;
  operationId: string;
};

export async function executeSettingsPatchRoute<TBody, TData, TResponse>(input: {
  request: SettingsRequestLike;
  reply: SettingsReplyLike;
  bodySchema: SafeParseSchema<TBody>;
  update: (body: TBody) => Promise<TData>;
  createSuccessResponse: (context: SettingsRouteLifecycleContext<TData>) => TResponse;
  buildAuditEvent?: (context: SettingsRouteLifecycleContext<TData>) => SettingsAuditEvent;
  afterUpdate?: (context: SettingsRouteLifecycleContext<TData>) => Promise<void> | void;
  afterAudit?: (context: SettingsRouteLifecycleContext<TData>) => Promise<void> | void;
  failureMessage: string;
  invalidMessage?: string;
  deps?: SettingsRouteDeps;
}) {
  const bodyResult = input.bodySchema.safeParse(input.request.body ?? {});

  if (!bodyResult.success) {
    return input.reply.code(400).send({
      ok: false,
      message: bodyResult.error.issues[0]?.message ?? input.invalidMessage ?? "请求参数不合法。"
    });
  }

  const operationIdFactory = input.deps?.createOperationId ?? createOperationId;
  const appendAuditEventImpl = input.deps?.appendAuditEvent ?? appendAuditEvent;

  try {
    const data = await input.update(bodyResult.data);
    const context = {
      data,
      operationId: operationIdFactory()
    };

    if (input.afterUpdate) {
      await input.afterUpdate(context);
    }

    if (input.buildAuditEvent) {
      await appendAuditEventImpl(input.buildAuditEvent(context)).catch((auditError) => {
        input.request.log.error(auditError);
      });
    }

    if (input.afterAudit) {
      await input.afterAudit(context);
    }

    return input.createSuccessResponse(context);
  } catch (error) {
    input.request.log.error(error);

    return input.reply.code(500).send({
      ok: false,
      message: error instanceof Error ? error.message : input.failureMessage
    });
  }
}
