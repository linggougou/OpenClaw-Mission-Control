import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import Fastify from "fastify";
import registerDailyDigestRoutes from "../src/routes/daily-digest-routes.js";

test("daily-digest 路由返回归档列表并按时间倒序排列", async () => {
  const archiveDir = await mkdtemp(path.join(tmpdir(), "daily-digest-archive-"));
  const inboxDir = await mkdtemp(path.join(tmpdir(), "daily-digest-inbox-"));

  await Promise.all([
    writeFile(
      path.join(archiveDir, "2026-04-07.md"),
      `---
id: digest-2026-04-07
slug: digest-2026-04-07
title: 4 月 7 日晚报
summary: 昨夜归档摘要
publishedAt: 2026-04-07T20:30:00.000+08:00
editionLabel: 2026.04.07 / 增刊
readingTimeMinutes: 5
sourceLabels: linux.do | github
keyTopics: 自动化 | 成本
dateline: 上海 · 增刊
---
# 4 月 7 日晚报

内容 A
`,
      "utf8"
    ),
    writeFile(
      path.join(archiveDir, "2026-04-08.md"),
      `---
id: digest-2026-04-08
slug: digest-2026-04-08
title: 4 月 8 日晨报
summary: 今日晨报摘要
publishedAt: 2026-04-08T08:00:00.000+08:00
editionLabel: 2026.04.08 / 第 001 期
readingTimeMinutes: 6
sourceLabels: linux.do
keyTopics: 工作流 | UI
dateline: 上海 · 晨报
---
# 4 月 8 日晨报

内容 B
`,
      "utf8"
    )
  ]);

  const originalArchivePath = process.env.MISSION_CONTROL_DIGEST_ARCHIVE_PATH;
  const originalInboxPath = process.env.MISSION_CONTROL_DIGEST_INBOX_PATH;
  process.env.MISSION_CONTROL_DIGEST_ARCHIVE_PATH = archiveDir;
  process.env.MISSION_CONTROL_DIGEST_INBOX_PATH = inboxDir;

  const app = Fastify({ logger: false });
  await app.register(registerDailyDigestRoutes);
  await app.ready();

  try {
    const response = await app.inject({
      method: "GET",
      url: "/api/daily-digests"
    });
    const body = JSON.parse(response.body) as {
      ok: boolean;
      data: {
        items: Array<{
          id: string;
          title: string;
          sourceLabels: string[];
        }>;
      };
    };

    assert.equal(response.statusCode, 200);
    assert.equal(body.ok, true);
    assert.equal(body.data.items.length, 2);
    assert.equal(body.data.items[0]?.id, "digest-2026-04-08");
    assert.equal(body.data.items[1]?.id, "digest-2026-04-07");
    assert.deepEqual(body.data.items[0]?.sourceLabels, ["linux.do"]);
  } finally {
    await app.close();

    if (typeof originalArchivePath === "string") {
      process.env.MISSION_CONTROL_DIGEST_ARCHIVE_PATH = originalArchivePath;
    } else {
      delete process.env.MISSION_CONTROL_DIGEST_ARCHIVE_PATH;
    }

    if (typeof originalInboxPath === "string") {
      process.env.MISSION_CONTROL_DIGEST_INBOX_PATH = originalInboxPath;
    } else {
      delete process.env.MISSION_CONTROL_DIGEST_INBOX_PATH;
    }
  }
});

