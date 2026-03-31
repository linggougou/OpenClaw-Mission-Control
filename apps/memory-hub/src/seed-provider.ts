import {
  AgentMemoryViewSchema,
  EntityMemoryViewSchema,
  MemoryEpisodeListDataSchema,
  MemoryHealthSchema,
  MemoryIngestResultSchema,
  MemoryOverviewSchema,
  MemoryPromotionListDataSchema,
  MemoryPromotionReviewResultSchema,
  MemorySearchDataSchema,
  type MemoryIngestEvent,
  type MemoryPromotionDecision,
  type MemoryScopeType
} from "@openclaw-mission-control/shared";
import {
  agentRef,
  buildRecall,
  buildSeedAgents,
  buildSeedSearchItems,
  buildSeedSourceHealth,
  scoreSeedSearchItem,
  sessionRef,
  type SeedAgent
} from "./seed-data.js";
import {
  enrichRecallDetail,
  type RecallExplainabilityLineage
} from "./recall-explainability.js";
import {
  buildReviewRecordListData,
  normalizeReviewRecordSaveCommand,
  type ReviewRecordListOptions
} from "./review-records.js";
import type { MemoryHubProvider } from "./provider-types.js";
import type {
  MemoryReviewRecord,
  MemoryReviewRecordSaveCommand,
  MemoryReviewListData
} from "@openclaw-mission-control/shared";

function nowIso() {
  return new Date().toISOString();
}

