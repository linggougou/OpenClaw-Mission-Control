import { Pool } from "pg";
import { listPendingPromotions } from "../promotion-review.js";

type CliArgs = {
  limit: number;
  targetType?: string;
};

function usage() {
  console.log(`Usage:
  DATABASE_URL=postgresql://... tsx src/scripts/list-pending-promotions.ts [options]

Options:
  --limit N           Maximum rows to list. Default: 20
  --target-type TYPE  Optional target type filter, e.g. episode | fact | agent
  -h, --help          Show this message
`);
}

function parseArgs(argv: string[]): CliArgs {
  const result: CliArgs = {
    limit: 20
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    switch (arg) {
      case "--":
        break;
      case "--limit": {
        const rawValue = argv[++index] ?? "";
        const value = Number.parseInt(rawValue, 10);
        if (!Number.isFinite(value) || value <= 0) {
          throw new Error(`Invalid --limit value: ${rawValue}`);
        }
        result.limit = value;
        break;
      }
      case "--target-type":
        {
          const targetType = argv[++index]?.trim();
          if (targetType) {
            result.targetType = targetType;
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
    application_name: "openclaw-memory-hub-promotion-pending"
  });

  try {
    const items = await listPendingPromotions(pool, {
      limit: args.limit,
      ...(args.targetType ? { targetType: args.targetType } : {})
    });

    if (items.length === 0) {
      console.log("No pending promotions.");
      return;
    }

    for (const item of items) {
      console.log(
        [
          item.promotionKey,
          item.targetType,
          item.targetId,
          item.createdAt,
          item.originalEventType ?? "-",
          item.originalSource ?? "-"
        ].join("\t")
      );
    }
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "List pending promotions failed.");
  process.exit(1);
});
