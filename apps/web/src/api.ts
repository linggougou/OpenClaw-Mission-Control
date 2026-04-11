import {
  DailyDigestArchiveDetailResponseSchema,
  DailyDigestArchiveListResponseSchema,
  MemoryHealthResponseSchema,
  MemoryOverviewResponseSchema,
  MemorySearchResponseSchema
} from "@openclaw-mission-control/shared";
import { z } from "zod";

async function fetchJson<T>(
  url: string,
  schema: z.ZodSchema<T>,
  options?: {
    method?: "GET" | "POST" | "PATCH";
    body?: unknown;
  }
) {
  const response = await fetch(url, {
    method: options?.method ?? "GET",
    headers: {
      Accept: "application/json",
      ...(options?.body ? { "Content-Type": "application/json" } : {})
    },
    ...(options?.body ? { body: JSON.stringify(options.body) } : {})
  });

  if (!response.ok) {
    let message = `请求失败：${response.status}`;

    try {
      const payload = (await response.json()) as { message?: string };
      if (typeof payload.message === "string" && payload.message.trim()) {
        message = payload.message;
      }
    } catch {
      // Ignore invalid error payloads and keep the status-based message.
    }

    throw new Error(message);
  }

  const payload = await response.json();
  return schema.parse(payload);
}

function buildQueryString(input: Record<string, string | number | undefined>) {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(input)) {
    if (value == null || value === "") {
      continue;
    }

    params.set(key, String(value));
  }

  const query = params.toString();
  return query ? `?${query}` : "";
}

export async function getDailyDigestArchives() {
  const payload = await fetchJson(
    "/api/daily-digests",
    DailyDigestArchiveListResponseSchema
  );
  return payload.data;
}

export async function getDailyDigestArchive(digestId: string) {
  const payload = await fetchJson(
    `/api/daily-digests/${encodeURIComponent(digestId)}`,
    DailyDigestArchiveDetailResponseSchema
  );
  return payload.data;
}

export async function getMemoryOverview() {
  const payload = await fetchJson("/api/memory/overview", MemoryOverviewResponseSchema);
  return payload.data;
}

export async function getMemoryHealth() {
  const payload = await fetchJson("/api/memory/health", MemoryHealthResponseSchema);
  return payload.data;
}

export async function searchMemory(query: string) {
  const payload = await fetchJson(
    `/api/memory/search${buildQueryString({ q: query })}`,
    MemorySearchResponseSchema
  );
  return payload.data;
}
