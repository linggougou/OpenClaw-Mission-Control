# Team Console Builder 手工冒烟清单

这份清单用于验证当前主线是否已经达到“可以日常使用”的最低标准。

镜像文档：
- `/Users/ling/.openclaw/company/90_ops/sop/team-console-builder-smoke-checklist.md`

如果修改本文件中的步骤、通过标准或端口说明，需要同步更新镜像文档。

OpenClaw 侧现在已经提供更高一层的 operator 入口：
`/Users/ling/.openclaw/company/90_ops/scripts/team_console_builder_live_stack_bootstrap.mjs`

这个 bootstrap 会优先复用已在线服务，缺哪个就拉哪个；全部就绪后，再跑 API 预检和真实浏览器 smoke。

如果这轮需要把 `builder + ops` 一起过一遍，再使用矩阵入口：

```bash
/Users/ling/.openclaw/company/90_ops/scripts/team_console_multi_lane_live_smoke_matrix.mjs
```

它会先确保 live stack 就绪，再顺序跑两条 lane 的真实 browser smoke。

矩阵入口当前会把结果写到：

- `/Users/ling/.openclaw/workspace/runtime/team-console-live-stack/multi-lane-smoke/last-report.json`
- `/Users/ling/.openclaw/workspace/runtime/team-console-live-stack/multi-lane-smoke/last-report.md`

后续如果要做交接、复盘或 automation，优先读取这两份结果，而不是只看终端输出。
如果 Mission Control 已在线，也可以直接在 `Team Console` 顶部查看“最近 Smoke”卡，不必再进 shell。

它现在也支持 lifecycle 子命令：

```bash
/Users/ling/.openclaw/company/90_ops/scripts/team_console_builder_live_stack_bootstrap.mjs status
/Users/ling/.openclaw/company/90_ops/scripts/team_console_builder_live_stack_bootstrap.mjs stop
/Users/ling/.openclaw/company/90_ops/scripts/team_console_builder_live_stack_bootstrap.mjs cleanup
```

如果三套服务已经在线，再退回统一 wrapper：
`/Users/ling/.openclaw/company/90_ops/scripts/team_console_builder_live_browser_smoke.mjs`

这套入口现在不只支持 `builder`，也支持按 lane 复用，例如：

```bash
/Users/ling/.openclaw/company/90_ops/scripts/team_console_builder_live_stack_bootstrap.mjs start --lane ops
/Users/ling/.openclaw/company/90_ops/scripts/team_console_builder_live_browser_smoke.mjs --lane ops
```

当前已真实验证：

- `builder` 作为默认开发 lane
- `ops` 作为第二条 operator lane

MyOpenclaw 侧保留独立的 live browser smoke 入口：

```bash
corepack pnpm test:e2e:web:live
```

对应的 Playwright 配置是：

```bash
/Users/ling/codeHome/myOpenclaw/playwright.live.config.ts
```

这条 live 路径只连真实服务，不走 console-fixtures，也不会自动启动 webServer。

后续如果调整执行顺序、端口约定或诊断点，应继续复用本文件中的同一条路径，不要另起一套独立流程。

## 1. 目标

验证这一条关键路径是真正可用的：

- `OpenClaw queue truth -> Mission Control team console -> task detail -> Memory Hub health`

重点确认：

- `builder` lane 能在 team console 里看到真实 queue task
- lane queue task rail 能直接打开 task detail
- `active task / handoff / review backlog` 旧入口没有被新改动打坏
- Memory Hub 处于可解释状态，不是“页面能开但数据源断了”

## 2. 适用时机

在以下任一情况后执行一次：

- 刚改完 `team console`
- 刚改完 `queue task detail`
- 刚改完 `team workflow read model`
- 刚改完 `Memory Hub remote_hub` 联调
- 准备把当前版本拿来日常使用

## 3. 前置条件

