import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { QueueTaskState } from "@openclaw-mission-control/shared";
import { loadQueueTaskDetail } from "./queue-task-read-model.js";

function splitLines(text: string) {
  return text.replace(/\r\n/g, "\n").split("\n");
}

function ensureTrailingNewline(text: string) {
  return text.endsWith("\n") ? text : `${text}\n`;
}

function appendStateHistoryEntry(content: string, entry: string) {
  const lines = splitLines(content);
  const sectionIndex = lines.findIndex((line) => line.trim() === "## State history");

  if (sectionIndex === -1) {
    const nextLines = [...lines];

    if (nextLines.length > 0 && nextLines[nextLines.length - 1]?.trim()) {
      nextLines.push("");
    }

    nextLines.push("## State history");
    nextLines.push("");
    nextLines.push(entry);

    return nextLines.join("\n");
  }

  let insertAt = sectionIndex + 1;
  while (insertAt < lines.length && lines[insertAt]?.trim() === "") {
    insertAt += 1;
  }

  lines.splice(insertAt, 0, entry);
  return lines.join("\n");
}

function upsertSectionFirstBullet(content: string, sectionTitle: string, value: string) {
  const lines = splitLines(content);
  const title = `## ${sectionTitle}`;
  const sectionIndex = lines.findIndex((line) => line.trim() === title);

  if (sectionIndex === -1) {
    const nextLines = [...lines];

    if (nextLines.length > 0 && nextLines[nextLines.length - 1]?.trim()) {
      nextLines.push("");
    }

    nextLines.push(title);
    nextLines.push(`- ${value}`);
    return nextLines.join("\n");
  }

  let sectionEnd = lines.length;
  for (let index = sectionIndex + 1; index < lines.length; index += 1) {
    if (lines[index]?.startsWith("## ")) {
      sectionEnd = index;
      break;
    }
  }

  let bulletIndex = -1;
  for (let index = sectionIndex + 1; index < sectionEnd; index += 1) {
    const trimmed = lines[index]?.trim() ?? "";
    if (trimmed.startsWith("-")) {
      bulletIndex = index;
      break;
    }
  }

  if (bulletIndex >= 0) {
    lines[bulletIndex] = `- ${value}`;
    return lines.join("\n");
  }

  lines.splice(sectionIndex + 1, 0, `- ${value}`);
  return lines.join("\n");
}

function buildStateHistoryEntry(input: {
  fromState: QueueTaskState;
  toState: QueueTaskState;
  actor: string;
  note: string | null;
  occurredAt: string;
}) {
  return `- ${input.occurredAt} · ${input.fromState} -> ${input.toState} · ${input.actor}${
    input.note ? ` · ${input.note}` : ""
  }`;
}

export async function transitionQueueTaskState(input: {
  taskId: string;
  nextState: QueueTaskState;
  actor: string;
  note?: string | null;
}) {
  const task = await loadQueueTaskDetail(input.taskId);
  if (!task) {
    return null;
  }

  const note = input.note?.trim() ? input.note.trim() : null;
  const actor = input.actor.trim() || "值班控制台";

  if (input.nextState === "blocked" && !note) {
    throw new Error("state=blocked 时阻塞备注必填。");
  }

  if (task.state === input.nextState && !note) {
    return task;
  }

  const occurredAt = new Date().toISOString();
  const entry = buildStateHistoryEntry({
    fromState: task.state,
    toState: input.nextState,
    actor,
    note,
    occurredAt
  });

  const raw = await readFile(task.path, "utf8");
  const nextRawWithHistory = appendStateHistoryEntry(raw, entry);
  const nextRawWithBlocker =
    input.nextState === "blocked"
      ? upsertSectionFirstBullet(nextRawWithHistory, "Blocker", note ?? "待补阻塞说明。")
      : task.state === "blocked"
        ? upsertSectionFirstBullet(nextRawWithHistory, "Blocker", "none")
        : nextRawWithHistory;
  const nextRaw = ensureTrailingNewline(nextRawWithBlocker);
  const queueRoot = path.dirname(path.dirname(task.path));
  const targetPath = path.join(queueRoot, input.nextState, path.basename(task.path));

  await mkdir(path.dirname(targetPath), { recursive: true });
  await writeFile(task.path, nextRaw, "utf8");

  if (targetPath !== task.path) {
    await rename(task.path, targetPath);
  }

  return loadQueueTaskDetail(task.id);
}
