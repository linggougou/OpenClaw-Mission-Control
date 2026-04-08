import {
  AgentMemoryViewSchema,
  EntityMemoryViewSchema,
  MemoryEpisodeListDataSchema,
  MemoryHealthSchema,
  MemoryIngestResultSchema,
  MemoryOverviewSchema,
  MemoryPromotionDetailSchema,
  MemoryPromotionListDataSchema,
  MemoryPromotionReviewResultSchema,
  MemoryRecallDetailSchema,
  MemorySearchDataSchema,
  type AgentMemoryView,
  type EntityMemoryView,
  type MemoryEpisode,
  type MemoryEpisodeListData,
  type MemoryFact,
  type MemoryHealth,
  type MemoryIngestEvent,
  type MemoryOpenLoop,
  type MemoryOverview,
  type MemoryPromotionDecision,
  type MemoryPromotionDetail,
  type MemoryPromotionListData,
  type MemoryPromotionReviewResult,
  type MemoryRecallDetail,
  type MemoryRecallFactor,
  type MemoryRecallPreview,
  type MemoryReference,
  type MemoryScopeType,
  type MemoryReviewListData,
  type MemoryReviewRecord,
  type MemoryReviewRecordSaveCommand,
  type MemorySearchData,
  type MemorySearchItem,
  type MemorySourceHealth
} from "@openclaw-mission-control/shared";
import { Pool, type PoolClient } from "pg";
import { compactIngestionEvents } from "./ingestion-compactor.js";
import { normalizePromotionProvenance } from "./promotion-provenance.js";
import {
  getPromotionDetail,
  listPendingPromotions as queryPendingPromotions,
  listReviewedPromotions as queryReviewedPromotions,
  reviewMemoryPromotion
} from "./promotion-review.js";
import {
  enrichRecallDetail,
  type RecallExplainabilityLineage
} from "./recall-explainability.js";
import {
  getReviewRecord as queryReviewRecord,
  listReviewRecords as queryReviewRecords,
  saveReviewRecord as insertReviewRecord,
  type ReviewRecordListOptions
} from "./review-records.js";
import type { MemoryHubProvider } from "./provider-types.js";

type PostgresMemoryHubProviderOptions = {
  databaseUrl: string;
};

type EntityRow = {
  id: string;
  entity_type: MemoryScopeType;
  entity_id: string;
  label: string;
  summary: string | null;
  last_indexed_at: string | null;
};

type OpenLoopRow = {
  loop_key: string;
  title: string;
  status: MemoryOpenLoop["status"];
  tone: MemoryOpenLoop["tone"];
  owner: string;
  updated_at: string;
  next_action: string;
  related_entities: MemoryReference[] | null;
};

type EpisodeRow = {
  episode_key: string;
  kind: MemoryEpisode["kind"];
  title: string;
  summary: string;
  tone: MemoryEpisode["tone"];
  occurred_at: string;
  source_layer: MemoryEpisode["sourceLayer"];
  related_entities: MemoryReference[] | null;
};

type FactRow = {
  fact_key: string;
  title: string;
  summary: string;
  confidence: number | string;
  source_layer: MemoryFact["sourceLayer"];
  updated_at: string;
  related_entities: MemoryReference[] | null;
};

type RecallPreviewRow = {
  recall_key: string;
  title: string;
  summary: string;
  selected_count: number | string;
  created_at: string;
};

type RecallDetailRow = {
  id: string;
  recall_key: string;
  query: string;
  status: MemoryRecallDetail["status"];
  created_at: string;
  ranking_factors: MemoryRecallFactor[] | null;
  context_pack: MemoryRecallDetail["finalContextPack"] | null;
  scope_entity_type: MemoryScopeType | null;
  scope_entity_id: string | null;
  scope_label: string | null;
};

type RecallItemRow = {
  item_id: string;
  item_type: MemorySearchItem["itemType"];
  title: string;
  summary: string;
  score: number | string;
  layer: MemorySearchItem["layer"];
  source_label: string;
  updated_at: string;
  related_entities: MemoryReference[] | null;
  action_target: string | null;
  suppressed: boolean;
  metadata: Record<string, unknown> | string | null;
};

const REQUIRED_TABLES = [
  "entities",
  "relations",
  "open_loops",
  "episodes",
  "episode_chunks",
  "facts",
  "artifacts",
  "recall_events",
  "recall_items",
  "ingestion_events",
  "ingestion_compactions",
  "memory_promotions",
  "review_records"
] as const;

function nowIso() {
  return new Date().toISOString();
}

function toIso(value?: string | Date | null) {
  if (!value) {
    return nowIso();
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? nowIso() : new Date(parsed).toISOString();
}

function toNumber(value: number | string | null | undefined, fallback = 0) {
  if (typeof value === "number") {
    return value;
  }

  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  return fallback;
}

function normalizeRelatedEntities(
  value: MemoryReference[] | string | null | undefined,
  fallback: MemoryReference[] = []
) {
  if (Array.isArray(value)) {
    return value;
  }

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? (parsed as MemoryReference[]) : fallback;
    } catch {
      return fallback;
    }
  }

  return fallback;
}

function normalizeJsonRecord(
  value: Record<string, unknown> | string | null | undefined
): Record<string, unknown> {
  if (!value) {
    return {};
  }

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }

  return value;
}

