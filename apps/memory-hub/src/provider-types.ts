import type {
  AgentMemoryView,
  EntityMemoryView,
  MemoryEpisodeListData,
  MemoryPromotionDecision,
  MemoryPromotionDetail,
  MemoryPromotionListData,
  MemoryPromotionReviewResult,
  MemoryHealth,
  MemoryIngestEvent,
  MemoryIngestResult,
  MemoryOverview,
  MemoryRecallDetail,
  MemoryScopeType,
  MemorySearchData
} from "@openclaw-mission-control/shared";

export type MemoryHubProviderId = "seed" | "postgres";

export type MemoryIngestionCompactionRequest = {
  actor?: string;
  eventKeys?: string[];
  limit?: number;
};

export type MemoryIngestionCompactionResult = {
  scanned: number;
  compacted: number;
  skipped: number;
  generatedEpisodes: number;
  generatedFacts: number;
  generatedRelations: number;
  generatedPromotions: number;
  processedEventKeys: string[];
};

export type MemoryHubProvider = {
  providerId: MemoryHubProviderId;
  getHealth(): Promise<MemoryHealth>;
  getOverview(): Promise<MemoryOverview>;
  listPendingPromotions(input?: {
    limit?: number;
    targetType?: string;
  }): Promise<MemoryPromotionListData>;
  listReviewedPromotions(input?: {
    limit?: number;
    targetType?: string;
    decision?: MemoryPromotionDecision;
  }): Promise<MemoryPromotionListData>;
  getPromotionDetail(promotionKey: string): Promise<MemoryPromotionDetail | null>;
  reviewPromotion(input: {
    promotionKey: string;
    decision: MemoryPromotionDecision;
    actor: string;
    comment?: string;
    reviewSource?: string;
  }): Promise<MemoryPromotionReviewResult>;
  getAgentMemory(agentId: string): Promise<AgentMemoryView | null>;
  getAgentEpisodes(agentId: string): Promise<MemoryEpisodeListData | null>;
  getEntityMemory(
    entityType: MemoryScopeType,
    entityId: string
  ): Promise<EntityMemoryView | null>;
  ingestEvents(events: MemoryIngestEvent[]): Promise<MemoryIngestResult>;
  compactIngestionEvents?(
    input?: MemoryIngestionCompactionRequest
  ): Promise<MemoryIngestionCompactionResult>;
  search(query: string): Promise<MemorySearchData>;
  getRecall(recallId: string): Promise<MemoryRecallDetail | null>;
};
