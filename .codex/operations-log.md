# 操作记录

更新时间：2026-04-09 00:40:00 +0800

## 日报原帖链接闭环（2026-04-10 10:20:00 +0800）

### 任务

- 以 agent team 模式把“日报原帖跳转”尽量一次做完。
- 当前机器仅存在 `myOpenclaw` 仓库，不存在可直接修改的 `openclaw` 仓库代码。
- 本轮目标收敛为：
  - 在 `myOpenclaw` 内补齐日报原帖链接的共享契约、归档解析、导入脚本和阅读展示
  - 提供 `openclaw` 未来输出链接时应遵循的字段约定
  - 保持老归档兼容

### 环境与约束

- 使用语言：简体中文。
- 当前会话未提供 `desktop-commander`、`context7`、`github.search_code`、`sequential-thinking` 工具，改用本地 `rg`、`sed`、`pnpm`、`tsc`、Playwright 做证据收集与验证。
- 用户明确要求使用 agent team 模式。
- 当前机器未发现 `openclaw` 仓库目录，无法直接修改其源码，只能在本仓库输出兼容接收端与对接契约。

### 编码前检查 - 日报原帖链接闭环

- 已查阅上下文摘要文件：`.codex/context-summary-daily-digest-link-bridge.md`
- 将使用以下可复用组件：
  - `apps/server/src/daily-digest-archive.ts`：frontmatter 读取、归档写入、字段兜底
  - `scripts/import-daily-digest.mjs`：日报源文件导入入口
  - `apps/web/src/views/daily-digest-view.tsx`：归档阅读页与正文链接渲染
  - `apps/server/test/daily-digest-routes.test.ts`：归档协议回归模式
  - `apps/web/e2e/console.spec.ts`：阅读页 E2E 回归模式
- 将遵循命名约定：英文标识符 + 中文文案。
- 将遵循代码风格：共享契约走 Zod，服务端走 Fastify + parser helper，前端延续现有赛博报馆阅读风格。
- 确认不重复造轮子，证明：已检查 `packages/shared/src/index.ts`、`apps/server/src/daily-digest-archive.ts`、`scripts/import-daily-digest.mjs`、`apps/web/src/views/daily-digest-view.tsx`、`apps/server/test/daily-digest-routes.test.ts`、`apps/web/e2e/console.spec.ts`。

### 并行分工

- 子 agent A：负责 `packages/shared`、`apps/server`、`scripts` 的日报原帖引用协议与回归测试。
- 子 agent B：负责 `apps/web` 的原文跳转展示与 E2E。
- 主代理：负责上下文梳理、集成冲突处理、`.codex` 留痕、最终验证和交付。

### 已执行步骤

1. 复核当前仓库与本机目录，确认没有可直接修改的 `openclaw` 源码仓库，仅存在 `myOpenclaw` 仓库与 `~/.openclaw/*` 运行目录。
2. 更新上下文摘要：`.codex/context-summary-daily-digest-link-bridge.md`。
3. 更新既有设计文档中的协议示例：
   - `docs/superpowers/specs/2026-04-08-daily-digest-import-design.md`
   - `docs/superpowers/specs/2026-04-08-openclaw-linux-do-daily-digest-cron.md`
4. 统一日报原帖字段命名为 `references`，并保留对旧 frontmatter 键 `originalPosts` 的兼容读取。
5. 补齐共享契约、服务端归档读写、导入脚本和阅读页展示：
   - `packages/shared/src/index.ts`
   - `apps/server/src/daily-digest-archive.ts`
   - `scripts/import-daily-digest.mjs`
   - `apps/web/src/App.tsx`
   - `apps/web/src/views/daily-digest-view.tsx`
   - `apps/web/src/styles.css`
6. 补齐回归测试：
   - `apps/server/test/daily-digest-routes.test.ts`
   - `apps/web/e2e/console.spec.ts`
7. 先行验证时发现：
   - 共享包导出需要先 build 才能被服务端运行时读取
   - `App.tsx` 需要对 `references` 做空数组归一化
   - `daily-digest-archive.ts` 中的正则分组索引需补 `undefined` 兜底，才能通过整仓 `typecheck`
8. 完成修复后重新执行完整本地验证。

### 编码后声明 - 日报原帖链接闭环

#### 1. 复用了以下既有组件

- `packages/shared/src/index.ts`：继续沿用 Zod 共享契约扩展 detail schema。
- `apps/server/src/daily-digest-archive.ts`：沿用 frontmatter 解析、归档写入与 inbox 吸收模式。
- `scripts/import-daily-digest.mjs`：沿用 frontmatter -> digest payload 的导入模式。
- `apps/web/src/views/daily-digest-view.tsx`：沿用现有报纸阅读布局，仅在 sidebar 中追加“原文跳转”。
- `apps/server/test/daily-digest-routes.test.ts` 与 `apps/web/e2e/console.spec.ts`：沿用既有回归体系扩展新行为验证。

