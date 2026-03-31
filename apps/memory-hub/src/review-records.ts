import { Pool, type PoolClient } from "pg";
import {
  MemoryReviewListDataSchema,
  MemoryReviewListItemSchema,
  MemoryReviewRecordSchema,
  MemoryReviewRequestSchema,
  MemoryReviewScorecardSchema,
  MemoryReviewVerdictSummarySchema,
  type MemoryIngestSource,
  type MemoryReviewListData,
  type MemoryReviewListItem,
  type MemoryReviewRecord,
  type MemoryReviewRecordSaveCommand
} from "@openclaw-mission-control/shared";

export const DEFAULT_REVIEW_RECORD_LIST_LIMIT = 50;

export type ReviewRecordListOptions = {
  limit?: number;
  taskId?: string;
  lane?: string;
};

export type ReviewRecordRow = {
  review_id: string;
  task_id: string;
  lane: string;
  review_level: MemoryReviewRecord["reviewLevel"] | string;
  rubric_id: string;
  status: MemoryReviewRecord["status"] | string;
  source: MemoryIngestSource | string;
  request: Record<string, unknown> | string | null;
  scorecard: Record<string, unknown> | string | null;
  verdict: Record<string, unknown> | string | null;
  verdict_markdown: string | null;
  created_at: string | Date;
  updated_at: string | Date;
  reviewed_at: string | Date | null;
};

export type NormalizedReviewRecordSaveCommand = {
  request: ReturnType<typeof MemoryReviewRequestSchema.parse>;
  scorecard: ReturnType<typeof MemoryReviewScorecardSchema.parse> | null;
  verdict: ReturnType<typeof MemoryReviewVerdictSummarySchema.parse> | null;
  status: MemoryReviewRecord["status"];
  reviewedAt: string | null;
  verdictMarkdown: string | null;
};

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
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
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

function mapReviewRequest(value: Record<string, unknown> | string | null | undefined) {
  return MemoryReviewRequestSchema.parse(normalizeJsonRecord(value));
}

function mapReviewScorecard(value: Record<string, unknown> | string | null | undefined) {
  if (!value) {
    return null;
  }

  const parsed = MemoryReviewScorecardSchema.safeParse(normalizeJsonRecord(value));
  return parsed.success ? parsed.data : null;
}

function mapReviewVerdict(value: Record<string, unknown> | string | null | undefined) {
  if (!value) {
    return null;
  }

  const parsed = MemoryReviewVerdictSummarySchema.safeParse(normalizeJsonRecord(value));
  return parsed.success ? parsed.data : null;
}

function mapReviewRecordRow(row: ReviewRecordRow): MemoryReviewRecord {
  const request = mapReviewRequest(row.request);
  const scorecard = mapReviewScorecard(row.scorecard);
  const verdict = mapReviewVerdict(row.verdict);
  const createdAt = toIsoString(row.created_at) ?? nowIso();
  const updatedAt = toIsoString(row.updated_at) ?? createdAt;
  const reviewedAt = toIsoString(row.reviewed_at) ?? verdict?.reviewedAt ?? scorecard?.reviewedAt ?? null;

  const detail = {
    reviewId: row.review_id,
    taskId: row.task_id,
    lane: row.lane,
    reviewLevel: row.review_level,
    rubricId: row.rubric_id,
    status: row.status,
    source: row.source,
    request:
      request ??
      MemoryReviewRequestSchema.parse({
        reviewId: row.review_id,
        taskId: row.task_id,
        lane: row.lane,
        reviewLevel: row.review_level,
        rubricId: row.rubric_id,
        artifactRefs: []
      }),
    scorecard,
    verdict,
    verdictMarkdown: row.verdict_markdown?.trim() || null,
    createdAt,
    updatedAt,
    reviewedAt
  };

  return MemoryReviewRecordSchema.parse(detail);
}

