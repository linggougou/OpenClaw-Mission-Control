import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const testDir = path.dirname(fileURLToPath(import.meta.url));
const serverEntryPath = path.resolve(testDir, "../src/index.ts");

test("server 入口保持为干净的薄启动文件", async () => {
  const source = await readFile(serverEntryPath, "utf8");

  assert.doesNotMatch(source, /^(<<<<<<<|=======|>>>>>>>)/m);
  assert.match(source, /export\s+\{\s*buildServer\s*\}\s+from\s+"\.\/app\/build-server\.js";/);
  assert.match(source, /const app = buildServer\(\);/);
});
