import {
  TeamSmokeLatestReportResponseSchema,
  TeamSmokeRecentReportsResponseSchema
} from "@openclaw-mission-control/shared";
import {
  loadTeamWorkflowLane,
  loadTeamWorkflowReadModel
} from "../team-workflow-read-model.js";
import {
  loadLatestTeamSmokeReport,
  loadRecentTeamSmokeReports
} from "../team-smoke-report-read-model.js";
import type { FastifyInstance } from "fastify";
import { createRequestId } from "../app/server-utils.js";

export default async function registerTeamRoutes(app: FastifyInstance) {
  app.get("/api/team/workflow", async (request, reply) => {
    try {
      const data = await loadTeamWorkflowReadModel();

      return {
        ok: true,
        requestId: createRequestId("team_workflow"),
        data
      };
    } catch (error) {
      request.log.error(error);
      return reply.code(500).send({
        ok: false,
        message: "读取团队工作流视图失败。"
      });
    }
  });
  app.get("/api/team/workflow/:agentId", async (request, reply) => {
    const params = request.params as { agentId: string };

    try {
      const data = await loadTeamWorkflowLane(params.agentId);

      if (!data) {
        return reply.code(404).send({
          ok: false,
          message: `Agent ${params.agentId} was not found.`
        });
      }

      return {
        ok: true,
        requestId: createRequestId("team_workflow_lane"),
        data
      };
    } catch (error) {
      request.log.error(error);
      return reply.code(500).send({
        ok: false,
        message: "读取团队工作流详情失败。"
      });
    }
  });
  app.get("/api/team/smoke/latest", async (request, reply) => {
    try {
      const data = await loadLatestTeamSmokeReport();

      return TeamSmokeLatestReportResponseSchema.parse({
        ok: true,
        requestId: createRequestId("team_smoke_latest"),
        data
      });
    } catch (error) {
      request.log.error(error);
      return reply.code(500).send({
        ok: false,
        message: "读取最新 smoke 报告失败。"
      });
    }
  });
  app.get("/api/team/smoke/recent", async (request, reply) => {
    const query = (request.query ?? {}) as { limit?: string | number };
    const parsedLimit = Number(query.limit ?? 6);
    const limit = Number.isFinite(parsedLimit) ? parsedLimit : 6;

    try {
      const data = await loadRecentTeamSmokeReports({ limit });

      return TeamSmokeRecentReportsResponseSchema.parse({
        ok: true,
        requestId: createRequestId("team_smoke_recent"),
        data
      });
    } catch (error) {
      request.log.error(error);
      return reply.code(500).send({
        ok: false,
        message: "读取近期 smoke 报告失败。"
      });
    }
  });
}
