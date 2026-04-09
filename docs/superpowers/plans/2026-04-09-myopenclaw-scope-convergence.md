# MyOpenClaw Scope Convergence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 `myOpenclaw` 从混合型运维后台收敛为“每日阅读优先”的个人日报与知识中枢，并完成新的导航、页面职责和核心阅读流程重构。

**Architecture:** 保留现有 React + TypeScript 单页应用骨架、服务端日报归档接口与 memory 搜索能力，删除主导航中的运维控制台心智，把现有 `digest` 与 `docs-memory` 能力重组为 `今日 / 归档 / 检索 / 接入与系统`。优先复用已有数据流与组件，避免为了收敛重构而新增复杂状态管理。

**Tech Stack:** React 19、TypeScript、Vite、CSS、Fastify、Playwright

---

### Task 1: 用测试锁定新的信息架构主线

**Files:**
- Modify: `apps/web/e2e/console.spec.ts`
- Test: `apps/web/e2e/console.spec.ts`

- [ ] **Step 1: 写新的导航与首页 smoke 测试**

```ts
test("myOpenclaw exposes today archive search navigation and reading-first home", async ({ page }) => {
  await setupConsole(page);
  await page.goto("/");

  await expect(page.getByRole("navigation", { name: "主导航" })).toContainText("今日");
  await expect(page.getByRole("navigation", { name: "主导航" })).toContainText("归档");
  await expect(page.getByRole("navigation", { name: "主导航" })).toContainText("检索");
  await expect(page.getByRole("navigation", { name: "主导航" })).not.toContainText("指挥台");

  await expect(page.getByRole("heading", { name: "今天先读什么" })).toBeVisible();
  await expect(page.getByText("今日头版")).toBeVisible();
});
```

- [ ] **Step 2: 运行单条测试确认失败**

Run: `corepack pnpm exec playwright test apps/web/e2e/console.spec.ts -g "myOpenclaw exposes today archive search navigation and reading-first home"`
Expected: FAIL，原因应为旧导航仍存在或首页标题未变

- [ ] **Step 3: 写“检索”和“接入与系统”可达性测试**

```ts
test("search view and system entry stay accessible after scope convergence", async ({ page }) => {
  await setupConsole(page);
  await page.goto("/");

  await page.getByRole("navigation", { name: "主导航" }).getByRole("button", { name: "检索" }).click();
  await expect(page.getByRole("heading", { name: "检索" })).toBeVisible();

  await page.getByRole("button", { name: "接入与系统" }).click();
  await expect(page.getByText("接入状态")).toBeVisible();
});
```

- [ ] **Step 4: 运行单条测试确认失败**

Run: `corepack pnpm exec playwright test apps/web/e2e/console.spec.ts -g "search view and system entry stay accessible after scope convergence"`
Expected: FAIL，原因应为新入口尚未存在

### Task 2: 收敛视图键、导航模型与顶栏动作

**Files:**
- Modify: `apps/web/src/console-types.ts`
- Modify: `apps/web/src/console-constants.ts`
- Modify: `apps/web/src/console-shell.tsx`
- Modify: `apps/web/src/console-topbar-actions.tsx`
- Modify: `apps/web/src/App.tsx`

- [ ] **Step 1: 收敛 `ViewKey` 到新的主产品模型**

```ts
export type ViewKey =
  | "today"
  | "archive"
  | "search"
  | "system";
```

- [ ] **Step 2: 运行 web typecheck，确认引用全部报错暴露改造点**

Run: `corepack pnpm --filter @openclaw-mission-control/web typecheck`
Expected: FAIL，报错应集中在旧 view key 和旧导航分支

- [ ] **Step 3: 重写导航元信息与一级导航**

```ts
export const navItems = [
  { id: "today", short: "今", label: "今日" },
  { id: "archive", short: "档", label: "归档" },
  { id: "search", short: "索", label: "检索" }
];
```

- [ ] **Step 4: 在壳层中把“接入与系统”作为弱化二级入口暴露**

```tsx
<button
  className="action-button secondary"
  onClick={() => onNavigate("system")}
  type="button"
>
  接入与系统
</button>
```

- [ ] **Step 5: 顶栏动作统一改成阅读产品语义**

```tsx
if (activeView === "today") {
  return (
    <>
      <button className="action-button secondary" onClick={() => setActiveView("archive")} type="button">
        查看归档
      </button>
      <button className="action-button primary" onClick={() => setActiveView("search")} type="button">
        打开检索
      </button>
    </>
  );
}
```

