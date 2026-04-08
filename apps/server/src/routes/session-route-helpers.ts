import type { FastifyBaseLogger, FastifyReply } from "fastify";
import { createOperationId } from "../audit-log.js";
import { loadReadModel } from "../openclaw-read-model.js";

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

type SessionRequestLike = {
  body?: unknown;
  log: Pick<FastifyBaseLogger, "error">;
};

type SessionReplyLike = Pick<FastifyReply, "code">;

type SessionReadModel = Awaited<ReturnType<typeof loadReadModel>>;
type SessionRecord = SessionReadModel["sessions"][number];
type AgentRecord = SessionReadModel["agents"][number];

type SessionRouteDeps = {
  loadReadModel?: () => Promise<SessionReadModel>;
  createOperationId?: () => string;
};

type SessionActionContext<TBody> = {
  body: TBody;
  readModel: SessionReadModel;
  session: SessionRecord;
  operationId: string;
  agentRecord?: AgentRecord;
};

export async function executeSessionActionRoute<TBody = undefined, TResult = unknown>(input: {
  request: SessionRequestLike;
  reply: SessionReplyLike;
  sessionId: string;
  bodySchema?: SafeParseSchema<TBody>;
  loadAgentRecord?: boolean;
  handler: (context: SessionActionContext<TBody>) => Promise<TResult>;
  invalidMessage?: string;
  notFoundMessage?: (sessionId: string) => string;
  deps?: SessionRouteDeps;
}) {
  const bodyResult = input.bodySchema
    ? input.bodySchema.safeParse(input.request.body ?? {})
    : ({
        success: true,
        data: undefined
      } as SafeParseResult<TBody>);

  if (!bodyResult.success) {
    return input.reply.code(400).send({
      ok: false,
      message: bodyResult.error.issues[0]?.message ?? input.invalidMessage ?? "请求参数不合法。"
    });
  }

  const loadReadModelImpl = input.deps?.loadReadModel ?? loadReadModel;
  const createOperationIdImpl = input.deps?.createOperationId ?? createOperationId;
  const readModel = await loadReadModelImpl();
  const session = readModel.sessions.find((item) => item.id === input.sessionId);

  if (!session) {
    return input.reply.code(404).send({
      ok: false,
      message: input.notFoundMessage?.(input.sessionId) ?? `Session ${input.sessionId} was not found.`
    });
  }

  const agentRecord = input.loadAgentRecord
    ? readModel.agents.find((item) => item.id === session.agentId)
    : undefined;

  return input.handler({
    body: bodyResult.data,
    readModel,
    session,
    operationId: createOperationIdImpl(),
    ...(agentRecord ? { agentRecord } : {})
  });
}
