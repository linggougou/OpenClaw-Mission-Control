import { expect, test } from "@playwright/test";
import { createConsoleMockState, installConsoleApiMocks } from "./console-fixtures";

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
  return state;
}

test.describe("mission control console", () => {
  test("command deck and queue show live on-call refresh state", async ({ page }) => {
    await setupConsole(page);
    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: "现在优先处理什么，一屏内先看清楚。" })
    ).toBeVisible();
    await expect(page.getByText("实时订阅中")).toBeVisible();
    await expect(page.getByText("自动刷新已启用")).toBeVisible();

    await page.getByRole("button", { name: "打开待办台" }).click();

    await expect(
      page.getByRole("heading", { name: "先把要处理的事集中起来，再决定往哪条链路钻。" })
    ).toBeVisible();
    await expect(page.locator(".stage .sync-copy").first()).toBeVisible();
  });

  test("console stream fallback shows polling hint", async ({ page }) => {
    await setupConsole(page, { consoleStreamMode: "fallback" });

    await page.goto("/");

    await expect(page.getByText("实时总线异常，已回退轮询")).toBeVisible();
    await expect(page.getByRole("heading", { name: "现在优先处理什么，一屏内先看清楚。" })).toBeVisible();
  });

  test("cli path can be saved from settings", async ({ page }) => {
    await setupConsole(page);

    await page.goto("/");
    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: /设置/ })
      .click();

    await expect(page.getByText("CLI 固定路径")).toBeVisible();
    await page
      .getByLabel("openclaw CLI 路径")
      .fill("  /Users/ling/.nvm/versions/node/v24.14.0/bin/openclaw  ");
    await page.getByRole("button", { name: "保存路径" }).click();

    await expect(page.getByText("已保存 CLI 路径，后续优先使用这条路径。")).toBeVisible();
    await expect(page.getByText("当前保存：/Users/ling/.nvm/versions/node/v24.14.0/bin/openclaw")).toBeVisible();
  });

  test("cli path can be cleared back to auto-detect", async ({ page }) => {
    const state = await setupConsole(page);
    state.cliPathSettings.cliPath = "/opt/openclaw/bin/openclaw";
    state.cliPathSettings.updatedAt = "2026-03-20 18:24";

    await page.goto("/");
    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: /设置/ })
      .click();

    await expect(page.getByText("当前保存：/opt/openclaw/bin/openclaw")).toBeVisible();
    await page.getByLabel("openclaw CLI 路径").fill("   ");
    await page.getByRole("button", { name: "保存路径" }).click();

    await expect(page.getByText("已清空保存的 CLI 路径，后续回到自动探测。")).toBeVisible();
    await expect(page.getByText("当前保存：未保存，使用自动探测")).toBeVisible();
    await expect(page.getByText("自动探测", { exact: true })).toBeVisible();
  });

  test("shortcut filter can open failed operations in audit", async ({ page }) => {
    await setupConsole(page);

    await page.goto("/");
    await page.getByRole("button", { name: "只看失败操作" }).click();

    await expect(page.getByText("按时间回看最近操作与结果")).toBeVisible();
    await expect(page.getByRole("button", { name: "草稿校验 · op_failure_001" })).toBeVisible();

    await page.getByRole("button", { name: "草稿校验 · op_failure_001" }).click();

    await expect(page.getByText("操作流水详情")).toBeVisible();
    await expect(page.getByText("当前详情：op_failure_001", { exact: true })).toBeVisible();
    await expect(page.getByText("流程守门员草稿校验失败。")).toBeVisible();
  });

  test("revision timeline can select a historical version and confirm rollback", async ({
    page
  }) => {
    await setupConsole(page);

    await page.goto("/");
    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: /智能体/ })
      .click();
    await page
      .locator(".agent-card")
      .filter({ hasText: "研究总控" })
      .getByRole("button", { name: "查看详情" })
      .click();

    await expect(page.getByRole("button", { name: "历史基线" })).toBeVisible();
    await page.getByRole("button", { name: "历史基线" }).click();

    await expect(page.getByText("回滚前确认")).toBeVisible();
    await expect(page.getByRole("button", { name: "确认回滚到 rev_rc_000" })).toBeVisible();

    await page.getByRole("button", { name: "确认回滚到 rev_rc_000" }).click();

    await expect(
      page.getByText("已回滚到 rev_rc_000，生成新修订 rev_rc_003。", { exact: true })
    ).toBeVisible();
  });

  test("approval templates can prefill scope and note before approving", async ({ page }) => {
    await setupConsole(page);

    await page.goto("/");
    await page.getByRole("button", { name: "会话中心" }).click();
    await page.getByRole("button", { name: /导出审批阻塞/ }).click();

    const templateButtons = page.getByRole("button", {
      name: "常用 · 导出任务 · 已确认导出范围"
    });
    await expect(templateButtons.first()).toBeVisible();

    await templateButtons.first().click();
    await expect(page.getByLabel("审批范围")).toHaveValue("导出任务");

    await templateButtons.nth(1).click();
    await expect(page.getByLabel("补充说明")).toHaveValue("已确认导出范围，允许继续执行。");

    await page.getByRole("button", { name: "批准继续执行" }).click();

    await expect(page.getByText("审批已批准回写")).toBeVisible();
    await expect(
      page.getByText("已批准，范围：导出任务，说明：已确认导出范围，允许继续执行。", {
        exact: true
      })
    ).toBeVisible();
  });

  test("approval rules can prefill recommended scope and note", async ({ page }) => {
    await setupConsole(page);

    await page.goto("/");
    await page.getByRole("button", { name: "会话中心" }).click();
    await page.getByRole("button", { name: /导出审批阻塞/ }).click();

    const ruleCard = page.locator(".note-item").filter({
      hasText: "导出范围确认后放行"
    });
    await expect(ruleCard).toBeVisible();

    await ruleCard.getByRole("button", { name: "套用范围" }).click();
    await expect(page.getByLabel("审批范围")).toHaveValue("导出任务");

    await ruleCard.getByRole("button", { name: "套用说明" }).click();
    await expect(page.getByLabel("补充说明")).toHaveValue("已确认导出范围，允许继续执行。");
  });

  test("agent draft flow can save validate apply and verify restart", async ({ page }) => {
    await setupConsole(page);

    await page.goto("/");

    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: /智能体/ })
      .click();
    await page.getByRole("button", { name: "打开详情页" }).click();

    await expect(page.getByText("草稿发布台")).toBeVisible();
    await page.getByLabel("模型").fill("gpt-5.4-plus");
    await page.getByLabel("工作区").fill("/srv/openclaw/research-v2");

    await page.getByRole("button", { name: "保存草稿" }).click();
    await expect(page.getByText("草稿已保存：draft_rc_002")).toBeVisible();

    await page.getByRole("button", { name: "校验草稿" }).click();
    await expect(page.getByText("草稿校验通过，可以继续预览差异或执行应用。")).toBeVisible();

    await page.getByRole("button", { name: "预览差异" }).click();
    await expect(page.getByText("已生成差异预览，变更字段 2 项。")).toBeVisible();

    await page.getByRole("button", { name: "应用草稿" }).click();
    await expect(page.getByText("应用成功：op_apply_002")).toBeVisible();

    await page.getByRole("button", { name: "按当前策略执行重启" }).click();
    await expect(page.getByText("重启指令已发出（op_restart_001）")).toBeVisible();

    await page.getByRole("button", { name: "发送重启后验证" }).click();
    await expect(page.getByText("重启后验证已完成（op_restart_verify_001）")).toBeVisible();
    await expect(page.getByText("验证结论")).toBeVisible();
    await expect(page.getByText("通过", { exact: true })).toBeVisible();
  });

  test("blocked session can be approved from session center", async ({ page }) => {
    await setupConsole(page);

    await page.goto("/");

    await page.getByRole("button", { name: "会话中心" }).click();
    await page.getByRole("button", { name: /导出审批阻塞/ }).click();

    await expect(page.getByText("审批处理台")).toBeVisible();
    await page.getByLabel("审批范围").fill("data-export");
    await page.getByLabel("补充说明").fill("允许导出周度漏斗复盘材料。");
    await page.getByRole("button", { name: "批准继续执行" }).click();

    await expect(page.getByText("审批已批准回写")).toBeVisible();
    await expect(
      page.getByText("【值班审批】本次受阻动作已批准继续执行。").first()
    ).toBeVisible();
  });
});