#### 2. 遵循了以下项目约定

- 命名约定：代码标识符仍使用英文，界面文案与文档使用中文。
- 文件组织：没有新增旁路模块，继续在 shared / server / scripts / web 既有边界内扩展。
- 代码风格：服务端继续用 helper + parser 组合，前端继续用函数组件和现有样式类体系。

#### 3. 对比了以下相似实现

- `apps/server/src/daily-digest-archive.ts` 既有 `sources` 解析：本轮复用同样的“frontmatter 优先 + 兜底”思路扩到 `references`。
- `apps/web/src/views/daily-digest-view.tsx` 既有正文 Markdown 链接渲染：本轮保留正文内联链接，同时新增结构化原文区。
- `scripts/import-daily-digest.mjs` 既有 `sources` 导入逻辑：本轮按相同模式扩展 `references` 透传。

#### 4. 未重复造轮子的证明

- 已检查 `packages/shared/src/index.ts`、`apps/server/src/daily-digest-archive.ts`、`scripts/import-daily-digest.mjs`、`apps/web/src/views/daily-digest-view.tsx`。
- 结论：仓库中此前不存在结构化原帖引用字段，也不存在归档阅读页的专属原文跳转区，因此本轮是在既有链路上增量扩展，而非重复实现。

### 本轮验证结果

- `corepack pnpm --filter @openclaw-mission-control/shared build`
  - 结果：通过
- `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/daily-digest-routes.test.ts`
  - 结果：6/6 通过
- `corepack pnpm --filter @openclaw-mission-control/web typecheck`
  - 结果：通过
- `corepack pnpm exec playwright test apps/web/e2e/console.spec.ts`
  - 结果：6/6 通过
- `corepack pnpm typecheck`
  - 结果：通过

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

## 2026-04-09 23:06:41 +0800

### 任务

- 继续推进 `myOpenclaw` 根组件瘦身。
- 将 `App.tsx` 从“控制台总装配根节点”重写成“阅读中枢专用根节点”。
- 让 `useMemoryConsole` 的自动加载逻辑切换到当前正式视图模型，避免继续受旧 `docs-memory / team` 入口驱动。

### 已执行步骤

1. 复核当前根组件和相关依赖：
   - `apps/web/src/App.tsx`
   - `apps/web/src/hooks/use-memory-console.ts`
   - `apps/web/src/views/console-stage-view.tsx`
   - `apps/web/src/console-shell.tsx`
   - `apps/web/src/console-topbar-actions.tsx`
2. 确认 `useMemoryConsole` 仅在 `App.tsx` 中使用，可直接按当前产品形态收口。
3. 重写 `apps/web/src/App.tsx`：
   - 正式视图状态改为 `ProductViewKey`
   - 只保留日报归档、日报详情、memory 搜索/概览相关状态
   - 删除原先大段队列、审计、会话、团队 lane、智能体、设置等控制台根逻辑
   - 顶栏刷新逻辑改成“刷新归档 / 刷新接线”两条主线
4. 调整 `apps/web/src/hooks/use-memory-console.ts`：
   - 入参类型改为 `ProductViewKey`
   - 自动加载入口改为 `search / system`
   - 删除已不再适配当前产品视图模型的 promotion detail 旧 effect
5. 重新执行本地验证：
   - `corepack pnpm --filter @openclaw-mission-control/web typecheck`
   - `corepack pnpm exec playwright test apps/web/e2e/console.spec.ts`
   - `corepack pnpm typecheck`

### 编码后声明 - 根组件瘦身

#### 1. 复用了以下既有组件

- `apps/web/src/console-shell.tsx`：继续承担壳层、导航和顶栏容器
- `apps/web/src/views/console-stage-view.tsx`：继续承担四个正式视图的舞台分发
- `apps/web/src/hooks/use-memory-console.ts`：继续承担 memory 搜索、健康和概览的读取
- `apps/web/src/api.ts`：继续承担日报与 memory 接口读取，不新增新的数据访问层

#### 2. 遵循了以下项目约定

- 命名约定：继续使用英文标识符 + 中文界面/日志说明
- 代码风格：保持 React 顶层状态驱动子视图，不引入新的状态库
- 文件组织：本轮所有研发留痕继续写回项目内 `.codex/`

#### 3. 对比了以下相似实现

- 相比旧 `App.tsx` 汇总整个控制台状态，本轮根组件只保留阅读主路径所需状态
- 相比旧 `useMemoryConsole` 依赖 `docs-memory / team` 入口触发数据加载，本轮改成与正式产品视图 `search / system` 对齐
- 相比上一轮“表层路由已收敛，但根组件仍很重”，本轮真正把根装配层一起收瘦了

