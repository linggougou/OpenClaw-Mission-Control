# 操作记录

更新时间：2026-04-09 00:40:00 +0800

## 任务

浏览当前项目，判断哪里需要优化，哪里值得继续开发。

## 环境与约束

- 使用语言：简体中文。
- 当前会话未提供 `desktop-commander`、`context7`、`github.search_code`、`sequential-thinking` 工具，改用本地 `rg`、`sed`、`pnpm`、`tsc` 做证据收集与验证。
- 未使用子 agent。
  - 原因：当前会话策略要求只有在用户明确要求子代理/并行代理时才能调用 `spawn_agent`。
  - 补偿：通过并行命令读取配置、代码、测试和验证结果，尽量缩短分析路径。

## 日报归档开发记录（2026-04-08 23:23:07 +0800）

### 任务

- 在现有控制台中接入“日报归档”能力，采用怀旧报纸风 UI 展示 Markdown 日报，并补齐服务端归档 API、共享契约和本地验证。

### 编码前检查 - 日报归档开发

- 已查阅上下文摘要文件：`.codex/context-summary-daily-digest-archive-ui.md`
- 将使用以下可复用组件：
  - `apps/web/src/views/console-stage-view.tsx`：接入新视图的统一装配模式
  - `apps/web/src/console-topbar-actions.tsx`：扩展日报视图的顶栏动作
  - `apps/server/src/app/build-server.ts`：注册日报路由
  - `packages/shared/src/index.ts`：定义日报共享契约
- 将遵循命名约定：英文标识符 + 中文界面文案。
- 将遵循代码风格：React hooks、Fastify 路由插件、Zod 契约、现有控制台样式类命名。
- 确认不重复造轮子，证明：已检查 `App.tsx`、`console-stage-view.tsx`、`command-deck-view.tsx`、`build-server.ts`、`build-server.test.ts`，沿用既有视图接线、顶栏、状态条和路由注册模式。

### 已执行步骤

1. 审阅前后端日报相关文件：
   - `apps/web/src/App.tsx`
   - `apps/web/src/views/console-stage-view.tsx`
   - `apps/web/src/views/daily-digest-view.tsx`
   - `apps/web/src/console-topbar-actions.tsx`
   - `apps/server/src/daily-digest-archive.ts`
   - `apps/server/src/routes/daily-digest-routes.ts`
   - `packages/shared/src/index.ts`
2. 使用 `ui-ux-pro-max` 生成日报设计系统建议，确认“编辑部 / 怀旧报纸 / 高对比排版”方向。
3. 启动两个子 agent 做只读审阅：
   - 前端日报接线缺口扫描
   - 服务端日报契约/测试缺口扫描
4. 首轮验证命令：
   - `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/daily-digest-routes.test.ts test/build-server.test.ts`
   - `corepack pnpm --filter @openclaw-mission-control/server typecheck`
   - `corepack pnpm --filter @openclaw-mission-control/web typecheck`
5. 根据验证结果完成修复：
   - 将 `apps/web/src/views/daily-digest-view.tsx` 中的 `JSX.Element` 改为 `ReactNode`
   - 运行 `corepack pnpm --filter @openclaw-mission-control/shared build` 同步共享包运行时产物
   - 在 `apps/web/src/App.tsx` 增加日报详情重载 token，修复“同一期刷新不重拉详情”和“旧正文短暂残留”问题
   - 在 `apps/web/src/views/daily-digest-view.tsx` 增加 `selectedDigestId` 与详情 id 对齐保护
6. 最终验证命令：
   - `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/daily-digest-routes.test.ts test/build-server.test.ts`
   - `corepack pnpm --filter @openclaw-mission-control/server typecheck`
   - `corepack pnpm --filter @openclaw-mission-control/web typecheck`
   - `corepack pnpm typecheck`

### 编码后声明 - 日报归档开发

#### 1. 复用了以下既有组件

- `apps/web/src/views/console-stage-view.tsx`：沿用 lazy stage 模式挂接日报视图
- `apps/web/src/console-topbar-actions.tsx`：沿用按视图切换动作按钮的模式
- `apps/server/src/app/build-server.ts`：沿用统一路由注册入口
- `apps/server/test/build-server.test.ts`：沿用装配测试验证新路由已接入

#### 2. 遵循了以下项目约定

- 命名约定：状态、schema、API 名称延续既有英文标识；UI 文案保持中文。
- 代码风格：前端继续用 hooks + `useEffect` 驱动请求状态；后端继续用 Fastify 路由插件 + Zod 响应解析。
- 文件组织：视图、API、共享契约、服务端路由分别落在既有目录，没有新建额外框架层。

#### 3. 对比了以下相似实现

- `apps/web/src/views/command-deck-view.tsx`：日报页保留控制台的英雄区与状态条，但正文改为报纸排版。
- `apps/web/src/views/console-stage-view.tsx`：日报页按现有 stage 装配而不是直接塞进 `App.tsx` JSX。
- `apps/server/src/app/build-server.ts` / `apps/server/test/build-server.test.ts`：日报 API 沿用路由插件 + 路由注册断言模式。

#### 4. 未重复造轮子的证明

- 检查了 `apps/web/src/views`、`apps/web/src/console-*.ts*`、`apps/server/src/routes`、`packages/shared/src/index.ts`。
- 结论：仓库中不存在现成的日报归档 API 和报纸风阅读视图，因此本轮是在既有控制台骨架上新增必要能力，而不是重复实现已有模块。

## 已执行步骤

1. 读取仓库根 `package.json`、各子包 `package.json`、`README.md`、路线图与架构文档，确认项目目标与当前脚本。
2. 扫描 `apps/web`、`apps/server`、`apps/memory-hub`、`packages/shared` 文件树，识别核心模块。
3. 深读至少 3 类既有实现：
   - `apps/server/src/app/build-server.ts`
   - `apps/server/src/team-workflow-read-model.ts`
   - `apps/server/src/storage/db.ts` 与 repository
   - `apps/memory-hub/src/index.ts` / `provider-factory.ts`
4. 审阅测试现状：
   - `apps/server/test/*`
   - `apps/web/e2e/*`
   - 检查 `apps/memory-hub` 是否存在测试目录
5. 运行本地验证命令，确认当前主线健康状态。
6. 根据用户确认，进入最小修复路径：
   - 新增 `apps/server/test/index-entry.test.ts`
   - 先跑失败，锁定 `src/index.ts` 冲突问题
   - 将 `apps/server/src/index.ts` 收敛为薄启动入口
   - 安装缺失 workspace 依赖
   - 重跑测试与类型检查

## 关键发现

### 1. 主线存在阻断性问题

- `apps/server/src/index.ts` 含未解决合并冲突：
  - `<<<<<<< HEAD`
  - `=======`
  - `>>>>>>> 2a61616`
- 该问题直接导致根 `typecheck` 失败，说明当前 `server` 主线不可交付。

## 修复记录（2026-04-07 10:42:10 +0800）

### 已完成

- 新增回归测试：`apps/server/test/index-entry.test.ts`
  - 目的：锁定 `server` 入口不能再出现 merge conflict marker，且必须保持薄启动结构。
- 修复 `apps/server/src/index.ts`
  - 删除冲突标记和旧超级入口残留。
  - 保留 `buildServer` 导出和直接运行时的 `start()` 启动逻辑。
- 执行 `corepack pnpm install`
  - 补齐 `better-sqlite3` 与相关类型依赖，解决 `server` 类型检查的环境问题。

### 最新验证结果

- `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/index-entry.test.ts`
  - 修复前：失败
  - 修复后：通过
- `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/index-entry.test.ts test/build-server.test.ts`
  - 结果：2/2 通过
- `corepack pnpm --filter @openclaw-mission-control/server typecheck`
  - 结果：通过
- `corepack pnpm typecheck`
  - 结果：通过
- `corepack pnpm --filter @openclaw-mission-control/server test:storage`
  - 结果：通过

### 当前剩余问题

