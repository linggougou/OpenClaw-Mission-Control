import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import Database from "better-sqlite3";
import type {
  ControlPlaneDb,
  ControlPlaneDbOptions
} from "./repositories/types.js";

const DEFAULT_CONTROL_PLANE_DB_PATH = path.join(
  process.env.HOME ?? process.cwd(),
  ".openclaw",
  "mission-control",
  "control-plane.sqlite"
);

function resolveControlPlaneDbFilename(input?: ControlPlaneDbOptions) {
  return input?.filename ?? process.env.MISSION_CONTROL_DB_PATH ?? DEFAULT_CONTROL_PLANE_DB_PATH;
}

function readControlPlaneMigrations() {
  const migrationUrl = new URL("./migrations/001_control_plane.sql", import.meta.url);
  return readFileSync(fileURLToPath(migrationUrl), "utf8");
}

export function openControlPlaneDb(input?: ControlPlaneDbOptions): ControlPlaneDb {
  const filename = resolveControlPlaneDbFilename(input);
  mkdirSync(path.dirname(filename), { recursive: true });

  const db = new Database(filename);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(readControlPlaneMigrations());
  return db;
}
