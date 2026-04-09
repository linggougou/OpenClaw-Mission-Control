# 项目上下文摘要（cyberpunk-frontend-redesign）

生成时间：2026-04-09 13:53:00 +0800

## 1. 相似实现分析

- **实现 1**: `apps/web/src/App.tsx`
  - 模式：当前前端由 `ConsoleShell + ConsoleTopbarActions + ConsoleStageView` 三层组成，状态集中在 `App.tsx`。
  - 可复用：不需要重构数据流，只需替换壳层布局、主题变量与局部视图结构。
  - 需注意：页面重构应保持现有数据请求、视图切换和细节刷新逻辑不变。
- **实现 2**: `apps/web/src/views/console-stage-view.tsx`
  - 模式：各业务视图以 lazy stage 的方式挂载。
  - 可复用：赛博朋克风格应优先通过壳层、空状态、加载态和共享卡片样式统一，不必改写所有业务逻辑。
  - 需注意：不同视图的信息密度差异很大，不能用一套“炫技卡片”强压所有内容。
- **实现 3**: `apps/web/src/views/command-deck-view.tsx`
  - 模式：首页承担“先看什么”的导航与态势总览职责。
  - 可复用：适合作为全站视觉重构的主舞台，用来定义 HUD 卡片、指标栅格、战术入口按钮语言。
  - 需注意：首页需要承担品牌第一印象，风格强度可以最高，但不能牺牲主要 CTA 可辨识度。
- **实现 4**: `apps/web/src/views/daily-digest-view.tsx`
  - 模式：日报页当前已经是“编辑部/报纸”风格，正文由 Markdown 解析成结构块。
  - 可复用：正文解析逻辑和期次侧栏可以保留，只重做阅读排版与赛博报馆视觉语言。
  - 需注意：日报页不能完全控制台化，正文阅读舒适度优先于视觉噪声。
- **实现 5**: `apps/web/src/styles.css`
  - 模式：当前样式集中在单文件，已通过 CSS 变量和大量共享类控制整体外观。
  - 可复用：本轮重构可以主要落在全局 token、共享组件类和视图级局部类上。
  - 需注意：文件已经很大，样式改造要尽量沿用现有类名体系，避免额外引入第二套命名系统。

## 2. 项目约定

- **技术栈**：React + TypeScript + Vite。
- **前端结构**：壳层在 `App.tsx`，视图在 `apps/web/src/views/`，共享常量在 `console-constants.ts`，顶部动作在 `console-topbar-actions.tsx`。
- **视觉约束**：
  - 不使用 emoji 图标
  - hover 不应引发布局跳动
  - 保证可读性和响应式
- **当前用户确认方向**：
  - 全站重构，不只是壳层
  - 风格强度为激进型赛博朋克
  - 视觉方案采用 `B + C`：`战术黑市终端` + `赛博报馆`

## 3. 可复用组件清单

- `apps/web/src/App.tsx`：壳层布局和全局视图状态
- `apps/web/src/styles.css`：主题 token 与共享视觉类
- `apps/web/src/views/command-deck-view.tsx`：首页总览主舞台
- `apps/web/src/views/daily-digest-view.tsx`：日报期次与正文排版
- `apps/web/src/views/console-stage-view.tsx`：空状态、加载态和 stage 装配
- `apps/web/src/console-constants.ts`：视图标题和导航文案
- `apps/web/src/console-topbar-actions.tsx`：顶栏动作分发

## 4. 测试策略

- **静态验证**：
  - `corepack pnpm --filter @openclaw-mission-control/web typecheck`
  - `corepack pnpm typecheck`
- **回归验证**：
  - `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/daily-digest-routes.test.ts test/build-server.test.ts`
  - 确认 UI 改造不影响日报接口与共享类型消费
- **人工验证重点**：
  - 375px / 768px / 1024px / 1440px 响应式
  - 导航、顶栏、卡片 hover/focus
  - 日报阅读区长文本可读性
  - `prefers-reduced-motion`

## 5. 依赖和集成点

- **设计输入**：
  - `ui-ux-pro-max` 设计系统结果：`Retro-Futurism`
  - 用户确认的混合方案：全站 `B`，日报页吸收 `C`
- **集成点**：
  - 不改 API 层和共享 schema
  - 不改业务视图数据流
  - 主要改样式、壳层排版和首页/日报页结构

## 6. 技术选型理由

- **选择“战术黑市终端”作为全站基底**：
  - 最适合控制台、多视图和高密度状态面板。
- **选择“赛博报馆”作为日报特化**：
  - 保住日报正文的长期阅读体验，同时强化品牌感。
- **选择激进但受控的赛博朋克**：
  - 满足用户要“强风格”的要求，但仍限制闪烁、跳动和正文压迫感。
- **选择以现有 CSS 体系为主改造**：
  - 风险最小，能在不重写前端架构的前提下完成整站换肤和重点视图重构。

## 7. 关键风险点

- **样式文件过大**：`styles.css` 已经承担很多职责，重构时要避免再造一套平行系统。
- **信息噪声过强**：激进型赛博朋克容易让层级混乱，必须靠 token 和组件层级约束。
- **日报可读性退化**：日报页如果过度 HUD 化，会直接削弱核心价值。
- **移动端溢出**：霓虹外发光、绝对定位背景和大字号标题最容易导致小屏溢出。