- Git 仍显示一批正在进行中的 `server` 重构文件和其他未纳入本轮范围的工作区变更。
- 本轮只修复了 `server` 主线阻断项，还没有继续处理 `routes/*.ts` 的导入膨胀和职责过重问题。

## 路由层收口记录（2026-04-07 10:56:58 +0800）

### 已完成

- 新增回归测试：`apps/server/test/route-import-hygiene.test.ts`
  - 目的：锁定 `app/server-utils.ts`、`routes/system-routes.ts`、`routes/operations-routes.ts`、`routes/team-routes.ts` 不再保留从旧入口复制下来的 `Fastify` 默认导入和 `pathToFileURL`。
- 精简以下文件的 stale imports：
  - `apps/server/src/app/server-utils.ts`
  - `apps/server/src/routes/system-routes.ts`
  - `apps/server/src/routes/operations-routes.ts`
  - `apps/server/src/routes/team-routes.ts`
- 清理方式：
  - 删除无关 schema / helper / runtime 依赖导入
  - 保留当前文件真正用到的最小导入集合
  - 不改任何路由路径、响应结构和业务逻辑

### 验证结果

- `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/route-import-hygiene.test.ts test/index-entry.test.ts test/build-server.test.ts`
  - 结果：6/6 通过
- `cd apps/server && (npx tsc --noEmit -p tsconfig.json --noUnusedLocals --noUnusedParameters || true) | rg 'src/(app/server-utils|routes/system-routes|routes/operations-routes|routes/team-routes)'`
  - 结果：无输出，说明上述 4 个目标文件不再被 `noUnusedLocals` 命中
- `corepack pnpm --filter @openclaw-mission-control/server typecheck`
  - 结果：通过
- `corepack pnpm typecheck`
  - 结果：通过

### 当前下一步建议

- 优先继续处理剩余几个大路由文件，特别是 `agent-routes.ts`、`session-routes.ts`、`settings-routes.ts` 的导入膨胀和职责混杂。
- 在导入面收口后，再考虑把通用 SSE、错误响应和 read-model 访问逻辑抽成更稳定的共享上下文。

## 路由层收口第二轮（2026-04-07 11:10:57 +0800）

### 已完成

- 扩展回归测试：`apps/server/test/route-import-hygiene.test.ts`
  - 新增覆盖 `routes/agent-routes.ts`、`routes/session-routes.ts`、`routes/settings-routes.ts`。
  - 先运行失败，确认这 3 个文件仍带有旧入口复制下来的 `Fastify` 默认导入和 `pathToFileURL`。
- 精简以下文件的 stale imports：
  - `apps/server/src/routes/agent-routes.ts`
  - `apps/server/src/routes/session-routes.ts`
  - `apps/server/src/routes/settings-routes.ts`
- 清理方式：
  - 只改顶部导入区，不改任何路由路径、响应结构和副作用逻辑。
  - 依据 TypeScript 实际引用结果收敛到最小导入集合。
  - 中途发现 `AgentDiffResponseSchema` 仍被真实使用，已补回并重新验证。

### 验证结果

- `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/route-import-hygiene.test.ts`
  - 结果：先失败，修复后通过
- `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/route-import-hygiene.test.ts test/index-entry.test.ts test/build-server.test.ts`
  - 结果：`9/9` 通过
- `cd apps/server && (npx tsc --noEmit -p tsconfig.json --noUnusedLocals --noUnusedParameters || true) | rg 'src/routes/(agent-routes|session-routes|settings-routes)'`
  - 结果：无输出，说明上述 3 个目标文件不再被 `noUnusedLocals` 命中
- `corepack pnpm --filter @openclaw-mission-control/server typecheck`
  - 结果：通过
- `corepack pnpm typecheck`
  - 结果：通过

### 当前下一步建议

- 下一阶段不再建议继续做“删导入”式收口，而是应进入真实的职责拆分：
  - 抽出 `session` 路由里的 SSE / approval / send / abort 共享辅助层
  - 抽出 `agent` 路由里的 draft / validate / apply / rollback / restart 共享执行上下文
  - 抽出 `settings` 路由里的审计落盘和设置更新模板
- 如果继续做低风险工程治理，优先补 `web` 组件级测试和 `memory-hub` 独立测试目录。

## 职责收口首轮（2026-04-07 12:53:02 +0800）

### 已完成

- 依据 `settings-routes.ts` 中 4 个 PATCH 路由的重复模式，新增计划文档：
  - `docs/superpowers/plans/2026-04-07-settings-route-update-context.md`
- 新增共享辅助层：
  - `apps/server/src/routes/settings-route-helpers.ts`
  - 目标：统一处理“请求体验证、调用更新函数、生成 operationId、记录审计、副作用钩子、成功/失败响应”这一段重复骨架。
- 新增单元回归测试：
  - `apps/server/test/settings-route-helpers.test.ts`
  - 覆盖非法参数、成功路径、审计失败降级、更新失败 4 类行为。
- 将以下路由接入共享执行器：
  - `PATCH /api/settings/operator`
  - `PATCH /api/settings/cli-path`
  - `PATCH /api/settings/approval`
  - `PATCH /api/settings/restart-strategy`
- 扩展装配级回归：
  - `apps/server/test/build-server.test.ts`
  - 新增 `settings/operator` 与 `settings/restart-strategy` 路由注册断言。

### 实施约束

- 不改任何接口路径、schema、响应字段和审计文案。
- 不扩到 `session-routes.ts` 与 `agent-routes.ts`，先用 `settings` 验证抽象边界。
- 保留现有副作用：
  - `resetResolvedOpenClawBin()`
  - `invalidateReadModelCache()`

### 验证结果

- `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/settings-route-helpers.test.ts`
  - 结果：先失败（`ERR_MODULE_NOT_FOUND`），实现后通过
- `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/settings-route-helpers.test.ts test/route-import-hygiene.test.ts test/index-entry.test.ts test/build-server.test.ts`
  - 结果：`13/13` 通过
- `cd apps/server && (npx tsc --noEmit -p tsconfig.json --noUnusedLocals --noUnusedParameters || true) | rg 'src/routes/(settings-routes|settings-route-helpers)'`
  - 结果：无输出，说明 `settings-routes.ts` 与 `settings-route-helpers.ts` 没有新的未使用符号
- `corepack pnpm --filter @openclaw-mission-control/server typecheck`
  - 结果：通过
- `corepack pnpm typecheck`
  - 结果：通过

### 当前下一步建议

- 若继续沿同一路线推进，优先抽 `session-routes.ts` 的共享执行骨架：
  - 会话存在校验
  - 操作记录 / 审计记录双写模板
  - `send / approval / new / abort` 的统一成功失败封装
- `agent-routes.ts` 暂时仍建议后置，因为它同时耦合草稿、修订、回滚、重启和 memory ingest，抽象风险更高。

## 职责收口第二轮（2026-04-07 13:11:49 +0800）

### 已完成

- 依据 `session-routes.ts` 中 4 个 POST 动作路由的重复模式，新增计划文档：
  - `docs/superpowers/plans/2026-04-07-session-route-action-context.md`
- 新增共享辅助层：
  - `apps/server/src/routes/session-route-helpers.ts`
  - 目标：统一处理“可选请求体验证、session 查找、按需附带 agentRecord、生成 operationId、向业务 handler 交付上下文”这一段准备骨架。
- 新增单元回归测试：
  - `apps/server/test/session-route-helpers.test.ts`
  - 覆盖非法参数、session 不存在、成功上下文装配、无 body schema 4 类行为。
- 将以下路由接入共享上下文辅助层：
  - `POST /api/sessions/:sessionId/send`
  - `POST /api/sessions/:sessionId/approval`
  - `POST /api/sessions/:sessionId/new`
  - `POST /api/sessions/:sessionId/abort`

### 实施约束

