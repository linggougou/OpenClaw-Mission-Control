import { execFile } from "node:child_process";
import { realpath, readdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { appVersion, type SessionStreamStatus } from "@openclaw-mission-control/shared";
import { resolveOpenClawBin } from "./openclaw-bin.js";

const execFileAsync = promisify(execFile);

type GatewayClientLike = {
  start(): void;
  stop(): void;
};

type GatewayClientConstructor = new (options: {
  url?: string;
  clientName?: string;
  clientDisplayName?: string;
  clientVersion?: string;
  mode?: string;
  role?: string;
  scopes?: string[];
  onHelloOk?: () => void;
  onConnectError?: (error: Error) => void;
  onClose?: (code: number, reason: string) => void;
  onEvent?: (event: {
    event?: string;
    payload?: unknown;
  }) => void;
}) => GatewayClientLike;

type GatewayModule = {
  GatewayClient?: GatewayClientConstructor;
  zs?: GatewayClientConstructor;
  GATEWAY_CLIENT_IDS?: {
    GATEWAY_CLIENT?: string;
  };
  Sm?: {
    GATEWAY_CLIENT?: string;
  };
  GATEWAY_CLIENT_MODES?: {
    BACKEND?: string;
  };
  Cm?: {
    BACKEND?: string;
  };
};

type GatewayChatPayload = {
  runId: string;
  sessionKey: string;
  seq: number;
  state: "delta" | "final" | "aborted" | "error";
  text?: string;
  errorMessage?: string;
  stopReason?: string;
};

type GatewayStatusSnapshot = {
  state: SessionStreamStatus;
  message?: string;
};

type GatewayChatListener = (payload: GatewayChatPayload) => void;
type GatewayStatusListener = (status: GatewayStatusSnapshot) => void;

function normalizeMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  if (typeof error === "string" && error.trim()) {
    return error;
  }

  return fallback;
}

function extractTextFromChatMessage(message: unknown) {
  if (!message || typeof message !== "object") {
    return undefined;
  }

  const rawContent =
    "content" in message ? (message as { content?: unknown }).content : undefined;

  if (!Array.isArray(rawContent)) {
    return undefined;
  }

  const chunks = rawContent.flatMap((entry) => {
    if (!entry || typeof entry !== "object") {
      return [];
    }

    const text =
      "text" in entry && typeof entry.text === "string" ? entry.text : undefined;

    return text ? [text] : [];
  });

  return chunks.length > 0 ? chunks.join("") : undefined;
}

async function resolveOpenClawModulePath() {
  if (process.env.OPENCLAW_GATEWAY_REPLY_MODULE) {
    return process.env.OPENCLAW_GATEWAY_REPLY_MODULE;
  }

  const binPath = await resolveOpenClawBin();
  const realBinPath = await realpath(binPath);
  const distDir = path.join(path.dirname(realBinPath), "dist");
  const distEntries = await readdir(distDir);
  const replyEntry = distEntries.find((entry) => /^reply-.*\.js$/.test(entry));

  if (!replyEntry) {
    throw new Error("未找到 OpenClaw Gateway client 模块。");
  }

  return path.join(distDir, replyEntry);
}

async function loadGatewayModule() {
  const modulePath = await resolveOpenClawModulePath();
  return (await import(pathToFileURL(modulePath).href)) as GatewayModule;
}

class OpenClawGatewayStreamBridge {
  private client: GatewayClientLike | null = null;
  private startPromise: Promise<void> | null = null;
  private listeners = new Map<string, Set<GatewayChatListener>>();
  private statusListeners = new Set<GatewayStatusListener>();
  private status: GatewayStatusSnapshot = {
    state: "connecting",
    message: "正在连接 OpenClaw 增量流。"
  };

  start() {
    if (this.startPromise) {
      return this.startPromise;
    }

    this.setStatus("connecting", "正在连接 OpenClaw 增量流。");

    this.startPromise = this.initialize()
      .catch((error) => {
        this.setStatus("fallback", normalizeMessage(error, "OpenClaw 增量流连接失败。"));
      })
      .finally(() => {
        if (!this.client) {
          this.startPromise = null;
        }
      });

    return this.startPromise;
  }

  getStatus() {
    return this.status;
  }

  subscribe(sessionKey: string, listener: GatewayChatListener) {
    const listeners = this.listeners.get(sessionKey) ?? new Set<GatewayChatListener>();
    listeners.add(listener);
    this.listeners.set(sessionKey, listeners);
    void this.start();

    return () => {
      const current = this.listeners.get(sessionKey);
      current?.delete(listener);

      if (current && current.size === 0) {
        this.listeners.delete(sessionKey);
      }
    };
  }

