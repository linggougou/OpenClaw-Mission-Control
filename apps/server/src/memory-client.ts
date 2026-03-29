import {
  AgentMemoryResponseSchema,
  EntityMemoryResponseSchema,
  MemoryEpisodeListResponseSchema,
  MemoryOverviewResponseSchema,
  MemoryPromotionDetailResponseSchema,
  MemoryPromotionListResponseSchema,
  MemoryPromotionReviewCommandSchema,
  MemoryPromotionReviewResponseSchema,
  MemoryRecallResponseSchema,
  MemoryScopeTypeSchema,
  MemorySearchResponseSchema,
  type AgentMemoryView,
  type EntityMemoryView,
  type MemoryHealth,
  type MemoryEpisodeListData,
  type MemoryOverview,
  type MemoryPromotionDecision,
  type MemoryPromotionDetail,
  type MemoryPromotionListData,
  type MemoryPromotionReviewResult,
  type MemoryRecallDetail,
  type MemoryScopeType,
  type MemorySearchData
} from "@openclaw-mission-control/shared";
import {
  getAgentMemoryEpisodes,
  getAgentMemoryView,
  getEntityMemoryView,
  getMemoryOverview,
  getRecallDetail,
  searchMemory
} from "./memory-read-model.js";

export type MemoryClientMode = "local_projection" | "remote_hub";

export type MemoryClient = {
  mode: MemoryClientMode;
  getOverview(): Promise<MemoryOverview>;
  getHealth(): Promise<MemoryHealth>;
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
  search(query: string): Promise<MemorySearchData>;
  getRecall(recallId: string): Promise<MemoryRecallDetail | null>;
};

function normalizeBaseUrl(input: string) {
  return input.replace(/\/+$/, "");
}

function nowIso() {
  return new Date().toISOString();
}

function createLocalProjectionMemoryClient(): MemoryClient {
  return {
    mode: "local_projection",
    getOverview: () => getMemoryOverview(),
    getHealth: async () => {
      const checkedAt = nowIso();

      return {
        providerMode: "local_projection",
        status: "partial",
        checkedAt,
        endpoint: null,
        note: "当前使用 Mission Control 本地 projection adapter 提供记忆视图，适合开发和联调，但还不是独立的 canonical Memory Hub。",
        probes: [
          {
            probeId: "provider_mode",
            label: "Provider mode",
            status: "connected",
            detail: "Mission Control 当前以内建 projection adapter 处理 memory read path。",
            checkedAt,
            latencyMs: 0,
            target: "local_projection"
          },
          {
            probeId: "projection_adapter",
            label: "Projection adapter",
            status: "connected",
            detail: "memory-read-model 可以从会话、审计和工作区桥接生成记忆视图。",
            checkedAt,
            latencyMs: 0,
            target: "memory-read-model"
          },
          {
            probeId: "canonical_hub",
            label: "Canonical Memory Hub",
            status: "not_connected",
            detail: "尚未接入独立 Memory Hub 服务，因此这一路仍是 bridge 模式。",
            checkedAt,
            latencyMs: null,
            target: null
          }
        ]
      };
    },
    listPendingPromotions: async () => ({
      providerMode: "local_projection",
      status: "partial",
      note: "当前仍是本地 projection 读路径，promotion moderation 仅在 remote_hub 模式下可用。",
      items: []
    }),
    listReviewedPromotions: async () => ({
      providerMode: "local_projection",
      status: "partial",
      note: "当前仍是本地 projection 读路径，reviewed promotion history 仅在 remote_hub 模式下可用。",
      items: []
    }),
    getPromotionDetail: async () => null,
    reviewPromotion: async () => {
      throw new Error(
        "Promotion moderation requires MISSION_CONTROL_MEMORY_PROVIDER=remote_hub."
      );
    },
    getAgentMemory: (agentId: string) => getAgentMemoryView(agentId),
    getAgentEpisodes: (agentId: string) => getAgentMemoryEpisodes(agentId),
    getEntityMemory: (entityType: MemoryScopeType, entityId: string) =>
      getEntityMemoryView(entityType, entityId),
    search: (query: string) => searchMemory(query),
    getRecall: (recallId: string) => getRecallDetail(recallId)
  };
}