function normalizeText(value: unknown) {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function normalizeStringArray(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
}

function sanitizeDatabaseUrl(input: string) {
  try {
    const url = new URL(input);
    const user = url.username ? `${url.username}@` : "";
    const port = url.port ? `:${url.port}` : "";
    return `${url.protocol}//${user}${url.hostname}${port}${url.pathname}`;
  } catch {
    return "postgres://masked";
  }
}

function buildRecallLineageKey(itemType: MemorySearchItem["itemType"], itemId: string) {
  return `${itemType}:${itemId}`;
}

async function loadRecallItemLineages(client: PoolClient, itemRows: RecallItemRow[]) {
  const episodeIds = [...new Set(itemRows.filter((row) => row.item_type === "episode").map((row) => row.item_id))];
  const factIds = [...new Set(itemRows.filter((row) => row.item_type === "fact").map((row) => row.item_id))];
  const lineages = new Map<string, RecallExplainabilityLineage>();

  for (const row of itemRows) {
    const metadata = normalizeJsonRecord(row.metadata);
    const originalEventMetadata = normalizeJsonRecord(
      metadata.originalEventMetadata as Record<string, unknown> | string | null | undefined
    );
    const originalPayload = normalizeJsonRecord(
      metadata.originalPayload as Record<string, unknown> | string | null | undefined
    );
    const traceSource =
      Object.keys(originalEventMetadata).length > 0
        ? originalEventMetadata
        : Object.keys(originalPayload).length > 0
          ? originalPayload
          : metadata;

    const baseLineage: RecallExplainabilityLineage = {
      itemType: row.item_type,
      itemId: row.item_id,
      sourceKind: normalizeText(metadata.sourceKind) ?? normalizeText(metadata.source),
      canonicalTarget: normalizeText(metadata.canonicalTarget),
      canonicalId: normalizeText(metadata.canonicalId),
      originalEventType:
        normalizeText(metadata.originalEventType) ??
        normalizeText(traceSource.eventKind) ??
        normalizeText(traceSource.originalEventType),
      originalSource:
        normalizeText(metadata.originalSource) ??
        normalizeText(traceSource.originalSource) ??
        normalizeText(traceSource.source),
      ingestionEventKey: normalizeText(metadata.ingestionEventKey),
      sourceRef: normalizeText(traceSource.sourceRef),
      taskRef: normalizeText(traceSource.taskRef),
      artifactRefs: normalizeStringArray(traceSource.artifactRefs),
      refPolicy: normalizeText(traceSource.refPolicy),
      stableKey: normalizeText(traceSource.stableKey)
    };

    if (
      baseLineage.sourceKind ||
      baseLineage.canonicalTarget ||
      baseLineage.originalEventType ||
      baseLineage.originalSource ||
      baseLineage.ingestionEventKey ||
      baseLineage.sourceRef ||
      baseLineage.taskRef ||
      (baseLineage.artifactRefs?.length ?? 0) > 0 ||
      baseLineage.refPolicy ||
      baseLineage.stableKey
    ) {
      lineages.set(buildRecallLineageKey(row.item_type, row.item_id), baseLineage);
    }
  }

  if (episodeIds.length > 0) {
    const episodeResult = await client.query<{
      item_id: string;
      metadata: Record<string, unknown> | string | null;
    }>(
      `
        select
          episode_key as item_id,
          metadata
        from episodes
        where episode_key = any($1::text[])
      `,
      [episodeIds]
    );

    for (const row of episodeResult.rows) {
      const metadata = normalizeJsonRecord(row.metadata);
      const existing = lineages.get(buildRecallLineageKey("episode", row.item_id));
      lineages.set(buildRecallLineageKey("episode", row.item_id), {
        itemType: "episode",
        itemId: row.item_id,
        sourceKind: existing?.sourceKind ?? normalizeText(metadata.source),
        canonicalTarget:
          existing?.canonicalTarget ?? normalizeText(metadata.canonicalTarget) ?? "episode",
        canonicalId: existing?.canonicalId ?? normalizeText(metadata.canonicalId) ?? row.item_id,
        originalEventType: existing?.originalEventType ?? normalizeText(metadata.originalEventType),
        originalSource: existing?.originalSource ?? normalizeText(metadata.originalSource),
        ingestionEventKey: existing?.ingestionEventKey ?? normalizeText(metadata.ingestionEventKey),
        sourceRef: existing?.sourceRef ?? null,
        taskRef: existing?.taskRef ?? null,
        artifactRefs: existing?.artifactRefs ?? [],
        refPolicy: existing?.refPolicy ?? null,
        stableKey: existing?.stableKey ?? null
      });
    }
  }

  if (factIds.length > 0) {
    const factResult = await client.query<{
      item_id: string;
      metadata: Record<string, unknown> | string | null;
    }>(
      `
        select
          fact_key as item_id,
          metadata
        from facts
        where fact_key = any($1::text[])
      `,
      [factIds]
    );

    for (const row of factResult.rows) {
      const metadata = normalizeJsonRecord(row.metadata);
      const existing = lineages.get(buildRecallLineageKey("fact", row.item_id));
      lineages.set(buildRecallLineageKey("fact", row.item_id), {
        itemType: "fact",
        itemId: row.item_id,
        sourceKind: existing?.sourceKind ?? normalizeText(metadata.source),
        canonicalTarget:
          existing?.canonicalTarget ?? normalizeText(metadata.canonicalTarget) ?? "fact",
        canonicalId: existing?.canonicalId ?? normalizeText(metadata.canonicalId) ?? row.item_id,
        originalEventType: existing?.originalEventType ?? normalizeText(metadata.originalEventType),
        originalSource: existing?.originalSource ?? normalizeText(metadata.originalSource),
        ingestionEventKey: existing?.ingestionEventKey ?? normalizeText(metadata.ingestionEventKey),
        sourceRef: existing?.sourceRef ?? null,
        taskRef: existing?.taskRef ?? null,
        artifactRefs: existing?.artifactRefs ?? [],
        refPolicy: existing?.refPolicy ?? null,
        stableKey: existing?.stableKey ?? null
      });
    }
  }

  if (episodeIds.length > 0 || factIds.length > 0) {
    const promotionResult = await client.query<{
      promotion_key: string;
      target_type: "episode" | "fact";
      target_id: string;
      decision: string;
      provenance: Record<string, unknown> | string | null;
      comment: string | null;
      decided_by: string | null;
      decided_at: string | null;
      created_at: string;
    }>(
      `
        select
          promotion_key,
          target_type,
          target_id,
          decision,
          provenance,
          comment,
          decided_by,
          decided_at,
          created_at
        from memory_promotions
        where (target_type = 'episode' and target_id = any($1::text[]))
           or (target_type = 'fact' and target_id = any($2::text[]))
      `,
      [episodeIds, factIds]
    );

    for (const row of promotionResult.rows) {
      const key = buildRecallLineageKey(row.target_type, row.target_id);
      const existing = lineages.get(key) ?? {
        itemType: row.target_type,
        itemId: row.target_id
      };
      const normalized = normalizePromotionProvenance(
        {
          promotion_key: row.promotion_key,
          target_type: row.target_type,
          target_id: row.target_id,
          decision: row.decision,
          comment: row.comment,
          decided_by: row.decided_by,
          decided_at: row.decided_at,
          created_at: row.created_at
        },
        normalizeJsonRecord(row.provenance)
      );

      lineages.set(key, {
        ...existing,
        sourceKind: existing.sourceKind ?? normalized.origin.sourceKind,
        canonicalTarget: existing.canonicalTarget ?? normalized.canonical.canonicalTarget,
        canonicalId: existing.canonicalId ?? normalized.canonical.canonicalId,
        originalEventType: existing.originalEventType ?? normalized.origin.originalEventType,
        originalSource: existing.originalSource ?? normalized.origin.originalSource,
        ingestionEventKey: existing.ingestionEventKey ?? normalized.origin.ingestionEventKey,
        promotionKey: row.promotion_key,
        promotionDecision: row.decision,
        promotionReviewSource: normalized.moderation?.source ?? null,
        sourceRef: existing.sourceRef ?? normalized.trace.sourceRef,
        taskRef: existing.taskRef ?? normalized.trace.taskRef,
        artifactRefs:
          existing.artifactRefs && existing.artifactRefs.length > 0
            ? existing.artifactRefs
            : normalized.trace.artifactRefs,
        refPolicy: existing.refPolicy ?? normalized.trace.refPolicy,
        stableKey: existing.stableKey ?? normalized.trace.stableKey
      });
    }
  }

  return [...lineages.values()];
}

function buildEventKey(event: MemoryIngestEvent) {
  return event.idempotencyKey?.trim() || event.eventId;
}

function buildSourceHealth(
  input: {
    lastUpdatedAt: string | null;
    workingCount: number;
    episodicCount: number;
    semanticCount: number;
    archiveCount: number;
    vectorInstalled: boolean;
  }
): MemorySourceHealth[] {
  const { lastUpdatedAt, workingCount, episodicCount, semanticCount, archiveCount, vectorInstalled } =
    input;

  return [
    {
      sourceId: "postgres-working-memory",
      label: "Postgres working store",
      layer: "working",
      status: workingCount > 0 ? "connected" : "partial",
      lastUpdatedAt,
      note:
        workingCount > 0
          ? "当前 open loops 已经进入 Postgres，可直接支撑 agent memory 和全局高亮。"
          : "当前 working layer 已建好表结构，但尚未写入 open loops 数据。"
    },
    {
      sourceId: "postgres-episodic-memory",
      label: "Postgres episodic store",
      layer: "episodic",
      status: episodicCount > 0 ? "connected" : "partial",
      lastUpdatedAt,
      note:
        episodicCount > 0
          ? "近期 episode 已进入 Postgres，可支撑按 agent / entity 的时间切片查询。"
          : "episode 表已就位，但当前还没有实际 episode 数据。"
    },
    {
      sourceId: "postgres-semantic-memory",
      label: "Postgres semantic store",
      layer: "semantic",
      status: semanticCount > 0 && vectorInstalled ? "connected" : "partial",
      lastUpdatedAt,
      note:
        semanticCount > 0
          ? vectorInstalled
            ? "facts 已进入 Postgres，且 pgvector 已安装，可继续补语义检索。"
            : "facts 已写入 Postgres，但 pgvector 尚未安装，当前仍以结构化和关键词检索为主。"
          : "semantic layer 表结构已就位，但还没有事实数据。"
    },
    {
      sourceId: "postgres-archive-memory",
      label: "Postgres artifact index",
      layer: "archive",
      status: archiveCount > 0 ? "connected" : "partial",
      lastUpdatedAt,
      note:
        archiveCount > 0
          ? "artifact 索引已可读，后续可继续扩展到媒体和长文指针。"
          : "artifact 表已创建，但尚未接入实际冷记忆索引。"
    }
  ];
}

function scoreSearchItem(item: MemorySearchItem, query: string) {
  const normalizedQuery = query.trim().toLowerCase();

  if (!normalizedQuery) {
    return item.score;
  }

  const haystack = `${item.title} ${item.summary} ${item.relatedEntities
    .map((entity) => `${entity.entityType} ${entity.entityId} ${entity.label}`)
    .join(" ")}`.toLowerCase();

  if (haystack.includes(normalizedQuery)) {
    return Math.min(0.99, item.score + 0.1);
  }

  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  const matches = tokens.filter((token) => haystack.includes(token)).length;

  if (matches === 0) {
    return 0;
  }

  return Math.min(0.95, item.score * 0.7 + (matches / tokens.length) * 0.25);
}

async function queryRequiredTableState(client: PoolClient) {
  const [tableRows, extensionRows] = await Promise.all([
    client.query<{ table_name: string }>(
      `
        select table_name
        from information_schema.tables
        where table_schema = 'public'
          and table_name = any($1::text[])
      `,
      [REQUIRED_TABLES]
    ),
    client.query<{ extname: string }>(
      `
        select extname
        from pg_extension
        where extname in ('vector', 'pgcrypto')
      `
    )
  ]);

  const installedTables = new Set(tableRows.rows.map((row) => row.table_name));
  const extensions = new Set(extensionRows.rows.map((row) => row.extname));

  return {
    missingTables: REQUIRED_TABLES.filter((tableName) => !installedTables.has(tableName)),
    vectorInstalled: extensions.has("vector"),
    pgcryptoInstalled: extensions.has("pgcrypto")
  };
}

async function upsertEntityReference(
  client: PoolClient,
  reference: MemoryReference,
  options?: {
    summary?: string | null;
    source?: string;
  }
) {
  const result = await client.query<{ id: string }>(
    `
      insert into entities (
        entity_type,
        entity_id,
        label,
        summary,
        metadata,
        last_indexed_at,
        updated_at
      )
      values ($1, $2, $3, $4, $5::jsonb, now(), now())
      on conflict (entity_type, entity_id)
      do update
      set
        label = excluded.label,
        summary = coalesce(excluded.summary, entities.summary),
        metadata = entities.metadata || excluded.metadata,
        last_indexed_at = greatest(
          coalesce(entities.last_indexed_at, to_timestamp(0)),
          excluded.last_indexed_at
        ),
        updated_at = now()
      returning id
    `,
    [
      reference.entityType,
      reference.entityId,
      reference.label,
      options?.summary ?? null,
      JSON.stringify({
        lastSource: options?.source ?? "memory_ingest"
      })
    ]
  );

  return result.rows[0]?.id ?? null;
}

async function queryEntityByScope(
  client: PoolClient,
  entityType: MemoryScopeType,
  entityId: string
) {
  const result = await client.query<EntityRow>(
    `
      select id, entity_type, entity_id, label, summary, last_indexed_at
      from entities
      where entity_type = $1
        and entity_id = $2
      limit 1
    `,
    [entityType, entityId]
  );

  return result.rows[0] ?? null;
}

async function queryOpenLoops(client: PoolClient, scopeEntityUid: string, limit: number) {
  const result = await client.query<OpenLoopRow>(
    `
      select
        loop_key,
        title,
        status,
        tone,
        owner,
        updated_at,
        next_action,
        related_entities
      from open_loops
      where scope_entity_uid = $1
      order by
        case status
          when 'blocked' then 0
          when 'watch' then 1
          else 2
        end,
        updated_at desc
      limit $2
    `,
    [scopeEntityUid, limit]
  );

  return result.rows;
}

async function queryEpisodes(client: PoolClient, scopeEntityUid: string, limit: number) {
  const result = await client.query<EpisodeRow>(
    `
      select
        episode_key,
        kind,
        title,
        summary,
        tone,
        occurred_at,
        source_layer,
        related_entities
      from episodes
      where scope_entity_uid = $1
      order by occurred_at desc
      limit $2
    `,
    [scopeEntityUid, limit]
  );

  return result.rows;
}

async function queryFacts(client: PoolClient, scopeEntityUid: string, limit: number) {
  const result = await client.query<FactRow>(
    `
      select
        fact_key,
        title,
        summary,
        confidence,
        source_layer,
        updated_at,
        related_entities
      from facts
      where scope_entity_uid = $1
      order by confidence desc, updated_at desc
      limit $2
    `,
    [scopeEntityUid, limit]
  );

  return result.rows;
}

async function queryRecallPreviews(client: PoolClient, scopeEntityUid: string, limit: number) {
  const result = await client.query<RecallPreviewRow>(
    `
      select
        recall_key,
        title,
        summary,
        selected_count,
        created_at
      from recall_events
      where scope_entity_uid = $1
      order by created_at desc
      limit $2
    `,
    [scopeEntityUid, limit]
  );

  return result.rows;
}

function mapOpenLoop(row: OpenLoopRow, fallbackEntity: MemoryReference): MemoryOpenLoop {
  return {
    id: row.loop_key,
    title: row.title,
    status: row.status,
    tone: row.tone,
    owner: row.owner,
    updatedAt: toIso(row.updated_at),
    nextAction: row.next_action,
    relatedEntities: normalizeRelatedEntities(row.related_entities, [fallbackEntity])
  };
}

function mapEpisode(row: EpisodeRow, fallbackEntity: MemoryReference): MemoryEpisode {
  return {
    id: row.episode_key,
    kind: row.kind,
    title: row.title,
    summary: row.summary,
    tone: row.tone,
    occurredAt: toIso(row.occurred_at),
    sourceLayer: row.source_layer,
    relatedEntities: normalizeRelatedEntities(row.related_entities, [fallbackEntity])
  };
}

function mapFact(row: FactRow, fallbackEntity: MemoryReference): MemoryFact {
  return {
    id: row.fact_key,
    title: row.title,
    summary: row.summary,
    confidence: toNumber(row.confidence),
    sourceLayer: row.source_layer,
    updatedAt: toIso(row.updated_at),
    relatedEntities: normalizeRelatedEntities(row.related_entities, [fallbackEntity])
  };
}

function mapRecallPreview(row: RecallPreviewRow): MemoryRecallPreview {
  return {
    recallId: row.recall_key,
    title: row.title,
    summary: row.summary,
    selectedCount: Math.max(0, Math.floor(toNumber(row.selected_count))),
    createdAt: toIso(row.created_at)
  };
}

async function queryScopeBundle(
  client: PoolClient,
  entityType: MemoryScopeType,
  entityId: string,
  options?: {
    loopLimit?: number;
    episodeLimit?: number;
    factLimit?: number;
    recallLimit?: number;
    vectorInstalled?: boolean;
    archiveCount?: number;
  }
) {
  const entity = await queryEntityByScope(client, entityType, entityId);

  if (!entity) {
    return null;
  }

  const fallbackReference: MemoryReference = {
    entityType: entity.entity_type,
    entityId: entity.entity_id,
    label: entity.label
  };

  const [loopRows, episodeRows, factRows, recallRows] = await Promise.all([
    queryOpenLoops(client, entity.id, options?.loopLimit ?? 4),
    queryEpisodes(client, entity.id, options?.episodeLimit ?? 5),
    queryFacts(client, entity.id, options?.factLimit ?? 5),
    queryRecallPreviews(client, entity.id, options?.recallLimit ?? 5)
  ]);

  const openLoops = loopRows.map((row) => mapOpenLoop(row, fallbackReference));
  const recentEpisodes = episodeRows.map((row) => mapEpisode(row, fallbackReference));
  const stableFacts = factRows.map((row) => mapFact(row, fallbackReference));
  const recentRecalls = recallRows.map((row) => mapRecallPreview(row));

  const timestamps = [
    entity.last_indexed_at,
    ...openLoops.map((item) => item.updatedAt),
    ...recentEpisodes.map((item) => item.occurredAt),
    ...stableFacts.map((item) => item.updatedAt),
    ...recentRecalls.map((item) => item.createdAt)
  ].filter(Boolean) as string[];

  const lastIndexedAt = timestamps.length
    ? timestamps
        .map((value) => Date.parse(value))
        .filter((value) => !Number.isNaN(value))
        .sort((left, right) => right - left)
        .map((value) => new Date(value).toISOString())[0] ?? null
    : null;

  const sourceHealth = buildSourceHealth({
    lastUpdatedAt: lastIndexedAt,
    workingCount: openLoops.length,
    episodicCount: recentEpisodes.length,
    semanticCount: stableFacts.length,
    archiveCount: options?.archiveCount ?? 0,
    vectorInstalled: options?.vectorInstalled ?? false
  });

  return {
    entity,
    fallbackReference,
    openLoops,
    recentEpisodes,
    stableFacts,
    recentRecalls,
    lastIndexedAt,
    sourceHealth
  };
}

export function createPostgresMemoryHubProvider(
  options: PostgresMemoryHubProviderOptions
): MemoryHubProvider {
  const pool = new Pool({
    connectionString: options.databaseUrl,
    max: Number.parseInt(process.env.MEMORY_HUB_PG_POOL_MAX ?? "10", 10),
    application_name: "openclaw-memory-hub"
  });
  const endpoint = sanitizeDatabaseUrl(options.databaseUrl);

  return {
    providerId: "postgres",
    async getHealth() {
      const checkedAt = nowIso();
      const probes: MemoryHealth["probes"] = [];
      let status: MemoryHealth["status"] = "connected";

      try {
        const pingStartedAt = Date.now();
        const client = await pool.connect();

        try {
          await client.query("select 1");
          probes.push({
            probeId: "postgres_ping",
            label: "Postgres connectivity",
            status: "connected",
            detail: "数据库连接已建立，Memory Hub 可以访问 Postgres。",
            checkedAt,
            latencyMs: Date.now() - pingStartedAt,
            target: endpoint
          });

          const state = await queryRequiredTableState(client);

          probes.push({
            probeId: "required_tables",
            label: "Required tables",
            status: state.missingTables.length === 0 ? "connected" : "partial",
            detail:
              state.missingTables.length === 0
                ? "核心表结构已完整可用。"
                : `以下表尚未创建：${state.missingTables.join(", ")}。`,
            checkedAt,
            latencyMs: 0,
            target: "public schema"
          });

          probes.push({
            probeId: "vector_extension",
            label: "pgvector extension",
            status: state.vectorInstalled ? "connected" : "partial",
            detail: state.vectorInstalled
              ? "pgvector 已安装，后续可以直接扩展语义召回。"
              : "pgvector 尚未安装，当前只能先使用结构化与关键词检索。",
            checkedAt,
            latencyMs: 0,
            target: "extension:vector"
          });

          probes.push({
            probeId: "pgcrypto_extension",
            label: "pgcrypto extension",
            status: state.pgcryptoInstalled ? "connected" : "partial",
            detail: state.pgcryptoInstalled
              ? "pgcrypto 已安装，可使用 gen_random_uuid() 生成主键。"
              : "pgcrypto 尚未安装，初始化 SQL 可能无法完整执行。",
            checkedAt,
            latencyMs: 0,
            target: "extension:pgcrypto"
          });

          if (state.missingTables.length > 0 || !state.vectorInstalled || !state.pgcryptoInstalled) {
            status = "partial";
          }
        } finally {
          client.release();
        }
      } catch (error) {
        status = "not_connected";
        probes.push({
          probeId: "postgres_ping",
          label: "Postgres connectivity",
          status: "not_connected",
          detail:
            error instanceof Error
              ? error.message
              : "未能连接到 Postgres。",
          checkedAt,
          latencyMs: null,
          target: endpoint
        });
      }

      return MemoryHealthSchema.parse({
        providerMode: "remote_hub",
        status,
        checkedAt,
        endpoint,
        note:
          status === "connected"
            ? "Memory Hub 当前已接入 Postgres warm memory store。"
            : status === "partial"
              ? "Postgres 已可达，但 schema 或扩展尚未完全就位。"
              : "Postgres 当前不可达，Memory Hub 无法提供真实 warm memory。",
        probes
      });
    },
    async getOverview() {
      const client = await pool.connect();

      try {
        const tableState = await queryRequiredTableState(client);
        const countsResult = await client.query<{
          agents_with_memory: number | string;
          open_loops: number | string;
          episodes: number | string;
          facts: number | string;
          recalls: number | string;
          artifacts: number | string;
          last_updated_at: string | null;
        }>(
          `
            select
              (select count(*) from entities where entity_type = 'agent') as agents_with_memory,
              (select count(*) from open_loops) as open_loops,
              (select count(*) from episodes) as episodes,
              (select count(*) from facts) as facts,
              (select count(*) from recall_events) as recalls,
              (select count(*) from artifacts) as artifacts,
              (
                select max(ts)
                from (
                  select max(last_indexed_at) as ts from entities
                  union all
                  select max(updated_at) as ts from open_loops
                  union all
                  select max(occurred_at) as ts from episodes
                  union all
                  select max(updated_at) as ts from facts
                  union all
                  select max(updated_at) as ts from artifacts
                  union all
                  select max(created_at) as ts from recall_events
                ) timestamps
              ) as last_updated_at
          `
        );

        const countsRow = countsResult.rows[0];
        const lastUpdatedAt = countsRow?.last_updated_at ? toIso(countsRow.last_updated_at) : null;
        const counts = {
          agentsWithMemory: Math.floor(toNumber(countsRow?.agents_with_memory)),
          openLoops: Math.floor(toNumber(countsRow?.open_loops)),
          episodes: Math.floor(toNumber(countsRow?.episodes)),
          facts: Math.floor(toNumber(countsRow?.facts)),
          recalls: Math.floor(toNumber(countsRow?.recalls))
        };

        const highlightsResult = await client.query<{
          loop_key: string;
          title: string;
          tone: MemoryOpenLoop["tone"];
          next_action: string;
          entity_type: MemoryScopeType | null;
          entity_id: string | null;
        }>(
          `
            select
              loops.loop_key,
              loops.title,
              loops.tone,
              loops.next_action,
              entities.entity_type,
              entities.entity_id
            from open_loops loops
            left join entities on entities.id = loops.scope_entity_uid
            order by
              case loops.status
                when 'blocked' then 0
                when 'watch' then 1
                else 2
              end,
              loops.updated_at desc
            limit 4
          `
        );

        return MemoryOverviewSchema.parse({
          providerMode: "remote_hub",
          status:
            tableState.missingTables.length === 0 && tableState.vectorInstalled
              ? "connected"
              : "partial",
          counts,
          sourceHealth: buildSourceHealth({
            lastUpdatedAt,
            workingCount: counts.openLoops,
            episodicCount: counts.episodes,
            semanticCount: counts.facts,
            archiveCount: Math.floor(toNumber(countsRow?.artifacts)),
            vectorInstalled: tableState.vectorInstalled
          }),
          highlights: highlightsResult.rows.map((row) => ({
            id: `highlight_${row.loop_key}`,
            tone: row.tone,
            title: row.title,
            detail: row.next_action,
            actionLabel: row.entity_type && row.entity_id ? "打开关联记忆" : undefined,
            actionTarget:
              row.entity_type === "agent" && row.entity_id
                ? `/agents/${row.entity_id}#memory`
                : row.entity_type === "session" && row.entity_id
                  ? `/chat?sessionId=${row.entity_id}`
                  : undefined
          }))
        });
      } finally {
        client.release();
      }
    },
    async listPendingPromotions(input = {}) {
      const items = await queryPendingPromotions(pool, {
        ...(input.limit ? { limit: input.limit } : {}),
        ...(input.targetType?.trim() ? { targetType: input.targetType.trim() } : {})
      });

      const note =
        items.length > 0
          ? `当前有 ${items.length} 条 pending promotions，建议尽快做人工审核。`
          : "当前没有待审核的 promotions。";

      return MemoryPromotionListDataSchema.parse({
        providerMode: "remote_hub",
        status: "connected",
        note,
        items
      });
    },
    async listReviewedPromotions(input = {}) {
      const items = await queryReviewedPromotions(pool, {
        ...(input.limit ? { limit: input.limit } : {}),
        ...(input.targetType?.trim() ? { targetType: input.targetType.trim() } : {}),
        ...(input.decision ? { decision: input.decision } : {})
      });

      const note =
        items.length > 0
          ? `当前有 ${items.length} 条已审核 promotions，可用于回看治理决策。`
          : "当前没有可展示的 reviewed promotions。";

      return MemoryPromotionListDataSchema.parse({
        providerMode: "remote_hub",
        status: "connected",
        note,
        items
      });
    },
    async getPromotionDetail(promotionKey: string) {
      const detail = await getPromotionDetail(pool, promotionKey);
      return detail ? MemoryPromotionDetailSchema.parse(detail) : null;
    },
    async reviewPromotion(input: {
      promotionKey: string;
      decision: MemoryPromotionDecision;
      actor: string;
      comment?: string;
      reviewSource?: string;
    }) {
      const result = await reviewMemoryPromotion(pool, {
        promotionKey: input.promotionKey,
        decision: input.decision,
        actor: input.actor,
        ...(input.comment?.trim() ? { comment: input.comment.trim() } : {}),
        ...(input.reviewSource?.trim()
          ? { reviewSource: input.reviewSource.trim() }
          : {})
      });

      return MemoryPromotionReviewResultSchema.parse(result);
    },
    async createReviewRecord(input: MemoryReviewRecordSaveCommand): Promise<MemoryReviewRecord> {
      return insertReviewRecord(pool, input);
    },
    async listReviewRecords(input: ReviewRecordListOptions = {}): Promise<MemoryReviewListData> {
      return queryReviewRecords(pool, input);
    },
    async getReviewRecord(reviewId: string): Promise<MemoryReviewRecord | null> {
      return queryReviewRecord(pool, reviewId);
    },
    async getAgentMemory(agentId: string) {
      const client = await pool.connect();

      try {
        const [tableState, artifactCountResult] = await Promise.all([
          queryRequiredTableState(client),
          client.query<{ artifacts: number | string }>(
            `select count(*) as artifacts from artifacts`
          )
        ]);
        const bundle = await queryScopeBundle(client, "agent", agentId, {
          vectorInstalled: tableState.vectorInstalled,
          archiveCount: Math.floor(toNumber(artifactCountResult.rows[0]?.artifacts))
        });

        if (!bundle) {
          return null;
        }

        return AgentMemoryViewSchema.parse({
          agentId: bundle.entity.entity_id,
          name: bundle.entity.label,
          sourceStatus: "connected",
          workingSummary:
            bundle.entity.summary ??
            bundle.openLoops[0]?.nextAction ??
            bundle.recentEpisodes[0]?.summary ??
            `${bundle.entity.label} 当前还没有可用的 working summary。`,
          lastIndexedAt: bundle.lastIndexedAt,
          openLoops: bundle.openLoops,
          recentEpisodes: bundle.recentEpisodes,
          stableFacts: bundle.stableFacts,
          recentRecalls: bundle.recentRecalls,
          sourceHealth: bundle.sourceHealth
        });
      } finally {
        client.release();
      }
    },
    async getAgentEpisodes(agentId: string) {
      const client = await pool.connect();

      try {
        const bundle = await queryScopeBundle(client, "agent", agentId, {
          loopLimit: 0,
          factLimit: 0,
          recallLimit: 0
        });

        if (!bundle) {
          return null;
        }

        return MemoryEpisodeListDataSchema.parse({
          agentId,
          items: bundle.recentEpisodes
        });
      } finally {
        client.release();
      }
    },
    async getEntityMemory(entityType: MemoryScopeType, entityId: string) {
      const client = await pool.connect();

      try {
        const [tableState, artifactCountResult] = await Promise.all([
          queryRequiredTableState(client),
          client.query<{ artifacts: number | string }>(
            `select count(*) as artifacts from artifacts`
          )
        ]);
        const bundle = await queryScopeBundle(client, entityType, entityId, {
          recallLimit: 0,
          vectorInstalled: tableState.vectorInstalled,
          archiveCount: Math.floor(toNumber(artifactCountResult.rows[0]?.artifacts))
        });

        if (!bundle) {
          return null;
        }

        return EntityMemoryViewSchema.parse({
          entityType: bundle.entity.entity_type,
          entityId: bundle.entity.entity_id,
          title: bundle.entity.label,
          summary:
            bundle.entity.summary ??
            bundle.recentEpisodes[0]?.summary ??
            bundle.stableFacts[0]?.summary ??
            `${bundle.entity.label} 当前还没有可读摘要。`,
          sourceStatus: "connected",
          lastIndexedAt: bundle.lastIndexedAt,
          recentEpisodes: bundle.recentEpisodes,
          stableFacts: bundle.stableFacts,
          relatedEntities: [bundle.fallbackReference],
          sourceHealth: bundle.sourceHealth
        });
      } finally {
        client.release();
      }
    },
    async ingestEvents(events: MemoryIngestEvent[]) {
      const client = await pool.connect();
      let inserted = 0;

      try {
        await client.query("begin");

        for (const event of events) {
          const scopeEntityUid = await upsertEntityReference(client, event.scope, {
            summary: event.summary,
            source: event.source
          });

          for (const reference of event.relatedEntities) {
            await upsertEntityReference(client, reference, {
              source: event.source
            });
          }

          const result = await client.query<{ id: string }>(
            `
              insert into ingestion_events (
                event_key,
                event_type,
                source,
                scope_entity_uid,
                scope_entity_type,
                scope_entity_id,
                scope_label,
                title,
                summary,
                occurred_at,
                related_entities,
                tags,
                payload,
                metadata
              )
              values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12::jsonb, $13::jsonb, $14::jsonb)
              on conflict (event_key) do nothing
              returning id
            `,
            [
              buildEventKey(event),
              event.eventType,
              event.source,
              scopeEntityUid,
              event.scope.entityType,
              event.scope.entityId,
              event.scope.label,
              event.title,
              event.summary,
              event.occurredAt,
              JSON.stringify(event.relatedEntities),
              JSON.stringify(event.tags),
              JSON.stringify(event.payload),
              JSON.stringify({
                eventId: event.eventId,
                idempotencyKey: event.idempotencyKey ?? null
              })
            ]
          );

          if (result.rows[0]?.id) {
            inserted += 1;
          }
        }

        await client.query("commit");

        return MemoryIngestResultSchema.parse({
          providerId: "postgres",
          accepted: events.length,
          inserted,
          duplicateCount: events.length - inserted,
          storedAt: nowIso(),
          warnings: [
            "当前 ingest API 先写入 ingestion journal；后续 compaction 和 promotion 会再把事件映射到 canonical memory。"
          ]
        });
      } catch (error) {
        await client.query("rollback");
        throw error;
      } finally {
        client.release();
      }
    },
    async compactIngestionEvents(input = {}) {
      return compactIngestionEvents(pool, {
        ...(input.actor ? { actor: input.actor } : {}),
        ...(input.eventKeys?.length ? { eventKeys: input.eventKeys } : {}),
        ...(input.limit ? { limit: input.limit } : {})
      });
    },
    async search(query: string) {
      const client = await pool.connect();
      const normalizedQuery = query.trim().toLowerCase();
      const pattern = `%${normalizedQuery}%`;

      try {
        const [openLoopRows, episodeRows, factRows, artifactRows] = await Promise.all([
          client.query<OpenLoopRow>(
            normalizedQuery
              ? `
                  select loop_key, title, status, tone, owner, updated_at, next_action, related_entities
                  from open_loops
                  where lower(title || ' ' || coalesce(next_action, '') || ' ' || coalesce(owner, '')) like $1
                  order by updated_at desc
                  limit 6
                `
              : `
                  select loop_key, title, status, tone, owner, updated_at, next_action, related_entities
                  from open_loops
                  order by
                    case status
                      when 'blocked' then 0
                      when 'watch' then 1
                      else 2
                    end,
                    updated_at desc
                  limit 4
                `,
            normalizedQuery ? [pattern] : []
          ),
          client.query<EpisodeRow>(
            normalizedQuery
              ? `
                  select episode_key, kind, title, summary, tone, occurred_at, source_layer, related_entities
                  from episodes
                  where lower(title || ' ' || coalesce(summary, '')) like $1
                  order by occurred_at desc
                  limit 6
                `
              : `
                  select episode_key, kind, title, summary, tone, occurred_at, source_layer, related_entities
                  from episodes
                  order by occurred_at desc
                  limit 4
                `,
            normalizedQuery ? [pattern] : []
          ),
          client.query<FactRow>(
            normalizedQuery
              ? `
                  select fact_key, title, summary, confidence, source_layer, updated_at, related_entities
                  from facts
                  where lower(title || ' ' || coalesce(summary, '')) like $1
                  order by confidence desc, updated_at desc
                  limit 6
                `
              : `
                  select fact_key, title, summary, confidence, source_layer, updated_at, related_entities
                  from facts
                  order by confidence desc, updated_at desc
                  limit 4
                `,
            normalizedQuery ? [pattern] : []
          ),
          client.query<{
            artifact_key: string;
            title: string;
            summary: string;
            updated_at: string;
            related_entities: MemoryReference[] | null;
          }>(
            normalizedQuery
              ? `
                  select artifact_key, title, summary, updated_at, related_entities
                  from artifacts
                  where lower(title || ' ' || coalesce(summary, '')) like $1
                  order by updated_at desc
                  limit 4
                `
              : `
                  select artifact_key, title, summary, updated_at, related_entities
                  from artifacts
                  order by updated_at desc
                  limit 2
                `,
            normalizedQuery ? [pattern] : []
          )
        ]);

        const items: MemorySearchItem[] = [
          ...openLoopRows.rows.map((row) => ({
            itemId: row.loop_key,
            itemType: "open_loop" as const,
            title: row.title,
            summary: row.next_action,
            score: row.status === "blocked" ? 0.9 : row.status === "watch" ? 0.84 : 0.78,
            layer: "working" as const,
            sourceLabel: "Postgres working memory",
            updatedAt: toIso(row.updated_at),
            relatedEntities: normalizeRelatedEntities(row.related_entities),
            actionTarget:
              normalizeRelatedEntities(row.related_entities)[0]?.entityType === "agent"
                ? `/agents/${normalizeRelatedEntities(row.related_entities)[0]?.entityId}#memory`
                : undefined
          })),
          ...episodeRows.rows.map((row) => ({
            itemId: row.episode_key,
            itemType: "episode" as const,
            title: row.title,
            summary: row.summary,
            score: row.kind === "incident" ? 0.86 : 0.8,
            layer: row.source_layer,
            sourceLabel: "Postgres episodic store",
            updatedAt: toIso(row.occurred_at),
            relatedEntities: normalizeRelatedEntities(row.related_entities),
            actionTarget: (() => {
              const session = normalizeRelatedEntities(row.related_entities).find(
                (entity) => entity.entityType === "session"
              );
              return session ? `/chat?sessionId=${session.entityId}` : undefined;
            })()
          })),
          ...factRows.rows.map((row) => ({
            itemId: row.fact_key,
            itemType: "fact" as const,
            title: row.title,
            summary: row.summary,
            score: toNumber(row.confidence),
            layer: row.source_layer,
            sourceLabel: "Postgres semantic store",
            updatedAt: toIso(row.updated_at),
            relatedEntities: normalizeRelatedEntities(row.related_entities),
            actionTarget:
              normalizeRelatedEntities(row.related_entities)[0]?.entityType === "agent"
                ? `/agents/${normalizeRelatedEntities(row.related_entities)[0]?.entityId}#memory`
                : undefined
          })),
          ...artifactRows.rows.map((row) => ({
            itemId: row.artifact_key,
            itemType: "artifact" as const,
            title: row.title,
            summary: row.summary,
            score: normalizedQuery ? 0.72 : 0.66,
            layer: "archive" as const,
            sourceLabel: "Postgres artifact index",
            updatedAt: toIso(row.updated_at),
            relatedEntities: normalizeRelatedEntities(row.related_entities),
            actionTarget: undefined
          }))
        ]
          .map((item) => ({
            ...item,
            score: scoreSearchItem(item, normalizedQuery)
          }))
          .filter((item) => item.score > 0)
          .sort((left, right) => right.score - left.score)
          .slice(0, 12);

        return MemorySearchDataSchema.parse({
          query,
          items
        });
      } finally {
        client.release();
      }
    },
    async getRecall(recallId: string) {
      const client = await pool.connect();

      try {
        const recallResult = await client.query<RecallDetailRow>(
          `
            select
              recalls.id,
              recalls.recall_key,
              recalls.query,
              recalls.status,
              recalls.created_at,
              recalls.ranking_factors,
              recalls.context_pack,
              entities.entity_type as scope_entity_type,
              entities.entity_id as scope_entity_id,
              entities.label as scope_label
            from recall_events recalls
            left join entities on entities.id = recalls.scope_entity_uid
            where recalls.recall_key = $1
            limit 1
          `,
          [recallId]
        );

        const recallRow = recallResult.rows[0];

        if (!recallRow) {
          return null;
        }

        const itemResult = await client.query<RecallItemRow>(
          `
            select
              item_id,
              item_type,
              title,
              summary,
              score,
              layer,
              source_label,
              updated_at,
              related_entities,
              action_target,
              suppressed,
              metadata
            from recall_items
            where recall_event_id = $1
            order by suppressed asc, rank asc, score desc
          `,
          [recallRow.id]
        );

        const mappedItems = itemResult.rows.map((row) => ({
          itemId: row.item_id,
          itemType: row.item_type,
          title: row.title,
          summary: row.summary,
          score: toNumber(row.score),
          layer: row.layer,
          sourceLabel: row.source_label,
          updatedAt: toIso(row.updated_at),
          relatedEntities: normalizeRelatedEntities(row.related_entities),
          ...(row.action_target ? { actionTarget: row.action_target } : {})
        }));
        const lineages = await loadRecallItemLineages(client, itemResult.rows);

        const detail = MemoryRecallDetailSchema.parse({
          recallId: recallRow.recall_key,
          query: recallRow.query,
          scope: {
            entityType: recallRow.scope_entity_type ?? "system",
            entityId: recallRow.scope_entity_id ?? "system",
            label: recallRow.scope_label ?? "System"
          },
          status: recallRow.status,
          createdAt: toIso(recallRow.created_at),
          rankingFactors: Array.isArray(recallRow.ranking_factors)
            ? recallRow.ranking_factors
            : [],
          selectedItems: mappedItems.filter((item, index) => !itemResult.rows[index]?.suppressed),
          suppressedItems: mappedItems.filter((item, index) => Boolean(itemResult.rows[index]?.suppressed)),
          finalContextPack:
            recallRow.context_pack ?? {
              budgetTokens: 6800,
              includedSections: [],
              omittedNotes: [],
              guidance: "当前 recall 事件没有附带 context pack。"
            }
        });

        return enrichRecallDetail(detail, {
          providerLabel: "Postgres recall",
          lineages
        });
      } finally {
        client.release();
      }
    }
  };
}