- [ ] **Step 6: 运行 web typecheck，确认导航层通过**

Run: `corepack pnpm --filter @openclaw-mission-control/web typecheck`
Expected: 仍可能 FAIL，但不应再报 `ViewKey` 与导航模型错误

### Task 3: 重做首页为“今日”阅读页

**Files:**
- Create: `apps/web/src/views/today-reading-view.tsx`
- Modify: `apps/web/src/views/console-stage-view.tsx`
- Modify: `apps/web/src/App.tsx`
- Modify: `apps/web/src/styles.css`

- [ ] **Step 1: 写“今日阅读页”组件骨架，复用日报详情数据**

```tsx
export function TodayReadingView({
  selectedDigestDetail,
  digestArchives,
  isLoadingDigestDetail,
  digestDetailError,
  onOpenArchive,
  onSelectDigest
}: TodayReadingViewProps) {
  return (
    <div className="view-stack">
      <section className="panel-card reading-home-hero">
        <p className="eyebrow">TODAY'S EDITION</p>
        <h2 className="reading-home-title">今天先读什么</h2>
      </section>
    </div>
  );
}
```

- [ ] **Step 2: 在 `console-stage-view.tsx` 中新增 today 分发，先让测试能找到新标题**

```tsx
case "today":
  return (
    <TodayReadingView
      digestArchives={props.digestArchives}
      selectedDigestDetail={props.selectedDigestDetail}
      isLoadingDigestDetail={props.isLoadingDigestDetail}
      digestDetailError={props.digestDetailError}
      onOpenArchive={props.onOpenArchive}
      onSelectDigest={props.onSelectDigest}
    />
  );
```

- [ ] **Step 3: 让 `App.tsx` 默认进入 `today`，并确保首次进入时自动打开最新一期日报**

```ts
const [activeView, setActiveView] = useState<ViewKey>("today");
```

- [ ] **Step 4: 完善今日页四个核心区块**

```tsx
<section className="panel-card reading-home-hero">...</section>
<section className="card-grid two reading-home-grid">...</section>
<section className="panel-card reading-followup">...</section>
<section className="panel-card reading-recent-issues">...</section>
```

- [ ] **Step 5: 为今日页增加样式，不复用旧“指挥台”视觉语义**

```css
.reading-home-hero { ... }
.reading-home-title { ... }
.reading-home-grid { ... }
.reading-focus-list { ... }
.reading-recent-card { ... }
```

- [ ] **Step 6: 运行首页 smoke，确认转绿**

Run: `corepack pnpm exec playwright test apps/web/e2e/console.spec.ts -g "myOpenclaw exposes today archive search navigation and reading-first home"`
Expected: PASS

### Task 4: 将现有日报页收敛为“归档”页

**Files:**
- Modify: `apps/web/src/views/daily-digest-view.tsx`
- Modify: `apps/web/src/views/console-stage-view.tsx`
- Modify: `apps/web/src/App.tsx`
- Modify: `apps/web/src/styles.css`

- [ ] **Step 1: 将 `daily-digest-view.tsx` 的产品语义从“日报主页”改成“归档浏览”**

```tsx
<p className="eyebrow">ARCHIVE READER</p>
<h2 className="digest-hero-title">归档</h2>
<p className="panel-copy">按日期、期次、来源和主题回翻已经入档的晨报。</p>
```

- [ ] **Step 2: 在 `console-stage-view.tsx` 中把该视图挂到 `archive`**

```tsx
case "archive":
  return <LazyDailyDigestView ... />;
```

- [ ] **Step 3: 从归档页中删除“首页导读”式文案，强化筛选与回看结构**

```tsx
<aside className="panel-card digest-archive-rail">...</aside>
<article className="panel-card newspaper-shell" data-digest-style="cyber-gazette">...</article>
```

- [ ] **Step 4: 添加归档页与今日页之间的跳转文案**

```tsx
<button className="action-button secondary" onClick={() => setActiveView("today")} type="button">
  返回今日
</button>
```

- [ ] **Step 5: 运行日报相关 smoke**

Run: `corepack pnpm exec playwright test apps/web/e2e/console.spec.ts -g "console shell exposes cyberpunk theme hooks for command deck and digest"`
Expected: 需要同步更新测试名称和断言，使其验证 `archive` 页仍可见归档正文

### Task 5: 从 Docs & Memory 抽出“检索”页

**Files:**
- Create: `apps/web/src/views/search-hub-view.tsx`
- Modify: `apps/web/src/views/console-stage-view.tsx`
- Modify: `apps/web/src/App.tsx`
- Modify: `apps/web/src/styles.css`

