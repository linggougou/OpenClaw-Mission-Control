import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Pool, type PoolClient } from "pg";
import { buildRecall, buildSeedAgents, type SeedAgent } from "../seed-data.js";

const DEMO_SEED_TAG = "memory_hub_demo";

function requireDatabaseUrl() {
  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required.");
  }

  return databaseUrl;
}

export function createBootstrapPool() {
  return new Pool({
    connectionString: requireDatabaseUrl(),
    max: Number.parseInt(process.env.MEMORY_HUB_PG_POOL_MAX ?? "4", 10),
    application_name: "openclaw-memory-hub-bootstrap"
  });
}

export async function readSchemaSql() {
  const filePath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../../sql/001_memory_hub_init.sql"
  );
  return readFile(filePath, "utf8");
}

export async function applySchema(pool: Pool) {
  const sql = await readSchemaSql();
  await pool.query(sql);
}

async function upsertEntity(
  client: PoolClient,
  input: {
    entityType: string;
    entityId: string;
    label: string;
    summary: string;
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
        summary = excluded.summary,
        metadata = excluded.metadata,
        last_indexed_at = excluded.last_indexed_at,
        updated_at = now()
      returning id
    `,
    [
      input.entityType,
      input.entityId,
      input.label,
      input.summary,
      JSON.stringify({
        seedTag: DEMO_SEED_TAG
      })
    ]
  );

  return result.rows[0]?.id ?? null;
}

async function resetSeedRelations(client: PoolClient) {
  await client.query(
    `
      delete from relations
      where metadata ->> 'seedTag' = $1
    `,
    [DEMO_SEED_TAG]
  );
}

async function insertRelation(
  client: PoolClient,
  input: {
    subjectEntityUid: string;
    predicate: string;
    objectEntityUid?: string | null;
    objectLiteral?: string | null;
    weight?: number;
  }
) {
  await client.query(
    `
      insert into relations (
        subject_entity_uid,
        predicate,
        object_entity_uid,
        object_literal,
        weight,
        metadata
      )
      values ($1, $2, $3, $4, $5, $6::jsonb)
    `,
    [
      input.subjectEntityUid,
      input.predicate,
      input.objectEntityUid ?? null,
      input.objectLiteral ?? null,
      input.weight ?? 1,
      JSON.stringify({
        seedTag: DEMO_SEED_TAG
      })
    ]
  );
}

async function upsertOpenLoop(client: PoolClient, scopeEntityUid: string, agent: SeedAgent) {
  for (const item of agent.openLoops) {
    await client.query(
      `
        insert into open_loops (
          loop_key,
          scope_entity_uid,
          title,
          status,
          tone,
          owner,
          updated_at,
          next_action,
          related_entities,
          metadata
        )
        values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb)
        on conflict (loop_key)
        do update
        set
          scope_entity_uid = excluded.scope_entity_uid,
          title = excluded.title,
          status = excluded.status,
          tone = excluded.tone,
          owner = excluded.owner,
          updated_at = excluded.updated_at,
          next_action = excluded.next_action,
          related_entities = excluded.related_entities,
          metadata = excluded.metadata
      `,
      [
        item.id,
        scopeEntityUid,
        item.title,
        item.status,
        item.tone,
        item.owner,
        item.updatedAt,
        item.nextAction,
        JSON.stringify(item.relatedEntities),
        JSON.stringify({
          seedTag: DEMO_SEED_TAG,
          agentId: agent.agentId
        })
      ]
    );
  }
}

async function upsertEpisodes(client: PoolClient, scopeEntityUid: string, agent: SeedAgent) {
  for (const item of agent.recentEpisodes) {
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
        values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb)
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
        item.id,
        scopeEntityUid,
        item.kind,
        item.title,
        item.summary,
        item.tone,
        item.sourceLayer,
        item.occurredAt,
        JSON.stringify(item.relatedEntities),
        JSON.stringify({
          seedTag: DEMO_SEED_TAG,
          agentId: agent.agentId
        })
      ]
    );
  }
}

async function upsertFacts(client: PoolClient, scopeEntityUid: string, agent: SeedAgent) {
  for (const item of agent.stableFacts) {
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
        values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb)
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
        item.id,
        scopeEntityUid,
        item.title,
        item.summary,
        item.confidence,
        item.sourceLayer,
        item.updatedAt,
        JSON.stringify(item.relatedEntities),
        JSON.stringify({
          seedTag: DEMO_SEED_TAG,
          agentId: agent.agentId
        })
      ]
    );
  }
}

async function upsertArtifacts(client: PoolClient, scopeEntityUid: string, agent: SeedAgent) {
  for (const item of agent.artifacts) {
    await client.query(
      `
        insert into artifacts (
          artifact_key,
          scope_entity_uid,
          title,
          summary,
          storage_uri,
          media_type,
          updated_at,
          related_entities,
          metadata
        )
        values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb)
        on conflict (artifact_key)
        do update
        set
          scope_entity_uid = excluded.scope_entity_uid,
          title = excluded.title,
          summary = excluded.summary,
          storage_uri = excluded.storage_uri,
          media_type = excluded.media_type,
          updated_at = excluded.updated_at,
          related_entities = excluded.related_entities,
          metadata = excluded.metadata
      `,
      [
        item.key,
        scopeEntityUid,
        item.title,
        item.summary,
        item.storageUri,
        item.mediaType,
        item.updatedAt,
        JSON.stringify(item.relatedEntities),
        JSON.stringify({
          seedTag: DEMO_SEED_TAG,
          agentId: agent.agentId
        })
      ]
    );
  }
}

async function upsertRecall(client: PoolClient, scopeEntityUid: string, agent: SeedAgent) {
  const recall = buildRecall(agent);
  const recallResult = await client.query<{ id: string }>(
    `
      insert into recall_events (
        recall_key,
        scope_entity_uid,
        title,
        summary,
        selected_count,
        query,
        status,
        ranking_factors,
        context_pack,
        metadata,
        created_at
      )
      values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::jsonb, $11)
      on conflict (recall_key)
      do update
      set
        scope_entity_uid = excluded.scope_entity_uid,
        title = excluded.title,
        summary = excluded.summary,
        selected_count = excluded.selected_count,
        query = excluded.query,
        status = excluded.status,
        ranking_factors = excluded.ranking_factors,
        context_pack = excluded.context_pack,
        metadata = excluded.metadata,
        created_at = excluded.created_at
      returning id
    `,
    [
      recall.preview.recallId,
      scopeEntityUid,
      recall.preview.title,
      recall.preview.summary,
      recall.preview.selectedCount,
      recall.detail.query,
      recall.detail.status,
      JSON.stringify(recall.detail.rankingFactors),
      JSON.stringify(recall.detail.finalContextPack),
      JSON.stringify({
        seedTag: DEMO_SEED_TAG,
        agentId: agent.agentId
      }),
      recall.preview.createdAt
    ]
  );

  const recallEventId = recallResult.rows[0]?.id;
  if (!recallEventId) {
    throw new Error(`Failed to upsert recall event for ${agent.agentId}.`);
  }

  await client.query(`delete from recall_items where recall_event_id = $1`, [recallEventId]);

  const allItems = [
    ...recall.detail.selectedItems.map((item, index) => ({
      ...item,
      rank: index + 1,
      suppressed: false
    })),
    ...recall.detail.suppressedItems.map((item, index) => ({
      ...item,
      rank: recall.detail.selectedItems.length + index + 1,
      suppressed: true
    }))
  ];

  for (const item of allItems) {
    await client.query(
      `
        insert into recall_items (
          recall_event_id,
          rank,
          suppressed,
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
          metadata
        )
        values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13, $14::jsonb)
      `,
      [
        recallEventId,
        item.rank,
        item.suppressed,
        item.itemId,
        item.itemType,
        item.title,
        item.summary,
        item.score,
        item.layer,
        item.sourceLabel,
        item.updatedAt,
        JSON.stringify(item.relatedEntities),
        item.actionTarget ?? null,
        JSON.stringify({
          seedTag: DEMO_SEED_TAG,
          agentId: agent.agentId
        })
      ]
    );
  }
}

async function upsertPromotion(client: PoolClient, agent: SeedAgent) {
  await client.query(
    `
      insert into memory_promotions (
        promotion_key,
        target_type,
        target_id,
        decision,
        comment,
        provenance,
        decided_by,
        decided_at
      )
      values ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)
      on conflict (promotion_key)
      do update
      set
        target_type = excluded.target_type,
        target_id = excluded.target_id,
        decision = excluded.decision,
        comment = excluded.comment,
        provenance = excluded.provenance,
        decided_by = excluded.decided_by,
        decided_at = excluded.decided_at
    `,
    [
      `promotion_${agent.agentId}`,
      "agent",
      agent.agentId,
      "approved",
      `${agent.name} 的示例召回与稳定事实已晋升到 warm memory。`,
      JSON.stringify({
        seedTag: DEMO_SEED_TAG,
        source: "seed-data"
      }),
      "memory-hub-bootstrap",
      agent.session.updatedAt
    ]
  );
}

export async function seedDemoData(pool: Pool) {
  const agents = buildSeedAgents();
  const client = await pool.connect();

  try {
    await client.query("begin");
    await resetSeedRelations(client);

    const agentEntityIds = new Map<string, string>();

    for (const agent of agents) {
      const agentEntityUid = await upsertEntity(client, {
        entityType: "agent",
        entityId: agent.agentId,
        label: agent.name,
        summary: agent.workingSummary
      });

      const sessionEntityUid = await upsertEntity(client, {
        entityType: "session",
        entityId: agent.session.id,
        label: agent.session.title,
        summary: agent.session.summary
      });

      if (!agentEntityUid || !sessionEntityUid) {
        throw new Error(`Failed to upsert entities for ${agent.agentId}.`);
      }

      agentEntityIds.set(agent.agentId, agentEntityUid);

      await insertRelation(client, {
        subjectEntityUid: agentEntityUid,
        predicate: "ACTIVE_SESSION",
        objectEntityUid: sessionEntityUid
      });

      await upsertOpenLoop(client, agentEntityUid, agent);
      await upsertEpisodes(client, agentEntityUid, agent);
      await upsertFacts(client, agentEntityUid, agent);
      await upsertArtifacts(client, agentEntityUid, agent);
      await upsertRecall(client, agentEntityUid, agent);
      await upsertPromotion(client, agent);
    }

    const opsEntityUid = agentEntityIds.get("ops-watch");
    const financeEntityUid = agentEntityIds.get("finance-sentry");
    const researchEntityUid = agentEntityIds.get("research-chief");

    if (opsEntityUid && financeEntityUid) {
      await insertRelation(client, {
        subjectEntityUid: opsEntityUid,
        predicate: "MONITORS",
        objectEntityUid: financeEntityUid,
        weight: 0.94
      });
    }

    if (researchEntityUid && opsEntityUid) {
      await insertRelation(client, {
        subjectEntityUid: researchEntityUid,
        predicate: "DEPENDS_ON_VERIFY",
        objectEntityUid: opsEntityUid,
        weight: 0.81
      });
    }

    await client.query("commit");

    return {
      agents: agents.length,
      sessions: agents.length,
      openLoops: agents.reduce((sum, agent) => sum + agent.openLoops.length, 0),
      episodes: agents.reduce((sum, agent) => sum + agent.recentEpisodes.length, 0),
      facts: agents.reduce((sum, agent) => sum + agent.stableFacts.length, 0),
      artifacts: agents.reduce((sum, agent) => sum + agent.artifacts.length, 0),
      recalls: agents.length
    };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