test("daily-digest 路由返回指定归档正文", async () => {
  const archiveRoot = await mkdtemp(path.join(tmpdir(), "daily-digest-detail-"));
  const archiveDir = path.join(archiveRoot, "digests");
  const inboxDir = path.join(archiveRoot, "inbox");
  await mkdir(archiveDir, { recursive: true });
  await mkdir(inboxDir, { recursive: true });
  await writeFile(
    path.join(archiveDir, "2026-04-08.md"),
    `---
id: digest-2026-04-08
slug: morning-paper
title: 4 月 8 日晨报
summary: 今日晨报摘要
publishedAt: 2026-04-08T08:00:00.000+08:00
editionLabel: 2026.04.08 / 第 001 期
readingTimeMinutes: 6
sourceLabels: linux.do
keyTopics: 工作流 | UI
dateline: 上海 · 晨报
---
# 4 月 8 日晨报

## 今日概览

- 第一条
- 第二条
`,
    "utf8"
  );

  const originalArchivePath = process.env.MISSION_CONTROL_DIGEST_ARCHIVE_PATH;
  const originalInboxPath = process.env.MISSION_CONTROL_DIGEST_INBOX_PATH;
  process.env.MISSION_CONTROL_DIGEST_ARCHIVE_PATH = archiveDir;
  process.env.MISSION_CONTROL_DIGEST_INBOX_PATH = inboxDir;

  const app = Fastify({ logger: false });
  await app.register(registerDailyDigestRoutes);
  await app.ready();

  try {
    const response = await app.inject({
      method: "GET",
      url: "/api/daily-digests/morning-paper"
    });
    const body = JSON.parse(response.body) as {
      ok: boolean;
      data: {
        id: string;
        markdown: string;
        sources: Array<{ label: string }>;
      };
    };

    assert.equal(response.statusCode, 200);
    assert.equal(body.ok, true);
    assert.equal(body.data.id, "digest-2026-04-08");
    assert.match(body.data.markdown, /## 今日概览/);
    assert.equal(body.data.sources[0]?.label, "linux.do");
  } finally {
    await app.close();

    if (typeof originalArchivePath === "string") {
      process.env.MISSION_CONTROL_DIGEST_ARCHIVE_PATH = originalArchivePath;
    } else {
      delete process.env.MISSION_CONTROL_DIGEST_ARCHIVE_PATH;
    }

    if (typeof originalInboxPath === "string") {
      process.env.MISSION_CONTROL_DIGEST_INBOX_PATH = originalInboxPath;
    } else {
      delete process.env.MISSION_CONTROL_DIGEST_INBOX_PATH;
    }
  }
});

test("daily-digest 导入路由会写入归档文件并可被读取", async () => {
  const archiveRoot = await mkdtemp(path.join(tmpdir(), "daily-digest-import-"));
  const archiveDir = path.join(archiveRoot, "digests");
  const inboxDir = path.join(archiveRoot, "inbox");
  await mkdir(archiveDir, { recursive: true });
  await mkdir(inboxDir, { recursive: true });

  const originalArchivePath = process.env.MISSION_CONTROL_DIGEST_ARCHIVE_PATH;
  const originalInboxPath = process.env.MISSION_CONTROL_DIGEST_INBOX_PATH;
  process.env.MISSION_CONTROL_DIGEST_ARCHIVE_PATH = archiveDir;
  process.env.MISSION_CONTROL_DIGEST_INBOX_PATH = inboxDir;

  const app = Fastify({ logger: false });
  await app.register(registerDailyDigestRoutes);
  await app.ready();

  try {
    const importResponse = await app.inject({
      method: "POST",
      url: "/api/daily-digests/import",
      payload: {
        digest: {
          id: "digest-2026-04-09",
          slug: "linux-do-morning-paper",
          title: "4 月 9 日晨报",
          summary: "今天聚焦工作流编排与归档协议。",
          publishedAt: "2026-04-09T08:00:00.000+08:00",
          editionLabel: "2026.04.09 / 第 002 期",
          readingTimeMinutes: 7,
          sourceLabels: ["linux.do", "github"],
          keyTopics: ["工作流", "归档协议"],
          dateline: "上海 · 周四晨报",
          sources: [
            {
              id: "linux.do",
              label: "linux.do",
              itemCount: 16
            },
            {
              id: "github",
              label: "GitHub",
              itemCount: 4
            }
          ],
          markdown: "# 4 月 9 日晨报\n\n## 今日概览\n\n- 第一条\n- 第二条\n"
        }
      }
    });
    const importBody = JSON.parse(importResponse.body) as {
      ok: boolean;
      data: {
        digestId: string;
        slug: string;
        archiveFile: string;
      };
    };

    assert.equal(importResponse.statusCode, 200);
    assert.equal(importBody.ok, true);
    assert.equal(importBody.data.digestId, "digest-2026-04-09");
    assert.equal(importBody.data.slug, "linux-do-morning-paper");
    assert.equal(importBody.data.archiveFile, "linux-do-morning-paper.md");

    const archiveRaw = await readFile(
      path.join(archiveDir, importBody.data.archiveFile),
      "utf8"
    );

    assert.match(archiveRaw, /title: 4 月 9 日晨报/);
    assert.match(archiveRaw, /sources: \[/);

    const detailResponse = await app.inject({
      method: "GET",
      url: "/api/daily-digests/linux-do-morning-paper"
    });
    const detailBody = JSON.parse(detailResponse.body) as {
      ok: boolean;
      data: {
        id: string;
        sources: Array<{ label: string; itemCount: number }>;
      };
    };

    assert.equal(detailResponse.statusCode, 200);
    assert.equal(detailBody.ok, true);
    assert.equal(detailBody.data.id, "digest-2026-04-09");
    assert.equal(detailBody.data.sources[0]?.itemCount, 16);
    assert.equal(detailBody.data.sources[1]?.label, "GitHub");
  } finally {
    await app.close();

    if (typeof originalArchivePath === "string") {
      process.env.MISSION_CONTROL_DIGEST_ARCHIVE_PATH = originalArchivePath;
    } else {
      delete process.env.MISSION_CONTROL_DIGEST_ARCHIVE_PATH;
    }

    if (typeof originalInboxPath === "string") {
      process.env.MISSION_CONTROL_DIGEST_INBOX_PATH = originalInboxPath;
    } else {
      delete process.env.MISSION_CONTROL_DIGEST_INBOX_PATH;
    }
  }
});

test("daily-digest 导入路由在请求体非法时返回 400", async () => {
  const archiveDir = await mkdtemp(path.join(tmpdir(), "daily-digest-import-invalid-"));
  const inboxDir = await mkdtemp(path.join(tmpdir(), "daily-digest-inbox-invalid-"));
  const originalArchivePath = process.env.MISSION_CONTROL_DIGEST_ARCHIVE_PATH;
  const originalInboxPath = process.env.MISSION_CONTROL_DIGEST_INBOX_PATH;
  process.env.MISSION_CONTROL_DIGEST_ARCHIVE_PATH = archiveDir;
  process.env.MISSION_CONTROL_DIGEST_INBOX_PATH = inboxDir;

  const app = Fastify({ logger: false });
  await app.register(registerDailyDigestRoutes);
  await app.ready();

  try {
    const response = await app.inject({
      method: "POST",
      url: "/api/daily-digests/import",
      payload: {
        digest: {
          id: "",
          slug: "broken",
          title: "坏数据",
          summary: "坏数据",
          publishedAt: "2026-04-09T08:00:00.000+08:00",
          editionLabel: "2026.04.09",
          readingTimeMinutes: 0,
          sourceLabels: [],
          keyTopics: [],
          dateline: "无",
          sources: [],
          markdown: ""
        }
      }
    });
    const body = JSON.parse(response.body) as {
      ok: boolean;
      message: string;
    };

    assert.equal(response.statusCode, 400);
    assert.equal(body.ok, false);
    assert.match(body.message, /Expected string|min|at least|greater than/i);
  } finally {
    await app.close();

    if (typeof originalArchivePath === "string") {
      process.env.MISSION_CONTROL_DIGEST_ARCHIVE_PATH = originalArchivePath;
    } else {
      delete process.env.MISSION_CONTROL_DIGEST_ARCHIVE_PATH;
    }

    if (typeof originalInboxPath === "string") {
      process.env.MISSION_CONTROL_DIGEST_INBOX_PATH = originalInboxPath;
    } else {
      delete process.env.MISSION_CONTROL_DIGEST_INBOX_PATH;
    }
  }
});

test("daily-digest 列表读取时会自动吸收 inbox 中的新日报", async () => {
  const digestRoot = await mkdtemp(path.join(tmpdir(), "daily-digest-inbox-sync-"));
  const archiveDir = path.join(digestRoot, "archive");
  const inboxDir = path.join(digestRoot, "inbox");
  await mkdir(archiveDir, { recursive: true });
  await mkdir(inboxDir, { recursive: true });

  await writeFile(
    path.join(inboxDir, "2026-04-10-linux-do-morning-paper.md"),
    `---
id: digest-2026-04-10-linux-do-morning-paper
slug: 2026-04-10-linux-do-morning-paper
title: 4 月 10 日晨报
summary: 这是通过 inbox 投递的新日报。
publishedAt: 2026-04-10T08:00:00.000+08:00
editionLabel: 2026.04.10 / 第 003 期
readingTimeMinutes: 6
sourceLabels: linux.do
keyTopics: inbox | 解耦
dateline: 上海 · 周五晨报
sources: [{"id":"linux.do","label":"linux.do","itemCount":3}]
---
# 4 月 10 日晨报

## 今日概览

- 通过 inbox 投递。
`,
    "utf8"
  );

  const originalArchivePath = process.env.MISSION_CONTROL_DIGEST_ARCHIVE_PATH;
  const originalInboxPath = process.env.MISSION_CONTROL_DIGEST_INBOX_PATH;
  process.env.MISSION_CONTROL_DIGEST_ARCHIVE_PATH = archiveDir;
  process.env.MISSION_CONTROL_DIGEST_INBOX_PATH = inboxDir;

  const app = Fastify({ logger: false });
  await app.register(registerDailyDigestRoutes);
  await app.ready();

  try {
    const response = await app.inject({
      method: "GET",
      url: "/api/daily-digests"
    });
    const body = JSON.parse(response.body) as {
      ok: boolean;
      data: {
        items: Array<{ id: string }>;
      };
    };

    assert.equal(response.statusCode, 200);
    assert.equal(body.ok, true);
    assert.equal(body.data.items[0]?.id, "digest-2026-04-10-linux-do-morning-paper");

    const archiveRaw = await readFile(
      path.join(archiveDir, "2026-04-10-linux-do-morning-paper.md"),
      "utf8"
    );
    assert.match(archiveRaw, /4 月 10 日晨报/);

    await assert.rejects(
      readFile(path.join(inboxDir, "2026-04-10-linux-do-morning-paper.md"), "utf8")
    );
  } finally {
    await app.close();

    if (typeof originalArchivePath === "string") {
      process.env.MISSION_CONTROL_DIGEST_ARCHIVE_PATH = originalArchivePath;
    } else {
      delete process.env.MISSION_CONTROL_DIGEST_ARCHIVE_PATH;
    }

    if (typeof originalInboxPath === "string") {
      process.env.MISSION_CONTROL_DIGEST_INBOX_PATH = originalInboxPath;
    } else {
      delete process.env.MISSION_CONTROL_DIGEST_INBOX_PATH;
    }
  }
});
