import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

export type QueueTaskState = "inbox" | "doing" | "blocked" | "review" | "done";

export type QueueTaskRecord = {
  id: string;
  title: string;
  path: string;
  state: QueueTaskState;
  owner: string | null;
  blocker: string | null;
  nextAction: string | null;
  detailPath: string;
  handoff: {
    title: string;
    body: string;
    meta: string;
  } | null;
  updatedAt: string;
};

export type QueueTaskStateHistoryEntry = {
  entry: string;
};

export type QueueTaskReviewNote = {
  entry: string;
};

export type QueueTaskCloseoutSummary = {
  summary: string | null;
  nextStep: string | null;
  notes: string[];
};

export type QueueTaskDetail = QueueTaskRecord & {
  stateHistory: QueueTaskStateHistoryEntry[];
  reviewNotes: QueueTaskReviewNote[];
  closeoutSummary: QueueTaskCloseoutSummary | null;
};

const QUEUE_STATES: QueueTaskState[] = ["inbox", "doing", "blocked", "review", "done"];

function normalizeText(input: string) {
  return input.replace(/\s+/g, " ").trim();
}

function splitLines(text: string) {
  return text.replace(/\r\n/g, "\n").split("\n");
}

function findSection(lines: string[], heading: string) {
  const title = `## ${heading}`;
  const start = lines.findIndex((line) => line.trim() === title);

  if (start === -1) {
    return null;
  }

  let end = lines.length;
  for (let index = start + 1; index < lines.length; index += 1) {
    if (lines[index]?.startsWith("## ")) {
      end = index;
      break;
    }
  }

  return lines.slice(start + 1, end);
}

function extractFirstBullet(lines: string[] | null) {
  if (!lines) {
    return null;
  }

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("-")) {
      continue;
    }

    const value = trimmed.slice(1).trim();
    if (!value) {
      continue;
    }

    return normalizeText(value.replace(/^`|`$/g, ""));
  }

  return null;
}

function extractSectionBullets(lines: string[] | null) {
  if (!lines) {
    return [];
  }

  const bullets: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed.startsWith("-") && !trimmed.startsWith("*")) {
      continue;
    }

    const value = trimmed.slice(1).trim();
    if (!value) {
      continue;
    }

    bullets.push(normalizeText(value.replace(/^`|`$/g, "")));
  }

  return bullets;
}

function extractPlainSectionText(lines: string[] | null) {
  if (!lines) {
    return null;
  }

  const parts: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("## ") || trimmed.startsWith("### ")) {
      continue;
    }

    if (trimmed.startsWith("-") || trimmed.startsWith("*")) {
      const value = trimmed.slice(1).trim();
      if (value) {
        parts.push(normalizeText(value.replace(/^`|`$/g, "")));
      }
      continue;
    }

    parts.push(normalizeText(trimmed));
  }

  return parts.length > 0 ? parts.join(" ") : null;
}

function extractSubsection(lines: string[] | null, heading: string) {
  if (!lines) {
    return null;
  }

  const target = heading.toLowerCase();
  const start = lines.findIndex((line) => {
    const trimmed = line.trim();
    return (
      trimmed.startsWith("### ") &&
      trimmed.slice(4).trim().toLowerCase() === target
    );
  });

  if (start === -1) {
    return null;
  }

  let end = lines.length;
  for (let index = start + 1; index < lines.length; index += 1) {
    const trimmed = lines[index]?.trim();
    if (trimmed?.startsWith("### ") || trimmed?.startsWith("## ")) {
      end = index;
      break;
    }
  }

  return lines.slice(start + 1, end);
}

function extractKeyedBullet(lines: string[] | null, key: string) {
  if (!lines) {
    return null;
  }

  const prefix = `- ${key}:`;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith(prefix)) {
      continue;
    }

    const value = trimmed.slice(prefix.length).trim();
    return value ? normalizeText(value) : null;
  }

  return null;
}

function humanizeTaskId(fileName: string) {
  return fileName
    .replace(/\.md$/i, "")
    .replace(/^TASK-\d{4}-\d{2}-\d{2}-\d{3}-/, "")
    .split("-")
    .filter(Boolean)
    .join(" ");
}

function extractTaskTitle(content: string, fileName: string) {
  const lines = splitLines(content);
  const goal = extractFirstBullet(findSection(lines, "Goal"));
  return goal ?? humanizeTaskId(fileName);
}

function extractOwner(content: string) {
  const lines = splitLines(content);
  const owner = extractFirstBullet(findSection(lines, "Owner"));

  if (!owner) {
    return null;
  }

  return owner.replace(/^`|`$/g, "");
}

function extractBlocker(content: string) {
  const lines = splitLines(content);
  const blocker = extractFirstBullet(findSection(lines, "Blocker"));

  if (!blocker || blocker.toLowerCase() === "none") {
    return null;
  }

  return blocker;
}

function extractNextAction(content: string) {
  const lines = splitLines(content);
  const handoff = findSection(lines, "Handoff");
  const handoffAction = extractKeyedBullet(handoff, "required_next_action");
  if (handoffAction) {
    return handoffAction;
  }

  const closeout = findSection(lines, "Closeout");
  const nextStepIndex = closeout?.findIndex((line) => line.trim() === "### Next step") ?? -1;
  if (closeout && nextStepIndex >= 0) {
    const nextLines = closeout.slice(nextStepIndex + 1);
    return extractFirstBullet(nextLines);
  }

  return null;
}