- 不改任何接口路径、schema、响应字段和审计文案。
- 不抽象 `appendOperationRecord`、`appendAuditEvent`、`recordApprovalResolution`、`emitMemoryIngestEvents` 的具体内容，只收口准备阶段。
- 不碰 `GET /api/sessions/:sessionId/stream` 的 SSE 主循环。

## 日报归档与报纸 UI 收口（2026-04-08 23:22:15 +0800）

### 任务

- 为 OpenClaw 增加“日报归档 + 怀旧报纸风阅读 UI”的第一版闭环。
- 当前范围只覆盖归档读取、API 暴露、前端阅读与示例数据兜底，不实现真正的每天 8 点抓取调度。

### 编码前检查 - 日报归档与报纸 UI

时间：2026-04-08 23:22:15 +0800

□ 已查阅上下文摘要文件：`.codex/context-summary-daily-digest-archive-ui.md`
□ 将使用以下可复用组件：

- `apps/server/src/app/server-utils.ts`：复用 `createRequestId()` 生成日报接口 requestId
- `apps/web/src/console-shell.tsx`：复用统一顶栏刷新入口
- `apps/web/src/views/console-stage-view.tsx`：复用懒加载视图装配方式
- `packages/shared/src/index.ts`：复用 shared schema 作为前后端契约

□ 将遵循命名约定：`*-routes.ts`、`*-view.tsx`、shared 契约集中定义
□ 将遵循代码风格：TypeScript + React 函数组件 + 中文状态文案
□ 确认不重复造轮子，证明：已对比 `system-routes.ts`、`docs-memory-view.tsx`、`console-shell.tsx`，沿用现有装配和状态渲染模式

### 本轮实施

1. 服务端新增日报归档读取层：
   - `apps/server/src/daily-digest-archive.ts`
   - 从 `MISSION_CONTROL_DIGEST_ARCHIVE_PATH` 或默认目录读取 Markdown 归档
   - 当目录不存在或为空时，回退到内置示例日报
2. 服务端新增日报 API：
   - `apps/server/src/routes/daily-digest-routes.ts`
   - `GET /api/daily-digests`
   - `GET /api/daily-digests/:digestId`
3. 服务端装配接入：
   - `apps/server/src/app/build-server.ts`
4. shared 契约新增日报 schema：
   - `packages/shared/src/index.ts`
5. 前端新增日报视图与导航接线：
   - `apps/web/src/views/daily-digest-view.tsx`
   - `apps/web/src/views/console-stage-view.tsx`
   - `apps/web/src/console-constants.ts`
   - `apps/web/src/console-types.ts`
   - `apps/web/src/api.ts`
   - `apps/web/src/App.tsx`
   - `apps/web/src/styles.css`
6. 新增服务端回归：
   - `apps/server/test/daily-digest-routes.test.ts`
   - `apps/server/test/build-server.test.ts`

### 关键问题与处理

- 运行时阻塞：
  - 现象：`@openclaw-mission-control/shared` 在服务端测试运行时报 `does not provide an export named 'DailyDigestArchiveDetailResponseSchema'`
  - 原因：workspace 包的运行时导出指向 `packages/shared/dist/index.js`，而不是 `src/index.ts`
  - 处理：执行 `corepack pnpm --filter @openclaw-mission-control/shared build`，同步 shared 运行时产物
- 前端类型阻塞：
  - 现象：`apps/web/src/views/daily-digest-view.tsx` 报 `Cannot find namespace 'JSX'`
  - 原因：当前 React/TS 配置下不适合显式使用 `JSX.Element`
  - 处理：改为使用 `ReactNode[]` 组织内联 Markdown 片段
- 刷新一致性补强：
  - 在 `App.tsx` 的日报刷新逻辑中，为“保留当前期次”的刷新场景增加详情重载触发，避免归档列表刷新后正文滞留旧内容

### 编码后声明 - 日报归档与报纸 UI

时间：2026-04-08 23:22:15 +0800

### 1. 复用了以下既有组件

- `createRequestId()`：用于日报 API 响应 requestId
- `ConsoleShell` 顶栏刷新协议：用于日报页刷新归档
- `ConsoleStageView` 懒加载分发：用于日报视图注入

### 2. 遵循了以下项目约定

- 命名约定：服务端路由沿用 `daily-digest-routes.ts`，前端视图沿用 `daily-digest-view.tsx`
- 代码风格：保持 Zod shared schema、Fastify route registration、React 函数式状态管理
- 文件组织：后端读取层、路由层、shared 契约、前端视图层分离

### 3. 对比了以下相似实现

- `system-routes.ts`：沿用了 schema parse + 500 错误回退模式
- `docs-memory-view.tsx`：沿用了数据态/空态/错误态分层展示模式
- `console-shell.tsx`：沿用了统一顶栏刷新与 actions 协议

### 4. 未重复造轮子的证明

- 检查了 `apps/server/src/routes`、`apps/web/src/views`、`packages/shared/src/index.ts`
- 仓库内此前不存在现成的“日报归档 + 报纸阅读 UI”能力
- 新实现复用了既有 shell、stage、shared schema 和 requestId 工具，没有另起一套页面壳子或接口契约

### 验证结果

- `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/session-route-helpers.test.ts`
  - 结果：先失败（`ERR_MODULE_NOT_FOUND`），实现后通过
- `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/session-route-helpers.test.ts test/settings-route-helpers.test.ts test/route-import-hygiene.test.ts test/index-entry.test.ts test/build-server.test.ts`
  - 结果：`17/17` 通过
- `cd apps/server && (npx tsc --noEmit -p tsconfig.json --noUnusedLocals --noUnusedParameters || true) | rg 'src/routes/(session-routes|session-route-helpers)'`
  - 结果：无输出，说明 `session-routes.ts` 与 `session-route-helpers.ts` 没有新的未使用符号
- `corepack pnpm --filter @openclaw-mission-control/server typecheck`
  - 结果：通过
- `corepack pnpm typecheck`
  - 结果：通过

### 当前下一步建议

- 如果继续按低风险节奏推进，下一步应抽 `session` 的第二层共享骨架：
  - 操作记录 + 审计记录的双写模板
  - `502` 错误响应模板
  - `invalidateReadModelCache()` 的成功路径封装
- `agent-routes.ts` 仍建议压后，因为它比 `session` 多出 memory ingest、draft lifecycle、restart verification 等耦合面。

## 编码前检查 - session 第二层 effect 收口（2026-04-07 13:41:20 +0800）

- 已查阅上下文摘要与既有计划：
  - `.codex/context-summary-project-audit.md`
  - `docs/superpowers/plans/2026-04-07-session-route-action-context.md`
- 已再次对比至少 3 处现有实现：
  - `apps/server/src/routes/session-routes.ts`
  - `apps/server/src/routes/session-route-helpers.ts`
  - `apps/server/src/routes/settings-route-helpers.ts`
- 将复用以下既有组件：
  - `appendOperationRecord()`：`apps/server/src/app/server-utils.ts`
  - `appendAuditEvent()`：`apps/server/src/app/server-utils.ts`
  - `invalidateReadModelCache()`：`apps/server/src/openclaw-read-model.ts`
  - `executeSessionActionRoute()`：`apps/server/src/routes/session-route-helpers.ts`
- 将遵循以下约束：
  - 不修改 `send/new/abort` 的路径、schema、响应字段和审计文案。
  - 优先只抽“操作记录 + 审计记录 + 502 回复 + 成功缓存失效”这一层骨架。
  - 本轮暂不扩大到 `approval` 的 memory ingest 与审批落盘链路。
- 不重复造轮子的证明：
  - 已检查 `settings-route-helpers.ts` 的共享执行器模式与 `session-route-helpers.ts` 的上下文装配模式，当前仓库中不存在专门服务 `session` 第二层副作用收口的 helper。

### 2. 正在进行中的模块化重构未收尾

- `apps/server/src/app/build-server.ts` 已引入按路由插件注册的结构。
- 但 `apps/server/src/index.ts` 仍保留一整份旧版超级入口实现。
- 新增的 `routes/*.ts` 文件体量仍然很大，且出现明显复制式导入膨胀，说明“按文件拆分”已经开始，但“按领域收口”还没有完成。

