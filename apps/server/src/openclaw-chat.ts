import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";
import type { ThinkingLevel } from "@openclaw-mission-control/shared";
import { buildOpenClawExecEnv, resolveOpenClawBin } from "./openclaw-bin.js";

const execFileAsync = promisify(execFile);

type GatewayChatSendResponse = {
  runId: string;
  status: "started" | "in_flight" | "ok" | "error";
};

type GatewayChatAbortResponse = {
  ok: boolean;
  aborted: boolean;
  runIds: string[];
};

type GatewaySessionResetResponse = {
  ok: boolean;
  key: string;
  entry: {
    sessionId: string;
  };
};

async function runOpenClawJson<T>(args: string[]) {
  const openclawBin = await resolveOpenClawBin();
  const { stdout } = await execFileAsync(openclawBin, args, {
    env: buildOpenClawExecEnv(openclawBin),
    timeout: 10_000,
    maxBuffer: 8 * 1024 * 1024
  });

  return JSON.parse(stdout) as T;
}

export async function sendSessionMessage(args: {
  sessionKey: string;
  message: string;
  thinking?: ThinkingLevel;
}) {
  const params = {
    sessionKey: args.sessionKey,
    message: args.message,
    idempotencyKey: randomUUID(),
    ...(args.thinking ? { thinking: args.thinking } : {})
  };

  return runOpenClawJson<GatewayChatSendResponse>([
    "gateway",
    "call",
    "chat.send",
    "--json",
    "--params",
    JSON.stringify(params)
  ]);
}

export async function abortSessionRun(args: { sessionKey: string; runId?: string }) {
  const params = {
    sessionKey: args.sessionKey,
    ...(args.runId ? { runId: args.runId } : {})
  };

  return runOpenClawJson<GatewayChatAbortResponse>([
    "gateway",
    "call",
    "chat.abort",
    "--json",
    "--params",
    JSON.stringify(params)
  ]);
}

export async function startNewSession(args: { sessionKey: string }) {
  return runOpenClawJson<GatewaySessionResetResponse>([
    "gateway",
    "call",
    "sessions.reset",
    "--json",
    "--params",
    JSON.stringify({
      key: args.sessionKey,
      reason: "new"
    })
  ]);
}
