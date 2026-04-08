# 项目上下文摘要（daily-digest-import）

生成时间：2026-04-09 00:40:07 +0800

## 1. 相似实现分析

- **实现 1**: `apps/server/src/daily-digest-archive.ts`
  - 模式：日报归档采用“Markdown 文件 + frontmatter + inbox 吸收 + 目录读取”的轻量归档模式。
  - 可复用：`resolveDigestArchiveDir()`、`resolveDigestInboxDir()`、`resolveDigestFailedDir()`、`parseFrontmatter()`、`parseArchiveFile()`、`parseInboxArchiveFile()`、`absorbDigestInbox()`、`listDailyDigestArchives()`、`readDailyDigestArchive()`。
  - 需注意：主链路已从直接 HTTP 导入扩展为“脚本投递 inbox -> 服务端按需吸收”。
- **实现 2**: `apps/server/src/routes/daily-digest-routes.ts`
  - 模式：Fastify 路由内直接做请求处理和 Zod 响应封装，失败时返回中文错误消息。
  - 可复用：`createRequestId()` 与 `DailyDigestArchive*ResponseSchema` 的响应包装方式。
  - 需注意：导入接口仍保留，但日常自动化已转为 inbox 路径，不应在这个路由里偷塞调度逻辑。
- **实现 3**: `apps/server/src/queue-task-write-model.ts`
  - 模式：服务端写模型采用 `mkdir + writeFile` 的直接文件落盘方式。
  - 可复用：写文件前保证目录存在、统一 UTF-8 写入、通过小函数做内容整形。
  - 需注意：日报归档仍应保持同样的本地文件写入思路，而不是额外引数据库。
- **实现 4**: `apps/server/test/daily-digest-routes.test.ts`
  - 模式：通过临时目录创建真实归档文件，然后对 Fastify 路由做端到端注入测试。
  - 可复用：日报测试已经同时覆盖“POST 导入 -> GET 读回”和“GET 列表时自动吸收 inbox”两条路径。
- **实现 5**: `scripts/import-daily-digest.mjs`
  - 模式：脚本默认将 frontmatter Markdown 校验后复制到 inbox，也可显式切回 HTTP。
  - 可复用：作为 `openclaw` 与 `myOpenclaw` 间的统一桥接入口。

## 2. 项目约定

- **命名约定**：英文标识符，中文错误提示与文档。
- **文件组织**：协议放 `packages/shared/src/index.ts`，服务端路由在 `apps/server/src/routes`，归档读写在 `apps/server/src/daily-digest-archive.ts`，测试在 `apps/server/test`，桥接脚本在 `scripts/`。
- **验证约定**：服务端通过 `tsx --test` 和 `tsc --noEmit` 验证；根仓通过 `corepack pnpm typecheck` 验证。
- **运行时约定**：`packages/shared` 的运行时导出来自 `dist/index.js`，因此修改共享 schema 后必须重新 `build`。
- **桥接约定**：生产默认使用 inbox 异步投递；HTTP 导入只作为调试与回填兜底。

## 3. 可复用组件清单

- `packages/shared/src/index.ts`：共享请求/响应 schema
- `apps/server/src/app/server-utils.ts`：`createRequestId()`
- `apps/server/src/daily-digest-archive.ts`：归档目录解析、吸收与读取逻辑
- `apps/server/src/routes/daily-digest-routes.ts`：日报路由注册
- `apps/server/test/daily-digest-routes.test.ts`：日报路由回归模式
- `scripts/import-daily-digest.mjs`：日报投递脚本

## 4. 测试策略

- **测试框架**：`node:test` + `tsx --test`
- **参考文件**：
  - `apps/server/test/daily-digest-routes.test.ts`
  - `apps/server/test/build-server.test.ts`
- **本轮新增覆盖**：
  - 成功导入日报后生成归档文件
  - 导入后的日报可通过详情路由读回
  - 非法导入请求返回 400
  - 列表读取时会自动吸收 inbox 中的新日报

## 5. 依赖和集成点

- **输入方**：`openclaw`
  - 生成完整日报结果并调用 `scripts/import-daily-digest.mjs --mode inbox`
- **消费方**：`myOpenclaw`
  - 先吸收 `~/.openclaw/exports/daily-digests/inbox`
  - 将结果写入归档目录
  - 通过既有日报列表/详情 API 供前端阅读
- **配置来源**：
  - `MISSION_CONTROL_DIGEST_ARCHIVE_PATH`
  - `MISSION_CONTROL_DIGEST_INBOX_PATH`
  - `MISSION_CONTROL_DIGEST_FAILED_PATH`
  - 默认 `~/.openclaw/mission-control/daily-digests`

## 6. 技术选型理由

- **选择完整结果导入而非原始抓取导入**：
  - 可以保持 `myOpenclaw` 只做归档和展示，不承担执行职责。
- **选择 Markdown + frontmatter 持久化**：
  - 与当前阅读页兼容，迁移成本最低，人工排查也方便。
- **选择脚本 + inbox 异步桥接而不是强制 HTTP 同步导入**：
  - 能解除在线耦合，让 `openclaw` 只管投递，`myOpenclaw` 只管消费。
- **选择保留导入 API 作为兜底**：
  - 方便历史回填、手动调试和异常补救，但不把它作为默认自动化路径。

## 7. 关键风险点

- **共享包构建**：如果忘记重新构建 `packages/shared`，服务端运行时会拿不到新导出。
- **来源计数持久化**：原只读实现无法保留 `sources.itemCount`，因此必须补可逆序列化。
- **职责漂移**：不能在导入接口里偷塞抓取、清洗或调度逻辑，否则会重新模糊 `openclaw` 与 `myOpenclaw` 边界。
- **坏文件堆积**：inbox 中若持续出现非法 frontmatter 文件，会进入 failed 目录，后续需补清理或人工处理策略。
