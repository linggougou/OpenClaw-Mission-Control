import { Pool } from "pg";
import { compactIngestionEvents } from "../ingestion-compactor.js";

type CliArgs = {
  actor: string;
  eventKey?: string;
  limit: number;
};

function usage() {
  console.log(`Usage:
  DATABASE_URL=postgresql://... tsx src/scripts/compact-ingestion-events.ts [options]

Options:
  --limit N         Maximum uncompacted ingestion events to process. Default: 50
  --event-key KEY   Compact a single event key
  --actor NAME      Actor label recorded in provenance. Default: memory-hub-cli
  -h, --help        Show this message
`);
}

function parseArgs(argv: string[]): CliArgs {
  const result: CliArgs = {
    actor: "memory-hub-cli",
    limit: 50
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
      case "--event-key":
        {
          const eventKey = argv[++index]?.trim();
          if (eventKey) {
            result.eventKey = eventKey;
          }
        }
        break;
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
    application_name: "openclaw-memory-hub-compactor"
  });

  try {
    const result = await compactIngestionEvents(pool, {
      actor: args.actor,
      ...(args.eventKey ? { eventKey: args.eventKey } : {}),
      limit: args.limit
    });

    console.log(
      [
        `Memory Hub compaction complete.`,
        `scanned=${result.scanned}`,
        `compacted=${result.compacted}`,
        `skipped=${result.skipped}`,
        `episodes=${result.generatedEpisodes}`,
        `facts=${result.generatedFacts}`,
        `relations=${result.generatedRelations}`,
        `promotions=${result.generatedPromotions}`
      ].join(" ")
    );

    if (result.processedEventKeys.length > 0) {
      console.log(`Processed event keys: ${result.processedEventKeys.join(", ")}`);
    }
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Memory Hub compaction failed.");
  process.exit(1);
});
