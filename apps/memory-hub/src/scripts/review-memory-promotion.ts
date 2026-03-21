import { Pool } from "pg";
import { reviewMemoryPromotion, type PromotionDecision } from "../promotion-review.js";

type CliArgs = {
  promotionKey: string;
  decision: PromotionDecision;
  actor: string;
  comment?: string;
  reviewSource?: string;
};

function usage() {
  console.log(`Usage:
  DATABASE_URL=postgresql://... tsx src/scripts/review-memory-promotion.ts --promotion-key KEY --decision approved|rejected --actor NAME [options]

Options:
  --comment TEXT        Optional review comment
  --source SOURCE       Review source label. Default: memory-hub-cli
  -h, --help            Show this message
`);
}

function parseArgs(argv: string[]): CliArgs {
  const result: CliArgs = {
    promotionKey: "",
    decision: "approved" as PromotionDecision,
    actor: "",
    reviewSource: "memory-hub-cli"
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    switch (arg) {
      case "--":
        break;
      case "--promotion-key":
        result.promotionKey = argv[++index] ?? "";
        break;
      case "--decision": {
        const decision = (argv[++index] ?? "").trim();
        if (decision === "approved" || decision === "rejected") {
          result.decision = decision;
          break;
        }
        throw new Error(`Invalid --decision value: ${decision}`);
      }
      case "--actor":
        result.actor = argv[++index] ?? "";
        break;
      case "--comment":
        result.comment = argv[++index] ?? "";
        break;
      case "--source":
        {
          const reviewSource = argv[++index]?.trim();
          if (reviewSource) {
            result.reviewSource = reviewSource;
          }
        }
        break;
      case "-h":
      case "--help":
        usage();
        process.exit(0);
      default:
        throw new Error(`Unexpected argument: ${arg}`);
    }
  }

  if (!result.promotionKey.trim()) {
    throw new Error("--promotion-key is required.");
  }

  if (!result.actor.trim()) {
    throw new Error("--actor is required.");
  }

  return result;
}

function requireDatabaseUrl() {
  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required.");
  }

  return databaseUrl;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const pool = new Pool({
    connectionString: requireDatabaseUrl(),
    max: Number.parseInt(process.env.MEMORY_HUB_PG_POOL_MAX ?? "4", 10),
    application_name: "openclaw-memory-hub-promotion-review"
  });

  try {
    const result = await reviewMemoryPromotion(pool, {
      promotionKey: args.promotionKey.trim(),
      decision: args.decision,
      actor: args.actor.trim(),
      ...(args.comment?.trim() ? { comment: args.comment.trim() } : {}),
      ...(args.reviewSource?.trim() ? { reviewSource: args.reviewSource.trim() } : {})
    });

    console.log(
      [
        `Memory promotion review ${result.outcome}.`,
        `promotionKey=${result.promotionKey}`,
        `previousDecision=${result.previousDecision}`,
        `decision=${result.decision}`,
        `decidedBy=${result.decidedBy ?? "-"}`,
        `decidedAt=${result.decidedAt ?? "-"}`
      ].join(" ")
    );

    if (result.comment) {
      console.log(`Comment: ${result.comment}`);
    }
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Memory promotion review failed.");
  process.exit(1);
});