function buildListItem(record: MemoryReviewRecord): MemoryReviewListItem {
  return MemoryReviewListItemSchema.parse({
    reviewId: record.reviewId,
    taskId: record.taskId,
    lane: record.lane,
    reviewLevel: record.reviewLevel,
    rubricId: record.rubricId,
    status: record.status,
    verdict: record.verdict?.verdict ?? record.scorecard?.verdict ?? null,
    source: record.source,
    createdAt: record.createdAt,
    reviewedAt: record.reviewedAt
  });
}

function assertRequestAndScorecardMatch(
  request: ReturnType<typeof MemoryReviewRequestSchema.parse>,
  scorecard: ReturnType<typeof MemoryReviewScorecardSchema.parse>
) {
  if (
    request.reviewId !== scorecard.reviewId ||
    request.taskId !== scorecard.taskId ||
    request.lane !== scorecard.lane ||
    request.reviewLevel !== scorecard.reviewLevel ||
    request.rubricId !== scorecard.rubricId
  ) {
    throw new Error("Review scorecard does not match the review request.");
  }
}

function assertRequestAndVerdictMatch(
  request: ReturnType<typeof MemoryReviewRequestSchema.parse>,
  verdict: ReturnType<typeof MemoryReviewVerdictSummarySchema.parse>
) {
  if (request.reviewId !== verdict.reviewId || request.taskId !== verdict.taskId) {
    throw new Error("Review verdict does not match the review request.");
  }
}

function assertScorecardAndVerdictMatch(
  scorecard: ReturnType<typeof MemoryReviewScorecardSchema.parse>,
  verdict: ReturnType<typeof MemoryReviewVerdictSummarySchema.parse>
) {
  if (
    scorecard.reviewId !== verdict.reviewId ||
    scorecard.taskId !== verdict.taskId ||
    scorecard.verdict !== verdict.verdict ||
    scorecard.reviewedAt !== verdict.reviewedAt
  ) {
    throw new Error("Review verdict does not match the review scorecard.");
  }
}

export function buildReviewRecordListData(
  items: MemoryReviewListItem[],
  options: {
    status: MemoryReviewListData["status"];
    note: string;
  }
): MemoryReviewListData {
  return MemoryReviewListDataSchema.parse({
    providerMode: "remote_hub",
    status: options.status,
    note: options.note,
    items
  });
}

async function queryReviewRecordById(client: PoolClient, reviewId: string) {
  const result = await client.query<ReviewRecordRow>(
    `
      select
        review_id,
        task_id,
        lane,
        review_level,
        rubric_id,
        status,
        source,
        request,
        scorecard,
        verdict,
        verdict_markdown,
        created_at,
        updated_at,
        reviewed_at
      from review_records
      where review_id = $1
      limit 1
    `,
    [reviewId]
  );

  return result.rows[0] ?? null;
}

export function normalizeReviewRecordSaveCommand(
  command: MemoryReviewRecordSaveCommand
): NormalizedReviewRecordSaveCommand {
  const request = MemoryReviewRequestSchema.parse(command.request);
  const scorecard = command.scorecard
    ? MemoryReviewScorecardSchema.parse(command.scorecard)
    : null;
  const verdict =
    command.verdict ??
    (scorecard
      ? {
          reviewId: scorecard.reviewId,
          taskId: scorecard.taskId,
          verdict: scorecard.verdict,
          requiredFixes: scorecard.requiredFixes,
          niceToHave: scorecard.niceToHave,
          reviewedAt: scorecard.reviewedAt
        }
      : null);
  const parsedVerdict = verdict
    ? MemoryReviewVerdictSummarySchema.parse(verdict)
    : null;
  const verdictMarkdown = command.verdictMarkdown?.trim() || null;

  if (!scorecard && (parsedVerdict || verdictMarkdown)) {
    throw new Error("Completed review records require a scorecard.");
  }

  if (scorecard) {
    assertRequestAndScorecardMatch(request, scorecard);
  }

  if (parsedVerdict) {
    assertRequestAndVerdictMatch(request, parsedVerdict);
  }

  if (scorecard && parsedVerdict) {
    assertScorecardAndVerdictMatch(scorecard, parsedVerdict);
  }

  const status = scorecard ? "completed" : "requested";
  const reviewedAt = scorecard?.reviewedAt ?? parsedVerdict?.reviewedAt ?? null;

  return {
    request,
    scorecard,
    verdict: parsedVerdict,
    status,
    reviewedAt,
    verdictMarkdown
  };
}

