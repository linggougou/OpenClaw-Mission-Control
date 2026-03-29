import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { buildOpenClawExecEnv, resolveOpenClawBin } from "./openclaw-bin.js";

const execFileAsync = promisify(execFile);

export async function callGatewayJson<T>(params: {
  method: string;
  payload?: Record<string, unknown>;
}) {
  const args = ["gateway", "call", params.method, "--json"];

  if (params.payload) {
    args.push("--params", JSON.stringify(params.payload));
  }

  const openclawBin = await resolveOpenClawBin();
  const { stdout } = await execFileAsync(openclawBin, args, {
    env: buildOpenClawExecEnv(openclawBin),
    timeout: 15_000,
    maxBuffer: 8 * 1024 * 1024
  });

  return JSON.parse(stdout) as T;
}
