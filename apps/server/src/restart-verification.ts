import { sendSessionMessage, startNewSession } from "./openclaw-chat.js";
import { invalidateReadModelCache, loadReadModel } from "./openclaw-read-model.js";

const DEFAULT_VERIFICATION_PROMPT = [
  "你正在执行重启后的最小可用性验证。",
  "如果你可以正常接收并回复这条消息，请严格按下面格式作答：",
  "第一行只能写：VERDICT: PASS 或 VERDICT: FAIL",
  "第二行开始用一句中文说明当前是否已经恢复可用。",
  "不要输出多余前缀。"
].join("\n");

type VerificationVerdict = "pass" | "fail" | "timeout" | "unknown";

export type RestartVerificationResult = {
  status: "succeeded" | "failed";
  verdict: VerificationVerdict;
  sessionId: string;
  sessionKey: string;
  runId: string | null;
  responsePreview?: string;
  nextStep: string;
  message: string;
};

function sleep(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function parseVerdict(text: string): VerificationVerdict {
  const normalized = text.trim();

  if (/^VERDICT:\s*PASS/im.test(normalized)) {
    return "pass";
  }

  if (/^VERDICT:\s*FAIL/im.test(normalized)) {
    return "fail";
  }

  return "unknown";
}

function summarizeText(input: string, limit = 180) {
  const normalized = input.replace(/\s+/g, " ").trim();

  if (normalized.length <= limit) {
    return normalized;
  }

  return `${normalized.slice(0, limit - 1)}…`;
}

async function waitForAssistantVerdict(args: {
  sessionId: string;
  timeoutMs: number;
}) {
  const deadline = Date.now() + args.timeoutMs;

  while (Date.now() < deadline) {
    await sleep(1500);
    invalidateReadModelCache();
    const readModel = await loadReadModel();
    const session = readModel.sessions.find((item) => item.id === args.sessionId);

    if (!session) {
      continue;
    }

    const assistantMessages = session.messages.filter(
      (message) => message.speaker === "assistant"
    );
    const latestAssistantMessage =
      assistantMessages[assistantMessages.length - 1]?.body.trim() ?? "";

    if (!latestAssistantMessage) {
      continue;
    }

    const verdict = parseVerdict(latestAssistantMessage);

    if (verdict === "unknown") {
      continue;
    }

    return {
      verdict,
      responsePreview: summarizeText(latestAssistantMessage)
    };
  }

  return {
    verdict: "timeout" as const
  };
}

export async function runRestartVerification(args: {
  agentId: string;
  timeoutMs: number;
}) {
  invalidateReadModelCache();
  const readModel = await loadReadModel();
  const sourceSession = readModel.sessions.find((session) => session.agentId === args.agentId);

  if (!sourceSession) {
    throw new Error("当前智能体还没有可复用会话，无法自动发起重启后验证。");
  }

  const newSession = await startNewSession({
    sessionKey: sourceSession.sessionKey
  });

  const sendResult = await sendSessionMessage({
    sessionKey: newSession.key,
    message: DEFAULT_VERIFICATION_PROMPT,
    thinking: "minimal"
  });

  if (sendResult.status === "error") {
    return {
      status: "failed" as const,
      verdict: "unknown" as const,
      sessionId: newSession.entry.sessionId,
      sessionKey: newSession.key,
      runId: sendResult.runId,
      nextStep: "manual_inspect",
      message: "验证消息发送失败，请直接进入会话人工确认。"
    };
  }

  const waitedResult = await waitForAssistantVerdict({
    sessionId: newSession.entry.sessionId,
    timeoutMs: args.timeoutMs
  });

  if (waitedResult.verdict === "pass") {
    return {
      status: "succeeded" as const,
      verdict: "pass" as const,
      sessionId: newSession.entry.sessionId,
      sessionKey: newSession.key,
      runId: sendResult.runId,
      responsePreview: waitedResult.responsePreview,
      nextStep: "observe",
      message: "重启后验证通过，已收到 PASS 响应。"
    };
  }

  if (waitedResult.verdict === "fail") {
    return {
      status: "failed" as const,
      verdict: "fail" as const,
      sessionId: newSession.entry.sessionId,
      sessionKey: newSession.key,
      runId: sendResult.runId,
      responsePreview: waitedResult.responsePreview,
      nextStep: "manual_inspect",
      message: "重启后验证返回 FAIL，请立即检查会话详情。"
    };
  }

  return {
    status: "failed" as const,
    verdict: waitedResult.verdict,
    sessionId: newSession.entry.sessionId,
    sessionKey: newSession.key,
    runId: sendResult.runId,
    nextStep: "manual_inspect",
    message:
      waitedResult.verdict === "timeout"
        ? "等待验证响应超时，请打开会话继续人工确认。"
        : "验证响应未包含明确 verdict，请人工检查会话输出。"
  };
}