function extractTaskHandoff(content: string, title: string, state: QueueTaskState) {
  const lines = splitLines(content);
  const handoff = findSection(lines, "Handoff");

  if (!handoff) {
    return null;
  }

  const currentState = extractKeyedBullet(handoff, "current_state") ?? state;
  const whatIsTrueNow = extractKeyedBullet(handoff, "what_is_true_now");
  const whatChanged = extractKeyedBullet(handoff, "what_changed");
  const requiredNextAction = extractKeyedBullet(handoff, "required_next_action");
  const body = [whatIsTrueNow, whatChanged, requiredNextAction]
    .filter((value): value is string => Boolean(value))
    .join(" ");

  if (!body) {
    return null;
  }

  return {
    title: `Task handoff · ${title}`,
    body,
    meta: `${currentState} · task file`
  };
}

function extractStateHistory(content: string) {
  const lines = splitLines(content);
  const stateHistory = findSection(lines, "State history");

  return extractSectionBullets(stateHistory).map((entry) => ({ entry }));
}

function extractReviewNotes(content: string) {
  const lines = splitLines(content);
  const reviewNotes = findSection(lines, "Review notes");

  return extractSectionBullets(reviewNotes).map((entry) => ({ entry }));
}

function extractCloseoutSummary(content: string) {
  const lines = splitLines(content);
  const closeout = findSection(lines, "Closeout summary") ?? findSection(lines, "Closeout");

  if (!closeout) {
    return null;
  }

  const summarySection = extractSubsection(closeout, "Summary") ?? closeout;
  const nextStepSection = extractSubsection(closeout, "Next step");
  const notesSection = extractSubsection(closeout, "Notes");

  const notes = notesSection
    ? extractSectionBullets(notesSection)
    : extractSectionBullets(closeout);

  return {
    summary: extractPlainSectionText(summarySection),
    nextStep: extractPlainSectionText(nextStepSection),
    notes: [...new Set(notes)]
  };
}

function resolveQueueRoot() {
  const home = process.env.HOME;
  if (!home) {
    return null;
  }

  return path.join(home, ".openclaw", "company", "queues");
}

async function readTasksInState(queueRoot: string, state: QueueTaskState) {
  const stateDir = path.join(queueRoot, state);
  const entries = await readdir(stateDir, { withFileTypes: true }).catch(() => []);
  const files = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md") && entry.name !== "README.md")
    .map((entry) => entry.name);

  const tasks = await Promise.all(
    files.map(async (fileName) => {
      const taskPath = path.join(stateDir, fileName);
      const [content, fileStat] = await Promise.all([
        readFile(taskPath, "utf8"),
        stat(taskPath)
      ]);

      return {
        id: fileName.replace(/\.md$/i, ""),
        title: extractTaskTitle(content, fileName),
        path: taskPath,
        state,
        owner: extractOwner(content),
        blocker: extractBlocker(content),
        nextAction: extractNextAction(content),
        detailPath: `/api/queue/tasks/${fileName.replace(/\.md$/i, "")}`,
        handoff: extractTaskHandoff(content, extractTaskTitle(content, fileName), state),
        updatedAt: fileStat.mtime.toISOString()
      } satisfies QueueTaskRecord;
    })
  );

  return tasks;
}

export async function loadQueueTasks(): Promise<QueueTaskRecord[]> {
  const queueRoot = resolveQueueRoot();
  if (!queueRoot) {
    return [];
  }

  const tasks = await Promise.all(QUEUE_STATES.map((state) => readTasksInState(queueRoot, state)));
  return tasks.flat().sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

export function isOpenQueueTask(task: QueueTaskRecord) {
  return task.state !== "done";
}

export function findTasksForOwner(tasks: QueueTaskRecord[], ownerId: string) {
  return tasks.filter((task) => task.owner === ownerId);
}

export function findOpenTasksForOwner(tasks: QueueTaskRecord[], ownerId: string) {
  return findTasksForOwner(tasks, ownerId).filter((task) => isOpenQueueTask(task));
}

export function selectPrimaryTask(tasks: QueueTaskRecord[]) {
  const priority = new Map<QueueTaskState, number>([
    ["blocked", 100],
    ["review", 80],
    ["doing", 60],
    ["inbox", 40],
    ["done", 0]
  ]);

  return [...tasks].sort((left, right) => {
    const scoreDiff = (priority.get(right.state) ?? 0) - (priority.get(left.state) ?? 0);
    if (scoreDiff !== 0) {
      return scoreDiff;
    }

    return right.updatedAt.localeCompare(left.updatedAt);
  })[0] ?? null;
}

export async function loadQueueTaskDetail(taskId: string): Promise<QueueTaskDetail | null> {
  const tasks = await loadQueueTasks();
  const task = tasks.find((item) => item.id === taskId) ?? null;

  if (!task) {
    return null;
  }

  const content = await readFile(task.path, "utf8");

  return {
    ...task,
    stateHistory: extractStateHistory(content),
    reviewNotes: extractReviewNotes(content),
    closeoutSummary: extractCloseoutSummary(content)
  };
}
