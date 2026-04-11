## 项目上下文摘要（阅读中枢 legacy 清理）

生成时间：2026-04-09 23:52:17 +0800

### 1. 相似实现分析

- **实现 1**: `apps/web/src/App.tsx`
  - 模式：根组件只保留 `today / archive / search / system` 四个正式视图，并统一装配日报归档与记忆检索状态。
  - 可复用：`ProductViewKey` 已经成为顶层唯一导航语义，`useMemoryConsole()` 仅由根组件消费。
  - 需注意：如果 hook 和类型文件继续保留旧控制台全集，根组件虽然变轻，但阅读产品边界仍会被历史类型污染。
- **实现 2**: `apps/web/src/views/console-stage-view.tsx`
  - 模式：正式产品舞台只分发 `TodayReadingView`、`DailyDigestView`、`SearchHubView`、`SystemHubView`。
  - 可复用：舞台 props 已经证明主产品只需要日报详情、归档列表和 memory 搜索/概览数据。
  - 需注意：任何只服务旧控制台的视图类型和 workflow 状态都不该继续留在主产品公共类型入口。
- **实现 3**: `apps/web/src/hooks/use-memory-console.ts`
  - 模式：当前 hook 仍残留 agent memory、promotion 审核等旧状态机，但正式产品只读取记忆概览、health、搜索查询与搜索结果。
  - 可复用：`loadMemoryOverview()`、`loadMemoryHealth()`、`runMemorySearch()` 这三条能力足以支撑当前产品。
  - 需注意：若继续保留未被消费的状态与 API 绑定，后续每次修改检索功能都要被旧能力拖累。
- **实现 4**: `apps/web/e2e/console.spec.ts`
  - 模式：E2E 只验证“今日 / 归档 / 检索 / 接入与系统”四条正式链路。
  - 可复用：本轮改动可以继续用现有 smoke 测试验证，不需要新增另一套测试入口。
  - 需注意：只要不破坏日报和 memory mock 流程，本轮删除 legacy 不应影响正式产品验证。

### 2. 项目约定

- **命名约定**: 标识符使用英文，文案、注释、日志与报告使用简体中文。
- **文件组织**: 正式产品代码集中在 `apps/web/src`，过程文档放在项目内 `.codex/`。
- **导入顺序**: 先第三方依赖，再本地模块；类型导入沿用现有 TypeScript 风格。
- **代码风格**: React 函数组件 + 顶层状态汇聚 + 视图分发；避免再引入平行数据层。

### 3. 可复用组件清单

- `apps/web/src/App.tsx`: 正式产品顶层状态装配
- `apps/web/src/views/console-stage-view.tsx`: 四视图舞台分发
- `apps/web/src/views/daily-digest-view.tsx`: 归档与正文沉浸式阅读
- `apps/web/src/views/search-hub-view.tsx`: 检索主界面
- `apps/web/e2e/console.spec.ts`: 正式产品 smoke 验证

### 4. 测试策略

- **测试框架**: Playwright + TypeScript，辅以 `pnpm typecheck`
- **测试模式**: 先做 web 类型检查，再跑阅读中枢 E2E，最后执行全仓类型检查
- **参考文件**: `apps/web/e2e/console.spec.ts`
- **覆盖要求**: 主导航可达、归档正文可读、检索入口可用、系统页可打开

### 5. 依赖和集成点

- **外部依赖**: React、Vite、Playwright
- **内部依赖**: `useMemoryConsole()` 连接 `api.ts` 中的 memory 接口；日报归档由 `App.tsx` 直接读取
- **集成方式**: 根组件统一持有状态，子视图通过 props 消费
- **配置来源**: `console-constants.ts` 控制正式导航与顶栏元信息

### 6. 技术选型理由

- **为什么用这个方案**: 当前最需要的是删掉无引用历史包袱，而不是继续造新抽象。直接收紧公共类型和 hook，能最快让代码与产品定位重新一致。
- **优势**: 删除面集中、验证路径稳定、不会影响当前已上线的阅读链路。
- **劣势和风险**: `console-types.ts` 仍需为 E2E 夹具保留少量 team workflow 类型，不能一次性删空。

### 7. 关键风险点

- **E2E 夹具依赖**: `apps/web/e2e/console-fixtures.ts` 仍从 `console-types.ts` 读取 team workflow 类型。
- **公共工具收缩**: `console-helpers.ts` 精简后，必须确认非 legacy 代码只依赖 `toneClassName()` 与 `formatDateTimeLabel()`。
- **删除边界**: `apps/web/src/legacy/README.md` 需要保留，用于说明 legacy 已下线而非重新接回主产品。
