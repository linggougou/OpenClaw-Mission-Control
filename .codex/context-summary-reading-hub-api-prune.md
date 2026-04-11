## 项目上下文摘要（阅读中枢 API 收瘦）

生成时间：2026-04-10 00:08:30 +0800

### 1. 相似实现分析

- **实现 1**: `apps/web/src/App.tsx`
  - 模式：根组件只通过 `getDailyDigestArchives()` 和 `getDailyDigestArchive()` 读取日报归档列表与详情。
  - 可复用：日报数据链路已经稳定，不需要再保留与控制台运维相关的 API 出口。
  - 需注意：归档刷新和详情切换都依赖这两个函数的返回结构保持不变。
- **实现 2**: `apps/web/src/hooks/use-memory-console.ts`
  - 模式：当前 hook 只调用 `getMemoryOverview()`、`getMemoryHealth()` 和 `searchMemory()`。
  - 可复用：memory 侧只剩概览、health 和搜索三条能力，`api.ts` 只需支撑这三个入口。
  - 需注意：`searchMemory()` 仍依赖 query string 拼接，因此 `buildQueryString()` 需要保留。
- **实现 3**: `apps/web/e2e/console.spec.ts`
  - 模式：阅读主路径 smoke 只覆盖日报接口和 memory 检索相关页面可达性。
  - 可复用：现有 E2E 足以验证 `api.ts` 收瘦不会破坏当前正式产品。
  - 需注意：虽然 E2E 没有直接断言 `api.ts` 文件内容，但会验证根组件与 hook 的真实读数链路。
- **实现 4**: `apps/web/src/api.ts`
  - 模式：此前文件同时承载旧控制台所有 API 门面，包含 team、queue、settings、session、agent、promotion 等大段已无调用的封装。
  - 可复用：`fetchJson()` 的错误处理和 schema 校验逻辑仍然适合正式产品继续复用。
  - 需注意：如果不按真实引用链裁剪，后续每次修改都会被旧控制台 schema 噪音干扰。

### 2. 项目约定

- **命名约定**: 标识符使用英文，文案和文档使用简体中文。
- **文件组织**: 正式产品主路径代码集中在 `apps/web/src`，过程留痕写入 `.codex/`。
- **导入顺序**: 先第三方依赖，再本地模块；同类 schema 保持集中导入。
- **代码风格**: 复用统一的 `fetchJson()` 数据入口，避免重复请求模板。

### 3. 可复用组件清单

- `apps/web/src/api.ts`: `fetchJson()` 与 `buildQueryString()`
- `apps/web/src/App.tsx`: 日报归档调用方
- `apps/web/src/hooks/use-memory-console.ts`: memory 调用方
- `apps/web/e2e/console.spec.ts`: 阅读中枢 smoke 验证

### 4. 测试策略

- **测试框架**: Playwright + TypeScript，辅以 `pnpm typecheck`
- **测试模式**: Web 类型检查 + 阅读主路径 E2E + 全仓类型检查
- **参考文件**: `apps/web/e2e/console.spec.ts`
- **覆盖要求**: 日报归档读取、归档详情切换、检索入口、系统页接线状态

### 5. 依赖和集成点

- **外部依赖**: `@openclaw-mission-control/shared` 响应 schema、`zod`
- **内部依赖**: `App.tsx` 与 `use-memory-console.ts`
- **集成方式**: 所有请求通过 `fetchJson()` 统一走 schema parse
- **配置来源**: 无额外配置，纯前端 API 门面裁剪

### 6. 技术选型理由

- **为什么用这个方案**: `api.ts` 现在的职责应该反映正式产品范围，而不是继续充当已下线控制台的全集出口。
- **优势**: 导入更少、阅读成本更低、后续改日报与检索链路更专注。
- **劣势和风险**: 这是破坏性裁剪，如果后续又想恢复旧控制台，只能从 Git 历史恢复对应 API 门面。

### 7. 关键风险点

- **引用漏删**: 必须先确认 `api.ts` 当前真实调用方只剩正式产品主链路。
- **schema 边界**: 裁剪后仍需保留日报和 memory 搜索相关 schema 导入。
- **验证充分性**: 必须跑 fresh 类型检查和 E2E，不能仅凭 `rg` 结果判断安全。