#### 4. 未重复造轮子的证明

- 检查了 `App.tsx`、`use-memory-console.ts`、`console-stage-view.tsx` 和既有 E2E。
- 结论：本轮只是收缩根装配层和现有 hook 的职责，没有新增新的 root、memory facade 或平行数据层。

## 2026-04-09 23:25:55 +0800

### 任务

- 将仍留在 `apps/web/src/` 主目录中的 legacy Mission Control 模块做物理隔离。
- 把旧控制台 `views/` 与专属 `hooks/` 收进 `apps/web/src/legacy/`。
- 让当前 `src/` 顶层目录只保留阅读中枢主线和仍在正式产品中使用的模块。

### 已执行步骤

1. 盘点当前 `apps/web/src/` 目录与 legacy 依赖关系：
   - 确认当前正式产品只使用 `App.tsx`、`console-shell.tsx`、`console-topbar-actions.tsx`、`console-stage-view.tsx`、阅读主线视图和 `use-memory-console.ts`
   - 确认旧 `views/` 与多数组件 workflow hooks 已不再被主产品入口引用
2. 创建 legacy 目录：
   - `apps/web/src/legacy/views`
   - `apps/web/src/legacy/hooks`
3. 迁移旧控制台视图文件到 `apps/web/src/legacy/views/`：
   - `agent-detail-view.tsx`
   - `agents-view.tsx`
   - `audit-view.tsx`
   - `command-deck-view.tsx`
   - `docs-memory-view.tsx`
   - `queue-view.tsx`
   - `sessions-view.tsx`
   - `settings-view.tsx`
   - `team-console-view.tsx`
4. 迁移旧控制台 workflow hooks 到 `apps/web/src/legacy/hooks/`：
   - `use-agent-change-workflow.ts`
   - `use-audit-feed.ts`
   - `use-audit-selection.ts`
   - `use-console-bootstrap.ts`
   - `use-console-filters.ts`
   - `use-console-navigation.ts`
   - `use-console-stream.ts`
   - `use-operation-feed.ts`
   - `use-operation-stream.ts`
   - `use-session-stream.ts`
   - `use-session-workflow.ts`
   - `use-settings-workflow.ts`
5. 批量修正迁移后的相对导入路径：
   - `legacy/views` 改为引用 `../../console-*`、`../../api` 与 `../hooks`
   - `legacy/hooks` 改为引用 `../../console-*`、`../../api`
6. 新增 `apps/web/src/legacy/README.md`，明确 legacy 边界与后续下线原则。
7. 执行本地验证：
   - `corepack pnpm --filter @openclaw-mission-control/web typecheck`
   - `corepack pnpm exec playwright test apps/web/e2e/console.spec.ts`
   - `corepack pnpm typecheck`

### 编码后声明 - legacy 物理隔离

#### 1. 复用了以下既有组件

- 当前正式产品入口 `App.tsx`、`console-shell.tsx`、`console-stage-view.tsx` 未被重新扩展 legacy 依赖
- 旧控制台模块保留原实现，仅调整目录与相对导入路径
- `use-memory-console.ts` 继续留在主路径，因为它仍服务检索与系统入口

#### 2. 遵循了以下项目约定

- 目录边界更清晰：正式产品与 legacy 实现分开存放
- 无新增技术栈、无新增状态管理、无新增并行入口
- 继续使用项目内 `.codex/` 留痕

#### 3. 对比了以下相似实现

- 相比上一步仅在路由和根组件层面“逻辑隔离” legacy，本轮进一步完成了“目录物理隔离”
- 相比之前 `src/views` 与 `src/hooks` 混放正式产品和旧控制台代码，本轮把旧模块整体收进 `src/legacy/`
- 相比单纯写 README 说明“这些是旧模块”，本轮实际完成了文件迁移

#### 4. 未重复造轮子的证明

- 检查了 `App.tsx` 当前真实引用链、`find src` 目录结构、legacy 视图与 hooks 之间的依赖关系。
- 结论：本轮没有新造第二套实现，只是把不再参与主产品的旧模块从当前主目录收口到 `legacy/`。

## 2026-04-10 00:02:13 +0800

### 任务

- 删除已经确认无引用的 legacy 旧控制台文件。
- 把 `console-types.ts`、`console-helpers.ts`、`use-memory-console.ts` 收紧到当前阅读中枢真实使用的最小边界。
- 保留 `.codex` 留痕和 `apps/web/src/legacy/README.md`，明确“已下线”而不是“待接回”。

### 编码前检查 - 阅读中枢 legacy 真删除

时间：2026-04-10 00:02:13 +0800

□ 已查阅上下文摘要文件：`.codex/context-summary-reading-hub-legacy-prune.md`
□ 将使用以下可复用组件：