### 3. 控制面 SQLite 迁移已经有基础，不应中断

- `apps/server/src/storage/db.ts` 已完成 SQLite 打开、migration 初始化。
- `settings` / `audit` / `operations` / `agent-change` repository 已存在。
- 对应仓储测试也已存在，说明这是最适合继续推进的基础设施方向。

### 4. 工作流语义仍然偏文本驱动

- `team-workflow-read-model.ts` 通过关键词和文本规则推断审批/阻塞语义。
- `queue-task-write-model.ts` 直接修改 Markdown 任务文件的 section/bullet 来写状态。
- `App.tsx` 继续在前端解析 `state history` 的自然语言文本。
- 这说明当前“团队协议/状态机”还没有完全升级为稳定的结构化合同。

### 5. 契约层和前端类型存在重复维护

- `packages/shared/src/index.ts` 已非常大。
- `apps/web/src/console-types.ts` 保留了大量本地镜像类型。
- `apps/web/src/api.ts` 还定义了一整套 Team Workflow 的本地 Zod schema。
- 这会放大字段变更时的漂移风险。

### 6. 测试结构不均衡

- `server`：9 个测试文件，覆盖 repository、read model、e2e 等。
- `web`：3 个 E2E 文件，但没有组件/Hook 层测试。
- `memory-hub`：未见独立测试目录。

### 7. 文档与实现漂移明显

- `README.md` 仍声明仓库处于 `Slice 0 scaffolding` 和 placeholder 阶段。
- 实际代码已经具备多视图前端、Memory Hub、SQLite repository、Playwright smoke、队列详情和团队工作流。
- `TECHNICAL_ARCHITECTURE.md` 写明 `TanStack Router / Query / Zustand / Tailwind / shadcn`，当前实现未体现。

## 编码前检查声明

- 已查阅上下文摘要文件：`.codex/context-summary-project-audit.md`
- 已沿用既有可复用组件：
  - `apps/server/test/route-import-hygiene.test.ts`
  - `apps/server/test/build-server.test.ts`
  - `apps/server/src/app/server-utils.ts`
  - `apps/server/src/app/build-server.ts`
- 本轮遵循的项目约定：
  - 仅做小步、低风险、可验证的结构收口
  - 先补测试并观察失败，再做最小代码修改
  - 不覆盖工作区里其他未纳入本轮范围的改动

## 编码后声明

- 本轮修改了 `apps/server/test/route-import-hygiene.test.ts` 与 3 个路由文件的导入区：
  - `apps/server/src/routes/agent-routes.ts`
  - `apps/server/src/routes/session-routes.ts`
  - `apps/server/src/routes/settings-routes.ts`
- 本轮继续新增：
  - `apps/server/src/routes/settings-route-helpers.ts`
  - `apps/server/test/settings-route-helpers.test.ts`
  - `docs/superpowers/plans/2026-04-07-settings-route-update-context.md`
- 本轮还新增：
  - `apps/server/src/routes/session-route-helpers.ts`
  - `apps/server/test/session-route-helpers.test.ts`
  - `docs/superpowers/plans/2026-04-07-session-route-action-context.md`
- 复用了既有路由实现和 schema，不新增任何自定义协议，也不改变接口行为。
- 当前最优先建议已从“恢复主线可运行性”前进到“继续做按职责拆分和契约收口”，其中 `settings` 和 `session` 的第一层共享骨架都已完成抽取。

## 职责收口第三轮（2026-04-07 13:50:28 +0800）

### 已完成

- 新增计划文档：
  - `docs/superpowers/plans/2026-04-07-session-route-action-effects.md`
- 新增第二层 effect helper：
  - `apps/server/src/routes/session-route-effects.ts`
  - 目标：统一处理 `session` 动作路由里的“操作记录 + 审计记录降级写入、成功后缓存失效、失败 502 回复”。
- 新增回归测试：
  - `apps/server/test/session-route-effects.test.ts`
  - 覆盖成功写入、双写降级、失败回复 3 类行为。
- 将以下路由接入第二层共享骨架：
  - `POST /api/sessions/:sessionId/send`
  - `POST /api/sessions/:sessionId/new`
  - `POST /api/sessions/:sessionId/abort`

### 实施约束

- 不改任何接口路径、schema、响应字段和审计文案。
- 继续复用 `appendOperationRecord()`、`appendAuditEvent()`、`invalidateReadModelCache()`。
- `approval` 暂不接入本 helper。
  - 原因：它额外耦合 `recordApprovalResolution()` 与 `emitMemoryIngestEvents()`，本轮继续保持低风险边界。
  - 补偿：新 helper 已把 `send/new/abort` 这 3 条路径的第二层重复块抽出，后续若继续推进可在 `approval` 上复用同一模式。

### 验证结果

- `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/session-route-effects.test.ts`
  - 结果：先失败（`ERR_MODULE_NOT_FOUND`），实现后通过
- `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/session-route-effects.test.ts test/session-route-helpers.test.ts test/settings-route-helpers.test.ts test/route-import-hygiene.test.ts test/index-entry.test.ts test/build-server.test.ts`
  - 结果：`20/20` 通过
- `corepack pnpm --filter @openclaw-mission-control/server typecheck`
  - 结果：通过
- `cd apps/server && (npx tsc --noEmit -p tsconfig.json --noUnusedLocals --noUnusedParameters || true) | rg 'src/routes/(session-routes|session-route-helpers|session-route-effects)'`
  - 结果：无输出，说明 3 个目标文件没有新的未使用符号
- `corepack pnpm typecheck`
  - 结果：通过

### 编码后声明 - session 第二层 effect 收口

- 本轮复用了以下既有组件：
  - `apps/server/src/app/server-utils.ts` 的 `appendOperationRecord()` / `appendAuditEvent()`
  - `apps/server/src/openclaw-read-model.ts` 的 `invalidateReadModelCache()`
  - `apps/server/src/routes/session-route-helpers.ts` 的 `executeSessionActionRoute()`
- 遵循的项目约定：
  - 仍然采用“先失败测试、再最小实现、最后组合回归”的 TDD 节奏
  - 仍然只做局部职责收口，不扩大 API 变化面
- 与相似实现的关系：
  - 相比 `settings-route-helpers.ts`，本轮 helper 不负责请求体验证和成功响应装配，只处理第二层副作用收口
  - 相比 `session-route-helpers.ts`，本轮 helper 不负责 session 上下文准备，只处理上下文就绪后的持久化与失败回复

## Agent Team 并行开发（2026-04-07 15:48:34 +0800）

### 协作方式

- 用户明确要求按 agent team 模式开发，已启用并行 agent。
- 本轮角色拆分：
  - 实现 agent 1：继续收口 `session/approval` 的第二层 effect helper
  - 探索 agent：分析 `agent-routes.ts` 的下一步低风险收口点
  - 实现 agent 2：落地 `agent validate` 的前置装配 helper
  - reviewer agent：审查本轮新增 helper 的边界、回归和测试缺口
- 主代理职责：
  - 控制文件边界，避免 worker 互相修改同一写入区域
  - 独立验证子 agent 结果，不信任“DONE”结论本身
  - 修复 reviewer 抓到的真实回归并完成最终验证

### 已完成

- 新增计划文档：
  - `docs/superpowers/plans/2026-04-07-agent-route-action-context.md`
- 新增 `agent` 前置装配 helper：
  - `apps/server/src/routes/agent-route-helpers.ts`
- 新增 `agent` helper 回归测试：
  - `apps/server/test/agent-route-helpers.test.ts`
- 只将以下路由接入 `agent` helper：
  - `POST /api/agents/:agentId/validate`
- 扩展 `session` 第二层 effect helper：
  - `apps/server/src/routes/session-route-effects.ts`
  - 新增 `executeSessionActionWithEffects()`
- 将以下路由接入新的 effect helper：
  - `POST /api/sessions/:sessionId/approval`
