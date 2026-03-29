import { expect, test } from "@playwright/test";
import {
  addBuilderSecondaryQueueTask,
  applyBuilderTeamConsoleScenario,
  applyTeamSmokeLatestReportFixture,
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

    await expect(page.getByText("值班待办台")).toBeVisible();
    await expect(page.locator(".stage .sync-copy").first()).toBeVisible();
  });

  test("console stream fallback shows polling hint", async ({ page }) => {
    await setupConsole(page, { consoleStreamMode: "fallback" });

    await page.goto("/");

    await expect(page.getByText("实时总线异常，已回退轮询")).toBeVisible();
    await expect(page.getByRole("heading", { name: "现在优先处理什么，一屏内先看清楚。" })).toBeVisible();
  });

  test("team console builder lane smoke covers current task, clean blocker and promotion surface", async ({
    page
  }) => {
    const state = await setupConsole(page);
    applyBuilderTeamConsoleScenario(state);
    applyTeamSmokeLatestReportFixture(state, { status: "passed" });

    await page.goto("/");
    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: "团队控制台" })
      .click();

    await expect(page.getByText("值班团队")).toBeVisible();

    const smokeCard = page.locator(".metric-card").filter({ hasText: "最近 Smoke" });
    await expect(smokeCard).toBeVisible();
    await expect(smokeCard.locator(".metric-topline").first()).toContainText("通过");
    await expect(smokeCard.locator(".metric-note").first()).toContainText("最近完成于");
    await expect(smokeCard.locator(".metric-note").first()).toContainText("builder");
    await expect(smokeCard.locator(".team-smoke-summary-item").first()).toContainText("builder");

    const laneCard = page.locator(".team-lane-card").filter({ hasText: "Builder" });
    await expect(laneCard).toBeVisible();
    await expect(laneCard).toContainText("补 Team Console 的 builder e2e smoke");
    await expect(laneCard).toContainText("当前没有明确阻塞。");
    await expect(page.getByText("任务 Brief 模板")).toHaveCount(0);

    await laneCard.getByRole("button", { name: "打开当前任务" }).click();

    const taskDetail = page.locator(".task-detail-stack");
    await expect(taskDetail).toBeVisible();
    await expect(taskDetail).toContainText("补 Team Console 的 builder e2e smoke");
    await expect(taskDetail).toContainText(
      "当前任务已进入 review，等待确认 current task、task detail 和 promotion surface 都可稳定回归。"
    );

    await laneCard.getByRole("button", { name: "看复核" }).click();
    await expect(page.getByText("Pending review")).toBeVisible();
    await page.getByText("待审 promotion").scrollIntoViewIfNeeded();
    await expect(page.getByText("待审 promotion")).toBeVisible();
    await expect(page.getByText("promotion_builder_queue_truth", { exact: true })).toBeVisible();
  });

  test("team smoke failure surface can jump to failed lane and audit", async ({ page }) => {
    const state = await setupConsole(page);
    applyBuilderTeamConsoleScenario(state, {
      taskState: "blocked",
      blocker: "等待 data-export 审批确认"
    });
    applyTeamSmokeLatestReportFixture(state, { status: "failed" });

    await page.goto("/");
    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: "团队控制台" })
      .click();

    const smokeCard = page.locator(".metric-card").filter({ hasText: "最近 Smoke" });
    await expect(smokeCard).toContainText("最近失败");
    await smokeCard.getByRole("button", { name: "打开失败车道" }).first().click();

    await expect(page.locator(".team-lane-card.selected")).toContainText("Builder");
    await expect(page.getByText("沿着阻塞原因、解除条件和审批边界继续往下钻。")).toBeVisible();

    await smokeCard.getByRole("button", { name: "看失败审计" }).click();
    await expect(page.getByText("按时间回看最近操作与结果")).toBeVisible();
  });

  test("team smoke recent history can open lane and related audit", async ({ page }) => {
    const state = await setupConsole(page);
    applyBuilderTeamConsoleScenario(state, {
      taskState: "blocked",
      blocker: "等待 data-export 审批确认"
    });
    applyTeamSmokeLatestReportFixture(state, { status: "failed" });
    state.recentTeamSmokeReports.push({
      reportPath:
        "/Users/ling/.openclaw/workspace/runtime/team-console-live-stack/multi-lane-smoke/report-2026-03-28T10-10-10.json",
      startedAt: "2026-03-28T10:10:10.000Z",
      finishedAt: "2026-03-28T10:12:00.000Z",
      status: "passed",
      lanes: ["builder"],
      failure: null
    });

    await page.goto("/");
    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: "团队控制台" })
      .click();

    const smokeCard = page.locator(".metric-card").filter({ hasText: "最近 Smoke" });
    const historyBlock = smokeCard.locator(".team-smoke-history");

    await expect(historyBlock).toContainText("近期记录");
    await expect(historyBlock).toContainText("2 次");

    await historyBlock.getByRole("button", { name: "打开失败车道" }).click();
    await expect(page.locator(".team-lane-card.selected")).toContainText("Builder");

    await historyBlock.getByRole("button", { name: "看对应审计" }).first().click();
    await expect(page.getByText("按时间回看最近操作与结果")).toBeVisible();
  });

  test("queue transition smoke requires a note before blocking and refreshes the builder lane", async ({
    page
  }) => {
    const state = await setupConsole(page);
    applyBuilderTeamConsoleScenario(state, { taskState: "doing" });

    await page.goto("/");
    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: "待办台" })
      .click();

    const queueTaskRow = page.locator(".ops-row-card").filter({
      hasText: "补 Team Console 的 builder e2e smoke"
    });
    await expect(queueTaskRow).toBeVisible();
    await expect(queueTaskRow).toContainText("进行中");

    const blockNote = queueTaskRow.getByLabel("阻塞备注");
    await expect(blockNote).toHaveValue("");
    await expect(blockNote).toHaveAttribute("placeholder", "例如：等待 data-export 审批确认");

    const blockButton = queueTaskRow.getByRole("button", { name: "标记阻塞" });
    await expect(blockButton).toBeDisabled();

    await blockNote.fill("等待 data-export 审批确认");
    await expect(blockButton).toBeEnabled();
    await blockButton.click();

    await expect(
      page.getByText("任务「补 Team Console 的 builder e2e smoke」状态已更新为 阻塞。")
    ).toBeVisible();
    await expect(queueTaskRow).toContainText("阻塞");
    await expect(blockNote).toHaveValue("");

    await queueTaskRow.getByRole("button", { name: "打开任务详情" }).click();

    await expect(page.getByText("值班团队")).toBeVisible();
    const laneCard = page.locator(".team-lane-card").filter({ hasText: "Builder" });
    await expect(laneCard).toContainText("等待 data-export 审批确认");

    const taskDetail = page.locator(".task-detail-stack");
    await expect(taskDetail).toBeVisible();
    await expect(taskDetail).toContainText("阻塞");
    await expect(taskDetail).toContainText("进行中 -> 阻塞");
    await expect(taskDetail).toContainText("等待 data-export 审批确认");
  });