function createRemoteMemoryHubClient(baseUrl: string): MemoryClient {
  const root = normalizeBaseUrl(baseUrl);
  const healthPath = process.env.MEMORY_HUB_HEALTH_PATH?.trim() || "/healthz";

  async function fetchEnvelope<T>(path: string, parse: (payload: unknown) => { data: T }) {
    const response = await fetch(`${root}${path}`, {
      method: "GET",
      headers: {
        Accept: "application/json"
      }
    });

    if (!response.ok) {
      let message = `Memory Hub request failed: ${response.status}`;

      try {
        const payload = (await response.json()) as { message?: string };
        if (typeof payload.message === "string" && payload.message.trim()) {
          message = payload.message;
        }
      } catch {
        // Fall back to the status-based message.
      }

      throw new Error(message);
    }

    return parse(await response.json()).data;
  }

  async function fetchNullableEnvelope<T>(
    path: string,
    parse: (payload: unknown) => { data: T }
  ) {
    const response = await fetch(`${root}${path}`, {
      method: "GET",
      headers: {
        Accept: "application/json"
      }
    });

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      let message = `Memory Hub request failed: ${response.status}`;

      try {
        const payload = (await response.json()) as { message?: string };
        if (typeof payload.message === "string" && payload.message.trim()) {
          message = payload.message;
        }
      } catch {
        // Fall back to the status-based message.
      }

      throw new Error(message);
    }

    return parse(await response.json()).data;
  }

  async function postEnvelope<T>(
    path: string,
    body: unknown,
    parse: (payload: unknown) => { data: T }
  ) {
    const response = await fetch(`${root}${path}`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      let message = `Memory Hub request failed: ${response.status}`;

      try {
        const payload = (await response.json()) as { message?: string };
        if (typeof payload.message === "string" && payload.message.trim()) {
          message = payload.message;
        }
      } catch {
        // Fall back to the status-based message.
      }

      throw new Error(message);
    }

    return parse(await response.json()).data;
  }

  return {
    mode: "remote_hub",
    getOverview: async () => {
      const response = await fetch(`${root}/api/memory/overview`, {
        method: "GET",
        headers: {
          Accept: "application/json"
        }
      });

      if (!response.ok) {
        let message = `Memory Hub request failed: ${response.status}`;

        try {
          const payload = (await response.json()) as { message?: string };
          if (typeof payload.message === "string" && payload.message.trim()) {
            message = payload.message;
          }
        } catch {
          // Fall back to the status-based message.
        }

        throw new Error(message);
      }

      const payload = (await response.json()) as { ok: true; requestId: string; data: Record<string, unknown> };

      return MemoryOverviewResponseSchema.parse({
        ...payload,
        data: {
          ...payload.data,
          providerMode: "remote_hub"
        }
      }).data;
    },
    getHealth: async () => {
      const checkedAt = nowIso();
      const probes: MemoryHealth["probes"] = [];
      let overallStatus: MemoryHealth["status"] = "connected";

      const runProbe = async (
        probeId: string,
        label: string,
        target: string,
        path: string
      ) => {
        const startedAt = Date.now();

        try {
          const response = await fetch(`${root}${path}`, {
            method: "GET",
            headers: {
              Accept: "application/json"
            }
          });

          const latencyMs = Date.now() - startedAt;

          if (!response.ok) {
            overallStatus = overallStatus === "not_connected" ? "not_connected" : "partial";
            probes.push({
              probeId,
              label,
              status: "partial",
              detail: `目标返回 ${response.status}，说明服务可达但接口未完全按预期响应。`,
              checkedAt,
              latencyMs,
              target
            });
            return;
          }

          probes.push({
            probeId,
            label,
            status: "connected",
            detail: "探针请求成功，说明远端 Memory Hub 当前可达。",
            checkedAt,
            latencyMs,
            target
          });
        } catch (error) {
          overallStatus = "not_connected";
          probes.push({
            probeId,
            label,
            status: "not_connected",
            detail:
              error instanceof Error ? error.message : "探针请求失败，未拿到远端响应。",
            checkedAt,
            latencyMs: null,
            target
          });
        }
      };

      await runProbe("hub_health", "Hub health", `${root}${healthPath}`, healthPath);
      await runProbe(
        "memory_overview",
        "Memory overview API",
        `${root}/api/memory/overview`,
        "/api/memory/overview"
      );

      return {
        providerMode: "remote_hub",
        status: overallStatus,
        checkedAt,
        endpoint: root,
        note:
          overallStatus === "connected"
            ? "Mission Control 当前已通过远端 Memory Hub 提供记忆查询能力。"
            : overallStatus === "partial"
              ? "远端 Memory Hub 基本可达，但至少有一个探针未完全通过。"
            : "远端 Memory Hub 当前不可达，建议先检查 base URL、health path 和服务状态。",
        probes
      };
    },
    listPendingPromotions: (input = {}) => {
      const searchParams = new URLSearchParams();
      if (input.limit && input.limit > 0) {
        searchParams.set("limit", String(input.limit));
      }
      if (input.targetType?.trim()) {
        searchParams.set("targetType", input.targetType.trim());
      }
      const suffix = searchParams.toString() ? `?${searchParams.toString()}` : "";
      return fetchEnvelope(
        `/api/memory/promotions/pending${suffix}`,
        MemoryPromotionListResponseSchema.parse
      );
    },
    listReviewedPromotions: (input = {}) => {
      const searchParams = new URLSearchParams();
      if (input.limit && input.limit > 0) {
        searchParams.set("limit", String(input.limit));
      }
      if (input.targetType?.trim()) {
        searchParams.set("targetType", input.targetType.trim());
      }
      if (input.decision) {
        searchParams.set("decision", input.decision);
      }
      const suffix = searchParams.toString() ? `?${searchParams.toString()}` : "";
      return fetchEnvelope(
        `/api/memory/promotions/reviewed${suffix}`,
        MemoryPromotionListResponseSchema.parse
      );
    },
    getPromotionDetail: (promotionKey: string) =>
      fetchNullableEnvelope(
        `/api/memory/promotions/${encodeURIComponent(promotionKey)}`,
        MemoryPromotionDetailResponseSchema.parse
      ),
    reviewPromotion: (input) =>
      postEnvelope(
        `/api/memory/promotions/${encodeURIComponent(input.promotionKey)}/review`,
        MemoryPromotionReviewCommandSchema.parse(input),
        MemoryPromotionReviewResponseSchema.parse
      ),
    getAgentMemory: (agentId: string) =>
      fetchNullableEnvelope(`/api/agents/${agentId}/memory`, AgentMemoryResponseSchema.parse),
    getAgentEpisodes: (agentId: string) =>
      fetchNullableEnvelope(
        `/api/agents/${agentId}/memory/episodes`,
        MemoryEpisodeListResponseSchema.parse
      ),
    getEntityMemory: (entityType: MemoryScopeType, entityId: string) =>
      fetchNullableEnvelope(
        `/api/entities/${entityType}/${entityId}/memory`,
        EntityMemoryResponseSchema.parse
      ),
    search: (query: string) => {
      const searchParams = new URLSearchParams();
      if (query.trim()) {
        searchParams.set("q", query.trim());
      }

      const suffix = searchParams.toString() ? `?${searchParams.toString()}` : "";
      return fetchEnvelope(`/api/memory/search${suffix}`, MemorySearchResponseSchema.parse);
    },
    getRecall: (recallId: string) =>
      fetchNullableEnvelope(`/api/memory/recalls/${recallId}`, MemoryRecallResponseSchema.parse)
  };
}

let cachedMemoryClient: MemoryClient | null = null;

export function getMemoryClient() {
  if (cachedMemoryClient) {
    return cachedMemoryClient;
  }

  const provider =
    (process.env.MISSION_CONTROL_MEMORY_PROVIDER?.trim() as MemoryClientMode | undefined) ??
    "local_projection";

  if (provider === "remote_hub") {
    const baseUrl = process.env.MEMORY_HUB_BASE_URL?.trim();

    if (!baseUrl) {
      throw new Error(
        "MISSION_CONTROL_MEMORY_PROVIDER=remote_hub requires MEMORY_HUB_BASE_URL."
      );
    }

    cachedMemoryClient = createRemoteMemoryHubClient(baseUrl);
    return cachedMemoryClient;
  }

  cachedMemoryClient = createLocalProjectionMemoryClient();
  return cachedMemoryClient;
}

export function clearMemoryClientCache() {
  cachedMemoryClient = null;
}

export function parseMemoryScopeType(input: string) {
  return MemoryScopeTypeSchema.safeParse(input);
}
