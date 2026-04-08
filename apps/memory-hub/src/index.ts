import Fastify from "fastify";
import {
  AgentMemoryResponseSchema,
  EntityMemoryResponseSchema,
  MemoryEpisodeListResponseSchema,
  MemoryHealthResponseSchema,
  MemoryIngestRequestSchema,
  MemoryIngestResponseSchema,
  MemoryOverviewResponseSchema,
  MemoryPromotionDetailResponseSchema,
  MemoryPromotionListResponseSchema,
  MemoryPromotionReviewCommandSchema,
  MemoryPromotionReviewResponseSchema,
  MemoryRecallResponseSchema,
  MemoryReviewListResponseSchema,
  MemoryReviewRecordResponseSchema,
  MemoryReviewRecordSaveCommandSchema,
  MemoryScopeTypeSchema,
  MemorySearchResponseSchema
} from "@openclaw-mission-control/shared";
import { createMemoryHubProviderFromEnv } from "./provider-factory.js";
import type { MemoryIngestEvent } from "@openclaw-mission-control/shared";

const memoryHubName = "openclaw-memory-hub";
const appVersion = "0.1.0";

function requestId(prefix: string) {
  return `${prefix}_${Date.now()}`;
}

function resolveCompactAfterIngest() {
  const raw = process.env.MEMORY_HUB_COMPACT_AFTER_INGEST?.trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes";
}

function collectEventKeys(events: MemoryIngestEvent[]) {
  return Array.from(
    new Set(
      events
        .map((event) => event.idempotencyKey?.trim() || event.eventId)
        .filter((value) => value.length > 0)
    )
  );
}

