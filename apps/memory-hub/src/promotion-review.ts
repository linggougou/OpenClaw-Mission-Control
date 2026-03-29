import { Pool, type PoolClient } from "pg";
import type { CanonicalPromotionTarget } from "./canonical-promotion.js";
import { normalizePromotionProvenance } from "./promotion-provenance.js";

export type PromotionDecision = "approved" | "rejected";
export type PromotionStatus = "pending" | PromotionDecision;

type PromotionRow = {
  promotion_key: string;
  target_type: CanonicalPromotionTarget | string;
  target_id: string;
  decision: PromotionStatus;
  comment: string | null;
  provenance: Record<string, unknown> | string | null;
  decided_by: string | null;
  decided_at: string | Date | null;
  created_at: string | Date;
};

export type PromotionListItem = {
  promotionKey: string;
  targetType: string;
  targetId: string;
  decision: PromotionStatus;
  createdAt: string;
  originalEventType: string | null;
  originalSource: string | null;
  canonicalTarget: string | null;
  canonicalId: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
  comment: string | null;
  reviewSource: string | null;
};

export type ListPendingPromotionsOptions = {
  limit?: number;
  targetType?: string;
};

export type ListReviewedPromotionsOptions = {
  limit?: number;
  targetType?: string;
  decision?: PromotionDecision;
};

export type PromotionDetail = PromotionListItem & {
  provenance: Record<string, unknown>;
};

export type PromotionReviewOptions = {
  promotionKey: string;
  decision: PromotionDecision;
  actor: string;
  comment?: string;
  reviewSource?: string;
};

export type PromotionReviewResult = {
  promotionKey: string;
  targetType: string;
  targetId: string;
  previousDecision: string;
  decision: string;
  outcome: "updated" | "noop" | "conflict";
  decidedBy: string | null;
  decidedAt: string | null;
  comment: string | null;
};

const DEFAULT_LIST_LIMIT = 50;

function nowIso() {
  return new Date().toISOString();
}