- [ ] **Step 1: 新建 `search-hub-view.tsx`，只保留检索与发现相关能力**

```tsx
export function SearchHubView({
  memorySearchData,
  memorySearchQuery,
  isSearchingMemory,
  memorySearchError,
  digestArchives,
  onMemorySearchQueryChange,
  onSearchMemory,
  onResetSearch,
  onSelectDigest,
  onOpenArchive
}: SearchHubViewProps) {
  return <div className="view-stack">...</div>;
}
```

- [ ] **Step 2: 用现有 `memorySearchData` + `digestArchives` 组成新的检索结果面板**

```tsx
const archiveMatches = digestArchives.filter((item) =>
  [item.title, item.summary, item.sourceLabels.join(" "), item.editionLabel]
    .join(" ")
    .toLowerCase()
    .includes(memorySearchQuery.trim().toLowerCase())
);
```

- [ ] **Step 3: 为检索页定义三个明确区块**

```tsx
<section className="panel-card search-hero">...</section>
<section className="card-grid two search-results-grid">...</section>
<section className="panel-card search-hints-panel">...</section>
```

- [ ] **Step 4: 在 `console-stage-view.tsx` 中挂接 `search` 视图**

```tsx
case "search":
  return <SearchHubView ... />;
```

- [ ] **Step 5: 运行新的检索入口 smoke，确认转绿**

Run: `corepack pnpm exec playwright test apps/web/e2e/console.spec.ts -g "search view and system entry stay accessible after scope convergence"`
Expected: PASS，至少 `检索` 可见

### Task 6: 收口“接入与系统”页，移出主产品心智

**Files:**
- Create: `apps/web/src/views/system-hub-view.tsx`
- Modify: `apps/web/src/views/console-stage-view.tsx`
- Modify: `apps/web/src/App.tsx`
- Modify: `apps/web/src/styles.css`

- [ ] **Step 1: 新建系统页，只展示来源接入与维护信息**

```tsx
export function SystemHubView({
  digestArchives,
  digestArchivesError,
  memoryOverview,
  memoryHealth,
  onRefreshDigests,
  onRefreshDocsMemory
}: SystemHubViewProps) {
  return <div className="view-stack">...</div>;
}
```

- [ ] **Step 2: 页面只保留四类维护信息**

```tsx
<section className="panel-card system-status-panel">接入状态</section>
<section className="panel-card system-status-panel">归档状态</section>
<section className="panel-card system-status-panel">检索接线</section>
<section className="panel-card system-status-panel">调试与刷新</section>
```

- [ ] **Step 3: 确保旧 `settings/audit/team/queue/agents/sessions` 不再出现在主导航和主舞台分发中**

```tsx
// 删除旧 case，或改为仅保留内部跳转兼容并统一回到 system
```

- [ ] **Step 4: 运行 web typecheck，确认旧页面引用清干净**

Run: `corepack pnpm --filter @openclaw-mission-control/web typecheck`
Expected: PASS

### Task 7: 全量收口样式、文案与验证

**Files:**
- Modify: `apps/web/src/styles.css`
- Modify: `apps/web/e2e/console.spec.ts`
- Modify: `apps/web/src/console-shell.tsx`
- Modify: `apps/web/src/console-topbar-actions.tsx`

- [ ] **Step 1: 删除或弱化所有“运维控制台”主文案**

```tsx
OpenClaw // Daily Reading Hub
个人日报与知识中枢
```

- [ ] **Step 2: 清理测试，保留与新主线一致的 smoke，并更新旧断言**

```ts
test("myOpenclaw exposes today archive search navigation and reading-first home", ...)
test("search view and system entry stay accessible after scope convergence", ...)
```

- [ ] **Step 3: 运行最小验证集**

Run: `corepack pnpm exec playwright test apps/web/e2e/console.spec.ts`
Expected: PASS

- [ ] **Step 4: 运行服务端日报回归**

Run: `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/daily-digest-routes.test.ts test/build-server.test.ts`
Expected: PASS

- [ ] **Step 5: 运行仓库类型检查**

Run: `corepack pnpm typecheck`
Expected: PASS

- [ ] **Step 6: 提交**

```bash
git add apps/web/src apps/web/e2e/console.spec.ts docs/superpowers/specs/2026-04-09-myopenclaw-scope-convergence-design.md docs/superpowers/plans/2026-04-09-myopenclaw-scope-convergence.md
git commit -m "收敛 myOpenclaw 为日报与知识中枢"
```
