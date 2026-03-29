import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { RestartStrategy, RestartStrategyType } from "@openclaw-mission-control/shared";

const execFileAsync = promisify(execFile);

function sanitizeOutput(input?: string, limit = 240) {
  const normalized = input?.replace(/\s+/g, " ").trim() ?? "";

  if (!normalized) {
    return "";
  }

  if (normalized.length <= limit) {
    return normalized;
  }

  return `${normalized.slice(0, limit - 1)}…`;
}

type RestartStep = {
  key: string;
  label: string;
  status: "queued" | "running" | "succeeded" | "failed";
  detail?: string;
};

export type RestartExecutionResult = {
  status: "running" | "succeeded" | "failed";
  restartType: RestartStrategyType;
  nextStep: string;
  message: string;
  steps: RestartStep[];
};

async function runSystemdRestart(strategy: RestartStrategy): Promise<RestartExecutionResult> {
  const serviceName = strategy.serviceName;

  if (!serviceName) {
    return {
      status: "failed",
      restartType: "systemd",
      nextStep: "fix_strategy",
      message: "当前重启策略缺少 serviceName，请先在设置页补齐。",
      steps: [
        {
          key: "restart_service",
          label: "执行 systemd 重启",
          status: "failed",
          detail: "serviceName 未配置。"
        }
      ]
    };
  }

  try {
    await execFileAsync("systemctl", ["restart", serviceName], {
      timeout: strategy.healthCheckTimeoutMs
    });
  } catch (error) {
    const message =
      error && typeof error === "object" && "stderr" in error
        ? sanitizeOutput(String(error.stderr))
        : "systemctl restart 执行失败。";

    return {
      status: "failed",
      restartType: "systemd",
      nextStep: "manual_restart",
      message: `systemd 重启失败：${message}`,
      steps: [
        {
          key: "restart_service",
          label: "执行 systemd 重启",
          status: "failed",
          detail: message
        }
      ]
    };
  }

  try {
    const { stdout } = await execFileAsync("systemctl", ["is-active", serviceName], {
      timeout: strategy.healthCheckTimeoutMs
    });
    const statusText = sanitizeOutput(stdout).toLowerCase();

    if (statusText.startsWith("active")) {
      return {
        status: "succeeded",
        restartType: "systemd",
        nextStep: "post_restart_verify",
        message: `${serviceName} 已重启，建议立即执行重启后验证会话。`,
        steps: [
          {
            key: "restart_service",
            label: "执行 systemd 重启",
            status: "succeeded"
          },
          {
            key: "health_check",
            label: "检查服务活跃状态",
            status: "succeeded",
            detail: statusText || "active"
          }
        ]
      };
    }

    return {
      status: "failed",
      restartType: "systemd",
      nextStep: "manual_restart",
      message: `服务状态异常：${statusText || "unknown"}。请改用人工重启并复核。`,
      steps: [
        {
          key: "restart_service",
          label: "执行 systemd 重启",
          status: "succeeded"
        },
        {
          key: "health_check",
          label: "检查服务活跃状态",
          status: "failed",
          detail: statusText || "unknown"
        }
      ]
    };
  } catch (error) {
    const message =
      error && typeof error === "object" && "stderr" in error
        ? sanitizeOutput(String(error.stderr))
        : "systemctl is-active 执行失败。";

    return {
      status: "failed",
      restartType: "systemd",
      nextStep: "manual_restart",
      message: `服务状态检查失败：${message}`,
      steps: [
        {
          key: "restart_service",
          label: "执行 systemd 重启",
          status: "succeeded"
        },
        {
          key: "health_check",
          label: "检查服务活跃状态",
          status: "failed",
          detail: message
        }
      ]
    };
  }
}

async function runCustomCommandRestart(
  strategy: RestartStrategy
): Promise<RestartExecutionResult> {
  if (!strategy.command) {
    return {
      status: "failed",
      restartType: "custom_command",
      nextStep: "fix_strategy",
      message: "当前重启策略缺少 command，请先在设置页补齐。",
      steps: [
        {
          key: "run_command",
          label: "执行自定义重启命令",
          status: "failed",
          detail: "command 未配置。"
        }
      ]
    };
  }

  try {
    const { stdout, stderr } = await execFileAsync("sh", ["-lc", strategy.command], {
      timeout: strategy.healthCheckTimeoutMs
    });

    return {
      status: "succeeded",
      restartType: "custom_command",
      nextStep: "post_restart_verify",
      message: "自定义重启命令执行完成，请立即执行验证会话。",
      steps: [
        {
          key: "run_command",
          label: "执行自定义重启命令",
          status: "succeeded",
          detail: sanitizeOutput(stdout) || sanitizeOutput(stderr) || "命令执行成功。"
        }
      ]
    };
  } catch (error) {
    const message =
      error && typeof error === "object" && "stderr" in error
        ? sanitizeOutput(String(error.stderr))
        : "自定义命令执行失败。";

    return {
      status: "failed",
      restartType: "custom_command",
      nextStep: "manual_restart",
      message: `自定义重启命令执行失败：${message}`,
      steps: [
        {
          key: "run_command",
          label: "执行自定义重启命令",
          status: "failed",
          detail: message
        }
      ]
    };
  }
}

function buildManualRestartResult(strategy: RestartStrategy): RestartExecutionResult {
  const detail =
    strategy.type === "systemd" && strategy.serviceName
      ? `请在主机上执行：systemctl restart ${strategy.serviceName}`
      : strategy.type === "custom_command" && strategy.command
        ? `请在主机上执行：${strategy.command}`
        : "请按值班手册执行人工重启。";

  return {
    status: "running",
    restartType: "manual",
    nextStep: "manual_restart_verify",
    message: `已生成人工重启指令。${detail}`,
    steps: [
      {
        key: "manual_instruction",
        label: "下发人工重启指令",
        status: "running",
        detail
      }
    ]
  };
}

export async function executeRestartByStrategy(args: {
  strategy: RestartStrategy;
  forceManual?: boolean;
}) {
  if (args.forceManual || args.strategy.type === "manual") {
    return buildManualRestartResult(args.strategy);
  }

  if (args.strategy.type === "systemd") {
    return runSystemdRestart(args.strategy);
  }

  return runCustomCommandRestart(args.strategy);
}