- 扩展 `session` effect 测试：
  - `apps/server/test/session-route-effects.test.ts`
  - 新增成功/失败时序断言，锁定 `afterPersist` 顺序

### 关键审查与修复

- reviewer agent 首轮发现两个问题：
  - `session-route-effects.ts` 触发 `exactOptionalPropertyTypes` 的 `deps: undefined` 类型错误
  - `approval` 路由的 operation/audit 与 approval history / memory ingest 时序被重构倒置
- 主代理已修复：
  - 使用条件展开消除 `deps` 的显式 `undefined`
  - 为 `executeSessionActionWithEffects()` 增加 `afterPersist` 钩子
  - 将 `approval` 的 `recordApprovalResolution()` 和 memory ingest 调整到持久化之后执行，恢复原始顺序
- reviewer agent 二次复核结论：
  - 未发现阻断性问题
  - 残余风险主要是缺少直接命中 `/api/sessions/:sessionId/approval` 的路由级集成断言

### 验证结果

- `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/agent-route-helpers.test.ts`
  - 结果：先失败（`ERR_MODULE_NOT_FOUND`），实现后通过
- `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/session-route-effects.test.ts`
  - 结果：先失败（时序断言失败），修复后通过
- `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/agent-route-helpers.test.ts test/session-route-effects.test.ts test/session-route-helpers.test.ts test/settings-route-helpers.test.ts test/route-import-hygiene.test.ts test/index-entry.test.ts test/build-server.test.ts`
  - 结果：`27/27` 通过
- `corepack pnpm --filter @openclaw-mission-control/server typecheck`
  - 结果：通过
- `cd apps/server && (npx tsc --noEmit -p tsconfig.json --noUnusedLocals --noUnusedParameters || true) | rg 'src/routes/(agent-routes|agent-route-helpers|session-routes|session-route-helpers|session-route-effects)'`
  - 结果：无输出
- `corepack pnpm typecheck`
  - 结果：通过

## Agent Team 并行开发第二轮（2026-04-07 16:29:48 +0800）

### 协作方式

- 继续沿 agent team 模式推进，两条实现线并行：
  - 实现 agent 3：补 `approval` 路由级成功 / 失败回归测试
  - 实现 agent 4：将 `agent-route-helpers` 扩展到 `POST /api/agents/:agentId/apply`
- 主代理职责：
  - 复核两条实现线的真实改动是否与授权边界一致
  - 重新执行 fresh 组合回归与类型检查
  - 将结果回填到 `.codex` 留痕

### 已完成

- 新增计划文档：
  - `docs/superpowers/plans/2026-04-07-agent-team-follow-up-context.md`
- 新增路由级回归测试：
  - `apps/server/test/session-approval-route.test.ts`
  - 覆盖 `POST /api/sessions/:sessionId/approval` 的成功与失败契约
- 扩展 `agent-route-helpers` 的落地范围：
  - `apps/server/src/routes/agent-routes.ts`
  - `POST /api/agents/:agentId/apply` 已接入 `executeAgentActionRoute()`
- 扩展 `agent` helper 测试：
  - `apps/server/test/agent-route-helpers.test.ts`
  - 新增 `apply` 路由必须复用 helper 的回归断言

### 实施约束

- `approval` 线只补路由级测试，不再修改生产代码。
- `agent apply` 线只收口前置装配：
  - 请求体验证
  - agent 加载
  - 404 返回
  - operationId 注入
- 不改 `apply` 的 operation / audit / memory ingest / 响应语义。

### 验证结果

- `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/session-approval-route.test.ts`
  - 结果：先失败（成功用例状态码断言失败），修正测试后通过
- `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/agent-route-helpers.test.ts`
  - 结果：先失败（新增断言失败），实现后通过
- `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/session-approval-route.test.ts test/agent-route-helpers.test.ts test/session-route-effects.test.ts test/session-route-helpers.test.ts test/settings-route-helpers.test.ts test/route-import-hygiene.test.ts test/index-entry.test.ts test/build-server.test.ts`
  - 结果：`30/30` 通过
- `corepack pnpm --filter @openclaw-mission-control/server typecheck`
  - 结果：通过
- `cd apps/server && (npx tsc --noEmit -p tsconfig.json --noUnusedLocals --noUnusedParameters || true) | rg 'src/routes/(agent-routes|agent-route-helpers|session-routes|session-route-helpers|session-route-effects)|test/(agent-route-helpers|session-approval-route)'`
  - 结果：无输出
- `corepack pnpm typecheck`
  - 结果：通过

### 编码后声明 - agent team 第二轮

- `session approval` 的成功 / 失败契约已经具备独立路由级测试保护，不再只依赖 helper 单测。
- `agent apply` 已开始与 `validate` 一样复用前置装配 helper，说明 `agent-route-helpers.ts` 的边界可继续扩展到相邻动作路由。
- 当前剩余风险：
  - `agent-route-helpers.test.ts` 对 `apply` 的保护仍然含有源码文本断言，能防“绕开 helper”，但对业务语义的保护较弱；后续更适合补一个真实路由级集成断言。

## 编码前检查 - agent restart 上下文扩展（2026-04-08 11:18:44 +0800）

- 已查阅上下文摘要与既有计划：
  - `.codex/context-summary-project-audit.md`
  - `docs/superpowers/plans/2026-04-07-agent-route-action-context.md`
  - `docs/superpowers/plans/2026-04-07-agent-team-follow-up-context.md`
- 已再次对比至少 3 处现有实现：
  - `apps/server/src/routes/agent-routes.ts`
  - `apps/server/test/agent-apply-route.test.ts`
  - `apps/server/test/agent-rollback-route.test.ts`
  - `apps/server/test/agent-restart-route.test.ts`
- 新增本轮上下文摘要：
  - `.codex/context-summary-agent-route-context-expansion.md`
- 将复用以下既有组件与边界：
  - `apps/server/src/routes/agent-route-helpers.ts`
  - `apps/server/src/restart-engine.ts`
  - `apps/server/src/restart-settings.ts`
  - `apps/server/src/app/server-utils.ts`
- 将遵循以下约束：
  - 本轮只补 `restart` 路由级回归和留痕，不改 `agent-routes.ts` 生产逻辑。
  - `agent-route-helpers.ts` 继续保持“只做前置装配”的瘦边界。
  - `restart-verify` 本轮只做边界评估，不强行接 helper。

## Agent Team 并行开发第三轮（2026-04-08 11:26:06 +0800）

### 协作方式

- 继续按 agent team 模式推进，先拆成两条互斥写入面：
  - 测试线：`apps/server/test/agent-restart-route.test.ts`
  - 文档线：`docs/superpowers/plans/2026-04-08-agent-route-context-expansion.md`
- 子 agent 实际情况：
  - 测试线 worker 首轮未落地改动，主代理已接管实现，避免空转。
  - 文档线 worker 产出计划初稿，主代理复核后已按仓库既有格式和真实现状重写。
- 主代理职责：
  - 补 `restart` 的真实路由级回归
  - 新增本轮上下文摘要与计划文档
  - 执行 fresh 组合回归、类型检查和目标文件静态检查
  - 统一回填 `.codex` 留痕

### 已完成

- 新增上下文摘要：
  - `.codex/context-summary-agent-route-context-expansion.md`
- 新增计划文档：
  - `docs/superpowers/plans/2026-04-08-agent-route-context-expansion.md`
- 扩展 `restart` 路由级回归：
  - `apps/server/test/agent-restart-route.test.ts`
  - 新增“非 manual 策略分流到 `custom_command`”断言
  - 新增“读取重启策略失败时返回 `500`”断言

### 实施约束

- 未修改 `apps/server/src/routes/agent-routes.ts` 生产实现。
- 未扩大 `agent-route-helpers.ts` 的职责边界。
- `restart` 失败分支的路由级回归采用“损坏 legacy settings 触发 `getRestartStrategy()` 抛错”的方式命中真实 `catch` 路径。
- 由于 `appendOperationRecord()` / `appendAuditEvent()` 会读取 operator profile，若设置文件损坏，降级落盘也会一起失效；因此本轮失败断言锁定的是 `500` 降级语义，而不是强行断言 failed operation 必定存在。

