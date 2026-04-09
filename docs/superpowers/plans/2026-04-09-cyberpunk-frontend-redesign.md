# Cyberpunk Frontend Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 `myOpenclaw` 前端整体重构为激进型赛博朋克风格，并让日报页具备赛博报馆特化阅读体验。

**Architecture:** 保持现有 React 数据流和多视图结构不变，只重构壳层布局、共享视觉令牌、首页主舞台和日报阅读页。其他业务视图尽量通过全局样式和少量结构补丁自动吃到新主题。

**Tech Stack:** React 19、TypeScript、Vite、CSS、Playwright

---

### Task 1: 建立可验证的前端主题烟雾测试

**Files:**
- Modify: `apps/web/e2e/console.spec.ts`
- Test: `apps/web/e2e/console.spec.ts`

- [ ] **Step 1: 写失败中的赛博朋克主题烟雾测试**

```ts
test("console shell exposes cyberpunk theme hooks for command deck and digest", async ({ page }) => {
  await setupConsole(page);
  await page.goto("/");

  await expect(page.locator(".app-shell[data-console-theme='cyberpunk']")).toBeVisible();
  await expect(page.locator(".console-shell[data-console-surface='hud']")).toBeVisible();

  await page.getByRole("navigation", { name: "主导航" }).getByRole("button", { name: "日报" }).click();
  await expect(page.locator(".newspaper-shell[data-digest-style='cyber-gazette']")).toBeVisible();
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `corepack pnpm exec playwright test apps/web/e2e/console.spec.ts -g "console shell exposes cyberpunk theme hooks for command deck and digest"`

Expected: FAIL，提示缺少 `data-console-theme`、`data-console-surface` 或 `data-digest-style`

- [ ] **Step 3: 保持测试文件只增加一条最小 smoke，不改现有断言**

```ts
// 只新增 smoke，用于锁定本轮视觉重构的结构钩子
```

- [ ] **Step 4: 重新运行同一条测试，确认仍然是预期失败**

Run: `corepack pnpm exec playwright test apps/web/e2e/console.spec.ts -g "console shell exposes cyberpunk theme hooks for command deck and digest"`

Expected: FAIL，且失败原因仍是主题钩子缺失

### Task 2: 重建全局赛博朋克壳层与主题令牌

**Files:**
- Modify: `apps/web/src/console-shell.tsx`
- Modify: `apps/web/src/App.tsx`
- Modify: `apps/web/src/styles.css`
- Modify: `apps/web/src/console-constants.ts`
- Modify: `apps/web/src/console-topbar-actions.tsx`

- [ ] **Step 1: 给壳层增加稳定主题钩子**

```tsx
<div className="app-shell" data-console-theme="cyberpunk">
  <div className="console-shell" data-console-surface="hud">
```

- [ ] **Step 2: 重写全局主题令牌**

```css
:root {
  --color-bg-base: #04070d;
  --color-bg-elevated: #08111b;
  --color-glow-cyan: #00ffd6;
  --color-glow-lime: #9bff49;
  --color-glow-magenta: #ff43a3;
  --color-text-primary: #e8fff7;
  --color-text-secondary: rgba(232, 255, 247, 0.72);
}
```

- [ ] **Step 3: 重做导航、顶栏、主舞台共享类**

```css
.shell-panel {
  border: 1px solid rgba(0, 255, 214, 0.24);
  background: linear-gradient(180deg, rgba(5, 14, 24, 0.92), rgba(4, 7, 13, 0.96));
  box-shadow: 0 0 0 1px rgba(0, 255, 214, 0.08), 0 0 28px rgba(0, 255, 214, 0.12);
}
```

- [ ] **Step 4: 将顶栏文案和动作区统一为终端语言，不改变行为**

```ts
viewMeta["command-deck"] = {
  eyebrow: "战术总览",
  title: "指挥台",
  description: "把异常、会话、对象与操作流压进同一块战术终端。"
};
```

- [ ] **Step 5: 运行类型检查**

Run: `corepack pnpm --filter @openclaw-mission-control/web typecheck`

Expected: PASS

### Task 3: 重做 Command Deck 为战术黑市终端主舞台

**Files:**
- Modify: `apps/web/src/views/command-deck-view.tsx`
- Modify: `apps/web/src/styles.css`

- [ ] **Step 1: 保留现有数据结构，重组首页区块顺序和包装类**

```tsx
<section className="panel-card emphasis-card command-hero command-hero-cyber">
  ...