test("queue quick zone can complete open task and clear quick list", async ({ page }) => {
    const state = await setupConsole(page);
    applyBuilderTeamConsoleScenario(state, { taskState: "review" });

    await page.goto("/");
    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: "待办台" })
      .click();

    const quickPanel = page.locator(".panel-card").filter({ hasText: "任务推进快捷区" });
    await expect(quickPanel).toBeVisible();

    const taskCard = quickPanel.locator(".ops-row-card").filter({
      hasText: "补 Team Console 的 builder e2e smoke"
    });
    await expect(taskCard).toBeVisible();
    await expect(taskCard).toContainText("待复核");

    await taskCard.getByRole("button", { name: "完成收口" }).click();

    await expect(
      quickPanel.getByText("任务「补 Team Console 的 builder e2e smoke」状态已更新为 已完成。")
    ).toBeVisible();
    await expect(quickPanel.getByText("当前没有可直接推进的开放任务。")).toBeVisible();
  });

  test("queue quick zone can send a review task back to doing", async ({ page }) => {
    const state = await setupConsole(page);
    applyBuilderTeamConsoleScenario(state, { taskState: "review" });

    await page.goto("/");
    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: "待办台" })
      .click();

    const quickPanel = page.locator(".panel-card").filter({ hasText: "任务推进快捷区" });
    const taskCard = quickPanel.locator(".ops-row-card").filter({
      hasText: "补 Team Console 的 builder e2e smoke"
    });

    await expect(taskCard).toContainText("待复核");
    await taskCard.getByRole("button", { name: "退回执行" }).click();

    await expect(
      quickPanel.getByText("任务「补 Team Console 的 builder e2e smoke」状态已更新为 进行中。")
    ).toBeVisible();
    await expect(taskCard).toContainText("进行中");
  });

  test("queue quick zone can act on non-active open tasks from the same lane", async ({
    page
  }) => {
    const state = await setupConsole(page);
    applyBuilderTeamConsoleScenario(state, { taskState: "review" });
    addBuilderSecondaryQueueTask(state, { taskState: "inbox" });

    await page.goto("/");
    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: "待办台" })
      .click();

    const quickPanel = page.locator(".panel-card").filter({ hasText: "任务推进快捷区" });
    const secondaryTaskCard = quickPanel.locator(".ops-row-card").filter({
      hasText: "补 builder lane 的 queue 追踪补测"
    });

    await expect(secondaryTaskCard).toBeVisible();
    await expect(secondaryTaskCard).toContainText("待接收");

    await secondaryTaskCard.getByRole("button", { name: "接手执行" }).click();

    await expect(
      quickPanel.getByText("任务「补 builder lane 的 queue 追踪补测」状态已更新为 进行中。")
    ).toBeVisible();
    await expect(secondaryTaskCard).toContainText("进行中");
  });

  test("queue quick zone supports batch transitions for selected open tasks", async ({
    page
  }) => {
    const state = await setupConsole(page);
    applyBuilderTeamConsoleScenario(state, { taskState: "review" });
    addBuilderSecondaryQueueTask(state, { taskState: "inbox" });

    await page.goto("/");
    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: "待办台" })
      .click();

    const quickPanel = page.locator(".panel-card").filter({ hasText: "任务推进快捷区" });
    const primaryTaskCard = quickPanel.locator(".ops-row-card").filter({
      hasText: "补 Team Console 的 builder e2e smoke"
    });
    const secondaryTaskCard = quickPanel.locator(".ops-row-card").filter({
      hasText: "补 builder lane 的 queue 追踪补测"
    });

    await primaryTaskCard.getByLabel("纳入批量处置").check();
    await secondaryTaskCard.getByLabel("纳入批量处置").check();

    const batchBlockButton = quickPanel.getByRole("button", { name: "批量阻塞" });
    await expect(batchBlockButton).toBeDisabled();

    await quickPanel.getByRole("button", { name: "批量完成" }).click();
    await expect(
      quickPanel.getByText("确认把 2 条任务批量更新为 已完成 吗？")
    ).toBeVisible();
    await quickPanel.getByRole("button", { name: "确认批量执行" }).click();

    await expect(quickPanel.getByText("已批量把 2 条任务更新为 已完成。")).toBeVisible();
    await expect(quickPanel.getByText("当前没有可直接推进的开放任务。")).toBeVisible();
  });

  test("queue quick zone can quickly select blocked or review tasks for batch actions", async ({
    page
  }) => {
    const state = await setupConsole(page);
    applyBuilderTeamConsoleScenario(state, { taskState: "review" });
    addBuilderSecondaryQueueTask(state, { taskState: "inbox" });

    await page.goto("/");
    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: "待办台" })
      .click();

    const quickPanel = page.locator(".panel-card").filter({ hasText: "任务推进快捷区" });

    await quickPanel.getByRole("button", { name: "只选阻塞/待复核" }).click();
    await expect(quickPanel.getByText("已选 1 / 2")).toBeVisible();

    await quickPanel.getByRole("button", { name: "批量转复核" }).click();
    await expect(
      quickPanel.getByText("确认把 1 条任务批量更新为 待复核 吗？")
    ).toBeVisible();
    await quickPanel.getByRole("button", { name: "确认批量执行" }).click();

    await expect(quickPanel.getByText("已批量把 1 条任务更新为 待复核。")).toBeVisible();
  });

  test("team console transition blocks without note and can resume to clear blocker", async ({
    page
  }) => {
    const state = await setupConsole(page);
    applyBuilderTeamConsoleScenario(state, { taskState: "review" });

    await page.goto("/");
    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: "团队控制台" })
      .click();

    const laneCard = page.locator(".team-lane-card").filter({ hasText: "Builder" });
    await laneCard.getByRole("button", { name: "打开当前任务" }).click();

    const taskDetail = page.locator(".task-detail-stack");
    await expect(taskDetail).toBeVisible();

    const blockButton = taskDetail.getByRole("button", { name: "复核阻塞" });
    await expect(blockButton).toBeDisabled();

    await page.getByLabel("状态备注（转阻塞时必填）").fill("等待 data-export 审批");
    await expect(blockButton).toBeEnabled();
    await blockButton.click();

    await expect(
      taskDetail.getByText("任务「补 Team Console 的 builder e2e smoke」状态已更新为 阻塞。")
    ).toBeVisible();
    await expect(taskDetail).toContainText("等待 data-export 审批");

    await taskDetail.getByRole("button", { name: "恢复执行" }).click();

    await expect(
      taskDetail.getByText("任务「补 Team Console 的 builder e2e smoke」状态已更新为 进行中。")
    ).toBeVisible();
    await expect(taskDetail).toContainText("暂无阻塞");
  });

  test("team console done cleanup removes current task from open surfaces after closeout", async ({
    page
  }) => {
    const state = await setupConsole(page);
    applyBuilderTeamConsoleScenario(state, { taskState: "review" });

    await page.goto("/");
    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: "团队控制台" })
      .click();

    const laneCard = page.locator(".team-lane-card").filter({ hasText: "Builder" });
    await expect(laneCard).toBeVisible();
    await laneCard.getByRole("button", { name: "打开当前任务" }).click();

    const taskDetail = page.locator(".task-detail-stack");
    await expect(taskDetail).toBeVisible();
    await expect(taskDetail).toContainText("待复核");

    await taskDetail.getByRole("button", { name: "复核通过" }).click();

    await expect(
      taskDetail.getByText("任务「补 Team Console 的 builder e2e smoke」状态已更新为 已完成。")
    ).toBeVisible();
    await expect(taskDetail).toContainText("已完成");
    await expect(taskDetail).toContainText("builder lane 的状态推进自动化已经完成一次真实收口。");

    const currentTaskField = laneCard
      .locator(".detail-pairs.compact div")
      .filter({ hasText: "当前任务" });
    await expect(currentTaskField).toContainText("暂无开放任务");
    await expect(laneCard.getByRole("button", { name: "打开当前任务" })).toHaveCount(0);

    await expect(page.getByText("0 条开放任务")).toBeVisible();
    await expect(page.getByText("当前 lane 还没有开放任务。")).toBeVisible();
    await expect(laneCard).toContainText("当前任务已完成收口，builder lane 的当前状态已同步刷新。");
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
    await expect(page.getByRole("button", { name: "草稿校验 · op_failure_001" })).toBeVisible();
    await expect(page.getByRole("button", { name: "打开对象并排障" })).toBeVisible();
    await page.getByRole("button", { name: "只看同类失败" }).click();
    await expect(page.locator(".audit-filter-select").nth(3)).toHaveValue("validate");
    await expect(page.locator(".audit-filter-select").nth(4)).toHaveValue("failed");
    await expect(page.getByPlaceholder("筛选操作号 / 摘要 / 步骤说明")).toHaveValue(
      "workflow-gate"
    );
    await page.getByRole("button", { name: "重新校验草稿" }).click();
    await expect(page.getByText("已重新校验草稿：op_validate_retry_001")).toBeVisible();
    await expect(page.getByText("当前详情：op_validate_retry_001", { exact: true })).toBeVisible();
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

    await ruleCard.getByRole("button", { name: "整条套用" }).click();
    await expect(page.getByLabel("审批范围")).toHaveValue("导出任务");
    await expect(page.getByLabel("补充说明")).toHaveValue("已确认导出范围，允许继续执行。");
  });

  test("approval history can seed a new rule suggestion", async ({ page }) => {
    await setupConsole(page);

    await page.goto("/");
    await page.getByRole("button", { name: /设置/ }).click();

    await expect(page.getByText("从历史沉淀规则")).toBeVisible();

    const suggestionCard = page.locator(".setting-item").filter({
      hasText: "重启 / 验证驳回"
    });
    await expect(suggestionCard).toBeVisible();

    await suggestionCard.getByRole("button", { name: "采纳为规则" }).click();

    await expect(
      page.getByText("已把历史建议带入规则区，记得保存。来源命中 2 次。")
    ).toBeVisible();
    await expect(page.getByLabel("规则名称").first()).toHaveValue("重启 / 验证驳回");
    await expect(page.getByLabel("命中场景").first()).toHaveValue("restart_verify");
    await expect(page.getByLabel("推荐动作").first()).toHaveValue("rejected");
    await expect(page.getByLabel("推荐范围").first()).toHaveValue("发布窗口");
    await expect(page.getByLabel("推荐说明").first()).toHaveValue(
      "请先补齐回退方案，再继续执行。"
    );
  });

  test("settings view surfaces pin and cleanup hints for approval rules", async ({
    page
  }) => {
    await setupConsole(page);

    await page.goto("/");
    await page.getByRole("button", { name: /设置/ }).click();

    await expect(page.getByText("审批规则推荐")).toBeVisible();
    await expect(page.getByText("建议置顶：1 条")).toBeVisible();
    await expect(page.getByText("建议清理：1 条")).toBeVisible();
    await expect(page.getByText("建议置顶").first()).toBeVisible();
    await expect(page.getByText("建议清理").first()).toBeVisible();
  });

  test("settings view can archive and restore a low-frequency approval rule", async ({
    page
  }) => {
    await setupConsole(page);

    await page.goto("/");
    await page.getByRole("button", { name: /设置/ }).click();

    const archiveButton = page.getByRole("button", { name: "归档规则" });
    await expect(archiveButton).toHaveCount(1);
    await archiveButton.click();
    await expect(
      page.getByText("已把「通用阻塞兜底清理」移到归档区，记得保存。")
    ).toBeVisible();
    await expect(page.getByText("已归档规则")).toBeVisible();
    const restoreButton = page.getByRole("button", { name: "恢复到活动区" });
    await expect(restoreButton).toHaveCount(1);

    await page.getByRole("button", { name: "保存规则" }).click();
    await expect(
      page.getByText("审批模板与规则已更新，共 2 条模板、2 条活动规则、1 条归档规则。")
    ).toBeVisible();

    await restoreButton.click();
    await expect(
      page.getByText("已把「通用阻塞兜底清理」恢复到活动规则，记得保存。")
    ).toBeVisible();
  });

  test("audit view can retry a failed apply operation directly", async ({ page }) => {
    await setupConsole(page);

    await page.goto("/");
    await page.getByRole("button", { name: "审计" }).click();

    await page.getByRole("button", { name: "配置应用 · op_failure_apply_001" }).click();
    await expect(page.getByText("当前详情：op_failure_apply_001", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "重新应用草稿" }).click();

    await expect(page.getByText("已发起重新应用：op_apply_002")).toBeVisible();
    await expect(page.getByText("当前详情：op_apply_002", { exact: true })).toBeVisible();
  });

  test("audit view can retry a failed restart operation directly", async ({ page }) => {
    await setupConsole(page);

    await page.goto("/");
    await page.getByRole("button", { name: "审计" }).click();

    await page.getByRole("button", { name: "重启流程 · op_failure_restart_001" }).click();
    await expect(page.getByText("当前详情：op_failure_restart_001", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "按当前策略重启" }).click();

    await expect(page.getByText("已发起重启流程：op_restart_001")).toBeVisible();
    await expect(page.getByText("当前详情：op_restart_001", { exact: true })).toBeVisible();
  });

  test("audit view can approve a blocked session from a linked operation", async ({ page }) => {
    await setupConsole(page);

    await page.goto("/");
    await page.getByRole("button", { name: "审计" }).click();

    const approvalOperation = page.getByRole("button", {
      name: "审批处理 · op_audit_approval_001"
    });
    await expect(approvalOperation).toBeVisible();
    await approvalOperation.click();

    await expect(page.getByText("当前详情：op_audit_approval_001", { exact: true })).toBeVisible();
    await expect(page.locator(".approval-console")).toBeVisible();
    await expect(page.getByText("导出 / 权限", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "批准继续执行" }).click();

    await expect(page.getByText("审批已批准回写")).toBeVisible();
    await expect(page.getByText("已批准", { exact: true }).first()).toBeVisible();
  });

  test("audit view can reject a blocked session from a linked operation", async ({ page }) => {
    await setupConsole(page);

    await page.goto("/");
    await page.getByRole("button", { name: "审计" }).click();

    const approvalOperation = page.getByRole("button", {
      name: "审批处理 · op_audit_approval_001"
    });
    await expect(approvalOperation).toBeVisible();
    await approvalOperation.click();

    await expect(page.getByText("当前详情：op_audit_approval_001", { exact: true })).toBeVisible();
    await expect(page.locator(".approval-console")).toBeVisible();
    await page.getByRole("button", { name: "驳回并回写" }).click();

    await expect(page.getByText("审批已驳回回写")).toBeVisible();
    await expect(page.getByText("已驳回", { exact: true }).first()).toBeVisible();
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
    await expect(
      page.getByText(/草稿校验通过：op_[a-z0-9_-]+，可以继续预览差异或执行应用。/)
    ).toBeVisible();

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

  test("approval recommendation and one-click resolve work from queue", async ({ page }) => {
    await setupConsole(page);

    await page.goto("/");
    await page.getByRole("button", { name: "打开待办台" }).click();

    await expect(page.getByText("值班待办台")).toBeVisible();
    await expect(page.getByText("审批与阻塞")).toBeVisible();

    const approvalCard = page.locator(".ops-row-card").filter({
      hasText: "导出审批阻塞"
    });
    await expect(approvalCard).toBeVisible();
    await expect(approvalCard.getByText("导出审批阻塞")).toBeVisible();
    await expect(
      approvalCard.getByText("推荐：已批准 · 导出任务 · 已确认导出范围，允许继续执行。")
    ).toBeVisible();

    await approvalCard.getByRole("button", { name: "按推荐放行" }).click();

    await expect(page.getByText("审批已批准回写")).toBeVisible();
    await expect(page.getByText("归类：导出 / 权限")).toBeVisible();
    await expect(page.getByText("下一步：回会话确认导出结果，再决定要不要打开审计。")).toBeVisible();
  });
});