export async function saveReviewRecord(
  pool: Pool,
  command: MemoryReviewRecordSaveCommand
): Promise<MemoryReviewRecord> {
  const client = await pool.connect();
  const saveRow = normalizeReviewRecordSaveCommand(command);
  const requestJson = JSON.stringify(saveRow.request);
  const scorecardJson = saveRow.scorecard ? JSON.stringify(saveRow.scorecard) : null;
  const verdictJson = saveRow.verdict ? JSON.stringify(saveRow.verdict) : null;

  try {
    await client.query("begin");

    await client.query(
      `
        insert into review_records (
          review_id,
          task_id,
          lane,
          review_level,
          rubric_id,
          status,
          source,
          request,
          scorecard,
          verdict,
          verdict_markdown,
          reviewed_at,
          created_at,
          updated_at
        )
        values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::jsonb, $11, $12::timestamptz, now(), now())
        on conflict (review_id)
        do update
        set
          task_id = excluded.task_id,
          lane = excluded.lane,
          review_level = excluded.review_level,
          rubric_id = excluded.rubric_id,
          status = case
            when review_records.status = 'completed' or excluded.status = 'completed'
              then 'completed'
            else 'requested'
          end,
          source = excluded.source,
          request = excluded.request,
          scorecard = coalesce(excluded.scorecard, review_records.scorecard),
          verdict = coalesce(excluded.verdict, review_records.verdict),
          verdict_markdown = coalesce(excluded.verdict_markdown, review_records.verdict_markdown),
          reviewed_at = coalesce(excluded.reviewed_at, review_records.reviewed_at),
          updated_at = now()
      `,
      [
        command.request.reviewId,
        command.request.taskId,
        command.request.lane,
        command.request.reviewLevel,
        command.request.rubricId,
        saveRow.status,
        command.source,
        requestJson,
        scorecardJson,
        verdictJson,
        saveRow.verdictMarkdown,
        saveRow.reviewedAt
      ]
    );

    const row = await queryReviewRecordById(client, command.request.reviewId);

    if (!row) {
      throw new Error(`Failed to save review record ${command.request.reviewId}.`);
    }

    await client.query("commit");

    return mapReviewRecordRow(row);
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function listReviewRecords(
  pool: Pool,
  options: ReviewRecordListOptions = {}
): Promise<MemoryReviewListData> {
  const client = await pool.connect();
  const limit =
    options.limit && options.limit > 0 ? options.limit : DEFAULT_REVIEW_RECORD_LIST_LIMIT;

  try {
    const result = await client.query<ReviewRecordRow>(
      `
        select
          review_id,
          task_id,
          lane,
          review_level,
          rubric_id,
          status,
          source,
          request,
          scorecard,
          verdict,
          verdict_markdown,
          created_at,
          updated_at,
          reviewed_at
        from review_records
        where ($1::text is null or task_id = $1)
          and ($2::text is null or lane = $2)
        order by coalesce(reviewed_at, updated_at) desc, created_at desc, review_id asc
        limit $3
      `,
      [options.taskId ?? null, options.lane ?? null, limit]
    );

    const items = result.rows.map((row) => buildListItem(mapReviewRecordRow(row)));

    return buildReviewRecordListData(items, {
      status: "connected",
      note:
        items.length > 0
          ? `当前有 ${items.length} 条 review records。`
          : "当前没有 review records。"
    });
  } finally {
    client.release();
  }
}

export async function getReviewRecord(
  pool: Pool,
  reviewId: string
): Promise<MemoryReviewRecord | null> {
  const client = await pool.connect();

  try {
    const row = await queryReviewRecordById(client, reviewId);
    return row ? mapReviewRecordRow(row) : null;
  } finally {
    client.release();
  }
}
