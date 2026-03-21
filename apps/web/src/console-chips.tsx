import type { AgentStatus } from "@openclaw-mission-control/shared";
import { statusMeta } from "./console-constants";
import { toneClassName } from "./console-helpers";
import type { Tone } from "./console-types";

export function StatusChip({ status }: { status: AgentStatus }) {
  const meta = statusMeta[status];

  return <span className={toneClassName(meta.tone)}>{meta.label}</span>;
}

export function ToneChip({ tone, label }: { tone: Tone; label: string }) {
  return <span className={toneClassName(tone)}>{label}</span>;
}
