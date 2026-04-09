## 项目上下文摘要（myOpenclaw 功能收敛）

生成时间：2026-04-09 18:03:45 +0800

### 1. 相似实现分析

- **实现 1**: `apps/web/src/App.tsx`
  - 模式：由顶层 `activeView` 驱动主舞台分发，并在顶层统一管理日报归档列表、详情读取与跳转。
  - 可复用：`refreshDigestArchive()`、`handleOpenArchive()`、`activeDigestDetail` 派生逻辑。
  - 需注意：`today -> archive` 跳转依赖 `selectedDigestId` 与详情加载时序，空态判断必须基于当前选中期次而不是旧详情。
- **实现 2**: `apps/web/src/views/today-reading-view.tsx`
  - 模式：阅读首页采用“头版主栏 + 侧栏要点 + 最近归档”结构，按钮直接驱动 `onOpenArchive()` 与 `onSelectDigest()`。
  - 可复用：今日页已经复用日报详情数据，不需要额外请求或新状态。
  - 需注意：当前文案存在重复命名，`今日头版` 与 `查看归档` 都有多处重复，导致 E2E 严格定位不稳定，也让页面重点不够清晰。
- **实现 3**: `apps/web/src/views/daily-digest-view.tsx`
  - 模式：归档页左侧列表选择期次，右侧报纸正文渲染 markdown，采用 `selectedDigestId + selectedDigestDetail` 双态配合。
  - 可复用：`activeDigestDetail`、`parseMarkdown()`、归档 rail 结构。
  - 需注意：加载态当前仍使用 `selectedDigestDetail` 判断，切换期次时可能短暂落到“先选择一期”的错误空态。
- **实现 4**: `apps/web/src/console-shell.tsx`
  - 模式：壳层统一承载品牌、主导航、侧边摘要和顶栏动作。
  - 可复用：一级导航已经收敛为 `今日 / 归档 / 检索`，只需要继续清理旧控制台语义。
  - 需注意：侧栏文案仍沿用 `incidentCount/releaseCount/healthyCount` 旧运维数据命名，语义上需要改成阅读产品计数。
- **实现 5**: `apps/web/e2e/console.spec.ts`
  - 模式：使用日报 API mock 锁定“今日首页 / 归档 / 检索 / 系统入口”四条主链路。
  - 可复用：`setupConsole()` 已完整 mock 列表和详情接口，适合继续验证收敛重构。
  - 需注意：测试当前失败集中在选择器二义性，不是主功能缺失。

### 2. 项目约定

- **命名约定**: 代码标识符使用英文，界面文案、注释和文档使用简体中文。
- **文件组织**: 主产品壳层在 `apps/web/src`，规格在 `docs/superpowers/specs`，实施计划在 `docs/superpowers/plans`，过程留痕在 `.codex/`。
- **导入顺序**: 先第三方，再本地模块；类型导入与普通导入遵循现有 TS 写法。
- **代码风格**: React 函数组件 + 顶层状态汇聚 + 视图组件分发；CSS 使用集中式 `styles.css`。

### 3. 可复用组件清单

- `apps/web/src/App.tsx`: 日报归档读取、选中、跳转和顶栏状态逻辑
- `apps/web/src/views/daily-digest-view.tsx`: 报纸正文渲染和归档 rail
- `apps/web/src/views/today-reading-view.tsx`: 今日首页布局与交互入口
- `apps/web/src/console-shell.tsx`: 主导航与壳层摘要
- `apps/web/e2e/console.spec.ts`: 阅读中枢主路径 smoke 测试

### 4. 测试策略

- **测试框架**: Playwright + TypeScript；另有 `pnpm typecheck`
- **测试模式**: 以 E2E smoke 锁定“今日 / 归档 / 检索 / 接入与系统”主路径，再用 typecheck 保证编译完整
- **参考文件**: `apps/web/e2e/console.spec.ts`
- **覆盖要求**: 正常导航、今日页首屏可读、归档正文可打开、检索与弱化系统入口可达

### 5. 依赖和集成点

- **外部依赖**: React 19、Vite、Playwright
- **内部依赖**: `App.tsx` 通过 `getDailyDigestArchives()` 与 `getDailyDigestArchive()` 连接服务端日报接口
- **集成方式**: 顶层状态驱动子视图；今日页和检索页通过回调打开归档
- **配置来源**: `console-constants.ts` 控制导航与标题元信息，`styles.css` 控制视觉语义

### 6. 技术选型理由

- **为什么用这个方案**: 这轮目标是收敛职责而不是重写架构，继续复用现有单页应用与日报数据流成本最低、风险最小。
- **优势**: 能快速把主导航和阅读首页收拢到新定位，同时保留旧控制台代码供过渡期内部使用。
- **劣势和风险**: 旧视图仍在代码路径里，若空态、顶栏或壳层文案未彻底换语义，用户仍会感到产品重点分散。

### 7. 关键风险点

- **状态时序**: `today -> archive` 跳转时若详情尚未同步，空态容易误判。
- **选择器稳定性**: 重复文案会让 E2E 与可访问名称不稳定。
- **主线聚焦**: 壳层与错误提示若继续使用“控制台”措辞，会削弱“个人日报与知识中枢”的产品定位。
