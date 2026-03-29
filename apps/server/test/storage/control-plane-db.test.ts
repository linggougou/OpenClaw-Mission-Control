import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { openControlPlaneDb } from "../../src/storage/db.js";

test("openControlPlaneDb bootstraps the control-plane schema", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "mission-control-db-"));
  const dbPath = path.join(root, "mission-control.sqlite");
  const db = openControlPlaneDb({ filename: dbPath });

  try {
    const tables = db
      .prepare("select name from sqlite_master where type = 'table' order by name")
      .all()
      .map((row) => String((row as { name: string }).name));

    assert.ok(tables.includes("settings"));
    assert.ok(tables.includes("audit_events"));
    assert.ok(tables.includes("operations"));
    assert.ok(tables.includes("agent_drafts"));
  } finally {
    db.close();
  }
});
