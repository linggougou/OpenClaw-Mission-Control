import type {
  MemoryIngestEventType,
  MemoryReference,
  MemoryScopeType,
  Tone
} from "@openclaw-mission-control/shared";
import { Pool, type PoolClient } from "pg";
import {
  buildCanonicalPromotionProvenance,
  buildPromotionKey,
  DEFAULT_COMPACTOR_VERSION,
  upsertMemoryPromotion
} from "./canonical-promotion.js";

const DEFAULT_LIMIT = 50;

type IngestionEventRow = {
  id: string;
  event_key: string;
  event_type: MemoryIngestEventType;
  source: string;
  scope_entity_uid: string | null;
  scope_entity_type: MemoryScopeType;
  scope_entity_id: string;
  scope_label: string;
  title: string;
  summary: string;
  occurred_at: string;
  related_entities: MemoryReference[] | string | null;
  tags: string[] | string | null;
  payload: Record<string, unknown> | string | null;
  metadata: Record<string, unknown> | string | null;
};

type EntityRow = {
  id: string;
};

type CompactionStatus = "compacted" | "skipped";

export type IngestionCompactionOptions = {
  actor?: string;
  eventKey?: string;
  eventKeys?: string[];
  limit?: number;
};

export type IngestionCompactionResult = {
  scanned: number;
  compacted: number;
  skipped: number;
  generatedEpisodes: number;
  generatedFacts: number;
  generatedRelations: number;
  generatedPromotions: number;
  processedEventKeys: string[];
};

type FactSpec = {
  title: string;
  summary: string;
  confidence: number;
};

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

function normalizeStringArray(value: string[] | string | null | undefined) {
  if (Array.isArray(value)) {
    return value.filter((item) => typeof item === "string" && item.trim().length > 0);
  }

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed)
        ? parsed.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        : [];
    } catch {
      return [];
    }
  }

  return [];
}

function normalizeRelatedEntities(value: MemoryReference[] | string | null | undefined) {
  if (Array.isArray(value)) {
    return value;
  }

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? (parsed as MemoryReference[]) : [];
    } catch {
      return [];
    }
  }

  return [];
}

function dedupeReferences(references: MemoryReference[]) {
  const seen = new Set<string>();
  const result: MemoryReference[] = [];

  for (const reference of references) {
    const key = `${reference.entityType}:${reference.entityId}`;

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    result.push(reference);
  }

  return result;
}

function mapEpisodeKind(eventType: MemoryIngestEventType) {
  switch (eventType) {
    case "session_summary":
      return "session";
    case "decision":
      return "decision";
    case "issue":
      return "incident";
    case "fix":
      return "fix";
    case "handoff":
      return "handoff";
    case "operator_approval":
      return "approval";
    default:
      return null;
  }
}

function mapTone(eventType: MemoryIngestEventType, summary: string) {
  const normalized = summary.toLowerCase();

  if (eventType === "issue") {
    return "rust";
  }

  if (eventType === "fix") {
    return "teal";
  }

  if (eventType === "handoff" || eventType === "task_state_change" || eventType === "operator_restart") {
    return "amber";
  }

  if (eventType === "operator_rollback") {
    return "rust";
  }

  if (eventType === "operator_approval") {
    return "mint";
  }

  if (eventType === "operator_validation") {
    return normalized.includes("fail") || normalized.includes("error") ? "rust" : "teal";
  }

  if (eventType === "decision") {
    return "mint";
  }

  if (eventType === "operator_annotation") {
    return "dark";
  }

  return "teal";
}

function buildPayloadHints(payload: Record<string, unknown>) {
  const pairs: string[] = [];
  const fromState = typeof payload.fromState === "string" ? payload.fromState : null;
  const toState = typeof payload.toState === "string" ? payload.toState : null;

  if (fromState || toState) {
    pairs.push(`state ${fromState ?? "unknown"} -> ${toState ?? "unknown"}`);
  }

  const scalarKeys = [
    "state",
    "status",
    "result",
    "verdict",
    "operationId",
    "sessionId",
    "revisionId",
    "reason"
  ] as const;

  for (const key of scalarKeys) {
    const value = payload[key];

    if (typeof value === "string" && value.trim().length > 0) {
      pairs.push(`${key}=${value.trim()}`);
      continue;
    }

    if (typeof value === "number" || typeof value === "boolean") {
      pairs.push(`${key}=${String(value)}`);
    }
  }

  return pairs.length > 0 ? pairs.join("; ") : null;
}