  subscribeStatus(listener: GatewayStatusListener) {
    this.statusListeners.add(listener);
    listener(this.status);

    return () => {
      this.statusListeners.delete(listener);
    };
  }

  stop() {
    this.client?.stop();
    this.client = null;
    this.startPromise = null;
    this.setStatus("offline", "OpenClaw 增量流已停止。");
  }

  private async initialize() {
    const gatewayModule = await loadGatewayModule();
    const GatewayClient = gatewayModule.GatewayClient ?? gatewayModule.zs;
    const gatewayClientIds =
      gatewayModule.GATEWAY_CLIENT_IDS ?? gatewayModule.Sm ?? {};
    const gatewayClientModes =
      gatewayModule.GATEWAY_CLIENT_MODES ?? gatewayModule.Cm ?? {};

    if (!GatewayClient) {
      throw new Error("OpenClaw GatewayClient 未导出。");
    }

    this.client = new GatewayClient({
      ...(process.env.OPENCLAW_GATEWAY_URL ? { url: process.env.OPENCLAW_GATEWAY_URL } : {}),
      clientName: gatewayClientIds.GATEWAY_CLIENT ?? "gateway-client",
      clientDisplayName: "Mission Control Stream Bridge",
      clientVersion: appVersion,
      mode: gatewayClientModes.BACKEND ?? "backend",
      role: "operator",
      scopes: [
        "operator.read",
        "operator.write",
        "operator.admin",
        "operator.approvals",
        "operator.pairing"
      ],
      onHelloOk: () => {
        this.setStatus("live", "已连接 OpenClaw 增量流。");
      },
      onConnectError: (error) => {
        this.setStatus("fallback", normalizeMessage(error, "OpenClaw 增量流连接失败。"));
      },
      onClose: (code, reason) => {
        const closeDetail = reason.trim()
          ? `OpenClaw 增量流已断开（${code} / ${reason}）。`
          : `OpenClaw 增量流已断开（${code}）。`;
        this.setStatus("fallback", closeDetail);
      },
      onEvent: (event) => {
        if (event.event !== "chat") {
          return;
        }

        const payload = this.normalizeChatPayload(event.payload);

        if (!payload) {
          return;
        }

        const listeners = this.listeners.get(payload.sessionKey);

        if (!listeners || listeners.size === 0) {
          return;
        }

        for (const listener of listeners) {
          listener(payload);
        }
      }
    });

    this.client.start();
  }

  private normalizeChatPayload(payload: unknown) {
    if (!payload || typeof payload !== "object") {
      return null;
    }

    const runId =
      "runId" in payload && typeof payload.runId === "string" ? payload.runId : "";
    const sessionKey =
      "sessionKey" in payload && typeof payload.sessionKey === "string"
        ? payload.sessionKey
        : "";
    const seq =
      "seq" in payload && typeof payload.seq === "number" ? payload.seq : 0;
    const state =
      "state" in payload && typeof payload.state === "string" ? payload.state : "";
    const message =
      "message" in payload ? (payload as { message?: unknown }).message : undefined;
    const errorMessage =
      "errorMessage" in payload && typeof payload.errorMessage === "string"
        ? payload.errorMessage
        : undefined;
    const stopReason =
      "stopReason" in payload && typeof payload.stopReason === "string"
        ? payload.stopReason
        : undefined;

    if (!runId || !sessionKey) {
      return null;
    }

    if (!["delta", "final", "aborted", "error"].includes(state)) {
      return null;
    }

    const text = extractTextFromChatMessage(message);

    return {
      runId,
      sessionKey,
      seq,
      state: state as GatewayChatPayload["state"],
      ...(text ? { text } : {}),
      ...(errorMessage ? { errorMessage } : {}),
      ...(stopReason ? { stopReason } : {})
    } satisfies GatewayChatPayload;
  }

  private setStatus(state: SessionStreamStatus, message?: string) {
    this.status = {
      state,
      ...(message ? { message } : {})
    };

    for (const listener of this.statusListeners) {
      listener(this.status);
    }
  }
}

let bridge: OpenClawGatewayStreamBridge | null = null;

export function getGatewayChatBridge() {
  bridge ??= new OpenClawGatewayStreamBridge();
  return bridge;
}

export function stopGatewayChatBridge() {
  bridge?.stop();
  bridge = null;
}
