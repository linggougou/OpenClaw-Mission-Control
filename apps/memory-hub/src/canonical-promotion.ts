import type { PoolClient } from "pg";

export const DEFAULT_COMPACTOR_VERSION = "ingestion-v1";

export type CanonicalPromotionTarget = "episode" | "fact";

export function buildPromotionKey(canonicalTarget: CanonicalPromotionTarget, targetId: string) {
  return `promotion_${canonicalTarget}_${targetId}`;
}

export function buildCanonicalPromotionProvenance(input: {
  canonicalTarget: CanonicalPromotionTarget;
  canonicalId: string;
  originalEventType: string;
  originalSource: string;
  compactedBy: string;
  compactorVersion?: string;
  ingestionEventKey?: string | null;
  extra?: Record<string, unknown>;
}) {
  return {
    ...(input.extra ?? {}),
    canonicalTarget: input.canonicalTarget,
    canonicalId: input.canonicalId,
    originalEventType: input.originalEventType,
    originalSource: input.originalSource,
    compactedBy: input.compactedBy,
    compactorVersion: input.compactorVersion ?? DEFAULT_COMPACTOR_VERSION,
    ...(input.ingestionEventKey ? { ingestionEventKey: input.ingestionEventKey } : {})
  };
}

export async function upsertMemoryPromotion(
  client: PoolClient,
  input: {
    promotionKey: string;
    targetType: CanonicalPromotionTarget;
    targetId: string;
    provenance: Record<string, unknown>;
  }
) {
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
      values ($1, $2, $3, 'pending', null, $4::jsonb, null, null)
      on conflict (promotion_key)
      do update
      set
        target_type = excluded.target_type,
        target_id = excluded.target_id,
        provenance = memory_promotions.provenance || excluded.provenance
    `,
    [input.promotionKey, input.targetType, input.targetId, JSON.stringify(input.provenance)]
  );
}
