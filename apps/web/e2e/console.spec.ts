import { expect, test } from "@playwright/test";
import {
  createConsoleMockState,
  installConsoleApiMocks
} from "./console-fixtures";

async function setupConsole(
  page: Parameters<typeof installConsoleApiMocks>[0],
  options?: {
    consoleStreamMode?: "live" | "fallback";
  }
) {
  const state = createConsoleMockState();

  if (options?.consoleStreamMode) {
    state.consoleStreamMode = options.consoleStreamMode;
  }

  await page.addInitScript(
    ({ consoleStreamMode }) => {
      class MockEventSource {
        url: string;

        readyState = 0;
        onopen: ((event: Event) => void) | null = null;
        onmessage: ((event: MessageEvent<string>) => void) | null = null;
        onerror: ((event: Event) => void) | null = null;

        constructor(url: string) {
          this.url = url;

          queueMicrotask(() => {
            if (this.readyState !== 0) {
              return;
            }

            this.onopen?.(new Event("open"));
            const payload =
              consoleStreamMode === "fallback"
                ? { type: "stream-status", state: "fallback" }
                : { type: "stream-status", state: "live" };

            this.onmessage?.(
              new MessageEvent("message", {
                data: JSON.stringify(payload)
              })
            );
          });
        }

        addEventListener() {}

        removeEventListener() {}

        dispatchEvent() {
          return true;
        }

        close() {
          this.readyState = 2;
        }
      }

      Object.defineProperty(window, "EventSource", {
        configurable: true,
        writable: true,
        value: MockEventSource
      });
    },
    { consoleStreamMode: options?.consoleStreamMode ?? "live" }
  );

  await installConsoleApiMocks(page, state);

  const digestDetail = {
    id: "digest-2026-04-09-linux-do-morning-paper",
    slug: "2026-04-09-linux-do-morning-paper",
    title: "Linux.do 晨报：自动化编程 workflows 持续迭代",
    summary:
      "社区讨论聚焦于 AI 编程自动化工作流的落地，从三合一集成到无人值守开发，多人分享了可复用的实践方案。",
    publishedAt: "2026-04-09T08:00:00.000+08:00",
    editionLabel: "2026.04.09 / 第 001 期",
    readingTimeMinutes: 5,
    sourceLabels: ["linux.do"],
    keyTopics: ["AI编程自动化", "工作流集成", "无人值守开发"],
    dateline: "上海 · 周四晨报",
    sources: [
      {
        id: "linux.do",
        label: "linux.do",
        itemCount: 5
      }
    ],
    markdown: `# Linux.do 晨报

> 上海 · 周四晨报

## 今日概览

今日社区热点集中在 AI 编程自动化的落地实践。

## 头条

- 多位开发者分享了从工具集成到无人值守开发的完整方案。
- OpenClaw 相关教程与工作流经验继续迭代。
`
  };

  await page.route("**/api/daily-digests", async (route) => {
    await route.fulfill({
      json: {
        ok: true,
        requestId: "daily_digests_list",
        data: {
          items: [
            {
              id: digestDetail.id,
              slug: digestDetail.slug,
              title: digestDetail.title,
              summary: digestDetail.summary,
              publishedAt: digestDetail.publishedAt,
              editionLabel: digestDetail.editionLabel,
              readingTimeMinutes: digestDetail.readingTimeMinutes,
              sourceLabels: digestDetail.sourceLabels,
              keyTopics: digestDetail.keyTopics,
              dateline: digestDetail.dateline
            }
          ]
        }
      }
    });
  });

  await page.route("**/api/daily-digests/*", async (route) => {
    await route.fulfill({
      json: {
        ok: true,
        requestId: "daily_digests_detail",
        data: digestDetail
      }
    });
  });

  return state;
}

test.describe("myOpenclaw reading hub", () => {
  test("myOpenclaw exposes today archive search navigation and reading-first home", async ({
    page
  }) => {
    await setupConsole(page);
    await page.goto("/");

    const navigation = page.getByRole("navigation", { name: "主导航" });
    await expect(navigation.getByRole("button", { name: "今日" })).toBeVisible();
    await expect(navigation.getByRole("button", { name: "归档" })).toBeVisible();
    await expect(navigation.getByRole("button", { name: "检索" })).toBeVisible();
    await expect(navigation.getByRole("button", { name: "指挥台" })).toHaveCount(0);

    await expect(page.getByRole("heading", { name: "今天先读什么" })).toBeVisible();
    await expect(page.locator(".reading-home-hero").getByText("今日头版", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "打开正文晨读" })).toBeVisible();
    await expect(page.getByText("继续跟踪", { exact: true })).toBeVisible();
  });

  test("archive view keeps digest archive reading flow available", async ({ page }) => {
    await setupConsole(page);
    await page.goto("/");

    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: "归档" })
      .click();

    await expect(page.locator("h1").filter({ hasText: "归档" })).toBeVisible();
    await expect(page.getByText("沉浸式阅读")).toBeVisible();
    await expect(page.locator(".digest-layout.immersive")).toBeVisible();
    await expect(page.locator(".digest-reader-rail-list")).toBeVisible();
    await expect(page.locator(".newspaper-shell[data-digest-style='cyber-gazette']")).toBeVisible();
    await expect(page.locator(".newspaper-shell")).toContainText("Linux.do 晨报");
  });

  test("search view and system entry stay accessible after scope convergence", async ({
    page
  }) => {
    await setupConsole(page);
    await page.goto("/");

    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: "检索" })
      .click();

    await expect(page.locator("h1").filter({ hasText: "检索" })).toBeVisible();
    await expect(page.getByText("搜索记忆与归档，把需要的内容重新找回来。")).toBeVisible();

    await page.getByRole("button", { name: "接入与系统" }).click();
    await expect(page.locator("h1").filter({ hasText: "接入与系统" })).toBeVisible();
    await expect(page.locator(".system-status-panel .panel-title").filter({ hasText: "接入状态" })).toBeVisible();
  });

  test("today view can jump into selected archive issue", async ({ page }) => {
    await setupConsole(page);
    await page.goto("/");

    await page.getByRole("button", { name: "查看归档", exact: true }).click();
    await expect(page.locator("h1").filter({ hasText: "归档" })).toBeVisible();
    await expect(page.locator(".newspaper-shell")).toContainText("Linux.do 晨报");
  });
});
