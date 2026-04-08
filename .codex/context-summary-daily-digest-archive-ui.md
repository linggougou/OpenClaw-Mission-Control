# 项目上下文摘要（daily-digest-archive-ui）

生成时间：2026-04-08 23:23:07 +0800

## 1. 相似实现分析

- **实现 1**: `apps/web/src/views/command-deck-view.tsx`
  - 模式：控制台首页采用“英雄区 + 状态条 + 操作按钮”的强信息分层。
  - 可复用：`panel-card`、`panel-header`、`ToneChip`、`sync-pill` 等既有视觉与状态表达组件。
  - 需注意：新视图必须延续控制台现有结构，不宜突然切成通用博客或 SaaS 卡片风。
- **实现 2**: `apps/web/src/views/console-stage-view.tsx`
  - 模式：通过 `lazy + Suspense` 分视图装配，所有视图通过统一 props 管道接入 `App.tsx`。
  - 可复用：日报视图应作为独立 stage 插入，并沿用 `DataStateView` 的加载回退模式。
  - 需注意：新增视图要把 props、视图 key、导航元信息、顶栏动作一并接全，否则类型或运行时会断。
- **实现 3**: `apps/server/src/app/build-server.ts` 与 `apps/server/test/build-server.test.ts`
  - 模式：Fastify 路由统一在 `buildServer()` 注册，并通过装配测试锁定关键路由。
  - 可复用：日报能力应作为单独路由插件注册，再用 `printRoutes()` 断言接线成功。
  - 需注意：任何新增 API 都要同步更新装配测试，否则容易出现“代码写了但没注册”的空接线。
- **实现 4**: `apps/server/test/daily-digest-routes.test.ts`
  - 模式：使用临时目录写入 Markdown 归档，直接验证路由、排序和正文读取。
  - 可复用：后续接入定时抓取后，仍可沿用“写入归档目录再通过 API 验证”的测试思路。
  - 需注意：共享契约来自 `packages/shared`，如果只改 `src` 不同步 `dist`，运行时会缺导出。

## 2. 项目约定

- **命名约定**：代码标识符英文，界面文案与说明文字中文。
- **文件组织**：前端视图在 `apps/web/src/views`，顶层状态在 `apps/web/src/App.tsx`，共享契约在 `packages/shared/src/index.ts`，服务端路由在 `apps/server/src/routes`。
- **视觉约定**：控制台沿用 `panel-card`、`panel-header`、`ToneChip`、`sync-pill` 的既有表达，再按视图主题扩展样式。
- **技术约定**：前端 React + TypeScript，后端 Fastify + Zod，工作区运行时依赖 `packages/shared/dist`。

## 3. 可复用组件清单

- `apps/web/src/console-constants.ts`：视图元信息与导航项定义。
- `apps/web/src/console-topbar-actions.tsx`：不同视图的顶栏动作切换。
- `apps/web/src/views/console-stage-view.tsx`：控制台视图装配入口。
- `apps/web/src/console-chips.tsx`：状态标签视觉组件。
- `apps/server/src/app/build-server.ts`：服务端路由注册入口。
- `packages/shared/src/index.ts`：日报归档 schema 与响应契约。

## 4. 测试策略

- **测试框架**：
  - `apps/server`：`node:test` + `tsx --test`
  - `apps/web`：当前主要依赖 TypeScript 类型检查，尚未补日报组件级测试
- **参考文件**：
  - `apps/server/test/build-server.test.ts`
  - `apps/server/test/daily-digest-routes.test.ts`
- **本轮验证重点**：
  - 路由注册成功
  - 归档列表按时间倒序
  - 归档详情返回 Markdown 正文
  - 前后端类型接线完整

## 5. 依赖和集成点

- **前端集成点**：
  - `apps/web/src/api.ts`
  - `apps/web/src/App.tsx`
  - `apps/web/src/views/console-stage-view.tsx`
  - `apps/web/src/console-topbar-actions.tsx`
- **后端集成点**：
  - `apps/server/src/daily-digest-archive.ts`
  - `apps/server/src/routes/daily-digest-routes.ts`
  - `apps/server/src/app/build-server.ts`
- **配置来源**：
  - `MISSION_CONTROL_DIGEST_ARCHIVE_PATH`
  - 默认目录 `~/.openclaw/mission-control/daily-digests`

## 6. 技术选型理由

- **归档格式选 Markdown + frontmatter**：
  - 便于先做人读版日报，再逐步接入定时抓取与 UI 升级。
- **运行时保留内置示例日报**：
  - 在还没接抓取任务时，UI 和 API 也能直接演示和验证。
- **报纸怀旧风样式延续控制台结构**：
  - 满足用户要求的“怀旧报纸风”，同时保持当前控制台的导航、状态和操作一致性。

## 7. 关键风险点

- **共享包运行时导出**：`packages/shared` 的 `exports.import` 指向 `dist/index.js`，新增 schema 后必须同步构建产物。
- **日报详情刷新一致性**：如果只刷新列表不重拉详情，会出现正文和顶部时间滞后。
- **前端测试缺口**：当前通过类型检查兜底，但日报视图尚未补组件级或 E2E 断言。
- **后续抓取集成**：每天 8 点抓取、7 天原始结果保留、归档目录写入策略还未进入本轮实现。