function buildFactSpec(row: IngestionEventRow): FactSpec | null {
  const payload = normalizeJsonRecord(row.payload);
  const detail = buildPayloadHints(payload);
  const summary = detail ? `${row.summary} (${detail})` : row.summary;

  switch (row.event_type) {
    case "decision":
      return {
        title: row.title,
        summary,
        confidence: 0.9
      };
    case "issue":
      return {
        title: row.title,
        summary,
        confidence: 0.78
      };
    case "fix":
      return {
        title: row.title,
        summary,
        confidence: 0.84
      };
    case "task_state_change":
      return {
        title: row.title,
        summary,
        confidence: 0.74
      };
    case "operator_apply":
    case "operator_restart":
    case "operator_rollback":
    case "operator_validation":
    case "operator_approval":
      return {
        title: row.title,
        summary,
        confidence: 0.86
      };
    case "operator_annotation":
      return {
        title: row.title,
        summary,
        confidence: 0.72
      };
    default:
      return null;
  }
}

function buildEpisodeKey(eventKey: string) {
  return `ingest_episode_${eventKey}`;
}

function buildFactKey(eventKey: string) {
  return `ingest_fact_${eventKey}`;
}

function buildBaseMetadata(row: IngestionEventRow, actor: string) {
  return {
    source: "ingestion_compactor",
    compactedBy: actor,
    compactorVersion: DEFAULT_COMPACTOR_VERSION,
    compactedAt: nowIso(),
    ingestionEventKey: row.event_key,
    ingestionEventId: row.id,
    originalEventType: row.event_type,
    originalSource: row.source,
    originalOccurredAt: toIso(row.occurred_at),
    originalEventMetadata: normalizeJsonRecord(row.metadata),
    originalPayload: normalizeJsonRecord(row.payload),
    tags: normalizeStringArray(row.tags)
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
  const result = await client.query<EntityRow>(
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
        lastSource: options?.source ?? "ingestion_compactor"
      })
    ]
  );

  return result.rows[0]?.id ?? null;
}

async function insertMentionRelation(
  client: PoolClient,
  input: {
    subjectEntityUid: string;
    objectEntityUid: string;
    eventKey: string;
    actor: string;
    eventType: MemoryIngestEventType;
  }
) {
  const result = await client.query<{ inserted: number }>(
    `
      insert into relations (
        subject_entity_uid,
        predicate,
        object_entity_uid,
        weight,
        metadata,
        updated_at
      )
      select
        $1,
        'MENTIONS',
        $2,
        0.72,
        $3::jsonb,
        now()
      where not exists (
        select 1
        from relations
        where subject_entity_uid = $1
          and predicate = 'MENTIONS'
          and object_entity_uid = $2
          and metadata ->> 'ingestionEventKey' = $4
      )
      returning 1 as inserted
    `,
    [
      input.subjectEntityUid,
      input.objectEntityUid,
      JSON.stringify({
        source: "ingestion_compactor",
        compactedBy: input.actor,
        compactorVersion: DEFAULT_COMPACTOR_VERSION,
        ingestionEventKey: input.eventKey,
        originalEventType: input.eventType
      }),
      input.eventKey
    ]
  );

  return (result.rowCount ?? 0) > 0;
}

async function upsertEpisode(
  client: PoolClient,
  input: {
    episodeKey: string;
    scopeEntityUid: string;
    kind: "session" | "decision" | "incident" | "fix" | "handoff" | "approval";
    title: string;
    summary: string;
    tone: Tone;
    occurredAt: string;
    relatedEntities: MemoryReference[];
    metadata: Record<string, unknown>;
  }
) {
  await client.query(
    `
      insert into episodes (
        episode_key,
        scope_entity_uid,
        kind,
        title,
        summary,
        tone,
        source_layer,
        occurred_at,
        related_entities,
        metadata
      )
      values ($1, $2, $3, $4, $5, $6, 'episodic', $7, $8::jsonb, $9::jsonb)
      on conflict (episode_key)
      do update
      set
        scope_entity_uid = excluded.scope_entity_uid,
        kind = excluded.kind,
        title = excluded.title,
        summary = excluded.summary,
        tone = excluded.tone,
        source_layer = excluded.source_layer,
        occurred_at = excluded.occurred_at,
        related_entities = excluded.related_entities,
        metadata = excluded.metadata
    `,
    [
      input.episodeKey,
      input.scopeEntityUid,
      input.kind,
      input.title,
      input.summary,
      input.tone,
      input.occurredAt,
      JSON.stringify(input.relatedEntities),
      JSON.stringify(input.metadata)
    ]
  );
}

