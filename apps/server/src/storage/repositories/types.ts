import Database from "better-sqlite3";

export interface ControlPlaneDbOptions {
  filename?: string;
}

export type ControlPlaneDb = InstanceType<typeof Database>;
