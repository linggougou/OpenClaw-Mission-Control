## 项目上下文摘要（阅读后流转）

生成时间：2026-04-10 13:02:12 +0800

### 1. 相似实现分析

- **实现 1**: `apps/web/src/App.tsx`
  - 模式：根组件统一持有 `activeView`、`selectedDigestId` 和 `memorySearchQuery`，已经具备跨视图流转所需的全部状态。
  - 可复用：`setActiveView()`、`setSelectedDigestId()`、`handleMemorySearch()` 可以直接串出“归档 -> 检索 / 今日”的跳转。
  - 需注意：不要在详情页局部再造一套导航状态，流转必须回收进根组件。
- **实现 2**: `apps/web/src/views/console-stage-view.tsx`
  - 模式：所有正式产品视图都由顶层 props 驱动，适合把跨页动作以回调继续向下传。
  - 可复用：新增 `onOpenToday`、`onOpenSearch` 这类回调即可，不需要新增 context 或路由层。
  - 需注意：扩展 props 要保持单向流，不要让详情页直接依赖根组件实现细节。
- **实现 3**: `apps/web/src/views/daily-digest-view.tsx`
  - 模式：详情页已经拥有正文、导览、归档列表和主题/来源信息，是最适合承接“读完下一步”的位置。
  - 可复用：当前 detail 中已有 `keyTopics`、`sourceLabels`、`digestArchives`，足以推导下一篇和检索入口。
  - 需注意：动作区应放在正文尾部，符合用户读完后的自然视线流。
- **实现 4**: `apps/web/src/styles.css`
  - 模式：已有 `detail-action-band`、`detail-action-lead`、`detail-action-buttons` 可复用动作带样式。
  - 可复用：不需要新造一整套 CTA 容器，直接在报纸正文中复用现有动作带结构即可。
  - 需注意：仍需补 cyberpunk 主题下的样式一致性。

### 2. 项目约定

- **命名约定**: 英文标识符 + 简体中文界面文案、日志与文档。
- **文件组织**: 视图在 `apps/web/src/views`，根装配在 `apps/web/src/App.tsx`，样式在 `apps/web/src/styles.css`。
- **导入顺序**: 先第三方，再本地模块；类型导入沿用现有风格。
- **代码风格**: 顶层状态驱动流转，局部视图只做派生和分发，不扩展额外状态机。

### 3. 可复用组件清单

- `apps/web/src/App.tsx`: 顶层导航与搜索状态
- `apps/web/src/views/console-stage-view.tsx`: 正式舞台 props 分发
- `apps/web/src/views/daily-digest-view.tsx`: 归档详情正文与动作落点
- `apps/web/src/styles.css`: `detail-action-band` 系列样式
- `apps/web/e2e/console.spec.ts`: 阅读主路径 smoke

### 4. 测试策略

- **测试框架**: Playwright + TypeScript，辅以 `pnpm typecheck`
- **测试模式**: Web 类型检查 + 阅读主链路 E2E + 全仓类型检查
- **参考文件**: `apps/web/e2e/console.spec.ts`
- **覆盖要求**: 详情页动作区可见、点击后能跳到检索且保留主题查询、原有阅读链路不回归

### 5. 依赖和集成点

- **外部依赖**: React、Playwright
- **内部依赖**: `App.tsx` 顶层状态、`daily-digest-view.tsx` 派生数据、`styles.css` 动作带样式
- **集成方式**: 通过 props 回调串接视图流转，不新增 API 与数据协议
- **配置来源**: 无新增配置，完全在前端流转层完成

### 6. 技术选型理由

- **为什么用这个方案**: 用户读完日报后最需要的是低摩擦继续动作，而不是再理解导航结构。
- **优势**: 改动集中、体验收益直接、不会扩大数据层复杂度。
- **劣势和风险**: 如果动作过多会让底部区域变得拥挤，因此应聚焦 3-4 个最明确的后续动作。

### 7. 关键风险点

- **搜索联动**: 需要确保“按主题继续检索”会同步设置 query 并切到搜索页。
- **沉浸式稳定性**: 点击“继续翻下一期”时不能打断当前沉浸式阅读布局。
- **动作密度**: 详情页动作区要足够明确，但不能抢掉正文主导地位。
