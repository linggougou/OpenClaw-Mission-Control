import { Pool, type PoolClient } from "pg";
import {
  buildCanonicalPromotionProvenance,
  buildPromotionKey,
  DEFAULT_COMPACTOR_VERSION,
  type CanonicalPromotionTarget,
  upsertMemoryPromotion
} from "./canonical-promotion.js";

type BackfillCandidateRow = {
  canonical_target: CanonicalPromotionTarget;
  canonical_id: string;
  metadata: Record<string, unknown> | string | null;
  canonical_title: string;
  canonical_summary: string;
  canonical_created_at: string;
  ingestion_event_key: string | null;
  original_event_type: string | null;
  original_source: string | null;
  compacted_by: string | null;
  compactor_version: string | null;
};

export type MemoryPromotionBackfillOptions = {
  actor?: string;
  target?: CanonicalPromotionTarget;
  limit?: number;
};

export type MemoryPromotionBackfillResult = {
  scanned: number;
  repaired: number;
  skipped: number;
  processedPromotionKeys: string[];
};

const DEFAULT_LIMIT = 200;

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

function deriveEpisodeEventType(canonicalId: string, metadata: Record<string, unknown>) {
  const kind = typeof metadata.kind === "string" ? metadata.kind : null;

  switch (kind) {
    case "session":
      return "session_summary";
    case "decision":
      return "decision";
    case "incident":
      return "issue";
    case "fix":
      return "fix";
    case "handoff":
      return "handoff";
    case "approval":
      return "operator_approval";
    default:
      if (canonicalId.startsWith("ingest_episode_")) {
        return "unknown";
      }
      return "unknown";
  }
}

async function queryBackfillCandidates(
  client: PoolClient,
  options: {
    target?: CanonicalPromotionTarget;
    limit: number;
  }
) {
  const result = await client.query<BackfillCandidateRow>(
    `
      with episode_candidates as (
        select
          'episode'::text as canonical_target,
          episodes.episode_key as canonical_id,
          episodes.metadata,
          episodes.title as canonical_title,
          episodes.summary as canonical_summary,
          episodes.created_at as canonical_created_at,
          episodes.metadata ->> 'ingestionEventKey' as ingestion_event_key,
          coalesce(
            episodes.metadata ->> 'originalEventType',
            events.event_type,
            case episodes.kind
              when 'session' then 'session_summary'
              when 'decision' then 'decision'
              when 'incident' then 'issue'
              when 'fix' then 'fix'
              when 'handoff' then 'handoff'
              when 'approval' then 'operator_approval'
              else null
            end
          ) as original_event_type,
          coalesce(episodes.metadata ->> 'originalSource', events.source) as original_source,
          episodes.metadata ->> 'compactedBy' as compacted_by,
          episodes.metadata ->> 'compactorVersion' as compactor_version
        from episodes
        left join ingestion_events events
          on events.event_key = episodes.metadata ->> 'ingestionEventKey'
        where ($1::text is null or $1 = 'episode')
          and (
            episodes.metadata ->> 'source' = 'ingestion_compactor'
            or episodes.metadata ? 'ingestionEventKey'
            or episodes.metadata ? 'compactorVersion'
          )
          and not exists (
            select 1
            from memory_promotions promotions
            where promotions.target_type = 'episode'
              and promotions.target_id = episodes.episode_key
          )
      ),
      fact_candidates as (
        select
          'fact'::text as canonical_target,
          facts.fact_key as canonical_id,
          facts.metadata,
          facts.title as canonical_title,
          facts.summary as canonical_summary,
          facts.created_at as canonical_created_at,
          facts.metadata ->> 'ingestionEventKey' as ingestion_event_key,
          coalesce(
            facts.metadata ->> 'originalEventType',
            events.event_type,
            'unknown'
          ) as original_event_type,
          coalesce(facts.metadata ->> 'originalSource', events.source) as original_source,
          facts.metadata ->> 'compactedBy' as compacted_by,
          facts.metadata ->> 'compactorVersion' as compactor_version
        from facts
        left join ingestion_events events
          on events.event_key = facts.metadata ->> 'ingestionEventKey'
        where ($1::text is null or $1 = 'fact')
          and (
            facts.metadata ->> 'source' = 'ingestion_compactor'
            or facts.metadata ? 'ingestionEventKey'
            or facts.metadata ? 'compactorVersion'
          )
          and not exists (
            select 1
            from memory_promotions promotions
            where promotions.target_type = 'fact'
              and promotions.target_id = facts.fact_key
          )
      )
      select *
      from (
        select * from episode_candidates
        union all
        select * from fact_candidates
      ) candidates
      order by canonical_created_at asc, canonical_target asc, canonical_id asc
      limit $2
    `,
    [options.target ?? null, options.limit]
  );

  return result.rows;
}

export async function backfillMemoryPromotions(
  pool: Pool,
  options: MemoryPromotionBackfillOptions = {}
): Promise<MemoryPromotionBackfillResult> {
  const client = await pool.connect();
  const actor = options.actor?.trim() || "memory-hub-backfill";
  const limit = options.limit && options.limit > 0 ? options.limit : DEFAULT_LIMIT;

  try {
    await client.query("begin");
    const rows = await queryBackfillCandidates(client, {
      ...(options.target ? { target: options.target } : {}),
      limit
    });

    const result: MemoryPromotionBackfillResult = {
      scanned: rows.length,
      repaired: 0,
      skipped: 0,
      processedPromotionKeys: []
    };

    for (const row of rows) {
      const metadata = normalizeJsonRecord(row.metadata);
      const promotionKey = buildPromotionKey(row.canonical_target, row.canonical_id);
      const originalEventType =
        row.original_event_type ??
        (row.canonical_target === "episode"
          ? deriveEpisodeEventType(row.canonical_id, metadata)
          : "unknown");
      const originalSource = row.original_source ?? "unknown";
      const compactedBy =
        row.compacted_by ??
        (typeof metadata.compactedBy === "string" && metadata.compactedBy.trim().length > 0
          ? metadata.compactedBy
          : actor);
      const compactorVersion =
        row.compactor_version ??
        (typeof metadata.compactorVersion === "string" && metadata.compactorVersion.trim().length > 0
          ? metadata.compactorVersion
          : DEFAULT_COMPACTOR_VERSION);

      await upsertMemoryPromotion(client, {
        promotionKey,
        targetType: row.canonical_target,
        targetId: row.canonical_id,
        provenance: buildCanonicalPromotionProvenance({
          canonicalTarget: row.canonical_target,
          canonicalId: row.canonical_id,
          originalEventType,
          originalSource,
          compactedBy,
          compactorVersion,
          ingestionEventKey: row.ingestion_event_key,
          extra: {
            ...metadata,
            source: "memory_promotion_backfill",
            repairedAt: new Date().toISOString(),
            repairedBy: actor,
            repairReason: "missing_memory_promotion",
            canonicalTitle: row.canonical_title,
            canonicalSummary: row.canonical_summary
          }
        })
      });

      result.repaired += 1;
      result.processedPromotionKeys.push(promotionKey);
    }

    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