- `apps/web/src/App.tsx`：验证根组件当前只消费日报与 memory 搜索能力
- `apps/web/src/views/console-stage-view.tsx`：验证正式舞台只保留四个产品视图
- `apps/web/e2e/console.spec.ts`：复用正式产品 smoke 验证路径
- `apps/web/e2e/console-fixtures.ts`：确认 `console-types.ts` 仍需保留 team workflow 夹具类型
□ 将遵循命名约定：英文标识符 + 简体中文文案、日志、注释
□ 将遵循代码风格：React 顶层状态汇聚 + 视图分发，不新增平行数据层
□ 确认不重复造轮子，证明：已核对 `App.tsx`、`console-stage-view.tsx`、`use-memory-console.ts`、`console.spec.ts`，本轮只删除旧边界，不新增新实现

### 已执行步骤

1. 复核正式产品真实引用链：
   - `console-helpers.ts` 在非 legacy 代码中只剩 `toneClassName()` 和 `formatDateTimeLabel()`
   - `useMemoryConsole()` 只由 `App.tsx` 使用，且只消费 memory 概览、health 与搜索能力
   - `console-types.ts` 在正式产品和 E2E 中只剩产品视图、日报归档类型、tone 与 team workflow 夹具类型需要保留
2. 删除 legacy 文件实体：
   - 删除 `apps/web/src/legacy/views/*`
   - 删除 `apps/web/src/legacy/hooks/*`
   - 保留并更新 `apps/web/src/legacy/README.md`
3. 收紧 `apps/web/src/console-helpers.ts`：
   - 删除所有只服务旧控制台的辅助函数
   - 只保留 `toneClassName()` 与 `formatDateTimeLabel()`
4. 收紧 `apps/web/src/console-types.ts`：
   - 删除旧 `ViewKey`
   - 删除大量只服务旧控制台页面、会话、审批、设置、重启与操作流水的类型
   - 保留正式产品视图类型、日报归档类型、tone，以及 E2E 仍使用的 team workflow 类型
5. 重写 `apps/web/src/hooks/use-memory-console.ts`：
   - 删除 agent memory、promotion 审核、recall detail 等旧状态机
   - 只保留 memory 概览、health、搜索查询和搜索结果
   - 自动加载入口继续限制在 `search / system`
6. 完成 fresh 验证：
   - `corepack pnpm --filter @openclaw-mission-control/web typecheck`
   - `corepack pnpm exec playwright test apps/web/e2e/console.spec.ts`
   - `corepack pnpm typecheck`

### 编码后声明 - 阅读中枢 legacy 真删除

时间：2026-04-10 00:02:13 +0800

#### 1. 复用了以下既有组件

- `apps/web/src/App.tsx`：继续作为阅读中枢根装配层，不新增第二套入口
- `apps/web/src/views/console-stage-view.tsx`：继续作为正式四视图舞台
- `apps/web/e2e/console.spec.ts`：直接复用正式产品 smoke，不新增临时验证脚本
- `apps/web/e2e/console-fixtures.ts`：保留 team workflow 夹具类型边界，避免误删测试依赖

#### 2. 遵循了以下项目约定

- 命名约定：继续使用英文标识符与简体中文文案/日志
- 代码风格：继续采用 React 顶层状态汇聚与 props 分发
- 文件组织：正式产品代码保留在 `apps/web/src/`，过程留痕写入项目内 `.codex/`

#### 3. 对比了以下相似实现

- 相比上一轮“把旧控制台迁到 `legacy/`”，本轮进一步完成了真正删除
- 相比旧 `useMemoryConsole.ts` 同时承载检索与旧审核流，本轮只保留阅读中枢正在使用的 memory 能力
- 相比旧 `console-helpers.ts` / `console-types.ts` 继续作为控制台全集出口，本轮改成正式产品与 E2E 夹具的最小共享边界

#### 4. 未重复造轮子的证明

- 检查了 `App.tsx`、`console-stage-view.tsx`、`console-helpers.ts`、`console-types.ts`、`use-memory-console.ts`、`console.spec.ts`
- 结论：本轮没有新增新的 helper、hook、facade 或兼容层，只删除已无引用旧实现并收紧公共边界

## 2026-04-10 08:54:21 +0800

### 任务

- 继续收瘦阅读中枢公共边界，把 `apps/web/src/api.ts` 从旧控制台全量 API 门面裁剪为正式产品真实需要的最小集合。
- 保留日报归档和 memory 检索链路，不再继续承载已下线的 team / queue / session / settings / agent / promotion 等接口。

### 并行策略说明

