import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const testDir = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(testDir, "../src");

const targetFiles = [
  "app/server-utils.ts",
  "routes/system-routes.ts",
  "routes/operations-routes.ts",
  "routes/team-routes.ts",
  "routes/agent-routes.ts",
  "routes/session-routes.ts",
  "routes/settings-routes.ts"
];

for (const relativePath of targetFiles) {
  test(`${relativePath} 不再保留旧入口复制下来的无关导入`, async () => {
    const filePath = path.join(serverRoot, relativePath);
    const source = await readFile(filePath, "utf8");

    assert.doesNotMatch(source, /import Fastify from "fastify";/);
    assert.doesNotMatch(source, /import \{ pathToFileURL \} from "node:url";/);
  });
}