</section>
```

- [ ] **Step 2: 将指标卡、任务入口卡和状态带统一为 HUD 视觉**

```css
.command-hero-cyber { ... }
.metric-card { ... }
.duty-switchboard-item { ... }
.stat-card { ... }
```

- [ ] **Step 3: 强化首页品牌感，但不改现有中文标题和 CTA 行为**

```tsx
<p className="eyebrow">TACTICAL DECK</p>
<h2 className="command-hero-title">现在优先处理什么，一屏内先看清楚。</h2>
```

- [ ] **Step 4: 运行 smoke 测试与类型检查**

Run: `corepack pnpm exec playwright test apps/web/e2e/console.spec.ts -g "console shell exposes cyberpunk theme hooks for command deck and digest"`

Expected: 仍可能 FAIL，但 `.app-shell[data-console-theme='cyberpunk']` 与 `.console-shell[data-console-surface='hud']` 已满足

### Task 4: 重做日报页为赛博报馆

**Files:**
- Modify: `apps/web/src/views/daily-digest-view.tsx`
- Modify: `apps/web/src/styles.css`

- [ ] **Step 1: 给日报阅读区增加赛博报馆钩子**

```tsx
<article className="panel-card newspaper-shell" data-digest-style="cyber-gazette">
```

- [ ] **Step 2: 重做报头、元信息、来源栏和正文流式排版**

```css
.newspaper-shell[data-digest-style='cyber-gazette'] { ... }
.newspaper-nameplate { ... }
.digest-markdown-flow { ... }
.digest-pullquote { ... }
```

- [ ] **Step 3: 保留当前 Markdown 解析逻辑，只调整视觉层级**

```tsx
const digestBlocks = useMemo(
  () => parseMarkdown(activeDigestDetail?.markdown ?? ""),
  [activeDigestDetail?.markdown]
);
```

- [ ] **Step 4: 运行烟雾测试确认转绿**

Run: `corepack pnpm exec playwright test apps/web/e2e/console.spec.ts -g "console shell exposes cyberpunk theme hooks for command deck and digest"`

Expected: PASS

### Task 5: 收口其他视图兼容与最终验证

**Files:**
- Modify: `apps/web/src/styles.css`
- Check: `apps/web/src/views/queue-view.tsx`
- Check: `apps/web/src/views/agents-view.tsx`
- Check: `apps/web/src/views/team-console-view.tsx`
- Check: `apps/web/src/views/sessions-view.tsx`
- Check: `apps/web/src/views/settings-view.tsx`
- Check: `apps/web/src/views/docs-memory-view.tsx`

- [ ] **Step 1: 用全局类补齐其他视图兼容**

```css
.panel-card,
.ops-row-card,
.team-lane-card,
.session-card,
.settings-card { ... }
```

- [ ] **Step 2: 补 `prefers-reduced-motion` 与移动端收口**

```css
@media (prefers-reduced-motion: reduce) {
  .app-shell,
  .shell-panel,
  .digest-archive-card {
    animation: none !important;
    transition: none !important;
  }
}
```

- [ ] **Step 3: 运行最小验证集**

Run: `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/daily-digest-routes.test.ts test/build-server.test.ts`

Expected: PASS（6/6）

- [ ] **Step 4: 运行仓库类型检查**

Run: `corepack pnpm typecheck`

Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add apps/web/src/console-shell.tsx apps/web/src/App.tsx apps/web/src/styles.css apps/web/src/console-constants.ts apps/web/src/console-topbar-actions.tsx apps/web/src/views/command-deck-view.tsx apps/web/src/views/daily-digest-view.tsx apps/web/e2e/console.spec.ts
git commit -m "重构前端为赛博朋克控制台"
```
