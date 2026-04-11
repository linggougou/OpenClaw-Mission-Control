## 项目上下文摘要（日报原帖链接闭环）

生成时间：2026-04-10 10:20:00 +0800

### 1. 相似实现分析

- **实现 1**: [daily-digest-view.tsx](/Users/ling/codeHome/myOpenclaw/apps/web/src/views/daily-digest-view.tsx#L38)
  - 模式：正文 Markdown 轻量解析，`[label](url)` 会被渲染为外链。
  - 可复用：`renderInline()`、`parseMarkdown()`。
  - 需注意：当前只支持正文内联链接，没有结构化“原文线索”数据入口。
- **实现 2**: [daily-digest-archive.ts](/Users/ling/codeHome/myOpenclaw/apps/server/src/daily-digest-archive.ts#L156)
  - 模式：frontmatter + Markdown 正文双层归档，服务端负责读取、归一化和兜底。
  - 可复用：`parseFrontmatter()`、`parseArchiveFile()`、`buildArchiveFileContent()`、`parseSources()`。
  - 需注意：现有 `sources` 仅有来源聚合信息，不适合承载多个原帖跳转。
- **实现 3**: [import-daily-digest.mjs](/Users/ling/codeHome/myOpenclaw/scripts/import-daily-digest.mjs#L111)
  - 模式：脚本侧读取 frontmatter，构造 `digest` 负载后通过 inbox 或 HTTP 导入。
  - 可复用：`parseFrontmatter()`、`normalizeSources()`、`buildDigestPayload()`。
  - 需注意：导入脚本已具备扩充 frontmatter 字段的天然落点。
- **实现 4**: [daily-digest-routes.test.ts](/Users/ling/codeHome/myOpenclaw/apps/server/test/daily-digest-routes.test.ts#L9)
  - 模式：服务端用 `tsx --test` 做路由级回归，直接构造 Markdown 归档文件验证解析结果。
  - 可复用：临时 archive/inbox 目录、`app.inject()` 验证模式。
  - 需注意：适合补“frontmatter references”与“Markdown 回退提取”的双路径回归。
- **实现 5**: [console.spec.ts](/Users/ling/codeHome/myOpenclaw/apps/web/e2e/console.spec.ts#L66)
  - 模式：Web 端通过 Playwright mock API 数据，验证阅读流与跨页流转。
  - 可复用：`setupConsole()`、`digestDetail` fixture。
  - 需注意：适合补“原文跳转链接可见、可点、保留上下文”的 E2E。

### 2. 项目约定

- **命名约定**：代码标识符使用英文，界面文案、注释、文档使用简体中文。
- **文件组织**：
  - 共享契约：`packages/shared/src/index.ts`
  - 服务端归档：`apps/server/src/daily-digest-archive.ts`
  - 导入脚本：`scripts/import-daily-digest.mjs`
  - 阅读页：`apps/web/src/views/daily-digest-view.tsx`
- **导入顺序**：先三方包，再本地模块；类型导入跟随既有 TypeScript 风格。
- **代码风格**：React 函数组件 + hooks，Fastify 路由插件，Zod schema 做 I/O 契约。

### 3. 可复用组件清单

- `renderInline()`：把正文中的 Markdown 链接渲染成 `<a>`。
- `parseFrontmatter()`：读取归档文件的 frontmatter。
- `parseSources()`：服务端 / 脚本端都已有来源聚合信息兜底。
- `buildArchiveFileContent()`：把结构化字段写回 frontmatter。
- `setupConsole()`：Web E2E 中的日报 fixture 注入入口。

### 4. 测试策略

- **测试框架**：
  - 服务端：Node `test` + `tsx --test`
  - Web：Playwright
  - 类型：`tsc --noEmit`
- **测试模式**：
  - 服务端验证“frontmatter references 读写 + Markdown 回退提取”
  - Web 验证“原文链接展示与 href 正确”
  - 仓库级类型检查验证共享契约变更不破坏现有编译
- **参考文件**：
  - [daily-digest-routes.test.ts](/Users/ling/codeHome/myOpenclaw/apps/server/test/daily-digest-routes.test.ts)
  - [console.spec.ts](/Users/ling/codeHome/myOpenclaw/apps/web/e2e/console.spec.ts)

### 5. 依赖和集成点

- **外部依赖**：React、Fastify、Zod、Playwright。
- **内部依赖**：
  - Web 与 Server 都依赖 `@openclaw-mission-control/shared`
  - `scripts/import-daily-digest.mjs` 需要与 `DailyDigestArchiveDetailSchema` 对齐
- **集成方式**：
  - `openclaw` 未来通过 frontmatter / HTTP 导入 `references`
  - `myOpenclaw` 读取归档并在阅读页展示结构化原文入口
- **配置来源**：
  - 归档：`~/.openclaw/mission-control/daily-digests`
  - inbox：`~/.openclaw/exports/daily-digests/inbox`

### 6. 技术选型理由

- **为什么新增 detail 级 `references` 字段**：
  - `sources` 是来源聚合，不适合承载多个原帖 URL。
  - `references` 更符合“一个日报对应多条原文线索”的结构。
- **为什么保留 Markdown 链接回退提取**：
  - 可以兼容 `openclaw` 先只输出 Markdown 链接、暂未升级结构化字段的阶段。
- **为什么不直接把 URL 塞进 `source`**：
  - 一个来源往往对应多篇帖子，单一 `url` 会丢信息或制造歧义。

### 7. 关键风险点

- **并发问题**：shared schema 改动会同时影响 web、server、script，必须最后统一做类型检查。
- **边界条件**：
  - 老归档没有 `references`
  - Markdown 中存在普通链接但不属于“原文线索”
  - 同一条引用可能同时出现在 frontmatter 和 Markdown
- **性能瓶颈**：影响很小，仅在读取单篇日报详情时多做一次轻量解析。
- **安全考虑**：按现有产品约定，不新增额外安全控制；前端继续使用 `target="_blank"` + `rel="noreferrer"`。