- 本机 `Postgres` 已启动
- `openclaw_memory` 数据库已存在
- `Memory Hub` 可以用 `postgres` provider 启动
- `Mission Control server` 可以连到 `remote_hub`
- `OpenClaw` 队列目录里至少有一条真实的目标 lane 任务；默认是 `builder`，第二条已验证 lane 是 `ops`

## 4. 启动步骤

### 4.0 推荐执行顺序

当前主控脚本入口：

```bash
/Users/ling/.openclaw/company/90_ops/scripts/team_console_builder_live_stack_bootstrap.mjs
```

无论手工还是脚本执行，都按同一条路径跑：

1. 启动 Memory Hub
2. 启动 Mission Control server
3. 启动 Mission Control web
4. 先跑 API 预检
5. 再打开 Team Console 并检查目标 lane
6. 用 `/api/memory/health` 和 `/api/team/workflow/<lane>` 做最后诊断

### 4.1 启动 Memory Hub

在 `/Users/ling/codeHome/myOpenclaw` 下执行：

```bash
DATABASE_URL='postgresql://ling@127.0.0.1:5432/openclaw_memory' \
MEMORY_HUB_PROVIDER=postgres \
MEMORY_HUB_PORT=8788 \
corepack pnpm dev:memory-hub:postgres
```

通过标准：

- 终端显示服务已监听 `8788`
- 打开 `http://127.0.0.1:8788/healthz` 返回健康信息

失败时：

- 若 `8788` 被占用，换一个空闲端口，并在后续 server 启动时同步修改 `MEMORY_HUB_BASE_URL`
- 若数据库连接失败，先执行：

```bash
DATABASE_URL='postgresql://ling@127.0.0.1:5432/openclaw_memory' \
corepack pnpm db:memory-hub:bootstrap
```

### 4.2 启动 Mission Control server

在 `/Users/ling/codeHome/myOpenclaw` 下执行：

```bash
MISSION_CONTROL_MEMORY_PROVIDER=remote_hub \
MEMORY_HUB_BASE_URL='http://127.0.0.1:8788' \
PORT=4311 \
corepack pnpm dev:server:remote-hub
```

通过标准：

- 终端显示 server 已监听 `4311`
- 打开 `http://127.0.0.1:4311/api/memory/health`，返回中包含：
  - `providerMode: remote_hub`
  - `status: connected` 或至少 `partial`

失败时：

- 若 `4311` 被占用，改成空闲端口
- 若 `/api/memory/health` 返回 `not_connected`，先回头检查 `Memory Hub` 进程和 `MEMORY_HUB_BASE_URL`

### 4.3 启动 Mission Control web

在 `/Users/ling/codeHome/myOpenclaw` 下执行：

```bash
corepack pnpm dev:web
```

通过标准：

- Vite 正常启动
- 浏览器可打开 `http://127.0.0.1:5173`

### 4.4 跑 live browser smoke

优先在另一个终端里执行 bootstrap：

```bash
/Users/ling/.openclaw/company/90_ops/scripts/team_console_builder_live_stack_bootstrap.mjs
```

如果服务已经在线，只想单独跑 smoke，再执行 wrapper：

```bash
/Users/ling/.openclaw/company/90_ops/scripts/team_console_builder_live_browser_smoke.mjs
```

如果只是调试 Playwright live spec，再直接执行：

```bash
corepack pnpm test:e2e:web:live
```

补充的 lifecycle 语义：

- `status`：显示每个服务当前是否在线、端口是否被目标进程占用
- `stop`：停止识别到的目标服务进程链，而不是只杀监听端口
- `cleanup`：只在服务离线时清理 runtime 日志和状态文件

通过标准：

- Playwright 直接连 `http://127.0.0.1:5173`
- 不会自动起 webServer
- 测试会走真实 `Team Console -> <lane> -> task detail -> Docs & Memory`

## 5. 冒烟步骤

### 5.1 进入 Team Console

- 打开 `http://127.0.0.1:5173`
- 进入 `Team Console`
- 确认顶部已经出现“最近 Smoke”卡

通过标准：

