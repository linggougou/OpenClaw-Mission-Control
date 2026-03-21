import {
  createBootstrapPool,
  seedDemoData
} from "./postgres-bootstrap-lib.js";

async function main() {
  const pool = createBootstrapPool();

  try {
    const result = await seedDemoData(pool);
    console.log(
      `Memory Hub demo seeded. agents=${result.agents} sessions=${result.sessions} openLoops=${result.openLoops} episodes=${result.episodes} facts=${result.facts} artifacts=${result.artifacts} recalls=${result.recalls}`
    );
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(
    error instanceof Error ? error.message : "Failed to seed Memory Hub demo data."
  );
  process.exitCode = 1;
});
