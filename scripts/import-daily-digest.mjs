#!/usr/bin/env node

import { copyFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";

function printUsage() {
  console.error(
    "用法：node scripts/import-daily-digest.mjs <日报文件路径> [--inbox-dir <目录>] [--mode inbox|http] [--base-url http://127.0.0.1:4311]"
  );
}

function parseArgs(argv) {
  const args = [...argv];
  let filePath = "";

  let mode = "inbox";
  let baseUrl = process.env.MISSION_CONTROL_BASE_URL?.trim() || "http://127.0.0.1:4311";
  let inboxDir =
    process.env.MISSION_CONTROL_DIGEST_INBOX_PATH?.trim() ||
    path.join(
      process.env.HOME || process.env.USERPROFILE || "",
      ".openclaw",
      "exports",
      "daily-digests",
      "inbox"
    );

  while (args.length > 0) {
    const current = args.shift();

    if (current === "--mode") {
      const nextValue = args.shift();

      if (nextValue !== "inbox" && nextValue !== "http") {
        throw new Error("--mode 仅支持 inbox 或 http。");
      }

      mode = nextValue;
      continue;
    }

    if (current === "--base-url") {
      const nextValue = args.shift();

      if (!nextValue) {
        throw new Error("--base-url 缺少值。");
      }

      baseUrl = nextValue.trim();
      continue;
    }

    if (current === "--inbox-dir") {
      const nextValue = args.shift();

      if (!nextValue) {
        throw new Error("--inbox-dir 缺少值。");
      }

      inboxDir = nextValue.trim();
      continue;
    }

    if (!current.startsWith("-") && !filePath) {
      filePath = current;
      continue;
    }

    if (!current.startsWith("-") && filePath) {
      throw new Error(`重复提供日报文件路径：${current}`);
    }

    throw new Error(`不支持的参数：${current}`);
  }

  if (!filePath) {
    throw new Error("缺少日报文件路径。");
  }

  return {
    filePath: path.resolve(filePath),
    mode,
    baseUrl: baseUrl.replace(/\/+$/, ""),
    inboxDir: path.resolve(inboxDir)
  };
}

function parseList(value) {
  return (value ?? "")
    .split("|")
    .map((item) => item.trim())
    .filter(Boolean);
}

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseFrontmatter(raw) {
  if (!raw.startsWith("---\n")) {
    throw new Error("日报文件缺少 frontmatter。");
  }

  const endIndex = raw.indexOf("\n---\n", 4);

  if (endIndex < 0) {
    throw new Error("日报文件 frontmatter 未正确结束。");
  }

  const header = raw.slice(4, endIndex);
  const body = raw.slice(endIndex + 5).trim();
  const frontmatter = {};

  for (const line of header.split("\n")) {
    const separatorIndex = line.indexOf(":");

    if (separatorIndex <= 0) {
      continue;
    }

    const key = line.slice(0, separatorIndex).trim();
    const value = line.slice(separatorIndex + 1).trim();

    if (key) {
      frontmatter[key] = value;
    }
  }

  return {
    frontmatter,
    markdown: body
  };
}

function normalizeSources(frontmatter, sourceLabels) {
  if (typeof frontmatter.sources === "string" && frontmatter.sources.trim()) {
    try {
      const parsed = JSON.parse(frontmatter.sources);

      if (Array.isArray(parsed)) {
        return parsed.map((entry) => ({
          id: String(entry.id ?? "").trim(),
          label: String(entry.label ?? "").trim(),
          itemCount: Number.isFinite(entry.itemCount) ? Number(entry.itemCount) : 0
        }));
      }
    } catch {
      // Ignore invalid sources JSON and fall back to source labels.
    }
  }

  return sourceLabels.map((label) => ({
    id: label.toLowerCase().replace(/\s+/g, "-"),
    label,
    itemCount: 0
  }));
}

function normalizeReferences(frontmatter) {
  const rawValue =
    typeof frontmatter.references === "string" && frontmatter.references.trim()
      ? frontmatter.references
      : typeof frontmatter.originalPosts === "string" && frontmatter.originalPosts.trim()
        ? frontmatter.originalPosts
        : "";

  if (rawValue) {
    try {
      const parsed = JSON.parse(rawValue);

      if (Array.isArray(parsed)) {
        return parsed
          .map((entry) => {
            const url = String(entry?.url ?? "").trim();

            if (!url) {
              return null;
            }

            return {
              id: entry?.id ? String(entry.id).trim() : undefined,
              url,
              title: entry?.title ? String(entry.title).trim() : undefined,
              sourceId: entry?.sourceId ? String(entry.sourceId).trim() : undefined,
              sourceLabel: entry?.sourceLabel ? String(entry.sourceLabel).trim() : undefined
            };
          })
          .filter(Boolean);
      }
    } catch {
      // Ignore invalid JSON, server will fall back if needed.
    }
  }

  return [];
}

function buildDigestPayload(filePath, raw) {
  const basename = path.basename(filePath, path.extname(filePath));
  const { frontmatter, markdown } = parseFrontmatter(raw);
  const sourceLabels = parseList(frontmatter.sourceLabels);
  const keyTopics = parseList(frontmatter.keyTopics);
  const digest = {
    id: (frontmatter.id ?? basename).trim(),
    slug: (frontmatter.slug ?? basename).trim(),
    title: (frontmatter.title ?? basename).trim(),
    summary: (frontmatter.summary ?? "").trim(),
    publishedAt: (frontmatter.publishedAt ?? "").trim(),
    editionLabel: (frontmatter.editionLabel ?? "").trim(),
    readingTimeMinutes: parsePositiveInt(frontmatter.readingTimeMinutes, 5),
    sourceLabels,
    keyTopics,
    dateline: (frontmatter.dateline ?? "归档版").trim(),
    sources: normalizeSources(frontmatter, sourceLabels),
    references: normalizeReferences(frontmatter),
    markdown
  };

  const requiredFields = [
    ["id", digest.id],
    ["slug", digest.slug],
    ["title", digest.title],
    ["summary", digest.summary],
    ["publishedAt", digest.publishedAt],
    ["editionLabel", digest.editionLabel],
    ["dateline", digest.dateline],
    ["markdown", digest.markdown]
  ];

  for (const [key, value] of requiredFields) {
    if (!value) {
      throw new Error(`日报文件缺少必填字段：${key}`);
    }
  }

  if (digest.sourceLabels.length === 0) {
    throw new Error("日报文件缺少 sourceLabels。");
  }

  return {
    digest
  };
}

async function importDigest() {
  const { filePath, mode, baseUrl, inboxDir } = parseArgs(process.argv.slice(2));
  const raw = await readFile(filePath, "utf8");
  const payload = buildDigestPayload(filePath, raw);

  if (mode === "inbox") {
    await mkdir(inboxDir, { recursive: true });
    const targetPath = path.join(inboxDir, path.basename(filePath));
    await copyFile(filePath, targetPath);
    console.log(
      JSON.stringify(
        {
          ok: true,
          mode: "inbox",
          digestId: payload.digest.id,
          slug: payload.digest.slug,
          queuedFile: targetPath
        },
        null,
        2
      )
    );
    return;
  }

  const response = await fetch(`${baseUrl}/api/daily-digests/import`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify(payload)
  });

  const bodyText = await response.text();
  let body;

  try {
    body = JSON.parse(bodyText);
  } catch {
    throw new Error(`导入接口返回了非 JSON 响应：${bodyText}`);
  }

  if (!response.ok) {
    throw new Error(body?.message || `导入失败，HTTP ${response.status}`);
  }

  console.log(JSON.stringify(body, null, 2));
}

importDigest().catch((error) => {
  console.error(error instanceof Error ? error.message : "日报导入失败。");
  process.exit(1);
});
