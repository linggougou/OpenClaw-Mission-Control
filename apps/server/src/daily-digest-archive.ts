import { mkdir, readdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import {
  DailyDigestArchiveSourceSchema,
  DailyDigestArchiveDetailSchema,
  type DailyDigestArchiveImportResult,
  DailyDigestArchiveDetail,
  DailyDigestArchiveListItem
} from "@openclaw-mission-control/shared";

type ParsedDigestArchive = DailyDigestArchiveDetail;

const BUILTIN_DIGEST_ARCHIVES: ParsedDigestArchive[] = [
  {
    id: "2026-04-08-linux-do-morning-brief",
    slug: "2026-04-08-linux-do-morning-brief",
    title: "Linux.do 晨报：工具热、工作流热、模型实战热",
    summary:
      "今天的讨论热点集中在工作流自动化、桌面端代理体验和模型调用成本。整体情绪偏积极，适合晨读后直接拉一份待跟进清单。",
    publishedAt: "2026-04-08T08:00:00.000+08:00",
    editionLabel: "2026.04.08 / 第 001 期",
    readingTimeMinutes: 6,
    sourceLabels: ["linux.do"],
    keyTopics: ["工作流自动化", "桌面代理", "模型成本", "工程实践"],
    dateline: "上海 · 周三早报",
    sources: [
      {
        id: "linux.do",
        label: "linux.do",
        itemCount: 18
      }
    ],
    markdown: `# Linux.do 晨报

> 上海 · 周三早报

## 今日概览

今天的公开讨论里，最强的信号不是“又有新工具”，而是大家开始更认真地比较工作流编排、桌面代理体验和模型成本。换句话说，讨论正在从尝鲜转向“怎么真正放进日常工作”。

## 头条

- 工作流编排依旧最热，大家更关注“怎么稳定跑起来”，而不是单点 demo。
- 桌面代理和 IDE 协作体验被反复提到，说明“可操作性”正在超过“能力炫技”。
- 模型调用成本开始进入更多人的日常判断，价格、吞吐和延迟被放到一起比较。

## 分主题摘要

### 1. 工作流自动化

社区里高频出现的是“如何把多工具串起来”以及“怎么让失败重试更可控”。这类帖子值得跟进，因为它们会直接影响我们后续的定时抓取、摘要生成和归档策略。

### 2. 桌面代理体验

不少讨论在比较桌面端代理和终端/IDE 插件的差别。大家更在乎的是操作闭环是否顺手，而不是单个 benchmark。

### 3. 模型成本与稳定性

关于成本的讨论已经不只是“便宜还是贵”，而是“能不能在固定预算里稳定地产出日报”。这对我们后面做多来源日报尤其重要。

## 值得继续跟踪

- 工作流失败重试与幂等策略
- 桌面端代理的人机交互样式
- 模型预算控制与摘要质量平衡

## 原文线索

- linux.do / 自动化工作流讨论串
- linux.do / 桌面代理体验反馈串
- linux.do / 模型成本与使用策略讨论串
`
  },
  {
    id: "2026-04-07-linux-do-evening-edition",
    slug: "2026-04-07-linux-do-evening-edition",
    title: "Linux.do 晚报归档：从新鲜工具转向稳定交付",
    summary:
      "昨晚的讨论更偏实务，大家开始拆解哪些链路可以进生产、哪些仍然适合试验田。这份归档适合作为今天晨报的背景板。",
    publishedAt: "2026-04-07T20:30:00.000+08:00",
    editionLabel: "2026.04.07 / 归档增刊",
    readingTimeMinutes: 5,
    sourceLabels: ["linux.do"],
    keyTopics: ["生产化", "重试策略", "摘要质量"],
    dateline: "上海 · 归档增刊",
    sources: [
      {
        id: "linux.do",
        label: "linux.do",
        itemCount: 11
      }
    ],
    markdown: `# Linux.do 晚报归档

> 上海 · 归档增刊

## 昨晚发生了什么

昨晚更像是一轮“务实校准”。大家开始区分什么属于高价值基础设施，什么还只是看起来很厉害的实验组合。

## 关键信号

- 越来越多帖子在强调“失败后怎么回到可控状态”。
- 摘要质量不再只看华丽程度，而是看能不能支撑第二天继续行动。
- 多来源整合开始出现，但统一归档和去重仍是空白区。

## 后续启发

如果我们要做自己的日报系统，真正的价值不是把内容抓下来，而是把“每天继续读什么、为什么读”表达清楚。
`
  }
];

function resolveDigestArchiveDir() {
  return (
    process.env.MISSION_CONTROL_DIGEST_ARCHIVE_PATH ??
    path.join(process.env.HOME ?? homedir(), ".openclaw", "mission-control", "daily-digests")
  );
}

function resolveDigestInboxDir() {
  return (
    process.env.MISSION_CONTROL_DIGEST_INBOX_PATH ??
    path.join(process.env.HOME ?? homedir(), ".openclaw", "exports", "daily-digests", "inbox")
  );
}

function resolveDigestFailedDir() {
  return (
    process.env.MISSION_CONTROL_DIGEST_FAILED_PATH ??
    path.join(process.env.HOME ?? homedir(), ".openclaw", "exports", "daily-digests", "failed")
  );
}

function normalizeListItem(detail: ParsedDigestArchive): DailyDigestArchiveListItem {
  return {
    id: detail.id,
    slug: detail.slug,
    title: detail.title,
    summary: detail.summary,
    publishedAt: detail.publishedAt,
    editionLabel: detail.editionLabel,
    readingTimeMinutes: detail.readingTimeMinutes,
    sourceLabels: detail.sourceLabels,
    keyTopics: detail.keyTopics,
    dateline: detail.dateline
  };
}

function parseList(value: string | undefined) {
  return (value ?? "")
    .split("|")
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseNumber(value: string | undefined, fallback: number) {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function ensureTrailingNewline(value: string) {
  return value.endsWith("\n") ? value : `${value}\n`;
}

function normalizeFrontmatterValue(value: string) {
  return value.replace(/\r?\n/g, " ").trim();
}

function serializeList(values: string[]) {
  return values
    .map((value) => normalizeFrontmatterValue(value))
    .filter(Boolean)
    .join(" | ");
}

function parseSources(value: string | undefined, sourceLabels: string[]) {
  if (!value?.trim()) {
    return sourceLabels.map((label) => ({
      id: label.toLowerCase().replace(/\s+/g, "-"),
      label,
      itemCount: 0
    }));
  }

  try {
    const parsed = JSON.parse(value);
    const result = DailyDigestArchiveSourceSchema.array().safeParse(parsed);

    if (result.success) {
      return result.data;
    }
  } catch {
    // Ignore invalid persisted sources and fall back to source labels.
  }

  return sourceLabels.map((label) => ({
    id: label.toLowerCase().replace(/\s+/g, "-"),
    label,
    itemCount: 0
  }));
}

function sanitizeArchiveSlug(value: string) {
  const normalized = value
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized || "daily-digest";
}

function buildArchiveFilename(detail: ParsedDigestArchive) {
  return `${sanitizeArchiveSlug(detail.slug || detail.id)}.md`;
}

function buildArchiveFileContent(detail: ParsedDigestArchive) {
  const frontmatterLines = [
    `id: ${normalizeFrontmatterValue(detail.id)}`,
    `slug: ${normalizeFrontmatterValue(detail.slug)}`,
    `title: ${normalizeFrontmatterValue(detail.title)}`,
    `summary: ${normalizeFrontmatterValue(detail.summary)}`,
    `publishedAt: ${normalizeFrontmatterValue(detail.publishedAt)}`,
    `editionLabel: ${normalizeFrontmatterValue(detail.editionLabel)}`,
    `readingTimeMinutes: ${String(detail.readingTimeMinutes)}`,
    `sourceLabels: ${serializeList(detail.sourceLabels)}`,
    `keyTopics: ${serializeList(detail.keyTopics)}`,
    `dateline: ${normalizeFrontmatterValue(detail.dateline)}`,
    `sources: ${JSON.stringify(detail.sources)}`
  ];

  const markdown = ensureTrailingNewline(detail.markdown.trim());
  return `---\n${frontmatterLines.join("\n")}\n---\n${markdown}`;
}

function parseFrontmatter(raw: string) {
  if (!raw.startsWith("---\n")) {
    return {
      frontmatter: {} as Record<string, string>,
      body: raw.trim()
    };
  }

  const endIndex = raw.indexOf("\n---\n", 4);

  if (endIndex < 0) {
    return {
      frontmatter: {} as Record<string, string>,
      body: raw.trim()
    };
  }

  const header = raw.slice(4, endIndex);
  const body = raw.slice(endIndex + 5).trim();
  const frontmatter: Record<string, string> = {};

  for (const line of header.split("\n")) {
    const separatorIndex = line.indexOf(":");

    if (separatorIndex <= 0) {
      continue;
    }

    const key = line.slice(0, separatorIndex).trim();
    const value = line.slice(separatorIndex + 1).trim();

    if (!key) {
      continue;
    }

    frontmatter[key] = value;
  }

  return {
    frontmatter,
    body
  };
}

function parseArchiveFile(filename: string, raw: string): ParsedDigestArchive {
  const basename = filename.replace(/\.md$/i, "");
  const { frontmatter, body } = parseFrontmatter(raw);
  const id = frontmatter.id ?? basename;
  const slug = frontmatter.slug ?? basename;
  const title = frontmatter.title ?? basename;
  const summary = frontmatter.summary ?? "暂无摘要。";
  const publishedAt = frontmatter.publishedAt ?? new Date().toISOString();
  const editionLabel = frontmatter.editionLabel ?? publishedAt.slice(0, 10);
  const readingTimeMinutes = parseNumber(frontmatter.readingTimeMinutes, 5);
  const sourceLabels = parseList(frontmatter.sourceLabels);
  const keyTopics = parseList(frontmatter.keyTopics);
  const dateline = frontmatter.dateline ?? "归档版";
  const sources = parseSources(frontmatter.sources, sourceLabels);

  return {
    id,
    slug,
    title,
    summary,
    publishedAt,
    editionLabel,
    readingTimeMinutes,
    sourceLabels,
    keyTopics,
    dateline,
    sources,
    markdown: body
  };
}

function parseInboxArchiveFile(filename: string, raw: string): ParsedDigestArchive {
  const { frontmatter, body } = parseFrontmatter(raw);
  const requiredKeys = [
    "id",
    "slug",
    "title",
    "summary",
    "publishedAt",
    "editionLabel",
    "readingTimeMinutes",
    "sourceLabels",
    "dateline"
  ];

  for (const key of requiredKeys) {
    if (!frontmatter[key]?.trim()) {
      throw new Error(`日报 inbox 文件缺少必填字段：${key}`);
    }
  }

  if (!body.trim()) {
    throw new Error("日报 inbox 文件缺少 markdown 正文。");
  }

  return DailyDigestArchiveDetailSchema.parse(parseArchiveFile(filename, raw));
}

async function moveInboxFileToFailed(filePath: string) {
  const failedDir = resolveDigestFailedDir();
  const failedName = `${path.basename(filePath, ".md")}.${Date.now()}.failed.md`;
  await mkdir(failedDir, { recursive: true });
  await rename(filePath, path.join(failedDir, failedName));
}

async function absorbDigestInbox() {
  const inboxDir = resolveDigestInboxDir();

  let filenames: string[];

  try {
    filenames = (await readdir(inboxDir)).filter((filename) => filename.endsWith(".md"));
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error ? String(error.code) : null;

    if (code === "ENOENT") {
      return;
    }

    throw error;
  }

  if (filenames.length === 0) {
    return;
  }

  for (const filename of filenames.sort()) {
    const filePath = path.join(inboxDir, filename);

    try {
      const raw = await readFile(filePath, "utf8");
      const digest = parseInboxArchiveFile(filename, raw);
      await importDailyDigestArchive(digest);
      await unlink(filePath);
    } catch (error) {
      await moveInboxFileToFailed(filePath);
      void error;
    }
  }
}

async function readArchiveFiles() {
  const archiveDir = resolveDigestArchiveDir();

  try {
    const filenames = (await readdir(archiveDir)).filter((filename) => filename.endsWith(".md"));

    if (filenames.length === 0) {
      return [];
    }

    const archives = await Promise.all(
      filenames.map(async (filename) => {
        const raw = await readFile(path.join(archiveDir, filename), "utf8");
        return parseArchiveFile(filename, raw);
      })
    );

    return archives;
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error ? String(error.code) : null;

    if (code === "ENOENT") {
      return [];
    }

    throw error;
  }
}

async function loadArchives() {
  await absorbDigestInbox();
  const archiveFiles = await readArchiveFiles();
  const archives = archiveFiles.length > 0 ? archiveFiles : BUILTIN_DIGEST_ARCHIVES;

  return [...archives].sort((left, right) => {
    return Date.parse(right.publishedAt) - Date.parse(left.publishedAt);
  });
}

export async function listDailyDigestArchives() {
  const archives = await loadArchives();
  return archives.map(normalizeListItem);
}

export async function readDailyDigestArchive(digestId: string) {
  const archives = await loadArchives();

  return (
    archives.find((archive) => archive.id === digestId || archive.slug === digestId) ?? null
  );
}

export async function importDailyDigestArchive(
  digest: ParsedDigestArchive
): Promise<DailyDigestArchiveImportResult> {
  const archiveDir = resolveDigestArchiveDir();
  const archiveFile = buildArchiveFilename(digest);
  const targetPath = path.join(archiveDir, archiveFile);
  const storedAt = new Date().toISOString();

  await mkdir(archiveDir, { recursive: true });
  await writeFile(targetPath, buildArchiveFileContent(digest), "utf8");

  return {
    digestId: digest.id,
    slug: digest.slug,
    archiveFile,
    storedAt
  };
}
