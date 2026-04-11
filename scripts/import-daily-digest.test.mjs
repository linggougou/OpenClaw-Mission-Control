import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

const SCRIPT_PATH = "/Users/ling/codeHome/A_OpenClaw/myOpenclaw/scripts/import-daily-digest.mjs";

function runImportScript(args, env = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [SCRIPT_PATH, ...args], {
      env: {
        ...process.env,
        ...env
      },
      stdio: ["ignore", "pipe", "pipe"]
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });

    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });

    child.on("close", (code) => {
      resolve({ code, stdout, stderr });
    });
  });
}

test("导入脚本允许把文件路径放在参数最后", async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), "digest-import-script-"));
  const inboxDir = path.join(root, "inbox");
  const sourcePath = path.join(root, "2026-04-11-linux-do-morning-paper.md");
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(inboxDir, { recursive: true });
  await writeFile(
    sourcePath,
    `---
id: digest-2026-04-11-linux-do-morning-paper
slug: 2026-04-11-linux-do-morning-paper
title: 4 月 11 日晨报
summary: 用于验证导入脚本参数顺序。
publishedAt: 2026-04-11T08:00:00.000+08:00
editionLabel: 2026.04.11 / 第 004 期
readingTimeMinutes: 6
sourceLabels: linux.do
keyTopics: 参数顺序 | 导入
dateline: 上海 · 周六晨报
sources: [{"id":"linux.do","label":"linux.do","itemCount":3}]
references: [{"id":"linux-do-topic-1","title":"线程一","url":"https://linux.do/t/topic-1","sourceId":"linux.do","sourceLabel":"linux.do"},{"id":"linux-do-topic-2","title":"线程二","url":"https://linux.do/t/topic-2","sourceId":"linux.do","sourceLabel":"linux.do"},{"id":"linux-do-topic-3","title":"线程三","url":"https://linux.do/t/topic-3","sourceId":"linux.do","sourceLabel":"linux.do"}]
---
# Linux.do 晨报

## 今日概览

用于测试导入脚本。
`,
    "utf8"
  );

  const result = await runImportScript(["--mode", "inbox", "--inbox-dir", inboxDir, sourcePath]);

  assert.equal(result.code, 0, result.stderr);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.ok, true);
  assert.equal(payload.mode, "inbox");
  const queuedFile = await readFile(path.join(inboxDir, path.basename(sourcePath)), "utf8");
  assert.match(queuedFile, /4 月 11 日晨报/);
});
