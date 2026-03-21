import {
  applySchema,
  createBootstrapPool,
  seedDemoData
} from "./postgres-bootstrap-lib.js";

async function main() {
  const pool = createBootstrapPool();

  try {
    await applySchema(pool);
    const result = await seedDemoData(pool);
    console.log(
      `Memory Hub bootstrap complete. agents=${result.agents} sessions=${result.sessions} openLoops=${result.openLoops} episodes=${result.episodes} facts=${result.facts} artifacts=${result.artifacts} recalls=${result.recalls}`
    );
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(
    error instanceof Error ? error.message : "Failed to bootstrap Memory Hub demo."
  );
  process.exitCode = 1;
});