async function upsertFact(
  client: PoolClient,
  input: {
    factKey: string;
    scopeEntityUid: string;
    title: string;
    summary: string;
    confidence: number;
    updatedAt: string;
    relatedEntities: MemoryReference[];
    metadata: Record<string, unknown>;
  }
) {
  await client.query(
    `
      insert into facts (
        fact_key,
        scope_entity_uid,
        title,
        summary,
        confidence,
        source_layer,
        updated_at,
        related_entities,
        metadata
      )
      values ($1, $2, $3, $4, $5, 'semantic', $6, $7::jsonb, $8::jsonb)
      on conflict (fact_key)
      do update
      set
        scope_entity_uid = excluded.scope_entity_uid,
        title = excluded.title,
        summary = excluded.summary,
        confidence = excluded.confidence,
        source_layer = excluded.source_layer,
        updated_at = excluded.updated_at,
        related_entities = excluded.related_entities,
        metadata = excluded.metadata
    `,
    [
      input.factKey,
      input.scopeEntityUid,
      input.title,
      input.summary,
      input.confidence,
      input.updatedAt,
      JSON.stringify(input.relatedEntities),
      JSON.stringify(input.metadata)
    ]
  );
}

async function recordCompaction(
  client: PoolClient,
  input: {
    ingestionEventUid: string;
    eventKey: string;
    status: CompactionStatus;
    episodeKey: string | null;
    factKey: string | null;
    relationCount: number;
    metadata: Record<string, unknown>;
  }
) {
  await client.query(
    `
      insert into ingestion_compactions (
        ingestion_event_uid,
        event_key,
        status,
        episode_key,
        fact_key,
        relation_count,
        metadata,
        compacted_at
      )
      values ($1, $2, $3, $4, $5, $6, $7::jsonb, now())
      on conflict (ingestion_event_uid)
      do update
      set
        event_key = excluded.event_key,
        status = excluded.status,
        episode_key = excluded.episode_key,
        fact_key = excluded.fact_key,
        relation_count = excluded.relation_count,
        metadata = excluded.metadata,
        compacted_at = excluded.compacted_at
    `,
    [
      input.ingestionEventUid,
      input.eventKey,
      input.status,
      input.episodeKey,
      input.factKey,
      input.relationCount,
      JSON.stringify(input.metadata)
    ]
  );
}

async function queryPendingEvents(
  client: PoolClient,
  options: {
    eventKeys?: string[];
    limit: number;
  }
) {
  const result = await client.query<IngestionEventRow>(
    `
      select
        events.id,
        events.event_key,
        events.event_type,
        events.source,
        events.scope_entity_uid,
        events.scope_entity_type,
        events.scope_entity_id,
        events.scope_label,
        events.title,
        events.summary,
        events.occurred_at,
        events.related_entities,
        events.tags,
        events.payload,
        events.metadata
      from ingestion_events events
      where ($1::text[] is null or events.event_key = any($1))
        and not exists (
          select 1
          from ingestion_compactions compactions
          where compactions.ingestion_event_uid = events.id
        )
      order by events.occurred_at asc, events.created_at asc
      limit $2
      for update skip locked
    `,
    [options.eventKeys?.length ? options.eventKeys : null, options.limit]
  );

  return result.rows;
}

function buildScopeReference(row: IngestionEventRow): MemoryReference {
  return {
    entityType: row.scope_entity_type,
    entityId: row.scope_entity_id,
    label: row.scope_label
  };
}

