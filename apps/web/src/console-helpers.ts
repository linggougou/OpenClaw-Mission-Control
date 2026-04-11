import type { Tone } from "./console-types";

export function toneClassName(tone: Tone) {
  return `tone-chip ${tone}`;
}

export function formatDateTimeLabel(value?: string | null) {
  if (!value) {
    return "尚未索引";
  }

  const timestamp = Date.parse(value);

  if (Number.isNaN(timestamp)) {
    return value;
  }

  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(new Date(timestamp));
}
