import { constants } from "node:fs";
import { access, readdir } from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getCliPathSettings } from "./restart-settings.js";

const execFileAsync = promisify(execFile);

export type OpenClawBinSource =
  | "env"
  | "saved_setting"
  | "login_shell"
  | "nvm_dir"
  | "node_bin"
  | "path"
  | "common_dir";

type OpenClawBinResolution = {
  path: string;
  source: OpenClawBinSource;
};

let cachedResolvedBin: OpenClawBinResolution | null = null;

async function isExecutable(filePath: string) {
  try {
    await access(filePath, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function getPathCandidates(binName: string) {
  const pathEntries = (process.env.PATH ?? "")
    .split(path.delimiter)
    .map((entry) => entry.trim())
    .filter(Boolean);

  return pathEntries.map((entry) => ({
    path: path.join(entry, binName),
    source: "path" as const
  }));
}

async function resolveFromLoginShell(binName: string) {
  try {
    const { stdout } = await execFileAsync("/bin/zsh", ["-lc", `command -v ${binName}`], {
      timeout: 5_000,
      maxBuffer: 128 * 1024
    });
    const resolved = stdout.trim();
    return resolved || null;
  } catch {
    return null;
  }
}

function buildFallbackCandidates(binName: string) {
  return [
    {
      path: path.join(path.dirname(process.execPath), binName),
      source: "node_bin" as const
    },
    ...getPathCandidates(binName),
    {
      path: path.join("/opt/homebrew/bin", binName),
      source: "common_dir" as const
    },
    {
      path: path.join("/usr/local/bin", binName),
      source: "common_dir" as const
    },
    {
      path: path.join("/usr/bin", binName),
      source: "common_dir" as const
    }
  ];
}

async function buildNvmCandidates(binName: string) {
  const nvmDir = process.env.NVM_DIR?.trim();

  if (!nvmDir) {
    return [];
  }

  const versionsDir = path.join(nvmDir, "versions", "node");

  try {
    const entries = await readdir(versionsDir, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort((left, right) =>
        right.localeCompare(left, undefined, {
          numeric: true,
          sensitivity: "base"
        })
      )
      .map((version) => ({
        path: path.join(versionsDir, version, "bin", binName),
        source: "nvm_dir" as const
      }));
  } catch {
    return [];
  }
}

async function resolveOpenClawBinDetails() {
  if (cachedResolvedBin && (await isExecutable(cachedResolvedBin.path))) {
    return cachedResolvedBin;
  }

  const configured = process.env.OPENCLAW_CLI_PATH?.trim();

  if (configured) {
    if (await isExecutable(configured)) {
      cachedResolvedBin = {
        path: configured,
        source: "env"
      };
      return cachedResolvedBin;
    }

    throw new Error(
      `OPENCLAW_CLI_PATH 指向的文件不可执行：${configured}。请改成真实的 openclaw 可执行路径。`
    );
  }

  const saved = (await getCliPathSettings()).cliPath?.trim();

  if (saved) {
    if (await isExecutable(saved)) {
      cachedResolvedBin = {
        path: saved,
        source: "saved_setting"
      };
      return cachedResolvedBin;
    }

    throw new Error(
      `设置里保存的 openclaw 路径不可执行：${saved}。请在设置页修正，或改用有效的 OPENCLAW_CLI_PATH。`
    );
  }

  const shellResolved = await resolveFromLoginShell("openclaw");

  if (shellResolved && (await isExecutable(shellResolved))) {
    cachedResolvedBin = {
      path: shellResolved,
      source: "login_shell"
    };
    return cachedResolvedBin;
  }

  for (const candidate of await buildNvmCandidates("openclaw")) {
    if (await isExecutable(candidate.path)) {
      cachedResolvedBin = candidate;
      return candidate;
    }
  }

  for (const candidate of buildFallbackCandidates("openclaw")) {
    if (await isExecutable(candidate.path)) {
      cachedResolvedBin = candidate;
      return candidate;
    }
  }

  throw new Error(
    "未找到 openclaw CLI。请确认已安装，或设置 OPENCLAW_CLI_PATH，例如 `/Users/ling/.nvm/versions/node/v24.14.0/bin/openclaw`。"
  );
}

export async function resolveOpenClawBin() {
  const resolution = await resolveOpenClawBinDetails();
  return resolution.path;
}

export async function inspectOpenClawBin() {
  try {
    const resolution = await resolveOpenClawBinDetails();
    return {
      ok: true as const,
      path: resolution.path,
      source: resolution.source
    };
  } catch (error) {
    return {
      ok: false as const,
      error: error instanceof Error ? error.message : "未找到 openclaw CLI。"
    };
  }
}

export function resetResolvedOpenClawBin() {
  cachedResolvedBin = null;
}

export function buildOpenClawExecEnv(openclawBinPath: string) {
  const binDir = path.dirname(openclawBinPath);
  const currentNodeDir = path.dirname(process.execPath);
  const currentPath = process.env.PATH ?? "";
  const prefixedPathEntries = [binDir];

  if (currentNodeDir !== binDir) {
    prefixedPathEntries.push(currentNodeDir);
  }

  return {
    ...process.env,
    PATH: currentPath
      ? `${prefixedPathEntries.join(path.delimiter)}${path.delimiter}${currentPath}`
      : prefixedPathEntries.join(path.delimiter)
  };
}
