## 项目上下文摘要（日报生产链路修复）

生成时间：2026-04-11 11:08:00 +0800

### 1. 相似实现分析

- **实现1**: `/Users/ling/codeHome/A_OpenClaw/myOpenclaw/apps/server/src/daily-digest-archive.ts`
  - 模式：frontmatter 解析 + Markdown 回退提取 + inbox 吸收
  - 可复用：`parseArchiveFile()`、`extractReferencesFromMarkdown()`、`importDailyDigestArchive()`
  - 需注意：旧归档允许宽松读取，但 inbox/import 路径需要更严格的导入校验
- **实现2**: `/Users/ling/codeHome/A_OpenClaw/myOpenclaw/scripts/import-daily-digest.mjs`
  - 模式：本地文件 frontmatter -> digest payload -> inbox/http 投递
  - 可复用：`parseArgs()`、`buildDigestPayload()`
  - 需注意：原脚本要求“文件路径必须放第一位”，与 cron 提示词不一致
- **实现3**: `/Users/ling/.openclaw/company/90_ops/scripts/validate_daily_digest_contract.mjs`
  - 模式：校验 frontmatter 必填字段、自动从正文链接章节补写 `references`
  - 可复用：`normalizeReference()`、`extractReferencesFromMarkdown()`、`rewriteFrontmatterWithReferences()`
  - 需注意：需要补“章节完整性 / 引用数量 / 占位内容”校验，才能挡住假数据

### 2. 依赖与集成点

- **上游仓库**: `/Users/ling/.openclaw/workspace`
- **下游仓库**: `/Users/ling/codeHome/A_OpenClaw/myOpenclaw`
- **cron 配置**: `/Users/ling/.openclaw/cron/jobs.json`
- **归档目录**: `/Users/ling/.openclaw/mission-control/daily-digests`
- **inbox / failed**: `/Users/ling/.openclaw/exports/daily-digests/inbox`、`/Users/ling/.openclaw/exports/daily-digests/failed`

### 3. 关键发现

- 2026-04-11 源稿使用了旧的简化合同，仅包含 `title/date/author/references/tags/draft`，不满足 `myOpenclaw` 导入要求。
- `openclaw` 当前 cron 提示词把导入命令写成了 `--mode inbox <file>`，与实际脚本参数顺序不一致。
- 当前坏归档已经被移出归档目录，避免前端继续展示错误内容。

### 4. 测试策略

- `node --test /Users/ling/.openclaw/company/90_ops/scripts/validate_daily_digest_contract.test.mjs`
- `node --test /Users/ling/codeHome/A_OpenClaw/myOpenclaw/scripts/import-daily-digest.test.mjs`
- `corepack pnpm --filter @openclaw-mission-control/server exec tsx --test test/daily-digest-routes.test.ts`
- `corepack pnpm typecheck`

### 5. 剩余风险

- 当前 2026-04-11 的源稿仍保留在 `/Users/ling/.openclaw/workspace/reports/daily-digests-src/2026-04-11-linux-do-morning-paper.md`，但会被新校验拒绝；需要按新合同手工或自动重新生成后再导入。
- 本轮修的是生产链路和坏数据拦截，不是内容生成器本身；下一次 cron 运行才会自然产出新格式稿件。