### 验证结果

- `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/agent-restart-route.test.ts`
  - 结果：`5/5` 通过
- `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/agent-restart-route.test.ts test/agent-rollback-route.test.ts test/agent-apply-route.test.ts test/session-approval-route.test.ts test/agent-route-helpers.test.ts test/session-route-effects.test.ts test/session-route-helpers.test.ts test/settings-route-helpers.test.ts test/route-import-hygiene.test.ts test/index-entry.test.ts test/build-server.test.ts`
  - 结果：`42/42` 通过
- `corepack pnpm --filter @openclaw-mission-control/server typecheck`
  - 结果：通过
- `cd apps/server && (npx tsc --noEmit -p tsconfig.json --noUnusedLocals --noUnusedParameters || true) | rg 'src/routes/(agent-routes|agent-route-helpers|session-routes|session-route-helpers|session-route-effects)|test/(agent-restart-route|agent-rollback-route|agent-apply-route|session-approval-route|agent-route-helpers)'`
  - 结果：无匹配输出，说明目标路由文件与目标测试文件未新增 `noUnusedLocals` / `noUnusedParameters` 命中
- `corepack pnpm typecheck`
  - 结果：通过

### 编码后声明 - agent restart 上下文扩展

- 本轮复用了以下既有组件：
  - `apps/server/src/routes/agent-route-helpers.ts`
  - `apps/server/src/restart-engine.ts`
  - `apps/server/src/restart-settings.ts`
  - `apps/server/src/app/server-utils.ts`
- 遵循的项目约定：
  - 继续使用“小步、低风险、先测试再验证”的节奏
  - 继续将计划、上下文和验证结果同步写入 `.codex`
  - 继续避免覆盖工作区中与本轮无关的改动
- 与相似实现的关系：
  - 相比 `agent-apply-route.test.ts` 与 `agent-rollback-route.test.ts`，本轮 `restart` 回归同样使用 fake CLI + Fastify + operations 查询的真实路由级验证方式
  - 相比 `session-approval-route.test.ts`，本轮失败路径没有强行扩大到更多副作用断言，而是保持与真实故障注入方式一致
- 当前剩余风险：
  - `restart-verify` 仍未接入 `executeAgentActionRoute()`，后续接入前需要先补真实路由级成功 / 失败回归
  - `agent-route-helpers.test.ts` 目前仍主要保护 `apply` 的“是否复用 helper”，对 `rollback/restart` 的行为级保护还集中在独立路由测试中

## 日报导入协议实现记录（2026-04-08 23:53:51 +0800）

### 任务

- 按新的职责边界实现“`openclaw` 生成日报结果，`myOpenclaw` 只负责接收、归档和供阅读页消费”。

### 编码前检查 - 日报导入协议

- 已查阅上下文摘要文件：`.codex/context-summary-daily-digest-import.md`
- 将使用以下可复用组件：
  - `apps/server/src/daily-digest-archive.ts`
  - `apps/server/src/routes/daily-digest-routes.ts`
  - `apps/server/test/daily-digest-routes.test.ts`
  - `packages/shared/src/index.ts`
- 将遵循命名约定：英文标识符 + 中文提示与文档。
- 将遵循代码风格：共享 schema 用 Zod；服务端继续用 Fastify 轻路由；归档继续用 Markdown + frontmatter。
- 确认不重复造轮子，证明：已检查现有日报能力仅包含读路径，不存在现成的导入写入接口。

### 已执行步骤

1. 读取并比对以下实现：
   - `apps/server/src/daily-digest-archive.ts`
   - `apps/server/src/routes/daily-digest-routes.ts`
   - `apps/server/test/daily-digest-routes.test.ts`
   - `apps/server/src/queue-task-write-model.ts`
   - `packages/shared/src/index.ts`
2. 新增共享协议：
   - `DailyDigestArchiveImportRequestSchema`
   - `DailyDigestArchiveImportResultSchema`
   - `DailyDigestArchiveImportResponseSchema`
3. 在 `apps/server/src/daily-digest-archive.ts` 增加：
   - frontmatter 列表序列化
   - `sources` JSON 单行持久化
   - 文件名规范化
   - `importDailyDigestArchive()` 写入能力
4. 在 `apps/server/src/routes/daily-digest-routes.ts` 增加：
   - `POST /api/daily-digests/import`
5. 扩展服务端回归：
   - 成功导入并读回
   - 非法请求返回 400
   - 路由装配包含 `import (POST)`
6. 新增设计文档：
   - `docs/superpowers/specs/2026-04-08-daily-digest-import-design.md`
7. 运行验证：
   - `corepack pnpm --filter @openclaw-mission-control/shared build`
   - `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/daily-digest-routes.test.ts test/build-server.test.ts`
   - `corepack pnpm --filter @openclaw-mission-control/server typecheck`
   - `corepack pnpm typecheck`

### 编码后声明 - 日报导入协议

- 本轮复用了以下既有组件：
  - `apps/server/src/daily-digest-archive.ts` 的归档目录解析与读取逻辑
  - `apps/server/src/routes/daily-digest-routes.ts` 的日报路由装配模式
  - `apps/server/test/daily-digest-routes.test.ts` 的临时目录注入测试模式
  - `packages/shared/src/index.ts` 的 API schema 组织方式
- 遵循的项目约定：
  - 不在 `myOpenclaw` 中加入抓取调度逻辑
  - 用共享契约约束请求/响应
  - 用本地测试和类型检查做交付依据
- 与相似实现的关系：
  - 相比 `queue-task-write-model.ts`，本轮同样采用本地文件写入，但输出格式是 Markdown 归档而不是任务卡片
  - 相比既有日报只读 API，本轮只增加导入入口，不改变列表和详情读取协议
- 当前剩余风险：
  - `openclaw` 侧还未实际按该协议推送结果
  - 归档导入目前默认覆盖同 slug 文件，后续如果需要保留重复重跑历史，再考虑版本化策略

## OpenClaw 定时任务串联记录（2026-04-09 00:16:30 +0800）

### 任务

- 让 `openclaw` 自己生成并执行“每天 08:00 的 linux.do 日报任务”，并把结果导入 `myOpenclaw` 归档系统。

### 编码前检查 - OpenClaw 定时任务串联

- 已查阅上下文摘要文件：`.codex/context-summary-openclaw-cron-bridge.md`
- 将使用以下可复用组件：
  - `apps/server/src/openclaw-chat.ts`
  - `scripts/import-daily-digest.mjs`
  - `docs/superpowers/specs/2026-04-08-openclaw-linux-do-daily-digest-cron.md`
  - `/Users/ling/.openclaw/cron/jobs.json`
- 将遵循命名约定：英文标识符 + 中文任务说明。
- 将遵循代码风格：不在 `myOpenclaw` 中增加调度器，只使用 `openclaw cron` 原生能力。
- 确认不重复造轮子，证明：已验证本机 `openclaw` 自带 `cron`、`tasks`、`gateway call cron.*` 能力。

### 已执行步骤

1. 验证本机 `openclaw` CLI 能力：
   - `openclaw --help`
   - `openclaw cron --help`
   - `openclaw tasks --help`
   - `openclaw cron add --help`
2. 验证网关在线：
   - `openclaw gateway status`
3. 检查现有 cron 持久化格式：
   - `openclaw cron list --json`
   - `cat /Users/ling/.openclaw/cron/jobs.json`
4. 新增桥接脚本：
   - `scripts/import-daily-digest.mjs`
5. 新增日报任务说明：
   - `docs/superpowers/specs/2026-04-08-openclaw-linux-do-daily-digest-cron.md`
6. 启动临时 Mission Control server 做真实导入验证：
   - `corepack pnpm --filter @openclaw-mission-control/server exec tsx src/index.ts`
