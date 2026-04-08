import {
  DailyDigestArchiveImportRequestSchema,
  DailyDigestArchiveImportResponseSchema,
  DailyDigestArchiveDetailResponseSchema,
  DailyDigestArchiveListResponseSchema
} from "@openclaw-mission-control/shared";
import type { FastifyInstance } from "fastify";
import { createRequestId } from "../app/server-utils.js";
import {
  importDailyDigestArchive,
  listDailyDigestArchives,
  readDailyDigestArchive
} from "../daily-digest-archive.js";

export default async function registerDailyDigestRoutes(app: FastifyInstance) {
  app.post("/api/daily-digests/import", async (request, reply) => {
    const parsedBody = DailyDigestArchiveImportRequestSchema.safeParse(request.body);

    if (!parsedBody.success) {
      return reply.code(400).send({
        ok: false,
        message: parsedBody.error.issues[0]?.message ?? "日报导入请求不合法。"
      });
    }

    try {
      const result = await importDailyDigestArchive(parsedBody.data.digest);

      return DailyDigestArchiveImportResponseSchema.parse({
        ok: true,
        requestId: createRequestId("daily_digest_import"),
        data: result
      });
    } catch (error) {
      reply.log.error(error);
      return reply.code(500).send({
        ok: false,
        message: "导入日报归档失败。"
      });
    }
  });

  app.get("/api/daily-digests", async (_request, reply) => {
    try {
      const items = await listDailyDigestArchives();

      return DailyDigestArchiveListResponseSchema.parse({
        ok: true,
        requestId: createRequestId("daily_digests"),
        data: {
          items
        }
      });
    } catch (error) {
      reply.log.error(error);
      return reply.code(500).send({
        ok: false,
        message: "读取日报归档列表失败。"
      });
    }
  });

  app.get("/api/daily-digests/:digestId", async (request, reply) => {
    const params = request.params as { digestId: string };

    try {
      const archive = await readDailyDigestArchive(params.digestId);

      if (!archive) {
        return reply.code(404).send({
          ok: false,
          message: `日报 ${params.digestId} 不存在。`
        });
      }

      return DailyDigestArchiveDetailResponseSchema.parse({
        ok: true,
        requestId: createRequestId("daily_digest"),
        data: archive
      });
    } catch (error) {
      reply.log.error(error);
      return reply.code(500).send({
        ok: false,
        message: "读取日报归档详情失败。"
      });
    }
  });
}
