import { access, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import {
  TeamSmokeReportSummarySchema,
  TeamSmokeLatestReportSchema,
  type TeamSmokeLatestReport,
  type TeamSmokeReportSummary
} from "@openclaw-mission-control/shared";

const DEFAULT_TEAM_SMOKE_REPORT_PATH = path.resolve(
  "/Users/ling/.openclaw/workspace/runtime/team-console-live-stack/multi-lane-smoke/last-report.json"
);
const DEFAULT_TEAM_SMOKE_REPORT_DIR = path.dirname(DEFAULT_TEAM_SMOKE_REPORT_PATH);

async function loadSmokeReportFile(reportPath: string): Promise<TeamSmokeLatestReport | null> {
  try {
    await access(reportPath);
  } catch {
    return null;
  }

  try {
    const raw = await readFile(reportPath, "utf8");
    const parsed = JSON.parse(raw) as Record<string, unknown>;

    return TeamSmokeLatestReportSchema.parse({
      reportPath,
      ...parsed
    });
  } catch {
    return null;
  }
}

function toSmokeReportSummary(report: TeamSmokeLatestReport): TeamSmokeReportSummary {
  return TeamSmokeReportSummarySchema.parse({
    reportPath: report.reportPath,
    startedAt: report.startedAt,
    finishedAt: report.finishedAt,
    status: report.status,
    lanes: report.lanes,
    failure: report.failure
  });
}

export async function loadLatestTeamSmokeReport(): Promise<TeamSmokeLatestReport | null> {
  return loadSmokeReportFile(DEFAULT_TEAM_SMOKE_REPORT_PATH);
}

export async function loadRecentTeamSmokeReports(
  input: {
    limit?: number;
  } = {}
): Promise<TeamSmokeReportSummary[]> {
  const limit = Math.max(1, Math.min(20, Math.floor(input.limit ?? 6)));
  let jsonReportPaths: string[] = [];

  try {
    const entries = await readdir(DEFAULT_TEAM_SMOKE_REPORT_DIR, { withFileTypes: true });
    jsonReportPaths = entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
      .map((entry) => path.join(DEFAULT_TEAM_SMOKE_REPORT_DIR, entry.name));
  } catch {
    jsonReportPaths = [];
  }

  if (!jsonReportPaths.includes(DEFAULT_TEAM_SMOKE_REPORT_PATH)) {
    jsonReportPaths.push(DEFAULT_TEAM_SMOKE_REPORT_PATH);
  }

  const reports = (
    await Promise.all(jsonReportPaths.map((reportPath) => loadSmokeReportFile(reportPath)))
  ).filter((item): item is TeamSmokeLatestReport => Boolean(item));

  const latestByFinishedAt = new Map<string, TeamSmokeLatestReport>();

  for (const report of reports) {
    const dedupeKey = `${report.finishedAt}|${report.status}|${report.lanes.join(",")}`;

    if (!latestByFinishedAt.has(dedupeKey)) {
      latestByFinishedAt.set(dedupeKey, report);
    }
  }

  return [...latestByFinishedAt.values()]
    .sort((left, right) => {
      const rightTimestamp = Date.parse(right.finishedAt);
      const leftTimestamp = Date.parse(left.finishedAt);

      return (
        (Number.isNaN(rightTimestamp) ? 0 : rightTimestamp) -
        (Number.isNaN(leftTimestamp) ? 0 : leftTimestamp)
      );
    })
    .slice(0, limit)
    .map(toSmokeReportSummary);
}
