import assert from "node:assert/strict";
import test from "node:test";
import { createSeedMemoryHubProvider } from "../src/seed-provider.js";
import { normalizeReviewRecordSaveCommand } from "../src/review-records.js";

test("normalizeReviewRecordSaveCommand keeps requested reviews unreviewed", () => {
  const normalized = normalizeReviewRecordSaveCommand({
    request: {
      reviewId: "review_requested_001",
      taskId: "TASK-REQUESTED",
      lane: "builder",
      reviewLevel: "L2",
      rubricId: "builder.v1",
      artifactRefs: ["/tmp/artifact.ts"]
    },
    source: "manual"
  });

  assert.equal(normalized.status, "requested");
  assert.equal(normalized.reviewedAt, null);
  assert.equal(normalized.verdict, null);
});

test("normalizeReviewRecordSaveCommand derives completed verdict from scorecard", () => {
  const normalized = normalizeReviewRecordSaveCommand({
    request: {
      reviewId: "review_completed_001",
      taskId: "TASK-COMPLETED",
      lane: "builder",
      reviewLevel: "L2",
      rubricId: "builder.v1",
      artifactRefs: ["/tmp/artifact.ts"]
    },
    scorecard: {
      reviewId: "review_completed_001",
      taskId: "TASK-COMPLETED",
      lane: "builder",
      reviewLevel: "L2",
      rubricId: "builder.v1",
      artifactRefs: ["/tmp/artifact.ts"],
      hardGates: [],
      dimensions: [],
      penalties: [],
      totals: {
        rawScore: 5,
        penaltyTotal: 0,
        finalScore: 5
      },
      verdict: "PASS",
      requiredFixes: [],
      niceToHave: [],
      reviewers: {
        chief_reviewer: {
          status: "pass",
          reason: "ready"
        }
      },
      reviewedAt: "2026-03-31T10:00:00.000+08:00"
    },
    source: "openclaw"
  });

  assert.equal(normalized.status, "completed");
  assert.equal(normalized.reviewedAt, "2026-03-31T10:00:00.000+08:00");
  assert.equal(normalized.verdict?.verdict, "PASS");
});

test("normalizeReviewRecordSaveCommand rejects mismatched scorecard identity", () => {
  assert.throws(
    () =>
      normalizeReviewRecordSaveCommand({
        request: {
          reviewId: "review_mismatch_001",
          taskId: "TASK-MISMATCH",
          lane: "builder",
          reviewLevel: "L2",
          rubricId: "builder.v1",
          artifactRefs: ["/tmp/artifact.ts"]
        },
        scorecard: {
          reviewId: "review_other_001",
          taskId: "TASK-MISMATCH",
          lane: "builder",
          reviewLevel: "L2",
          rubricId: "builder.v1",
          artifactRefs: ["/tmp/artifact.ts"],
          hardGates: [],
          dimensions: [],
          penalties: [],
          totals: {
            rawScore: 3,
            penaltyTotal: 1,
            finalScore: 2
          },
          verdict: "REVISE",
          requiredFixes: ["fix mismatch"],
          niceToHave: [],
          reviewers: {
            chief_reviewer: {
              status: "revise",
              reason: "mismatch"
            }
          },
          reviewedAt: "2026-03-31T10:00:00.000+08:00"
        },
        source: "manual"
      }),
    /scorecard does not match/
  );
});

test("normalizeReviewRecordSaveCommand rejects completed record without scorecard", () => {
  assert.throws(
    () =>
      normalizeReviewRecordSaveCommand({
        request: {
          reviewId: "review_verdict_only_001",
          taskId: "TASK-VERDICT-ONLY",
          lane: "builder",
          reviewLevel: "L2",
          rubricId: "builder.v1",
          artifactRefs: ["/tmp/artifact.ts"]
        },
        verdict: {
          reviewId: "review_verdict_only_001",
          taskId: "TASK-VERDICT-ONLY",
          verdict: "REJECT",
          requiredFixes: ["attach scorecard"],
          niceToHave: [],
          reviewedAt: "2026-03-31T10:00:00.000+08:00"
        },
        source: "manual"
      }),
    /require a scorecard/
  );
});

test("seed provider keeps requested review records pending", async () => {
  const provider = createSeedMemoryHubProvider();
  const record = await provider.createReviewRecord({
    request: {
      reviewId: "review_seed_001",
      taskId: "TASK-SEED",
      lane: "builder",
      reviewLevel: "L2",
      rubricId: "builder.v1",
      artifactRefs: ["/tmp/artifact.ts"]
    },
    source: "manual"
  });

  assert.equal(record.status, "requested");
  assert.equal(record.reviewedAt, null);

  const detail = await provider.getReviewRecord("review_seed_001");
  assert.equal(detail?.createdAt, record.createdAt);
});

test("seed provider preserves createdAt when the same reviewId is completed later", async () => {
  const provider = createSeedMemoryHubProvider();
  const first = await provider.createReviewRecord({
    request: {
      reviewId: "review_seed_update_001",
      taskId: "TASK-SEED-UPDATE",
      lane: "builder",
      reviewLevel: "L2",
      rubricId: "builder.v1",
      artifactRefs: ["/tmp/artifact.ts"]
    },
    source: "manual"
  });

  const second = await provider.createReviewRecord({
    request: {
      reviewId: "review_seed_update_001",
      taskId: "TASK-SEED-UPDATE",
      lane: "builder",
      reviewLevel: "L2",
      rubricId: "builder.v1",
      artifactRefs: ["/tmp/artifact.ts"]
    },
    scorecard: {
      reviewId: "review_seed_update_001",
      taskId: "TASK-SEED-UPDATE",
      lane: "builder",
      reviewLevel: "L2",
      rubricId: "builder.v1",
      artifactRefs: ["/tmp/artifact.ts"],
      hardGates: [],
      dimensions: [],
      penalties: [],
      totals: {
        rawScore: 4,
        penaltyTotal: 0,
        finalScore: 4
      },
      verdict: "PASS",
      requiredFixes: [],
      niceToHave: [],
      reviewers: {
        chief_reviewer: {
          status: "pass",
          reason: "ready"
        }
      },
      reviewedAt: "2026-03-31T12:00:00.000+08:00"
    },
    source: "manual"
  });

  assert.equal(second.createdAt, first.createdAt);
  assert.equal(second.status, "completed");
  assert.equal(second.reviewedAt, "2026-03-31T12:00:00.000+08:00");
});
