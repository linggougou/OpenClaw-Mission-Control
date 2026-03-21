import {
  applySchema,
  createBootstrapPool
} from "./postgres-bootstrap-lib.js";

async function main() {
  const pool = createBootstrapPool();

  try {
    await applySchema(pool);
    console.log("Memory Hub schema applied.");
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(
    error instanceof Error ? error.message : "Failed to apply Memory Hub schema."
  );
  process.exitCode = 1;
});