7. 创建样例源文件并验证脚本导入成功：
   - `node scripts/import-daily-digest.mjs /Users/ling/.openclaw/reports/daily-digests-src/2026-04-09-linux-do-morning-paper.md`
8. 创建正式 cron job：
   - `openclaw cron add --agent main --name "main-linux-do-daily-digest" ...`
   - job id: `7fe65064-d69b-479e-9407-6a0dd21a71d6`
9. 手动运行 cron job 验证真实链路：
   - `openclaw cron run 7fe65064-d69b-479e-9407-6a0dd21a71d6`
10. 发现 delivery 阻塞后修正：
   - `openclaw cron edit 7fe65064-d69b-479e-9407-6a0dd21a71d6 --channel none --no-deliver`
11. 再次运行并确认状态：
   - `lastRunStatus: ok`
   - `lastDeliveryStatus: not-delivered`

### 编码后声明 - OpenClaw 定时任务串联

- 本轮复用了以下既有组件：
  - `openclaw` 原生 `cron` scheduler
  - 已有 `myOpenclaw` 日报导入接口
  - `daily-digest` 归档读取链路
- 遵循的项目约定：
  - `myOpenclaw` 只负责接收、归档、阅读和展示
  - `openclaw` 负责定时、抓取、总结、执行
- 与相似实现的关系：
  - 沿用了现有 `ops-daily-brief` 等 cron job 的 `agentTurn + isolated session` 模式
  - 但把 delivery 从默认 announce 收紧为 none，适配当前无 channel 环境
- 当前剩余风险：
  - 如果早上 08:00 时 `myOpenclaw` server 不在线，导入会失败，但源文件会保留
  - 后续如果要扩到更多来源，建议拆成多任务或在同一说明文档内增加来源选择规则

## OpenClaw 日报解耦桥接闭环复核（2026-04-09 00:40:00 +0800）

### 任务

- 将“OpenClaw 定时任务串联”从 HTTP 同步导入收口为 inbox 解耦模式。
- 现场验证 `openclaw cron -> inbox -> myOpenclaw archive` 在真实环境中已闭环。
- 把最新职责边界、验证证据和风险判断同步到规格文档与 `.codex` 留痕。

### 编码前检查 - OpenClaw 日报解耦桥接

- 已查阅上下文摘要文件：`.codex/context-summary-openclaw-cron-bridge.md`、`.codex/context-summary-daily-digest-import.md`
- 将使用以下可复用组件：
  - `scripts/import-daily-digest.mjs`：默认 inbox 投递脚本
  - `apps/server/src/daily-digest-archive.ts`：读取前自动吸收 inbox 的归档能力
  - `apps/server/src/routes/daily-digest-routes.ts`：列表/详情读取入口
  - `docs/superpowers/specs/2026-04-08-openclaw-linux-do-daily-digest-cron.md`：任务边界说明
- 将遵循命名约定：英文标识符 + 中文文档/日志说明。
- 将遵循代码风格：继续沿用 frontmatter Markdown + 本地目录吸收模式，不另建同步服务。
- 确认不重复造轮子，证明：已检查既有脚本、路由、归档逻辑和 cron 配置，当前能力足以完成闭环，只需收口架构说明并做现场验证。

### 已执行步骤

1. 复核关键实现与规格文档：
   - `apps/server/src/daily-digest-archive.ts`
   - `apps/server/src/routes/daily-digest-routes.ts`
   - `apps/server/test/daily-digest-routes.test.ts`
   - `scripts/import-daily-digest.mjs`
   - `docs/superpowers/specs/2026-04-08-openclaw-linux-do-daily-digest-cron.md`
   - `docs/superpowers/specs/2026-04-08-daily-digest-import-design.md`
2. 检查真实目录状态：
   - `ls -la /Users/ling/.openclaw/exports/daily-digests/inbox`
   - `ls -la /Users/ling/.openclaw/mission-control/daily-digests`
   - `stat -f '%z %Sm %N' /Users/ling/.openclaw/mission-control/daily-digests/2026-04-09-linux-do-morning-paper.md`
3. 使用临时端口启动本地 server，避免影响现有 4311 进程：
   - `PORT=4312 HOST=127.0.0.1 corepack pnpm --filter @openclaw-mission-control/server exec tsx src/index.ts`
4. 通过读取日报列表触发真实吸收：
   - `curl -s http://127.0.0.1:4312/api/daily-digests`
5. 再次验证目录状态：
   - inbox 目录变为空
   - archive 文件时间戳更新到 `2026-04-09 00:37:20 +0800`
   - archive 正文变为 `openclaw` 真实生成的 2026-04-09 晨报
6. 更新规格文档与上下文摘要，使其明确“inbox 解耦为主，HTTP 仅调试兼容”。

### 真实环境验证证据

- 读取结果返回：
  - `id: digest-2026-04-09-linux-do-morning-paper`
  - `title: Linux.do 晨报：一人公司 AI 协作与受控编程的新实践`
- 触发前 inbox 中存在 `2026-04-09-linux-do-morning-paper.md`
- 触发后 `ls -la /Users/ling/.openclaw/exports/daily-digests/inbox` 返回空目录
- `stat -f '%z %Sm %N' /Users/ling/.openclaw/mission-control/daily-digests/2026-04-09-linux-do-morning-paper.md` 显示：
  - 文件大小：`3598`
  - 更新时间：`Apr 9 00:37:20 2026`
- `openclaw cron runs --id 7fe65064-d69b-479e-9407-6a0dd21a71d6 --limit 5` 最新一条显示：
  - `status: ok`
  - `deliveryStatus: not-delivered`
  - summary 明确包含“成功投递到 inbox”与“myOpenclaw 会在下次运行时自动读取并归档这份日报”

### 编码后声明 - OpenClaw 日报解耦桥接

#### 1. 复用了以下既有组件

- `scripts/import-daily-digest.mjs`：继续作为单一投递入口，只强调默认 `inbox` 模式
- `apps/server/src/daily-digest-archive.ts`：继续负责自动吸收、失败转移与归档落盘
- `apps/server/src/routes/daily-digest-routes.ts`：继续作为读取触发点，不增加额外同步任务

#### 2. 遵循了以下项目约定

- 职责边界：`openclaw` 负责调度和执行，`myOpenclaw` 负责消费、归档、阅读、检索、展示
- 文件组织：规格留在 `docs/superpowers/specs`，运行留痕留在 `.codex`
- 代码风格：保持轻量脚本 + 本地文件吸收，不引入新的服务编排层

#### 3. 对比了以下相似实现

- 相比上一轮的 HTTP 导入说明，本轮把脚本默认模式和文档主叙述统一收口到 inbox 解耦
- 相比 `daily-digest-routes.ts` 的 `/import` 接口，本轮确认该接口只保留为调试兼容入口，不再视为 cron 主链路
- 相比 `/Users/ling/.openclaw/cron/jobs.json` 中其他 job，本轮继续沿用原生 cron 持久化与 delivery=none 的模式

#### 4. 未重复造轮子的证明

- 检查了 `apps/server/src/daily-digest-archive.ts`、`apps/server/src/routes/daily-digest-routes.ts`、`scripts/import-daily-digest.mjs`、两份规格说明与当前 cron 配置。
- 结论：现有桥接与归档能力已完整覆盖需求，本轮只是把架构边界和运行证据收口，没有新造第二套同步导入系统。

## 2026-04-09 18:03:45 +0800

### 任务

- 继续执行 “myOpenclaw 收敛为个人日报与知识中枢” 前端重构。
- 修复当前阅读主路径 E2E 失败，并进一步清理首页与壳层中的旧控制台语义。
- 在不回退既有代码的前提下，把主体验证推进到可交付状态。

### 编码前检查 - myOpenclaw 阅读中枢收敛

