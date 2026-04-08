# 项目上下文摘要（openclaw-cron-bridge）

生成时间：2026-04-09 00:40:07 +0800

## 1. 相似实现分析

- **实现 1**: `apps/server/src/openclaw-chat.ts`
  - 模式：`myOpenclaw` 已经通过 `openclaw gateway call` 与 `openclaw` CLI 通信。
  - 可复用：说明本机 `openclaw` 网关可用，后续 cron 任务不需要再造执行通道。
  - 需注意：`myOpenclaw` 不应替代 `openclaw` 执行，只负责消费结果。
- **实现 2**: `/Users/ling/.openclaw/cron/jobs.json` 现有任务
  - 模式：已有 cron job 使用 `agentTurn + isolated session + lightContext` 执行报告类任务。
  - 可复用：日报任务可沿用同样的 scheduler 结构，不必再造调度器。
  - 需注意：默认 delivery 会尝试对外 announce；未配置 channel 时会导致 run 标记为 error。
- **实现 3**: `apps/server/src/daily-digest-archive.ts`
  - 模式：服务端会先 `absorbDigestInbox()`，把 inbox 中的日报 Markdown 吸收进归档目录，再继续读取列表/详情。
  - 可复用：`resolveDigestInboxDir()`、`resolveDigestFailedDir()`、`parseInboxArchiveFile()`、`moveInboxFileToFailed()`、`absorbDigestInbox()`。
  - 需注意：主链路已经从 HTTP 同步导入切换为 inbox 异步吸收，server 不需要在 08:00 与 `openclaw` 同时在线。
- **实现 4**: `scripts/import-daily-digest.mjs`
  - 模式：脚本默认 `--mode inbox`，会校验 frontmatter 后把文件复制到 inbox。
  - 可复用：保留 `--mode http` 作为调试/回填兜底，但不作为生产默认路径。
  - 需注意：桥接格式是 frontmatter Markdown，而不是让 agent 直接手写 HTTP JSON。
- **实现 5**: `openclaw cron` CLI
  - 模式：支持 `add/edit/run/runs/status`，并允许 `agentTurn`、`toolsAllow`、`sessionTarget`、`tz` 等配置。
  - 可复用：可以直接创建“每天 08:00 的日报任务”，并用 `cron run` 手动验证。

## 2. 项目约定

- **职责边界**：
  - `openclaw` 负责定时、抓取、总结、执行
  - `myOpenclaw` 负责接收结果、归档、阅读和展示
- **调度约定**：优先使用 `openclaw` 自带 `cron`，不在 `myOpenclaw` 内部增加 cron 服务。
- **桥接约定**：默认桥接格式是 `inbox/frontmatter Markdown`，不是 HTTP 同步请求。
- **交付模式**：后台任务应使用 `delivery.mode = none`，避免未配置聊天 channel 时误报失败。

## 3. 可复用组件清单

- `scripts/import-daily-digest.mjs`：frontmatter Markdown -> inbox 投递脚本
- `docs/superpowers/specs/2026-04-08-openclaw-linux-do-daily-digest-cron.md`：日报任务提示词说明
- `apps/server/src/routes/daily-digest-routes.ts`：导入与读取路由
- `apps/server/test/daily-digest-routes.test.ts`：覆盖 inbox 自动吸收回归
- `/Users/ling/.openclaw/cron/jobs.json`：`openclaw` cron 持久化配置

## 4. 测试策略

- **命令级验证**：
  - `openclaw cron add`
  - `openclaw cron edit`
  - `openclaw cron run`
  - `openclaw cron runs`
- **接口级验证**：
  - `node scripts/import-daily-digest.mjs --mode inbox <file>`
  - `curl http://127.0.0.1:4311/api/daily-digests`
  - `curl http://127.0.0.1:4311/api/daily-digests/<slug>`
- **真实链路验证**：
  - 观察 inbox 是否出现 `2026-04-09-linux-do-morning-paper.md`
  - 启动 server 后访问列表接口，确认 inbox 被吸收、archive 更新时间刷新

## 5. 依赖和集成点

- **OpenClaw CLI**：本机已安装 `openclaw 2026.4.5`
- **Gateway**：`ws://127.0.0.1:18789`
- **Mission Control server**：只在读取/归档时运行，不承担定时任务执行
- **日报源文件目录**：`/Users/ling/.openclaw/reports/daily-digests-src`
- **日报 inbox**：`/Users/ling/.openclaw/exports/daily-digests/inbox`
- **日报 failed**：`/Users/ling/.openclaw/exports/daily-digests/failed`
- **归档目录**：`/Users/ling/.openclaw/mission-control/daily-digests`

## 6. 技术选型理由

- **选择 OpenClaw 原生 cron**：
  - 与用户要求一致，调度和执行都留在 `openclaw`。
- **选择 frontmatter Markdown + inbox 作为桥接格式**：
  - 方便 agent 生成、人工排查和脚本导入。
- **选择 inbox 异步吸收而不是 HTTP 同步导入**：
  - 解除 `openclaw` 和 `myOpenclaw` 的在线耦合，更符合“执行层”和“消费层”边界。
- **选择 delivery.mode=none**：
  - 当前环境没有配置聊天 channel，后台任务不应因摘要投递失败而污染执行结果。

## 7. 关键风险点

- **外部站点可访问性**：`linux.do` 内容抓取受网络和页面结构影响。
- **重复 slug 覆盖**：如果同一期日报重复投递，archive 文件会被后一次吸收覆盖，需接受“同 slug 最新内容生效”。
- **无效文件处理**：frontmatter 缺失或字段非法的 inbox 文件会进入 failed 目录，需要后续人工排查。
- **任务输出波动**：agent 抓取摘要结果会随社区热点变化，需接受内容非确定性。
