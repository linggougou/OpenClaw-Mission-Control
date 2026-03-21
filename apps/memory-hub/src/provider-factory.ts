import { createPostgresMemoryHubProvider } from "./postgres-provider.js";
import { createSeedMemoryHubProvider } from "./seed-provider.js";
import type { MemoryHubProvider } from "./provider-types.js";

export type MemoryHubProviderMode = "seed" | "postgres";

function parseProviderMode(input?: string | null): MemoryHubProviderMode {
  if (input?.trim() === "postgres") {
    return "postgres";
  }

  return "seed";
}

export function createMemoryHubProviderFromEnv(): MemoryHubProvider {
  const providerMode = parseProviderMode(process.env.MEMORY_HUB_PROVIDER);

  if (providerMode === "postgres") {
    const databaseUrl = process.env.DATABASE_URL?.trim();

    if (!databaseUrl) {
      throw new Error(
        "MEMORY_HUB_PROVIDER=postgres requires DATABASE_URL to be set."
      );
    }

    return createPostgresMemoryHubProvider({
      databaseUrl
    });
  }

  return createSeedMemoryHubProvider();
}
