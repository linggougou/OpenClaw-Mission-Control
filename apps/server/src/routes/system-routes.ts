import {
  AppHealthSchema,
  ConsoleStreamEventSchema,
  SystemSummaryResponseSchema,
  appVersion,
  defaultEnvironmentId,
  missionControlName
} from "@openclaw-mission-control/shared";
import { readPersistedAuditEvents } from "../audit-log.js";
import { readPersistedOperations } from "../operation-log.js";
import {
  buildConsoleStreamSnapshot,
  diffConsoleStreamScopes
} from "../console-stream.js";
import { getRestartStrategy } from "../restart-settings.js";
import { invalidateReadModelCache, loadReadModel } from "../openclaw-read-model.js";
import type { FastifyInstance } from "fastify";
import { createRequestId } from "../app/server-utils.js";

export default async function registerSystemRoutes(app: FastifyInstance) {
  app.get("/", async () => {
    return {
      ok: true,
      service: missionControlName,
      version: appVersion,
      message: "Mission Control read-side API is running."
    };
  });
  app.get("/healthz", async () => {
    const readModel = await loadReadModel();

    return AppHealthSchema.parse({
      service: missionControlName,
      version: appVersion,
      status: readModel.summary.gateway.status === "connected" ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      environmentId: defaultEnvironmentId,
      gateway: {
        status: readModel.summary.gateway.status,
        url: readModel.summary.gateway.url
      }
    });
  });
  app.get("/api/system/summary", async () => {
    const readModel = await loadReadModel();
    const restartStrategy = await getRestartStrategy();

    return SystemSummaryResponseSchema.parse({
      ok: true,
      requestId: createRequestId("summary"),
      data: {
        ...readModel.summary,
        openclawService: {
          ...readModel.summary.openclawService,
          restartStrategy: restartStrategy.type
        }
      }
    });
  });
  app.get("/api/console/stream", async (request, reply) => {
    const loadFreshSnapshot = async () => {
      invalidateReadModelCache();
      const [readModel, restartStrategy, auditEvents, operations] = await Promise.all([
        loadReadModel(),
        getRestartStrategy(),
        readPersistedAuditEvents(8),
        readPersistedOperations(8)
      ]);

      return buildConsoleStreamSnapshot({
        summary: {
          ...readModel.summary,
          openclawService: {
            ...readModel.summary.openclawService,
            restartStrategy: restartStrategy.type
          }
        },
        agents: readModel.agents,
        sessions: readModel.sessions,
        auditEvents,
        operations
      });
    };

    const initialSnapshot = await loadFreshSnapshot();

    reply.hijack();
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    });

    let isClosed = false;
    let lastSnapshot = initialSnapshot;
    let lastHeartbeatAt = Date.now();

    const writeEvent = (payload: Record<string, unknown>) => {
      if (isClosed) {
        return;
      }

      const safePayload = ConsoleStreamEventSchema.parse(payload);
      reply.raw.write(`data: ${JSON.stringify(safePayload)}\n\n`);
    };

    const cleanup = () => {
      if (isClosed) {
        return;
      }

      isClosed = true;
      clearInterval(pollTimer);
      request.raw.off("close", cleanup);
    };

    writeEvent({
      type: "stream-status",
      state: "live"
    });

    const pollTimer = setInterval(async () => {
      if (isClosed) {
        return;
      }

      try {
        const nextSnapshot = await loadFreshSnapshot();
        const changedScopes = diffConsoleStreamScopes(lastSnapshot, nextSnapshot);

        if (changedScopes.length > 0) {
          lastSnapshot = nextSnapshot;
          writeEvent({
            type: "refresh",
            scopes: changedScopes,
            happenedAt: new Date().toISOString()
          });
        }

        if (Date.now() - lastHeartbeatAt >= 15_000) {
          lastHeartbeatAt = Date.now();
          reply.raw.write(": keepalive\n\n");
        }
      } catch (error) {
        request.log.error(error);
        writeEvent({
          type: "error",
          message: "控制台总线同步失败。"
        });
      }
    }, 1_500);

    request.raw.on("close", cleanup);
  });
}
