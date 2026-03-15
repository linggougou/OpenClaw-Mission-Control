import Fastify from "fastify";
import {
  AppHealthSchema,
  appVersion,
  defaultEnvironmentId,
  missionControlName
} from "@openclaw-mission-control/shared";

export function buildServer() {
  const app = Fastify({
    logger: true
  });

  app.get("/", async () => {
    return {
      ok: true,
      service: missionControlName,
      version: appVersion,
      message:
        "Slice 0 placeholder server is running. Next step: wire OpenClaw read-side projections."
    };
  });

  app.get("/healthz", async () => {
    return AppHealthSchema.parse({
      service: missionControlName,
      version: appVersion,
      status: "ok",
      timestamp: new Date().toISOString(),
      environmentId: defaultEnvironmentId,
      gateway: {
        status: "disconnected",
        url: process.env.OPENCLAW_GATEWAY_URL ?? "ws://127.0.0.1:18789"
      }
    });
  });

  app.get("/api/system/summary", async () => {
    return {
      ok: true,
      requestId: "slice0_placeholder",
      data: {
        gateway: {
          status: "not_connected",
          url: process.env.OPENCLAW_GATEWAY_URL ?? "ws://127.0.0.1:18789",
          lastHeartbeatAt: null
        },
        environment: {
          id: defaultEnvironmentId,
          version: appVersion
        },
        counts: {
          agentsTotal: 0,
          agentsHealthy: 0,
          sessionsRunning: 0,
          operationsPending: 0
        },
        note:
          "Slice 0 placeholder payload. Slice 2 will replace this with OpenClaw-backed projections."
      }
    };
  });

  return app;
}

async function start() {
  const app = buildServer();
  const port = Number(process.env.PORT ?? 4311);
  const host = process.env.HOST ?? "127.0.0.1";

  try {
    await app.listen({ port, host });
  } catch (error) {
    app.log.error(error);
    process.exit(1);
  }
}

start();