function toIsoString(value: string | Date | null | undefined) {
  if (!value) {
    return null;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? value : new Date(parsed).toISOString();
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

async function queryPromotionForReview(client: PoolClient, promotionKey: string) {
  const result = await client.query<PromotionRow>(
    `
      select
        promotion_key,
        target_type,
        target_id,
        decision,
        comment,
        provenance,
        decided_by,
        decided_at,
        created_at
      from memory_promotions
      where promotion_key = $1
      limit 1
      for update
    `,
    [promotionKey]
  );

  return result.rows[0] ?? null;
}

async function queryPromotionByKey(client: PoolClient, promotionKey: string) {
  const result = await client.query<PromotionRow>(
    `
      select
        promotion_key,
        target_type,
        target_id,
        decision,
        comment,
        provenance,
        decided_by,
        decided_at,
        created_at
      from memory_promotions
      where promotion_key = $1
      limit 1
    `,
    [promotionKey]
  );

  return result.rows[0] ?? null;
}

function mapPromotionRow(row: PromotionRow): PromotionListItem {
  const rawProvenance = normalizeJsonRecord(row.provenance);
  const provenance = normalizePromotionProvenance(row, rawProvenance);
  const moderation = provenance.moderation;

  return {
    promotionKey: row.promotion_key,
    targetType: row.target_type,
    targetId: row.target_id,
    decision: row.decision,
    createdAt: toIsoString(row.created_at) ?? nowIso(),
    originalEventType: provenance.origin.originalEventType,
    originalSource: provenance.origin.originalSource,
    canonicalTarget: provenance.canonical.canonicalTarget,
    canonicalId: provenance.canonical.canonicalId,
    decidedBy: row.decided_by ?? moderation?.actor ?? null,
    decidedAt: toIsoString(row.decided_at) ?? moderation?.reviewedAt ?? null,
    comment: row.comment ?? moderation?.comment ?? null,
    reviewSource: moderation?.source ?? null
  };
}

export async function listPendingPromotions(
  pool: Pool,
  options: ListPendingPromotionsOptions = {}
): Promise<PromotionListItem[]> {
  const client = await pool.connect();
  const limit = options.limit && options.limit > 0 ? options.limit : DEFAULT_LIST_LIMIT;

  try {
    const result = await client.query<PromotionRow>(
      `
        select
          promotion_key,
          target_type,
          target_id,
          decision,
          comment,
          provenance,
          decided_by,
          decided_at,
          created_at
        from memory_promotions
        where decision = 'pending'
          and ($1::text is null or target_type = $1)
        order by created_at asc, promotion_key asc
        limit $2
      `,
      [options.targetType ?? null, limit]
    );

    return result.rows.map((row) => mapPromotionRow(row));
  } finally {
    client.release();
  }
}

export async function listReviewedPromotions(
  pool: Pool,
  options: ListReviewedPromotionsOptions = {}
): Promise<PromotionListItem[]> {
  const client = await pool.connect();
  const limit = options.limit && options.limit > 0 ? options.limit : DEFAULT_LIST_LIMIT;

  try {
    const result = await client.query<PromotionRow>(
      `
        select
          promotion_key,
          target_type,
          target_id,
          decision,
          comment,
          provenance,
          decided_by,
          decided_at,
          created_at
        from memory_promotions
        where decision <> 'pending'
          and ($1::text is null or target_type = $1)
          and ($2::text is null or decision = $2)
        order by decided_at desc nulls last, created_at desc, promotion_key asc
        limit $3
      `,
      [options.targetType ?? null, options.decision ?? null, limit]
    );

    return result.rows.map((row) => mapPromotionRow(row));
  } finally {
    client.release();
  }
}

export async function getPromotionDetail(
  pool: Pool,
  promotionKey: string
): Promise<PromotionDetail | null> {
  const client = await pool.connect();

  try {
    const row = await queryPromotionByKey(client, promotionKey);

    if (!row) {
      return null;
    }

    return {
      ...mapPromotionRow(row),
      provenance: normalizePromotionProvenance(row, normalizeJsonRecord(row.provenance))
    };
  } finally {
    client.release();
  }
}

export async function reviewMemoryPromotion(
  pool: Pool,
  options: PromotionReviewOptions
): Promise<PromotionReviewResult> {
  const client = await pool.connect();
  const actor = options.actor.trim();
  const reviewSource = options.reviewSource?.trim() || "memory-hub-cli";
  const nextComment = options.comment?.trim() || null;

  if (!actor) {
    throw new Error("review actor is required.");
  }

  try {
    await client.query("begin");
    const row = await queryPromotionForReview(client, options.promotionKey);

    if (!row) {
      throw new Error(`Promotion ${options.promotionKey} not found.`);
    }

    const previousDecision = row.decision;

    if (row.decision !== "pending" && row.decision !== options.decision) {
      await client.query("commit");

      return {
        promotionKey: row.promotion_key,
        targetType: row.target_type,
        targetId: row.target_id,
        previousDecision,
        decision: row.decision,
        outcome: "conflict",
        decidedBy: row.decided_by,
        decidedAt: toIsoString(row.decided_at),
        comment: row.comment
      };
    }

    const currentComment = row.comment ?? null;
    const sameDecision = row.decision === options.decision;
    const sameActor = (row.decided_by ?? null) === actor;
    const sameComment = currentComment === nextComment;

    if (sameDecision && sameActor && sameComment) {
      await client.query("commit");

      return {
        promotionKey: row.promotion_key,
        targetType: row.target_type,
        targetId: row.target_id,
        previousDecision,
        decision: row.decision,
        outcome: "noop",
        decidedBy: row.decided_by,
        decidedAt: toIsoString(row.decided_at),
        comment: row.comment
      };
    }

    const reviewedAt = nowIso();
    const provenance = normalizeJsonRecord(row.provenance);
    const reviewPatch = {
      moderationDecision: options.decision,
      moderationActor: actor,
      moderationSource: reviewSource,
      moderationReviewedAt: reviewedAt,
      moderationPreviousDecision: previousDecision,
      ...(nextComment ? { moderationComment: nextComment } : {})
    };

    const updateResult = await client.query<PromotionRow>(
      `
        update memory_promotions
        set
          decision = $2,
          comment = $3,
          decided_by = $4,
          decided_at = $5,
          provenance = $6::jsonb
        where promotion_key = $1
        returning
          promotion_key,
          target_type,
          target_id,
          decision,
          comment,
          provenance,
          decided_by,
          decided_at,
          created_at
      `,
      [
        options.promotionKey,
        options.decision,
        nextComment,
        actor,
        reviewedAt,
        JSON.stringify({
          ...provenance,
          ...reviewPatch
        })
      ]
    );

    await client.query("commit");
    const updated = updateResult.rows[0];

    if (!updated) {
      throw new Error(`Failed to update promotion ${options.promotionKey}.`);
    }

    return {
      promotionKey: updated.promotion_key,
      targetType: updated.target_type,
      targetId: updated.target_id,
      previousDecision,
      decision: updated.decision,
      outcome: "updated",
      decidedBy: updated.decided_by,
      decidedAt: toIsoString(updated.decided_at),
      comment: updated.comment
    };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
