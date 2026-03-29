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
    await expect(smokeCard).toContainText("最近完成于");
    await expect(smokeCard).toContainText("builder");
    await expect(smokeCard).toContainText("ops");

    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: "Docs & Memory" })
      .click();

    await expect(page.getByRole("heading", { name: "Docs and Memory" })).toBeVisible();

    const memoryHealthCard = page.locator(".panel-card").filter({ hasText: "Memory Health" });
    await expect(memoryHealthCard).toBeVisible();
    await expect(memoryHealthCard).toContainText("Memory Hub 在线");
    await expect(memoryHealthCard).toContainText("Remote Hub");
  });
});
