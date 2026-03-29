import { expect, test } from "@playwright/test";

test.describe("team console live smoke", () => {
  test("latest smoke card and docs memory show remote hub health", async ({ page }) => {
    await page.goto("/");

    await expect(
      page.getByRole("navigation", { name: "主导航" }).getByRole("button", {
        name: "团队控制台"
      })
    ).toBeVisible();
    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: "团队控制台" })
      .click();

    await expect(page.getByRole("heading", { name: "团队控制台" })).toBeVisible();
    await expect(page.getByText("值班团队")).toBeVisible();

    const smokeCard = page.locator(".metric-card").filter({ hasText: "最近 Smoke" });
    await expect(smokeCard).toBeVisible();
    const smokeNote = smokeCard.locator(".metric-note").first();
    const smokeNoteText = (await smokeNote.textContent())?.trim() ?? "";
    const hasLatestReport = smokeNoteText.includes("最近完成于");

    if (hasLatestReport) {
      await expect(smokeNote).toContainText("最近完成于");
      await expect(smokeCard.locator(".team-smoke-summary-item").first()).toBeVisible();
    } else {
      await expect(smokeNote).toContainText("还没有可展示的 multi-lane smoke 报告。");
    }

    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: "Docs & Memory" })
      .click();

    await expect(page.getByRole("heading", { name: "Docs and Memory" })).toBeVisible();

    const memoryHealthCard = page.locator(".panel-card").filter({ hasText: "Memory Health" });
    await expect(memoryHealthCard).toBeVisible();
    await expect(memoryHealthCard).toContainText("Remote Hub");
    await expect(memoryHealthCard).toContainText(/Memory Hub 在线|桥接模式/);
  });
});
