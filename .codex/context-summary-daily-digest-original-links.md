# 项目上下文摘要（日报原帖归档）

生成时间：2026-04-10 12:04:00 +0800

### 1. 相似实现分析

- **实现1**：`apps/server/src/daily-digest-archive.ts`（归档解析 + 写入）
  - 模式：先通过 `parseFrontmatter` 拆解 `---` 区块，再用 `parseSources`/`parseArchiveFile` 生成 `DailyDigestArchiveDetail`，写入时则用 `buildArchiveFileContent` 拼装 frontmatter。
  - 可复用：`parseFrontmatter`、`parseSources`、`parseArchiveFile`、`buildArchiveFileContent`、`importDailyDigestArchive` 等函数，可扩展以支持新的 frontmatter 字段与 Markdown 回退逻辑。
  - 需注意：目前 frontmatter 只包含 `sources`（id/label/itemCount），还没有原帖链接字段，Markdown 中的 “原文线索” 只是纯文本列表，不能直接拿来复用。
- **实现2**：`scripts/import-daily-digest.mjs`（脚本导入）
  - 模式：以 CLI 解析前置参数、读取 frontmatter、构建 payload，再根据模式复制文件到 inbox 或调用 fetch 导入接口。
  - 可复用：`parseFrontmatter`、`normalizeSources`、`buildDigestPayload` 负责封装 frontmatter 字段和校验流程，新的 `originalPosts` 解析可在此处扩展。
  - 需注意：`normalizeSources` 仅理解 `sources` JSON，而脚本没有解析自定义字段或 Markdown 链接的回退逻辑。
- **实现3**：`apps/server/test/daily-digest-routes.test.ts`（Fastify + node:test）
  - 模式：用 `mkdtemp`/`mkdir` 创建临时归档与 inbox，再通过 Fastify 实例注册 `registerDailyDigestRoutes`，以 `app.inject` 验证列表、详情、导入等路由行为。
  - 可复用：现有测试已经覆盖 `sourceLabels`、`sources`、`markdown` 与文件写入等契约，可在同一文件里追加 `originalPosts` 写入/读取/回退断言。
  - 需注意：目前断言只关注 `sources`，还没验证 `originalPosts` 字段或 Markdown “原文线索”/“原帖链接”链接提取。

### 2. 项目约定

- 命名：逻辑变量和 schema 统一使用英文标识，中文仅用于日志、注释与 UI 文案。
- 文件组织：`apps/server` 提供 Fastify API 和归档读写，`packages/shared` 保存共享 Zod schema，`scripts` 放置 CLI 脚本。
- 导入顺序：先导入 `node:` 内置模块，再导入第三方包，最后是 workspace 内部路径，例如 `@openclaw-mission-control/shared`。
- 代码风格：使用 `async/await`、Zod 校验 + Fastify 响应，脚本均采用 `node:fs/promises` 并手动处理 env 变量。

### 3. 可复用组件清单

- `apps/server/src/daily-digest-archive.ts`：`parseFrontmatter`、`parseSources`、`parseArchiveFile`、`buildArchiveFileContent`、`importDailyDigestArchive` 是读写前后端归档的核心逻辑，可复用扩展原帖字段。
- `scripts/import-daily-digest.mjs`：`buildDigestPayload` 为导入入口的校验关卡，可在此处引入 `originalPosts` 解析并把数据传给 API 或 inbox。
- `apps/server/src/routes/daily-digest-routes.ts`：路由注册使用的 `DailyDigestArchiveDetailResponseSchema` 等公共 schema，是对外暴露新字段的出口。
- `apps/server/test/daily-digest-routes.test.ts`：基于 `node:test` + Fastify 的典型流水线可复用作新字段的回归验证。

### 4. 测试策略

- **测试框架**：使用 `node:test`，结合 Fastify 实例、`mkdtemp` + `node:fs/promises` 精确控制文件系统状态。
- **测试模式**：覆盖归档列表 (`GET /api/daily-digests`)、详情 (`GET /api/daily-digests/:digestId`)、导入 (`POST /api/daily-digests/import`) 与 inbox 吸收，并确保 Markdown 回退逻辑能从 “原文线索”/“原帖链接”/“延伸阅读”提取链接。
- **参考文件**：`apps/server/test/daily-digest-routes.test.ts` 是本轮重点，需在其中再追加 frontmatter 新字段、Markdown 回退和导入写回的验证。
- **覆盖要求**：要验证新字段可在 frontmatter 被读取、缺失时从 Markdown 提取、导入后写回并在读取接口中返回。

### 5. 依赖和集成点

- **外部依赖**：`Zod`（声明与校验 schema）、`Fastify`（路由）、`node:fs/promises`/`node:path`/`node:os`（文件系统操作）。
- **内部依赖**：`@openclaw-mission-control/shared` 提供 `DailyDigestArchive` schema，`apps/server/src/daily-digest-archive.ts` 由路由直接消费。
- **集成方式**：归档目录由环境变量 `MISSION_CONTROL_DIGEST_ARCHIVE_PATH`/`MISSION_CONTROL_DIGEST_INBOX_PATH`/`MISSION_CONTROL_DIGEST_FAILED_PATH` 控制，脚本通过 `fetch` 或 `copyFile` 调用服务端。
- **配置来源**：导入脚本与服务端一致读取上述 env var，schema 不需额外配置。测试通过临时目录模拟这些路径。

### 6. 技术选型理由

- 前端与运维都熟悉的 Markdown + frontmatter 格式既便于人工编辑，也能直接扩展 `originalPosts` 字段，便于新能力渐进上线。
- Zod 成为共享 schema 的唯一来源，只要在 `packages/shared/src/index.ts` 添加字段，就能同时驱动路由响应、导入校验与测试。
- Fastify 继续作为服务端框架，可复用已有 `registerDailyDigestRoutes` 与 `createRequestId` 逻辑。
- 新字段不应取代旧的 `sources` 字段，以免影响现有导入链路，应该在保持兼容的前提下增加 `originalPosts`。

### 7. 关键风险点

- Markdown 中的“原文线索”、“原帖链接”、“延伸阅读”三种标题并不统一，需要用宽容但可控的解析策略，只提取 Markdown 链接并按 URL 去重。
- 将 `originalPosts` 序列化回 frontmatter 时，必须保证 JSON 字符串合法，避免 Zod 校验因语法错误直接抛 400。
- 既有归档短期内不会有新字段，需通过默认空数组兼容旧数据，同时在测试中验证旧 Markdown 仍能通过回退提取链接。
