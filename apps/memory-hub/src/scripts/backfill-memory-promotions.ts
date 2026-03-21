import { Pool } from "pg";
import { backfillMemoryPromotions } from "../memory-promotion-backfill.js";

type CliArgs = {
  actor: string;
  limit: number;
  target?: "episode" | "fact";
};

function usage() {
  console.log(`Usage:
  DATABASE_URL=postgresql://... tsx src/scripts/backfill-memory-promotions.ts [options]

Options:
  --limit N          Maximum missing promotions to repair. Default: 200
  --target TYPE      episode | fact
  --actor NAME       Repair actor label. Default: memory-hub-backfill-cli
  -h, --help         Show this message
`);
}

function parseArgs(argv: string[]): CliArgs {
  const result: CliArgs = {
    actor: "memory-hub-backfill-cli",
    limit: 200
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
      case "--target": {
        const target = argv[++index]?.trim();

        if (target === "episode" || target === "fact") {
          result.target = target;
          break;
        }

        throw new Error(`Invalid --target value: ${target ?? ""}`);
      }
      case "--actor":
        result.actor = argv[++index]?.trim() || result.actor;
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
    application_name: "openclaw-memory-hub-promotion-backfill"
  });

  try {
    const result = await backfillMemoryPromotions(pool, {
      actor: args.actor,
      ...(args.target ? { target: args.target } : {}),
      limit: args.limit
    });

    console.log(
      [
        `Memory promotion backfill complete.`,
        `scanned=${result.scanned}`,
        `repaired=${result.repaired}`,
        `skipped=${result.skipped}`
      ].join(" ")
    );

    if (result.processedPromotionKeys.length > 0) {
      console.log(`Processed promotion keys: ${result.processedPromotionKeys.join(", ")}`);
    }
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Memory promotion backfill failed.");
  process.exit(1);
});