- 本轮未采用并行 agent。
- 原因：核心改动集中在单文件 `apps/web/src/api.ts`，属于高密度共享写入面；并行修改容易造成导入、schema 和导出函数互相覆盖。
- 风险：单线程执行速度稍慢。
- 补偿措施：先用 `rg` 精确确认真实调用方，再一次性裁剪，并用 fresh 类型检查与 E2E 回归兜底。

### 编码前检查 - 阅读中枢 API 收瘦

时间：2026-04-10 08:54:21 +0800

□ 已查阅上下文摘要文件：`.codex/context-summary-reading-hub-api-prune.md`
□ 将使用以下可复用组件：

- `apps/web/src/App.tsx`：确认日报 API 只剩列表与详情两个读取点
- `apps/web/src/hooks/use-memory-console.ts`：确认 memory API 只剩 overview / health / search 三个调用点
- `apps/web/src/api.ts`：复用 `fetchJson()` 与 `buildQueryString()` 这套请求模板
- `apps/web/e2e/console.spec.ts`：复用正式产品 smoke 验证路径
□ 将遵循命名约定：英文标识符 + 简体中文文案、日志、注释
□ 将遵循代码风格：统一 `fetchJson()` 入口，不引入新的 API facade
□ 确认不重复造轮子，证明：已核对 `App.tsx`、`use-memory-console.ts`、`api.ts`、`console.spec.ts`，本轮仅删除无调用 API，不新增平行访问层

### 已执行步骤

1. 复核 `api.ts` 当前真实调用方：
   - `rg` 结果确认非 legacy 代码只剩 `App.tsx` 和 `use-memory-console.ts` 导入 `api.ts`
   - 进一步确认只实际使用 5 个函数：
     - `getDailyDigestArchives()`
     - `getDailyDigestArchive()`
     - `getMemoryOverview()`
     - `getMemoryHealth()`
     - `searchMemory()`
2. 对比现有实现模式：
   - `App.tsx`：日报链路
   - `use-memory-console.ts`：memory 检索链路
   - `apps/web/e2e/console.spec.ts`：正式产品 smoke 验证链路
3. 重写 `apps/web/src/api.ts`：
   - 仅保留 `fetchJson()`、`buildQueryString()` 和上述 5 个正式产品 API 函数
   - 删除旧控制台相关 schema 导入和导出函数
4. 新增上下文摘要：
   - `.codex/context-summary-reading-hub-api-prune.md`
5. 执行 fresh 验证：
   - `corepack pnpm --filter @openclaw-mission-control/web typecheck`
   - `corepack pnpm exec playwright test apps/web/e2e/console.spec.ts`
   - `corepack pnpm typecheck`

### 编码后声明 - 阅读中枢 API 收瘦

时间：2026-04-10 08:54:21 +0800

#### 1. 复用了以下既有组件

- `apps/web/src/api.ts`：继续复用 `fetchJson()` 和 `buildQueryString()`
- `apps/web/src/App.tsx`：继续作为日报归档调用方
- `apps/web/src/hooks/use-memory-console.ts`：继续作为 memory 检索调用方
- `apps/web/e2e/console.spec.ts`：继续作为正式产品 smoke 验证

#### 2. 遵循了以下项目约定

- 命名约定：继续使用英文标识符与简体中文文档/日志
- 代码风格：统一请求模板 + schema 校验，不引入新客户端层
- 文件组织：产品代码保留在 `apps/web/src/`，过程留痕写入 `.codex/`

#### 3. 对比了以下相似实现

- 相比旧 `api.ts` 同时服务已下线控制台和当前产品，本轮只保留阅读中枢真实使用的正式数据链路
- 相比 `use-memory-console.ts` 已经收瘦但 `api.ts` 仍是全集出口的状态，本轮让调用层与 API 门面重新对齐
- 相比前一轮“删掉视图和 hook”，本轮继续下沉到数据访问边界清理

#### 4. 未重复造轮子的证明

- 检查了 `App.tsx`、`use-memory-console.ts`、`api.ts`、`console.spec.ts`
- 结论：本轮没有新增新的请求工具、服务类或适配层，只删除无调用 API 门面并保留统一 schema 校验路径

## 2026-04-10 12:45:26 +0800

### 任务

- 继续围绕“每日阅读优先”优化首页与归档详情。
- 把今日页做成更像编辑台的阅读入口，把归档详情补齐版面导览与沉浸式切换稳定性。

### 并行策略说明

- 本轮未采用并行 agent。
- 原因：改动集中在 `today-reading-view.tsx`、`daily-digest-view.tsx` 和同一份 `styles.css`，属于共享视觉与 DOM 结构的耦合写入面。
- 风险：单线程推进在探索样式时会更慢。
- 补偿措施：先做上下文检索和设计系统参考，再通过 fresh 类型检查与 E2E 验证锁住回归。

### 设计依据