async function compactEvent(
  client: PoolClient,
  row: IngestionEventRow,
  actor: string
) {
  const scopeReference = buildScopeReference(row);
  const scopeEntityUid =
    row.scope_entity_uid ??
    (await upsertEntityReference(client, scopeReference, {
      summary: row.summary,
      source: row.source
    }));

  if (!scopeEntityUid) {
    throw new Error(`Unable to resolve scope entity for ${row.event_key}.`);
  }

  const relatedEntities = dedupeReferences([
    scopeReference,
    ...normalizeRelatedEntities(row.related_entities)
  ]);
  const baseMetadata = buildBaseMetadata(row, actor);
  const episodeKind = mapEpisodeKind(row.event_type);
  const factSpec = buildFactSpec(row);
  let generatedEpisodeKey: string | null = null;
  let generatedFactKey: string | null = null;
  let relationCount = 0;
  let promotionCount = 0;

  if (episodeKind) {
    generatedEpisodeKey = buildEpisodeKey(row.event_key);

    await upsertEpisode(client, {
      episodeKey: generatedEpisodeKey,
      scopeEntityUid,
      kind: episodeKind,
      title: row.title,
      summary: row.summary,
      tone: mapTone(row.event_type, row.summary),
      occurredAt: toIso(row.occurred_at),
      relatedEntities,
      metadata: {
        ...baseMetadata,
        canonicalTarget: "episode"
      }
    });

    await upsertMemoryPromotion(client, {
      promotionKey: buildPromotionKey("episode", generatedEpisodeKey),
      targetType: "episode",
      targetId: generatedEpisodeKey,
      provenance: buildCanonicalPromotionProvenance({
        canonicalTarget: "episode",
        canonicalId: generatedEpisodeKey,
        originalEventType: row.event_type,
        originalSource: row.source,
        compactedBy: actor,
        compactorVersion: DEFAULT_COMPACTOR_VERSION,
        ingestionEventKey: row.event_key,
        extra: baseMetadata
      })
    });
    promotionCount += 1;
  }

  if (factSpec) {
    generatedFactKey = buildFactKey(row.event_key);

    await upsertFact(client, {
      factKey: generatedFactKey,
      scopeEntityUid,
      title: factSpec.title,
      summary: factSpec.summary,
      confidence: factSpec.confidence,
      updatedAt: toIso(row.occurred_at),
      relatedEntities,
      metadata: {
        ...baseMetadata,
        canonicalTarget: "fact"
      }
    });

    await upsertMemoryPromotion(client, {
      promotionKey: buildPromotionKey("fact", generatedFactKey),
      targetType: "fact",
      targetId: generatedFactKey,
      provenance: buildCanonicalPromotionProvenance({
        canonicalTarget: "fact",
        canonicalId: generatedFactKey,
        originalEventType: row.event_type,
        originalSource: row.source,
        compactedBy: actor,
        compactorVersion: DEFAULT_COMPACTOR_VERSION,
        ingestionEventKey: row.event_key,
        extra: baseMetadata
      })
    });
    promotionCount += 1;
  }

  for (const reference of relatedEntities) {
    if (
      reference.entityType === scopeReference.entityType &&
      reference.entityId === scopeReference.entityId
    ) {
      continue;
    }

    const objectEntityUid = await upsertEntityReference(client, reference, {
      source: row.source
    });

    if (!objectEntityUid) {
      continue;
    }

    const inserted = await insertMentionRelation(client, {
      subjectEntityUid: scopeEntityUid,
      objectEntityUid,
      eventKey: row.event_key,
      actor,
      eventType: row.event_type
    });

    if (inserted) {
      relationCount += 1;
    }
  }

  const status: CompactionStatus =
    generatedEpisodeKey || generatedFactKey || relationCount > 0 ? "compacted" : "skipped";

  await recordCompaction(client, {
    ingestionEventUid: row.id,
    eventKey: row.event_key,
    status,
    episodeKey: generatedEpisodeKey,
    factKey: generatedFactKey,
    relationCount,
    metadata: {
      ...baseMetadata,
      generatedEpisodeKey,
      generatedFactKey,
      relationCount,
      generatedPromotionKeys: [
        ...(generatedEpisodeKey ? [buildPromotionKey("episode", generatedEpisodeKey)] : []),
        ...(generatedFactKey ? [buildPromotionKey("fact", generatedFactKey)] : [])
      ]
    }
  });

  return {
    eventKey: row.event_key,
    status,
    generatedEpisode: generatedEpisodeKey !== null,
    generatedFact: generatedFactKey !== null,
    relationCount,
    promotionCount
  };
}

export async function compactIngestionEvents(
  pool: Pool,
  options: IngestionCompactionOptions = {}
): Promise<IngestionCompactionResult> {
  const client = await pool.connect();
  const actor = options.actor?.trim() || "memory-hub-compactor";
  const limit = options.limit && options.limit > 0 ? options.limit : DEFAULT_LIMIT;

  try {
    await client.query("begin");

    const eventKeys = [
      options.eventKey?.trim(),
      ...(options.eventKeys ?? []).map((item) => item.trim())
    ].filter((item): item is string => Boolean(item));

    const rows = await queryPendingEvents(client, {
      ...(eventKeys.length ? { eventKeys } : {}),
      limit
    });

    const result: IngestionCompactionResult = {
      scanned: rows.length,
      compacted: 0,
      skipped: 0,
      generatedEpisodes: 0,
      generatedFacts: 0,
      generatedRelations: 0,
      generatedPromotions: 0,
      processedEventKeys: []
    };

    for (const row of rows) {
      const compacted = await compactEvent(client, row, actor);
      result.processedEventKeys.push(compacted.eventKey);
      result.generatedRelations += compacted.relationCount;
      result.generatedPromotions += compacted.promotionCount;

      if (compacted.generatedEpisode) {
        result.generatedEpisodes += 1;
      }

      if (compacted.generatedFact) {
        result.generatedFacts += 1;
      }

      if (compacted.status === "compacted") {
        result.compacted += 1;
      } else {
        result.skipped += 1;
      }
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