function buildServer() {
  const app = Fastify({
    logger: true
  });
  const provider = createMemoryHubProviderFromEnv();
  const sendHubError = (
    reply: {
      code(statusCode: number): {
        send(payload: { ok: false; message: string }): unknown;
      };
    },
    error: unknown,
    fallbackMessage: string
  ) =>
    reply.code(503).send({
      ok: false,
      message: error instanceof Error ? error.message : fallbackMessage
    });

  app.get("/healthz", async () => ({
    service: memoryHubName,
    version: appVersion,
    status: "ok",
    timestamp: new Date().toISOString(),
    provider: provider.providerId
  }));

  app.get("/api/memory/health", async (_request, reply) => {
    try {
      const health = await provider.getHealth();

      return MemoryHealthResponseSchema.parse({
        ok: true,
        requestId: requestId("memory_hub_health"),
        data: health
      });
    } catch (error) {
      return sendHubError(reply, error, "读取 Memory Hub 健康状态失败。");
    }
  });

  app.get("/api/memory/overview", async (_request, reply) => {
    try {
      const overview = await provider.getOverview();

      return MemoryOverviewResponseSchema.parse({
        ok: true,
        requestId: requestId("memory_hub_overview"),
        data: overview
      });
    } catch (error) {
      return sendHubError(reply, error, "读取 Memory Hub 总览失败。");
    }
  });

  app.get("/api/memory/promotions/pending", async (request, reply) => {
    const query = request.query as { limit?: string; targetType?: string };
    const limit = query.limit ? Number.parseInt(query.limit, 10) : undefined;

    if (query.limit && (!Number.isFinite(limit) || (limit ?? 0) <= 0)) {
      return reply.code(400).send({
        ok: false,
        message: "Invalid promotion pending query."
      });
    }

    try {
      const data = await provider.listPendingPromotions({
        ...(limit ? { limit } : {}),
        ...(query.targetType?.trim() ? { targetType: query.targetType.trim() } : {})
      });

      return MemoryPromotionListResponseSchema.parse({
        ok: true,
        requestId: requestId("memory_hub_promotions_pending"),
        data
      });
    } catch (error) {
      return sendHubError(reply, error, "读取待审核 promotion 列表失败。");
    }
  });

  app.get("/api/memory/promotions/reviewed", async (request, reply) => {
    const query = request.query as {
      limit?: string;
      targetType?: string;
      decision?: string;
    };
    const limit = query.limit ? Number.parseInt(query.limit, 10) : undefined;

    if (query.limit && (!Number.isFinite(limit) || (limit ?? 0) <= 0)) {
      return reply.code(400).send({
        ok: false,
        message: "Invalid reviewed promotion query."
      });
    }

    if (
      query.decision &&
      query.decision !== "approved" &&
      query.decision !== "rejected"
    ) {
      return reply.code(400).send({
        ok: false,
        message: "Invalid reviewed promotion decision filter."
      });
    }

    const decision =
      query.decision === "approved" || query.decision === "rejected"
        ? query.decision
        : undefined;

    try {
      const data = await provider.listReviewedPromotions({
        ...(limit ? { limit } : {}),
        ...(query.targetType?.trim() ? { targetType: query.targetType.trim() } : {}),
        ...(decision ? { decision } : {})
      });

      return MemoryPromotionListResponseSchema.parse({
        ok: true,
        requestId: requestId("memory_hub_promotions_reviewed"),
        data
      });
    } catch (error) {
      return sendHubError(reply, error, "读取已审核 promotion 列表失败。");
    }
  });

  app.get("/api/memory/promotions/:promotionKey", async (request, reply) => {
    const { promotionKey } = request.params as { promotionKey: string };

    try {
      const data = await provider.getPromotionDetail(promotionKey);

      if (!data) {
        return reply.code(404).send({
          ok: false,
          message: `Promotion ${promotionKey} was not found.`
        });
      }

      return MemoryPromotionDetailResponseSchema.parse({
        ok: true,
        requestId: requestId("memory_hub_promotion_detail"),
        data
      });
    } catch (error) {
      return sendHubError(reply, error, "读取 promotion 详情失败。");
    }
  });

  app.post("/api/memory/promotions/:promotionKey/review", async (request, reply) => {
    const { promotionKey } = request.params as { promotionKey: string };
    const parsedBody = MemoryPromotionReviewCommandSchema.safeParse(request.body);

    if (!parsedBody.success) {
      return reply.code(400).send({
        ok: false,
        message: "Invalid promotion review payload."
      });
    }

    try {
      const data = await provider.reviewPromotion({
        promotionKey,
        decision: parsedBody.data.decision,
        actor: parsedBody.data.actor,
        ...(parsedBody.data.comment ? { comment: parsedBody.data.comment } : {}),
        ...(parsedBody.data.reviewSource
          ? { reviewSource: parsedBody.data.reviewSource }
          : {})
      });

      return MemoryPromotionReviewResponseSchema.parse({
        ok: true,
        requestId: requestId("memory_hub_promotion_review"),
        data
      });
    } catch (error) {
      return sendHubError(reply, error, "写入 promotion 审核结果失败。");
    }
  });

  app.get("/api/memory/review-records", async (request, reply) => {
    const query = request.query as {
      limit?: string;
      taskId?: string;
      lane?: string;
    };
    const limit = query.limit ? Number.parseInt(query.limit, 10) : undefined;

    if (query.limit && (!Number.isFinite(limit) || (limit ?? 0) <= 0)) {
      return reply.code(400).send({
        ok: false,
        message: "Invalid review record query."
      });
    }

    try {
      const data = await provider.listReviewRecords({
        ...(limit ? { limit } : {}),
        ...(query.taskId?.trim() ? { taskId: query.taskId.trim() } : {}),
        ...(query.lane?.trim() ? { lane: query.lane.trim() } : {})
      });

      return MemoryReviewListResponseSchema.parse({
        ok: true,
        requestId: requestId("memory_hub_review_records"),
        data
      });
    } catch (error) {
      return sendHubError(reply, error, "读取 review records 列表失败。");
    }
  });

  app.get("/api/memory/review-records/:reviewId", async (request, reply) => {
    const { reviewId } = request.params as { reviewId: string };

    try {
      const data = await provider.getReviewRecord(reviewId);

      if (!data) {
        return reply.code(404).send({
          ok: false,
          message: `Review record ${reviewId} was not found.`
        });
      }

      return MemoryReviewRecordResponseSchema.parse({
        ok: true,
        requestId: requestId("memory_hub_review_record"),
        data
      });
    } catch (error) {
      return sendHubError(reply, error, "读取 review record 详情失败。");
    }
  });

  app.post("/api/memory/review-records", async (request, reply) => {
    const parsedBody = MemoryReviewRecordSaveCommandSchema.safeParse(request.body);

    if (!parsedBody.success) {
      return reply.code(400).send({
        ok: false,
        message: "Invalid review record payload."
      });
    }

    try {
      const data = await provider.createReviewRecord(parsedBody.data);

      return MemoryReviewRecordResponseSchema.parse({
        ok: true,
        requestId: requestId("memory_hub_review_record_save"),
        data
      });
    } catch (error) {
      return sendHubError(reply, error, "写入 review record 失败。");
    }
  });

  app.post("/api/memory/ingest", async (request, reply) => {
    const parsedBody = MemoryIngestRequestSchema.safeParse(request.body);

    if (!parsedBody.success) {
      return reply.code(400).send({
        ok: false,
        message: "Invalid memory ingest payload."
      });
    }

    try {
      const result = await provider.ingestEvents(parsedBody.data.events);
      const warnings = [...result.warnings];

      if (resolveCompactAfterIngest() && provider.compactIngestionEvents) {
        try {
          const eventKeys = collectEventKeys(parsedBody.data.events);
          const compaction = await provider.compactIngestionEvents({
            actor: "memory-hub-ingest",
            eventKeys,
            limit: eventKeys.length || parsedBody.data.events.length
          });

          warnings.push(
            `Compaction after ingest: scanned=${compaction.scanned}, compacted=${compaction.compacted}, skipped=${compaction.skipped}, episodes=${compaction.generatedEpisodes}, facts=${compaction.generatedFacts}, relations=${compaction.generatedRelations}, promotions=${compaction.generatedPromotions}.`
          );
        } catch (error) {
          request.log.warn(
            {
              err: error instanceof Error ? error.message : "未知错误"
            },
            "Memory Hub post-ingest compaction failed; journal write still succeeded."
          );
          warnings.push(
            "Post-ingest compaction failed; the ingestion journal is persisted and can be compacted later."
          );
        }
      }

      return MemoryIngestResponseSchema.parse({
        ok: true,
        requestId: requestId("memory_hub_ingest"),
        data: {
          ...result,
          warnings
        }
      });
    } catch (error) {
      return sendHubError(reply, error, "写入 Memory Hub ingestion journal 失败。");
    }
  });

  app.get("/api/agents/:agentId/memory", async (request, reply) => {
    try {
      const { agentId } = request.params as { agentId: string };
      const memory = await provider.getAgentMemory(agentId);

      if (!memory) {
        return reply.code(404).send({
          ok: false,
          message: `No memory view found for agent ${agentId}.`
        });
      }

      return AgentMemoryResponseSchema.parse({
        ok: true,
        requestId: requestId("memory_hub_agent"),
        data: memory
      });
    } catch (error) {
      return sendHubError(reply, error, "读取 agent memory 失败。");
    }
  });

  app.get("/api/agents/:agentId/memory/episodes", async (request, reply) => {
    try {
      const { agentId } = request.params as { agentId: string };
      const episodes = await provider.getAgentEpisodes(agentId);

      if (!episodes) {
        return reply.code(404).send({
          ok: false,
          message: `No episodic memory found for agent ${agentId}.`
        });
      }

      return MemoryEpisodeListResponseSchema.parse({
        ok: true,
        requestId: requestId("memory_hub_episodes"),
        data: episodes
      });
    } catch (error) {
      return sendHubError(reply, error, "读取 agent episodes 失败。");
    }
  });

  app.get("/api/entities/:entityType/:entityId/memory", async (request, reply) => {
    try {
      const { entityType, entityId } = request.params as {
        entityType: string;
        entityId: string;
      };

      const parsedType = MemoryScopeTypeSchema.safeParse(entityType);
      if (!parsedType.success) {
        return reply.code(400).send({
          ok: false,
          message: "Unsupported memory entity type."
        });
      }

      const memory = await provider.getEntityMemory(parsedType.data, entityId);
      if (!memory) {
        return reply.code(404).send({
          ok: false,
          message: `No memory entity found for ${entityType}:${entityId}.`
        });
      }

      return EntityMemoryResponseSchema.parse({
        ok: true,
        requestId: requestId("memory_hub_entity"),
        data: memory
      });
    } catch (error) {
      return sendHubError(reply, error, "读取 entity memory 失败。");
    }
  });

  app.get("/api/memory/search", async (request, reply) => {
    try {
      const { q } = request.query as { q?: string };
      const results = await provider.search(q ?? "");

      return MemorySearchResponseSchema.parse({
        ok: true,
        requestId: requestId("memory_hub_search"),
        data: results
      });
    } catch (error) {
      return sendHubError(reply, error, "执行 memory search 失败。");
    }
  });

  app.get("/api/memory/recalls/:recallId", async (request, reply) => {
    try {
      const { recallId } = request.params as { recallId: string };
      const recall = await provider.getRecall(recallId);

      if (!recall) {
        return reply.code(404).send({
          ok: false,
          message: `No recall detail found for ${recallId}.`
        });
      }

      return MemoryRecallResponseSchema.parse({
        ok: true,
        requestId: requestId("memory_hub_recall"),
        data: recall
      });
    } catch (error) {
      return sendHubError(reply, error, "读取 recall detail 失败。");
    }
  });

  return app;
}

const port = Number.parseInt(process.env.MEMORY_HUB_PORT ?? "8788", 10);
const host = process.env.MEMORY_HUB_HOST ?? "127.0.0.1";

const app = buildServer();

app
  .listen({
    port,
    host
  })
  .then(() => {
    app.log.info(`${memoryHubName} listening on http://${host}:${port}`);
  })
  .catch((error) => {
    app.log.error(error);
    process.exit(1);
  });