- 页面能正常加载
- 左侧能看到多条 lane
- 目标 lane 可见
- live smoke 能直接连到真实页面，不依赖 console-fixtures
- “最近 Smoke”卡能显示最近完成时间，以及每条 lane 的通过/失败

失败时：

- 若页面空白，先看 web 终端和浏览器控制台
- 若 lane 为空，先看 server 是否连通，以及 `/api/team/workflow/<lane>` 是否返回对应 lane 数据
- 若 `/api/team/workflow/builder` 有数据但页面仍空，优先排查前端 drilldown 和 lane 渲染

### 5.2 打开目标 lane

- 点击目标 lane
- 确认页面右侧 drilldown 已切换到对应 lane

通过标准：

- 能看到 `Owner / State / Workspace / Role`
- 能看到当前 lane 的状态文案

### 5.3 检查 Lane Queue Task Rail

- 在 `Task detail` 区域上方找到 `Lane queue tasks`
- 确认至少能看到当前 lane 的 open queue tasks

通过标准：

- 显示 open task 数量
- 如果有 active task，能看到 `active task` 标识
- 每条任务至少能看到：
  - 标题
  - 路径
  - 状态
  - 更新时间

失败时：

- 若 rail 不显示，先确认当前 lane 是否真的有 open task
- 若只有 active task 但没有其他 open task，记为“数据正常但样本不足”，不直接判定失败

### 5.4 从 Rail 打开任务详情

- 点击 rail 中任意一条任务的 `打开任务详情`

通过标准：

- `Task detail` 面板切换到该任务
- 能看到：
  - `State history`
  - `Blocker`
  - `Handoff`
  - `Review notes`
  - `Closeout summary`

失败时：

- 若按钮能点但详情不刷新，记录为失败
- 若详情为空但任务文件本身有内容，记录为失败

### 5.5 回归旧入口

分别测试这些入口：

- `打开当前任务`
- `handoff task`
- `review backlog` 中的任务入口

通过标准：

- 三类入口仍然都能打开 task detail
- 打开的 detail 与当前 queue task 文件一致

失败时：

- 任一旧入口失效，都视为这轮回归失败

### 5.6 检查 Blocked / Review / Handoff 视图

在 `builder` lane 下依次点：

- `Blocked`
- `Handoff`
- `Review`

通过标准：

- `Blocked` 能显示 blocker / next action / queue task
- `Handoff` 能显示 recent handoff 和 audit trail
- `Review` 能显示 review backlog 或 reviewed history

### 5.7 检查 Docs and Memory

- 打开 `Docs and Memory`
- 检查 memory health 和 provider mode

通过标准：

- 能看到 `providerMode`
- `providerMode` 为 `remote_hub`
- `status` 不是 `not_connected`
- 能看到 `Memory Hub 在线` 或同等健康指示

失败时：

- 若 Team Console 正常但 Memory 断开，记为“工作流可用，记忆平面失败”

## 6. 通过标准

本轮手工冒烟只有在以下条件全部成立时才算通过：

- Team Console 可以正常打开并展示 lane
- `builder` lane 的 queue task rail 可见
- rail 中任务可以打开 detail
- `active task / handoff / review backlog` 旧入口都仍然可用
- `Docs and Memory` 显示 `remote_hub`
- 没有出现页面空白、按钮无响应、详情错位、接口明显 500

## 7. 失败记录模板

如果失败，按这个格式记录：

```md
## Smoke Failure

- step:
- expected:
- actual:
- affected lane:
- affected task:
- screenshot:
- logs:
- next action:
```

## 8. 完成后的收口动作

- 若通过：把结果写回当前 builder 任务的 `Review notes` 或 `Closeout`
- 若失败：把当前 builder 任务转回 `blocked` 或保留在 `review`
- 若只是样本不足：记录“链路通过，样本不足”，不强行判失败

## 9. 当前默认检查对象

当前默认用这类任务做手工冒烟最合适：

- `builder` lane 的真实 queue task
- 至少包含 `handoff` 或 `review notes`
- 最好还能覆盖一次 `blocked -> doing` 或 `review -> done`