export function createSeedMemoryHubProvider(): MemoryHubProvider {
  const seedAgents = buildSeedAgents();
  const ingestedKeys = new Set<string>();
  const reviewRecords = new Map<string, MemoryReviewRecord>();
  const recallMap = new Map(
    seedAgents.map((agent) => {
      const recall = buildRecall(agent);
      return [recall.preview.recallId, recall.detail];
    })
  );
  const overviewLastUpdatedAt =
    seedAgents.map((agent) => agent.session.updatedAt).sort().at(-1) ?? nowIso();

  function getAgent(agentId: string) {
    return seedAgents.find((agent) => agent.agentId === agentId) ?? null;
  }

  function buildAgentMemory(agent: SeedAgent) {
    return AgentMemoryViewSchema.parse({
      agentId: agent.agentId,
      name: agent.name,
      sourceStatus: "connected",
      workingSummary: agent.workingSummary,
      lastIndexedAt: agent.session.updatedAt,
      openLoops: agent.openLoops,
      recentEpisodes: agent.recentEpisodes,
      stableFacts: agent.stableFacts,
      recentRecalls: [buildRecall(agent).preview],
      sourceHealth: buildSeedSourceHealth(agent.session.updatedAt)
    });
  }

  function buildEntityMemory(entityType: MemoryScopeType, entityId: string) {
    if (entityType === "agent") {
      const agent = getAgent(entityId);
      if (!agent) {
        return null;
      }

      return EntityMemoryViewSchema.parse({
        entityType,
        entityId,
        title: agent.name,
        summary: agent.workingSummary,
        sourceStatus: "connected",
        lastIndexedAt: agent.session.updatedAt,
        recentEpisodes: agent.recentEpisodes,
        stableFacts: agent.stableFacts,
        relatedEntities: [agentRef(agent.agentId, agent.name)],
        sourceHealth: buildSeedSourceHealth(agent.session.updatedAt)
      });
    }

    if (entityType === "session") {
      const agent = seedAgents.find((item) => item.session.id === entityId);
      if (!agent) {
        return null;
      }

      return EntityMemoryViewSchema.parse({
        entityType,
        entityId,
        title: agent.session.title,
        summary: agent.session.summary,
        sourceStatus: "connected",
        lastIndexedAt: agent.session.updatedAt,
        recentEpisodes: agent.recentEpisodes,
        stableFacts: agent.stableFacts.slice(0, 2),
        relatedEntities: [sessionRef(agent.session), agentRef(agent.agentId, agent.name)],
        sourceHealth: buildSeedSourceHealth(agent.session.updatedAt)
      });
    }

    return null;
  }

  function buildSeedRecallLineages(recallId: string): RecallExplainabilityLineage[] {
    const detail = recallMap.get(recallId);

    if (!detail) {
      return [];
    }

    return [...detail.selectedItems, ...detail.suppressedItems].map((item) => ({
      itemType: item.itemType,
      itemId: item.itemId,
      sourceKind: "seed_bootstrap",
      canonicalTarget:
        item.itemType === "episode" || item.itemType === "fact" ? item.itemType : null,
      canonicalId:
        item.itemType === "episode" || item.itemType === "fact" ? item.itemId : null,
      originalSource: item.sourceLabel.includes("Seed") ? "seed-data" : null
    }));
  }

  return {
    providerId: "seed",
    async getHealth() {
      return MemoryHealthSchema.parse({
        providerMode: "remote_hub",
        status: "connected",
        checkedAt: nowIso(),
        endpoint: null,
        note: "Memory Hub 当前运行在 seed provider 模式，读链路完整可用，适合先联调 remote_hub 模式。",
        probes: [
          {
            probeId: "seed_provider",
            label: "Seed provider",
            status: "connected",
            detail: "当前使用内建 seed provider 提供 working / episodic / semantic 的示例数据。",
            checkedAt: nowIso(),
            latencyMs: 0,
            target: "seed_memory_provider"
          },
          {
            probeId: "read_api",
            label: "Read API",
            status: "connected",
            detail: "Memory Hub 读接口已可供 Mission Control 的 remote_hub 模式直接调用。",
            checkedAt: nowIso(),
            latencyMs: 0,
            target: "/api/memory/*"
          }
        ]
      });
    },
    async getOverview() {
      const views = seedAgents.map((agent) => buildAgentMemory(agent));

      return MemoryOverviewSchema.parse({
        providerMode: "remote_hub",
        status: "connected",
        counts: {
          agentsWithMemory: views.length,
          openLoops: views.reduce((sum, item) => sum + item.openLoops.length, 0),
          episodes: views.reduce((sum, item) => sum + item.recentEpisodes.length, 0),
          facts: views.reduce((sum, item) => sum + item.stableFacts.length, 0),
          recalls: views.reduce((sum, item) => sum + item.recentRecalls.length, 0)
        },
        sourceHealth: buildSeedSourceHealth(overviewLastUpdatedAt),
        highlights: [
          {
            id: "highlight_finance_recovery",
            tone: "rust",
            title: "财务哨兵需要优先恢复",
            detail: "断连恢复和成本对账仍未闭环，适合作为 remote_hub 模式下的首个 operator 检查对象。",
            actionLabel: "打开财务记忆",
            actionTarget: "/agents/finance-sentry#memory"
          },
          {
            id: "highlight_research_apply",
            tone: "amber",
            title: "研究总控仍待 apply + verify",
            detail: "适合验证 Memory Hub 如何同时召回 open loops、episode 与 stable facts。",
            actionLabel: "打开研究记忆",
            actionTarget: "/agents/research-chief#memory"
          }
        ]
      });
    },
    async listPendingPromotions() {
      return MemoryPromotionListDataSchema.parse({
        providerMode: "remote_hub",
        status: "partial",
        note: "Seed provider 只用于联调 read path，不维护可审核的 pending promotions。",
        items: []
      });
    },
    async listReviewedPromotions() {
      return MemoryPromotionListDataSchema.parse({
        providerMode: "remote_hub",
        status: "partial",
        note: "Seed provider 不维护 reviewed promotion history。",
        items: []
      });
    },
    async getPromotionDetail() {
      return null;
    },
    async reviewPromotion(input: {
      promotionKey: string;
      decision: MemoryPromotionDecision;
      actor: string;
      comment?: string;
      reviewSource?: string;
    }) {
      return MemoryPromotionReviewResultSchema.parse({
        promotionKey: input.promotionKey,
        targetType: "unknown",
        targetId: input.promotionKey,
        previousDecision: "pending",
        decision: input.decision,
        outcome: "conflict",
        decidedBy: input.actor,
        decidedAt: null,
        comment:
          input.comment?.trim() ||
          "Seed provider 不支持 promotion moderation，请切换到 Postgres provider。"
      });
    },
    async createReviewRecord(input: MemoryReviewRecordSaveCommand): Promise<MemoryReviewRecord> {
      const normalized = normalizeReviewRecordSaveCommand(input);
      const request = normalized.request;
      const existing = reviewRecords.get(request.reviewId);
      const createdAt = existing?.createdAt ?? nowIso();
      const updatedAt = existing ? nowIso() : createdAt;
      const record: MemoryReviewRecord = {
        reviewId: request.reviewId,
        taskId: request.taskId,
        lane: request.lane,
        reviewLevel: request.reviewLevel,
        rubricId: request.rubricId,
        status: normalized.status,
        source: input.source,
        request,
        scorecard: normalized.scorecard,
        verdict: normalized.verdict,
        verdictMarkdown: normalized.verdictMarkdown,
        createdAt,
        updatedAt,
        reviewedAt: normalized.reviewedAt
      };

      if (existing?.status === "completed" && normalized.status === "requested") {
        return existing;
      }

      reviewRecords.set(record.reviewId, record);

      return reviewRecords.get(record.reviewId) ?? record;
    },
    async listReviewRecords(input: ReviewRecordListOptions = {}): Promise<MemoryReviewListData> {
      const items = [...reviewRecords.values()]
        .filter((record) => (input.taskId ? record.taskId === input.taskId : true))
        .filter((record) => (input.lane ? record.lane === input.lane : true))
        .sort((left, right) => {
          const reviewedAtDelta =
            Date.parse(right.reviewedAt ?? right.updatedAt) -
            Date.parse(left.reviewedAt ?? left.updatedAt);
          if (reviewedAtDelta !== 0) {
            return reviewedAtDelta;
          }

          const createdAtDelta = Date.parse(right.createdAt) - Date.parse(left.createdAt);
          if (createdAtDelta !== 0) {
            return createdAtDelta;
          }

          return left.reviewId.localeCompare(right.reviewId);
        })
        .slice(0, input.limit && input.limit > 0 ? input.limit : 50)
        .map((record) => ({
          reviewId: record.reviewId,
          taskId: record.taskId,
          lane: record.lane,
          reviewLevel: record.reviewLevel,
          rubricId: record.rubricId,
          status: record.status,
          verdict: record.verdict?.verdict ?? null,
          source: record.source,
          createdAt: record.createdAt,
          reviewedAt: record.reviewedAt ?? null
        }));

      return buildReviewRecordListData(items, {
        status: "partial",
        note:
          items.length > 0
            ? `Seed provider 当前有 ${items.length} 条 review records。`
            : "Seed provider review records currently live only in memory."
      });
    },
    async getReviewRecord(reviewId: string) {
      return reviewRecords.get(reviewId) ?? null;
    },
    async getAgentMemory(agentId: string) {
      const agent = getAgent(agentId);
      return agent ? buildAgentMemory(agent) : null;
    },
    async getAgentEpisodes(agentId: string) {
      const agent = getAgent(agentId);
      if (!agent) {
        return null;
      }

      return MemoryEpisodeListDataSchema.parse({
        agentId,
        items: agent.recentEpisodes
      });
    },
    async getEntityMemory(entityType: MemoryScopeType, entityId: string) {
      return buildEntityMemory(entityType, entityId);
    },
    async ingestEvents(events: MemoryIngestEvent[]) {
      let inserted = 0;

      for (const event of events) {
        const eventKey = event.idempotencyKey ?? event.eventId;
        if (ingestedKeys.has(eventKey)) {
          continue;
        }

        ingestedKeys.add(eventKey);
        inserted += 1;
      }

      return MemoryIngestResultSchema.parse({
        providerId: "seed",
        accepted: events.length,
        inserted,
        duplicateCount: events.length - inserted,
        storedAt: nowIso(),
        warnings: [
          "Seed provider 当前只做 ingestion journal 接收，不会把新事件自动映射到 canonical memory 视图。"
        ]
      });
    },
    async compactIngestionEvents() {
      return {
        scanned: 0,
        compacted: 0,
        skipped: 0,
        generatedEpisodes: 0,
        generatedFacts: 0,
        generatedRelations: 0,
        generatedPromotions: 0,
        processedEventKeys: []
      };
    },
    async search(query: string) {
      const normalizedQuery = query.trim();
      const items = seedAgents
        .flatMap((agent) => buildSeedSearchItems(agent))
        .map((item) => ({
          ...item,
          score: scoreSeedSearchItem(item, normalizedQuery)
        }))
        .filter((item) => item.score > 0)
        .sort((left, right) => right.score - left.score)
        .slice(0, 12);

      return MemorySearchDataSchema.parse({
        query: normalizedQuery,
        status: "connected",
        items
      });
    },
    async getRecall(recallId: string) {
      const detail = recallMap.get(recallId);

      if (!detail) {
        return null;
      }

      return enrichRecallDetail(detail, {
        providerLabel: "Seed recall",
        lineages: buildSeedRecallLineages(recallId)
      });
    }
  };
}
