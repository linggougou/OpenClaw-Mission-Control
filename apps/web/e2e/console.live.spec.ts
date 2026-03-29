import { expect, test, type Page } from "@playwright/test";

const LIVE_LANE_ID = process.env.TEAM_CONSOLE_LIVE_LANE_ID ?? "builder";
const LIVE_LANE_NAME = process.env.TEAM_CONSOLE_LIVE_LANE_NAME ?? "Builder";

async function openLaneTaskDetail(page: Page, laneName: string) {
  const laneCard = page.locator(".team-lane-card").filter({ hasText: laneName }).first();
  await expect(laneCard).toBeVisible();

  const currentTaskButton = laneCard.getByRole("button", { name: "打开当前任务" }).first();
  const canOpenFromLaneCard = await currentTaskButton
    .waitFor({ state: "visible", timeout: 1500 })
    .then(() => true)
    .catch(() => false);

  if (canOpenFromLaneCard) {
    await currentTaskButton.click();
    return "task-detail";
  }

  await laneCard.getByRole("button", { name: "看负责人" }).first().click();

  const drilldownCurrentTaskButton = page
    .locator(".team-detail-actions")
    .getByRole("button", { name: "打开当前任务" })
    .first();
  const canOpenFromDrilldown = await drilldownCurrentTaskButton
    .waitFor({ state: "visible", timeout: 1500 })
    .then(() => true)
    .catch(() => false);

  if (canOpenFromDrilldown) {
    await drilldownCurrentTaskButton.click();
    return "task-detail";
  }

  const firstTaskRow = page.locator(".task-rail-item").first();
  const canOpenFromTaskRail = await firstTaskRow
    .waitFor({ state: "visible", timeout: 1500 })
    .then(() => true)
    .catch(() => false);

  if (canOpenFromTaskRail) {
    await firstTaskRow.getByRole("button", { name: "打开任务详情" }).click();
    return "task-detail";
  }

  const laneDetailEmptyState = page.getByText("当前 lane 还没有开放任务。").first();
  await expect(laneDetailEmptyState).toBeVisible();
  return "lane-detail-empty";
}

test.describe("team console live smoke", () => {
  test(`${LIVE_LANE_ID} lane opens on the real page and docs memory shows remote hub health`, async ({
    page
  }) => {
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

    const laneCard = page.locator(".team-lane-card").filter({ hasText: LIVE_LANE_NAME });
    await expect(laneCard).toBeVisible();
    await expect(laneCard).toContainText("当前任务");

    const detailState = await openLaneTaskDetail(page, LIVE_LANE_NAME);

    if (detailState === "task-detail") {
      const taskDetail = page.locator(".task-detail-stack");
      await expect(taskDetail).toBeVisible();
      await expect(taskDetail).toContainText("任务路径");
      await expect(taskDetail).toContainText("详情接口");
    } else {
      await expect(page.getByText("当前 lane 还没有开放任务。").first()).toBeVisible();
    }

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