- 已查阅上下文摘要文件：`.codex/context-summary-myopenclaw-scope-convergence.md`
- 将使用以下可复用组件：
  - `apps/web/src/App.tsx`：归档列表/详情读取、顶栏状态、主视图切换
  - `apps/web/src/views/today-reading-view.tsx`：今日阅读首页骨架
  - `apps/web/src/views/daily-digest-view.tsx`：归档正文与 markdown 渲染
  - `apps/web/src/console-shell.tsx`：主导航与侧栏摘要
  - `apps/web/e2e/console.spec.ts`：阅读主路径 smoke 测试
- 将遵循命名约定：英文标识符 + 中文界面文案/日志说明。
- 将遵循代码风格：保持 React 顶层状态汇聚 + 子视图分发，不新增全局状态管理。
- 确认不重复造轮子，证明：已检查 `App.tsx`、`today-reading-view.tsx`、`daily-digest-view.tsx`、`console-shell.tsx`、`console-stage-view.tsx` 和当前 E2E，用现有日报流即可完成修复与收敛，无需另建新页面框架。

### 已执行步骤

1. 读取并确认现场验证状态：
   - `corepack pnpm --filter @openclaw-mission-control/web typecheck`
   - `corepack pnpm exec playwright test apps/web/e2e/console.spec.ts`
2. 复核关键实现与规格文档：
   - `docs/superpowers/specs/2026-04-09-myopenclaw-scope-convergence-design.md`
   - `docs/superpowers/plans/2026-04-09-myopenclaw-scope-convergence.md`
   - `apps/web/src/App.tsx`
   - `apps/web/src/views/today-reading-view.tsx`
   - `apps/web/src/views/daily-digest-view.tsx`
   - `apps/web/src/console-shell.tsx`
   - `apps/web/src/console-topbar-actions.tsx`
   - `apps/web/src/views/console-stage-view.tsx`
   - `apps/web/e2e/console.spec.ts`
3. 修复阅读主路径不稳定点：
   - 减少今日页重复文案，避免 `今日头版` / `查看归档` 选择器二义性
   - 将归档页正文加载态判断改为基于 `activeDigestDetail`
   - 把首屏 bootstrapping 与错误横幅文案改成阅读中枢语义
4. 继续收敛主路径层级：
   - 将 `接入与系统` 从 today/archive/search 顶栏主按钮降级为弱化按钮
   - 调整左上角品牌角标与品牌眉题，去掉明显控制台心智
   - 将 `console-stage-view.tsx` 的默认兜底页改为 `TodayReadingView`，避免异常分支回退到旧 `CommandDeckView`
5. 并行做只读审查，识别仍需后续独立任务处理的旧控制台残留：
   - `console-stage-view.tsx`
   - `App.tsx`
   - `command-deck-view.tsx`
6. 完成最终本地验证：
   - `corepack pnpm exec playwright test apps/web/e2e/console.spec.ts`
   - `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/daily-digest-routes.test.ts test/build-server.test.ts`
   - `corepack pnpm typecheck`

### 编码后声明 - myOpenclaw 阅读中枢收敛

#### 1. 复用了以下既有组件

- `apps/web/src/App.tsx`：继续作为日报归档与顶栏状态的唯一汇聚层
- `apps/web/src/views/today-reading-view.tsx`：继续承担首页今日阅读入口
- `apps/web/src/views/daily-digest-view.tsx`：继续承担归档 rail + 报纸正文阅读
- `apps/web/src/console-shell.tsx`：继续承担主壳层与主导航
- `apps/web/e2e/console.spec.ts`：继续承担阅读中枢主路径 smoke 验证

#### 2. 遵循了以下项目约定

- 命名约定：继续保持英文标识符 + 中文界面/文档说明
- 代码风格：沿用顶层状态驱动子视图，不额外引入新 store
- 文件组织：规格、计划、上下文摘要、操作日志和验证报告均写回项目内既有位置

#### 3. 对比了以下相似实现

- 相比旧 `today` 页面内重复的“今日头版”标签，本轮收口为“今日头版 + 头版导读 + 晨报主栏”的分层命名
- 相比旧归档页基于 `selectedDigestDetail` 的空态判断，本轮改成基于 `activeDigestDetail`，避免切换时误报“未选择归档”
- 相比旧顶栏把 `接入与系统` 作为主按钮，本轮改成弱化入口，把主 CTA 还给 `今日 / 归档 / 检索`

#### 4. 未重复造轮子的证明

- 检查了 `App.tsx`、`console-shell.tsx`、`console-topbar-actions.tsx`、`today-reading-view.tsx`、`daily-digest-view.tsx` 和现有 E2E 测试。
- 结论：这轮只是在既有日报流和页面骨架上做职责收敛与语义重写，没有新增第二套阅读页框架或额外的状态管理层。

## 2026-04-09 22:47:04 +0800

### 任务

- 将日报详情阅读态改成更适合报纸 UI 的沉浸式全屏展示。
- 继续推进“正式视图模型只保留今日 / 归档 / 检索 / 接入与系统”的结构收敛。
- 保持归档切换能力，同时避免旧控制台路由重新穿透到主用户路径。

### 已执行步骤

1. 复核当前归档页实现与样式：
   - `apps/web/src/views/daily-digest-view.tsx`
   - `apps/web/src/styles.css`
   - `apps/web/e2e/console.spec.ts`
2. 新增正式产品视图类型：
   - 在 `apps/web/src/console-types.ts` 中新增 `ProductViewKey`
   - 在 `apps/web/src/console-constants.ts` 中将 `viewMeta` 与 `navItems` 收敛到四个正式视图
3. 把 UI 主壳层改为只消费正式视图：
   - `console-shell.tsx`
   - `console-topbar-actions.tsx`
   - `views/console-stage-view.tsx`
4. 在 `App.tsx` 中增加视图归一化：
   - 任意遗留视图统一回落到 `today` 或 `system`
   - 顶栏、壳层、舞台分发、自动刷新与 digest 读取逻辑全部按正式视图执行
5. 将归档详情页改成两段式阅读模式：
   - 未选中日报时：保留左侧 `期次归档` rail
   - 选中日报后：切换为“沉浸式阅读”模式，期次切换收进顶部横向导览栏，正文占据主视野
6. 同步回归测试：
   - 把归档 smoke 改为验证 `沉浸式阅读`、`.digest-layout.immersive` 与 `.digest-reader-rail-list`
   - 收紧 `归档` 相关 heading 断言，避免新旧层级标题导致严格模式冲突

### 编码后声明 - 阅读态沉浸式全屏展示

#### 1. 复用了以下既有组件

- `apps/web/src/views/daily-digest-view.tsx`：继续作为唯一归档阅读页，只扩展阅读态布局
- `apps/web/src/styles.css`：继续作为前端主样式入口，没有新增第二套样式系统
- `apps/web/e2e/console.spec.ts`：继续作为阅读主路径 smoke 测试基线
- `apps/web/src/App.tsx`：继续作为正式视图归一化与阅读主路径状态汇聚层

#### 2. 遵循了以下项目约定

- 命名约定：代码仍保持英文标识符，界面、日志与测试说明保持简体中文
- 代码风格：继续复用现有单页应用骨架和样式体系，不另起页面或新 store
- 文件组织：所有上下文、操作与验证说明继续写回项目内 `.codex/`

#### 3. 对比了以下相似实现

- 相比旧归档页“左 rail + 右正文”的常驻双栏模式，本轮在已选中详情时切换为“顶部导览 + 全宽正文”的沉浸式阅读态
- 相比旧 UI 仍允许 legacy view 直接进入舞台分发，本轮通过 `ProductViewKey + normalizeProductView()` 将主产品视图正式收敛为四个
- 相比旧 archive smoke 只验证侧栏存在，本轮开始验证沉浸式阅读态已经生效

#### 4. 未重复造轮子的证明

- 检查了 `daily-digest-view.tsx`、`styles.css`、`console-stage-view.tsx`、`console-topbar-actions.tsx` 和既有 E2E。
- 结论：本轮是在现有归档阅读页内部完成阅读态切换，没有再新增第二个“全屏阅读页”或平行路由。
