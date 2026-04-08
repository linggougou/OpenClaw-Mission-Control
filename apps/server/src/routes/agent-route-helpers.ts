import type { FastifyReply } from "fastify";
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

type AgentRequestLike = {
  body?: unknown;
};

type AgentReplyLike = Pick<FastifyReply, "code">;

type AgentReadModel = Awaited<ReturnType<typeof loadReadModel>>;
type AgentRecord = AgentReadModel["agents"][number];

type AgentRouteDeps = {
  loadReadModel?: () => Promise<AgentReadModel>;
  createOperationId?: () => string;
};

type AgentActionContext<TBody> = {
  body: TBody;
  agent: AgentRecord;
  operationId?: string;
};

export async function executeAgentActionRoute<TBody = undefined, TResult = unknown>(input: {
  request: AgentRequestLike;
  reply: AgentReplyLike;
  agentId: string;
  bodySchema?: SafeParseSchema<TBody>;
  includeOperationId?: boolean;
  handler: (context: AgentActionContext<TBody>) => Promise<TResult>;
  invalidMessage?: string;
  notFoundMessage?: (agentId: string) => string;
  deps?: AgentRouteDeps;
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
  const readModel = await loadReadModelImpl();
  const agent = readModel.agents.find((item) => item.id === input.agentId);

  if (!agent) {
    return input.reply.code(404).send({
      ok: false,
      message: input.notFoundMessage?.(input.agentId) ?? `Agent ${input.agentId} was not found.`
    });
  }

  const createOperationIdImpl = input.deps?.createOperationId ?? createOperationId;
  const operationId = input.includeOperationId ? createOperationIdImpl() : undefined;

  return input.handler({
    body: bodyResult.data,
    agent,
    ...(operationId ? { operationId } : {})
  });
}
