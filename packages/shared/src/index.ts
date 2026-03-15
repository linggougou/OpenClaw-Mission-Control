import { z } from "zod";

export const appVersion = "0.1.0";
export const missionControlName = "openclaw-mission-control";
export const defaultEnvironmentId = "local-primary";

export const AgentStatusSchema = z.enum([
  "online-idle",
  "online-running",
  "degraded",
  "disconnected",
  "restarting",
  "pending-apply",
  "config-error"
]);

export type AgentStatus = z.infer<typeof AgentStatusSchema>;
export const agentStatuses = AgentStatusSchema.options;

export const GatewayStatusSchema = z.enum([
  "connected",
  "connecting",
  "disconnected",
  "not_connected"
]);

export const AppHealthSchema = z.object({
  service: z.literal(missionControlName),
  version: z.string(),
  status: z.enum(["ok", "degraded"]),
  timestamp: z.string(),
  environmentId: z.string(),
  gateway: z.object({
    status: GatewayStatusSchema,
    url: z.string()
  })
});

export type AppHealth = z.infer<typeof AppHealthSchema>;
