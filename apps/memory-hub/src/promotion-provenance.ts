type PromotionRowLike = {
  promotion_key: string;
  target_type: string;
  target_id: string;
  decision: string;
  comment: string | null;
  decided_by: string | null;
  decided_at: string | null;
  created_at: string;
};

export type NormalizedPromotionProvenance = {
  provenanceVersion: "promotion-provenance-v1";
  promotion: {
    promotionKey: string;
    targetType: string;
    targetId: string;
    decision: string;
    createdAt: string;
  };
  origin: {
    sourceKind: "canonical_compaction" | "seed_bootstrap" | "manual" | "unknown";
    originalEventType: string | null;
    originalSource: string | null;
    ingestionEventKey: string | null;
    compactedBy: string | null;
    compactorVersion: string | null;
  };
  canonical: {
    canonicalTarget: string | null;
    canonicalId: string | null;
    title: string | null;
    summary: string | null;
  };
  moderation: {
    decision: string;
    actor: string | null;
    source: string | null;
    reviewedAt: string | null;
    previousDecision: string | null;
    comment: string | null;
  } | null;
  repair: {
    reason: string | null;
    repairedBy: string | null;
    repairedAt: string | null;
  } | null;
  bootstrap: {
    seedTag: string | null;
  } | null;
  trace: {
    rawSource: string | null;
  };
};

function asString(value: unknown) {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function inferSourceKind(raw: Record<string, unknown>) {
  const rawSource = asString(raw.source);
  const canonicalTarget = asString(raw.canonicalTarget);
  const canonicalId = asString(raw.canonicalId);
  const ingestionEventKey = asString(raw.ingestionEventKey);

  if (canonicalTarget || canonicalId || ingestionEventKey) {
    return "canonical_compaction" as const;
  }

  if (rawSource === "seed-data") {
    return "seed_bootstrap" as const;
  }

  if (rawSource === "manual") {
    return "manual" as const;
  }

  return "unknown" as const;
}

function normalizeModeration(
  row: PromotionRowLike,
  raw: Record<string, unknown>
): NormalizedPromotionProvenance["moderation"] {
  if (row.decision === "pending") {
    return null;
  }

  const rowActor = asString(row.decided_by);
  const rawActor = asString(raw.moderationActor);
  const actor = rowActor ?? rawActor;
  const rawSource = asString(raw.moderationSource);
  const source =
    rawSource && (!rowActor || !rawActor || rowActor === rawActor) ? rawSource : null;

  return {
    decision: row.decision,
    actor,
    source,
    reviewedAt: asString(row.decided_at) ?? asString(raw.moderationReviewedAt),
    previousDecision: asString(raw.moderationPreviousDecision),
    comment: row.comment ?? asString(raw.moderationComment)
  };
}

export function normalizePromotionProvenance(
  row: PromotionRowLike,
  raw: Record<string, unknown>
): NormalizedPromotionProvenance {
  return {
    provenanceVersion: "promotion-provenance-v1",
    promotion: {
      promotionKey: row.promotion_key,
      targetType: row.target_type,
      targetId: row.target_id,
      decision: row.decision,
      createdAt: row.created_at
    },
    origin: {
      sourceKind: inferSourceKind(raw),
      originalEventType: asString(raw.originalEventType),
      originalSource: asString(raw.originalSource) ?? asString(raw.source),
      ingestionEventKey: asString(raw.ingestionEventKey),
      compactedBy: asString(raw.compactedBy),
      compactorVersion: asString(raw.compactorVersion)
    },
    canonical: {
      canonicalTarget: asString(raw.canonicalTarget),
      canonicalId: asString(raw.canonicalId),
      title: asString(raw.canonicalTitle),
      summary: asString(raw.canonicalSummary)
    },
    moderation: normalizeModeration(row, raw),
    repair:
      asString(raw.repairReason) || asString(raw.repairedBy) || asString(raw.repairedAt)
        ? {
            reason: asString(raw.repairReason),
            repairedBy: asString(raw.repairedBy),
            repairedAt: asString(raw.repairedAt)
          }
        : null,
    bootstrap:
      asString(raw.seedTag) || asString(raw.source) === "seed-data"
        ? {
            seedTag: asString(raw.seedTag)
          }
        : null,
    trace: {
      rawSource: asString(raw.source)
    }
  };
}
