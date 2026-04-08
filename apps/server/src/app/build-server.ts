import Fastify from "fastify";
import registerAgentRoutes from "../routes/agent-routes.js";
import registerDailyDigestRoutes from "../routes/daily-digest-routes.js";
import registerMemoryRoutes from "../routes/memory-routes.js";
import registerOperationsRoutes from "../routes/operations-routes.js";
import registerSessionRoutes from "../routes/session-routes.js";
import registerSettingsRoutes from "../routes/settings-routes.js";
import registerSystemRoutes from "../routes/system-routes.js";
import registerTeamRoutes from "../routes/team-routes.js";
import { stopGatewayChatBridge } from "../openclaw-gateway-stream.js";

export function buildServer() {
  const app = Fastify({
    logger: true
  });

  app.register(registerSystemRoutes);
  app.register(registerDailyDigestRoutes);
  app.register(registerMemoryRoutes);
  app.register(registerAgentRoutes);
  app.register(registerSessionRoutes);
  app.register(registerOperationsRoutes);
  app.register(registerSettingsRoutes);
  app.register(registerTeamRoutes);

  app.addHook("onClose", async () => {
    stopGatewayChatBridge();
  });

  return app;
}