- 已读取 `brainstorming` skill，确认这轮属于“在既有代码内做目标明确的体验收口”，需要先完成上下文与方案判断。
- 已运行 `ui-ux-pro-max` 设计系统检索：
  - 查询：`cyberpunk newspaper reading hub editorial archive`
  - 结论：保留高对比、夸张极简、编辑风格、大字号层级和强留白，避免复杂流程与无预览入口。
- 结合当前既有赛博朋克视觉语言，决定不推翻主题，只加强信息层级与阅读导览。

### 编码前检查 - 阅读中枢编辑台聚焦

时间：2026-04-10 12:45:26 +0800

□ 已查阅上下文摘要文件：`.codex/context-summary-reading-hub-editorial-focus.md`
□ 将使用以下可复用组件：

- `apps/web/src/views/today-reading-view.tsx`：首页头版、继续跟踪、已有摘要区
- `apps/web/src/views/daily-digest-view.tsx`：markdown 解析与沉浸式归档正文
- `apps/web/src/styles.css`：阅读区样式与 cyberpunk 主题覆写
- `apps/web/e2e/console.spec.ts`：阅读主链路 smoke
□ 将遵循命名约定：英文标识符 + 简体中文文案、日志、注释
□ 将遵循代码风格：少状态、偏派生数据，不为了界面效果新增状态机
□ 确认不重复造轮子，证明：已核对日报字段、现有 markdown 解析逻辑和样式体系，本轮只做派生展示与层级重组

### 已执行步骤

1. 上下文与设计参考：
   - 读取 `today-reading-view.tsx`、`daily-digest-view.tsx`、`styles.css`
   - 核对 `packages/shared/src/index.ts` 中日报 detail/list 字段，确认无需改接口
   - 运行 `ui-ux-pro-max` 设计系统检索，确定“编辑风格 + 强层级 + 高对比”的方向
2. 重构 `apps/web/src/views/today-reading-view.tsx`：
   - 新增主题聚合与来源聚合派生逻辑
   - 头版区域增加版次/时长/来源 ledger
   - 用“阅读动作 + 近期主题地图”替代原本重复的侧栏
   - 将下半区收敛为“继续跟踪 + 来源分布”，去掉重复的“最近入档”
3. 重构 `apps/web/src/views/daily-digest-view.tsx`：
   - 从 markdown 区块中提取 `h2 / h3` 生成版面导览
   - 给小节标题加锚点，右侧笔记栏加入“阅读提示 / 版面导览”
   - 归档卡片增加主题标签，帮助判断为什么值得回看
   - 将沉浸式判定改为 `activeDigestDetail || selectedDigestId`，避免切换期次时短暂退出沉浸态
4. 扩展 `apps/web/src/styles.css`：
   - 新增首页 ledger、主题地图、来源分布、正文导览、阅读提示等样式
   - 补齐 cyberpunk 主题下的新组件覆写
5. 更新 `apps/web/e2e/console.spec.ts`：
   - 首页新增断言：`近期主题地图`、`来源分布`
   - 归档页新增断言：`版面导览`、`今日概览` 导览链接
6. 执行 fresh 验证：
   - `corepack pnpm --filter @openclaw-mission-control/web typecheck`
   - `corepack pnpm exec playwright test apps/web/e2e/console.spec.ts`
   - `corepack pnpm typecheck`

### 编码后声明 - 阅读中枢编辑台聚焦

时间：2026-04-10 12:45:26 +0800

#### 1. 复用了以下既有组件

- `apps/web/src/views/today-reading-view.tsx`：继续作为首页入口，没有新建第二个首页
- `apps/web/src/views/daily-digest-view.tsx`：继续复用既有 markdown 解析逻辑生成正文
- `apps/web/src/styles.css`：继续在既有赛博朋克主题上扩展，而不是重写整套视觉系统
- `apps/web/e2e/console.spec.ts`：继续复用阅读主路径 smoke

#### 2. 遵循了以下项目约定

- 命名约定：英文标识符 + 简体中文界面与文档
- 代码风格：派生数据优先，不新增全局状态
- 文件组织：改动集中在阅读视图、样式和 `.codex/` 留痕

#### 3. 对比了以下相似实现

- 相比原今日页“上下都有近期待看列表”，本轮改成“继续跟踪 + 来源分布”，内容不再重复
- 相比原归档详情只展示正文，本轮增加“阅读提示 + 版面导览”，更像真正可翻阅的报纸
- 相比原切换期次时可能掉出沉浸式布局，本轮保持沉浸态不闪退

#### 4. 未重复造轮子的证明

- 检查了 `today-reading-view.tsx`、`daily-digest-view.tsx`、`styles.css`、`packages/shared/src/index.ts`、`console.spec.ts`
- 结论：本轮没有新增接口、状态管理或新页面，只在现有日报字段上重排信息层级并补齐样式

## 2026-04-10 12:58:09 +0800

### 任务

- 在归档详情中补上“读完下一步”的自然流转。
- 让用户看完一篇日报后可以直接继续翻下一期、带着当前主题去检索，或回到今日头版。

### 并行策略说明

- 本轮未采用并行 agent。
- 原因：改动跨越 `App.tsx`、`console-stage-view.tsx`、`daily-digest-view.tsx` 与同一份 `styles.css`，需要同时协调顶层状态、视图 props 和动作样式。
- 风险：单线程推进会慢一些。
- 补偿措施：先完成引用与交互链检索，再通过 fresh 类型检查、E2E 和全仓 typecheck 统一回归。

### 编码前检查 - 阅读后流转

时间：2026-04-10 12:58:09 +0800

□ 已查阅上下文摘要文件：`.codex/context-summary-reading-hub-post-reading-flow.md`
□ 将使用以下可复用组件：

- `apps/web/src/App.tsx`：统一持有导航、选中文章与检索 query
- `apps/web/src/views/console-stage-view.tsx`：正式产品舞台回调分发
- `apps/web/src/views/daily-digest-view.tsx`：归档详情正文尾部的动作落点
- `apps/web/src/styles.css`：复用 `detail-action-band` 样式结构
- `apps/web/e2e/console.spec.ts`：阅读主路径 smoke
□ 将遵循命名约定：英文标识符 + 简体中文界面、日志与文档
□ 将遵循代码风格：根组件持有流转状态，详情页只消费回调和派生数据
□ 确认不重复造轮子，证明：已核对 `App.tsx`、`console-stage-view.tsx`、`daily-digest-view.tsx` 和已有动作带样式，本轮只复用并串接现有能力

### 已执行步骤

1. 复核当前交互链：
   - `App.tsx` 已持有 `activeView`、`selectedDigestId`、`memorySearchQuery`
   - `console-stage-view.tsx` 已具备向视图继续下传回调的结构
   - `daily-digest-view.tsx` 已拥有下一篇候选、主题、来源和正文底部落点
2. 扩展顶层流转回调：
   - 在 `App.tsx` 中新增 `handleOpenToday()` 和 `handleOpenSearch(query?)`
   - `handleOpenSearch()` 会同步切到 `search` 并写入 query，再立即触发一次搜索
3. 扩展舞台分发：
   - `console-stage-view.tsx` 新增 `onOpenToday`、`onOpenSearch` props
   - 将上述回调继续传入 `DailyDigestView`
4. 扩展归档详情页：
   - 基于当前选中文章索引计算下一篇归档候选
   - 在正文尾部新增 `读完下一步` 动作带
   - 提供 4 类动作：
     - 继续翻下一期 / 切回另一篇归档
     - 按主题继续检索
     - 按来源继续检索
     - 回到今日头版
5. 扩展样式：
   - 为报纸正文底部动作带补充 `digest-next-step-band` 样式
   - 补齐 cyberpunk 主题下的视觉覆盖
6. 扩展 E2E：
   - 归档页新增 `读完下一步` 和 `按主题继续检索` 可见性断言
   - 新增从归档页点击“按主题继续检索”并保留 query 的跳转用例
7. 执行 fresh 验证：
   - `corepack pnpm --filter @openclaw-mission-control/web typecheck`
   - `corepack pnpm exec playwright test apps/web/e2e/console.spec.ts`
   - `corepack pnpm typecheck`

### 编码后声明 - 阅读后流转

时间：2026-04-10 12:58:09 +0800

#### 1. 复用了以下既有组件

- `apps/web/src/App.tsx`：继续作为顶层流转控制中心
- `apps/web/src/views/console-stage-view.tsx`：继续承担正式产品回调下发
- `apps/web/src/views/daily-digest-view.tsx`：继续作为归档阅读详情，不新开第二个“阅读完成页”
- `apps/web/src/styles.css`：继续复用 `detail-action-band` 结构样式
- `apps/web/e2e/console.spec.ts`：继续复用主链路 smoke

#### 2. 遵循了以下项目约定

- 命名约定：英文标识符 + 简体中文文案/日志
- 代码风格：根状态驱动流转，不新增 context 或二级状态机
- 文件组织：改动集中在根组件、舞台、详情页、样式和 `.codex/`

#### 3. 对比了以下相似实现

- 相比原归档详情“看完正文后只能自己决定去哪”，本轮直接在正文尾部给出后续动作
- 相比只在顶栏放导航按钮，本轮动作更贴近阅读完成的真实时机
- 相比新开一个中转页，本轮直接复用已有根状态和搜索页，链路更短

#### 4. 未重复造轮子的证明

- 检查了 `App.tsx`、`console-stage-view.tsx`、`daily-digest-view.tsx`、`styles.css`、`console.spec.ts`
- 结论：本轮没有新增页面、接口或状态层，只在现有阅读流中增加更自然的后续动作
## 日报原帖归档协议与链路（2026-04-10 12:10:00 +0800）

### 任务

- 在 `myOpenclaw` 内填补“日报原帖引用协议”与服务端归档链路：引入多条原帖字段，兼容老归档并接入导入脚本。
- 严格限定写入范围为共享 schema、归档解析、导入脚本与服务端测试，配合已经在做的前端展示工作。

### 关键步骤

- 梳理共享 schema、服务端归档逻辑与导入脚本，确认 `sources` 现有契约与 Markdown 回退点。
- 设计 `originalPosts` 的结构：包括 `url`、可选 `title/sourceId/sourceLabel`、保证 Zod schema 兼容老数据。
- 在归档读取端：优先解析 frontmatter 新字段，缺失时提取 “原文线索/原帖链接/延伸阅读” 段落中的 Markdown 链接，避免重复。
- 导入脚本同步解析新字段并通过 API/mode 传入服务端写回归档，保证写回的 Markdown frontmatter 包含 `originalPosts`。
- 构造回归测试覆盖 frontmatter 读取、Markdown 回退、导入写回三大方向。

### 下一步

- 先扩展共享 schema，下沉到 `apps/server/src/daily-digest-archive.ts` 与 `scripts/import-daily-digest.mjs`。
- 增加 `apps/server/test/daily-digest-routes.test.ts` 的原帖字段回归，确保新的字段接口和旧 Markdown 兼容。
- 运行 `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/daily-digest-routes.test.ts` 验证回归。

## 日报生产链路修复（2026-04-11 11:08:00 +0800）

### 任务

- 修复 `openclaw -> myOpenclaw` 的 linux.do 晨报生产链路，阻止占位稿进入归档。
- 排查“现在拿到的数据不对”的根因，并处理当前错误归档。

### 环境与约束

- 当前会话未提供 `desktop-commander`、`context7`、`sequential-thinking`，改用本地脚本、测试和运行目录实证排查。
- 写入同时涉及当前仓库和 `/Users/ling/.openclaw/*` 运行目录；保持改动范围只围绕日报链路，不扩散到无关模块。

### 根因结论

1. `openclaw` 2026-04-11 的源稿仍使用旧简化合同，只含 `title/date/author/tags/draft` 等字段，不满足 `myOpenclaw` 导入契约。
2. `openclaw` 的弱校验脚本只检查“有 frontmatter、有链接、文件大于 100 字节”，占位内容也能过。
3. cron 任务提示词把导入命令写成了 `--mode inbox <file>`，与实际脚本参数顺序不一致；同时默认 `MISSION_CONTROL_HOME` 回退路径也指错了仓库位置。

### 已执行步骤

- 对比项目内 3 处相似实现：
  - `apps/server/src/daily-digest-archive.ts`
  - `scripts/import-daily-digest.mjs`
  - `/Users/ling/.openclaw/company/90_ops/scripts/validate_daily_digest_contract.mjs`
- 新增下游保护：
  - `scripts/import-daily-digest.mjs` 支持“文件路径放在参数最后”
  - `apps/server/src/daily-digest-archive.ts` 对导入路径增加章节完整性、引用数量、首页链接、占位文案和来源计数校验
- 新增 / 更新回归：
  - `scripts/import-daily-digest.test.mjs`
  - `apps/server/test/daily-digest-routes.test.ts`
  - `/Users/ling/.openclaw/company/90_ops/scripts/validate_daily_digest_contract.test.mjs`
  - `/Users/ling/.openclaw/company/90_ops/scripts/lib/runtime-paths.test.mjs`
- 修复上游链路：
  - 收紧 `validate_daily_digest_contract.mjs`
  - 更新 `runtime-paths.mjs` 的 `MISSION_CONTROL_HOME` 默认回退路径
  - 更新 `/Users/ling/.openclaw/cron/jobs.json` 中的日报任务提示词
  - 同步 `docs/superpowers/specs/2026-04-11-openclaw-linux-do-daily-digest-contract.md` 镜像
- 处置现网坏数据：
  - 将 `/Users/ling/.openclaw/mission-control/daily-digests/2026-04-11-linux-do-morning-paper.md` 移到 `failed` 目录，避免继续展示错误晨报

### 当前结果

- 新链路会拒绝：
  - 缺少 canonical frontmatter 的旧稿
  - 只有首页链接的假引用
  - 缺少必要章节的稿件
  - 仍含“等待爬取和整理”等占位文案的稿件
- 当前 2026-04-11 源稿被新校验直接拒绝，说明错误数据不会再次入档，直到上游重新生成合格稿件。
