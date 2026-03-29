# 架构评审与优化指南

更新时间：2026-03-29

## 1. 目的

这份文档用于给后续参与 `myOpenclaw / OpenClaw Mission Control` 的 agent 和开发者提供统一的架构判断。

它回答五件事：

- 当前项目的整体架构是什么
- 现阶段最关键的架构问题是什么
- 哪些问题要优先处理，哪些可以延后
- 后续开发应该遵守哪些边界
- 如果继续演进，建议的落地顺序是什么

这份文档不是 PRD，也不是实现计划。它更接近“当前架构结论 + 后续开发约束”。

对应的实施计划见：

- `docs/superpowers/plans/2026-03-29-architecture-optimization.md`

## 2. 当前总体判断

项目的大方向是对的。

当前仓库已经形成比较清晰的四块结构：

- `apps/web`：操作台前端
- `apps/server`：Mission Control BFF / 控制面后端
- `apps/memory-hub`：独立记忆平面服务
- `packages/shared`：共享契约与类型

从设计意图上看，项目已经建立了明确的三平面模型：

- `OpenClaw` = Runtime Plane
- `Memory Hub` = Memory Plane
- `Mission Control` = Control Plane

这个方向是值得继续坚持的。问题不在“顶层架构选错了”，而在“实现已经从高质量原型走到产品化边缘，但几个关键边界还没有正式落地”。

一句话总结：

> 当前最需要的不是继续堆功能，而是把控制面存储、读模型边界、契约治理和工程治理补齐，让系统从“能跑”进入“可持续演进”。

## 3. 当前系统快照

### 3.1 控制面

`apps/server` 目前负责：

- 对浏览器提供统一 API
- 聚合 OpenClaw runtime 数据
- 提供会话、审计、操作、配置变更、重启验证等能力
- 对接 Memory Hub
- 提供流式更新通道

这说明 `server` 已经是真正的控制面，不再是简单的占位服务。

### 3.2 记忆平面

`apps/memory-hub` 已经具备两种模式：

- `seed` provider
- `postgres` provider

这条线的方向是清楚的，说明记忆平面已经在向独立服务演化，而不是继续塞回 Mission Control。

### 3.3 前端

`apps/web` 已经从简单页面发展成多工作台控制台：

- command deck
- queue
- agents
- team console
- docs / memory
- sessions
- audit
- settings

但前端当前仍有较强的“单应用大组件”特征，离稳定的前端域模块边界还有距离。

### 3.4 契约层

`packages/shared` 已经在承担共享 schema / response contract / domain type 的角色。

这是对的，但当前它已经演化成单文件大合同仓库，且前端本地又重复维护了一套镜像类型，说明合同治理开始失焦。

## 4. 核心问题

以下问题按重要性排序。

### 4.1 控制面存储仍停留在文件级实现

这是当前最值得优先处理的问题。

设计文档已经明确把 `Mission Control` 的产品侧数据定义为控制面自有存储，并推荐 `SQLite`。但当前实现里，以下数据仍主要以 JSON / JSONL 文件形式保存在用户目录：

- settings
- approval rules / history
- audit events
- operations
- agent draft / revisions

这会带来几个直接问题：

- 并发写入时容易出现覆盖
- 查询和过滤能力弱
- 后续做历史追踪、聚合统计、分页会越来越重
- 数据模型和 API 模型很难分层
- 未来迁移成本会越来越高

当前状态可以支撑原型，但不适合作为长期控制面存储。

### 4.2 `apps/server/src/index.ts` 已经成为超级入口文件

`apps/server/src/index.ts` 当前承担了过多职责：

- 路由注册
- 请求解析与返回封装
- 审计写入
- 操作记录
- 配置变更编排
- Memory Hub 接入
- 流式接口
- settings 接口
- 队列与团队工作台接口

这类文件短期看起来推进快，长期会带来三个问题：

- 任何需求变更都会扩大修改半径
- 难以建立稳定的模块 owner
- 测试会越来越偏向“大而全”，而不是模块级验证

后续如果继续沿用这个结构，`server` 会越来越难拆。

### 4.3 工作流状态过度依赖文本推断

当前审批、阻塞、handoff、会话状态等语义，部分是通过会话文本、tool detail、summary 里的关键词推断出来的。

这在原型阶段很灵活，但从架构角度看有明显风险：

- prompt 或文案一改，业务状态判断就可能漂移
- 多语言 / 多模板 / 多 agent 风格下稳定性很差
- 很难做强一致的工作流状态机
- 前后端容易各自复刻一套规则

结论不是“不要推断”，而是：

> 推断可以保留为 fallback，但核心 workflow 状态必须逐步迁移到结构化事件上。

### 4.4 前后端重复推导同一业务语义

当前部分业务语义已经在后端读模型里推导过一次，但前端又在组件和 helper 里重新推导一次，例如：

- session approval state
- lane state
- blocked reason
- next action

这会带来两个典型问题：

- 列表与详情状态不一致
- 改规则时需要同时改两端，且容易漏

从架构上应坚持：

> 复杂运营语义尽量在后端读模型中收口，前端以展示和交互为主，不再重复推理。

### 4.5 契约层开始漂移

`packages/shared` 的目标应该是“唯一可信合同层”，但目前出现了两个信号：

- `shared/src/index.ts` 已经非常大
- `apps/web/src/console-types.ts` 维护了大量与 shared 重复的本地类型

这会导致：

- 接口字段调整后容易出现局部失配
- 同一领域概念在多个文件定义
- 共享模型和页面 view model 边界变模糊

后续需要把 shared 从“单文件大仓库”拆成按域分组的 contract 包或 contract 文件。

### 4.6 文档和实现开始漂移

当前设计文档质量其实不错，但部分关键描述与实际实现已经不完全一致，例如：

- 文档写 `SQLite`，实现还是文件存储
- 文档写 `WebSocket`，当前主要流式链路是 `SSE`
- 文档列出 `TanStack Router / Query / Zustand / Tailwind / shadcn`，但当前实现并未真正形成对应工程结构

如果不尽快对齐，文档会从“架构决策依据”退化成“历史设想记录”。

### 4.7 工程治理落后于系统复杂度

当前已有类型检查和部分测试，这很好。

但对于一个已经具备多应用、多读模型、多流式接口的 monorepo，当前工程治理仍然偏轻：

- 没有统一 lint / format 闭环
- 没有看到 CI workflow
- README 对当前实现阶段的描述偏旧
- workspace 开发依赖仍有“先 build shared 再 dev”的隐性约束

这些问题单独看不致命，但会放大上面所有架构问题。

## 5. 优先级建议

建议按以下顺序推进。

### P0：先稳定控制面基础设施

优先处理：

- 控制面正式数据层
- server 模块拆分
- shared 契约收敛

原因：

- 这是后续所有功能稳定演进的地基
- 不先做这一步，后续新增功能只会继续把临时结构做实

### P1：收口工作流与读模型边界

优先处理：

- 团队工作台状态计算收口到后端
- 审批 / blocker / restart verify 结构化事件化
- 前端减少重复推导

原因：

- 这会直接提升系统可解释性、一致性和可测试性

### P2：修正开发体验与工程治理

优先处理：

- monorepo 开发链路
- lint / format / CI
- docs 索引和状态同步

原因：

- 这一步不是最先做，但应该尽快补

### P3：继续功能扩展

包括但不限于：

- 更完整的团队工作台
- 更强的记忆 moderation
- 更强的运营指标与多环境能力

原因：

- 功能扩展应建立在前面三层相对稳定之后

## 6. 建议的落地路线

### 阶段一：控制面收口

目标：

- 把 Mission Control 从文件型原型升级为正式控制面

建议动作：

- 引入 `SQLite` 控制面存储
- 建立 `storage` / `repository` 层
- 将 settings、audit、operations、agent change store 收口到统一数据访问层
- 保留文件兼容迁移脚本，但不再让业务直接依赖 JSON 文件

### 阶段二：后端模块化

目标：

- 让 `server` 具备稳定模块边界

建议动作：

- 将 `index.ts` 拆分为 route plugin
- 按域拆成 `agents`、`sessions`、`memory`、`settings`、`operations`、`audit`、`team-workflow`、`streaming`
- 路由只负责协议，业务逻辑下沉到 service / read-model / repository

### 阶段三：读模型与事件层收口

目标：

- 把运营工作流从“文本猜测”升级为“结构化事件 + 可解释 fallback”

建议动作：

- 定义 workflow event contract
- 明确 approval、handoff、queue state、restart verify 的结构化事件
- 后端统一生成 team workflow read model
- 前端直接消费 read model，不重复推导复杂业务语义

### 阶段四：契约治理与前端边界整理

目标：

- 让 shared 成为真正的单一合同来源

建议动作：

- 将 `packages/shared/src/index.ts` 按域拆分
- 前端减少镜像 type，优先复用 shared contract
- 区分 API contract、domain model、view model
- 将超大页面逐步拆成 view + section + hook

### 阶段五：工程治理补齐

目标：

- 降低后续 agent 和人工协作成本

建议动作：

- 增加 lint / format
- 增加 CI
- 更新 README 文档索引
- 对技术文档中已失真的部分做同步修正

## 7. 给后续 Agent 的默认约束

除非用户明确要求，否则后续 agent 建议默认遵守以下规则。

### 7.1 不要继续扩大超级文件

尤其是：

- `apps/server/src/index.ts`
- `apps/web/src/App.tsx`
- `apps/web/src/views/team-console-view.tsx`
- `packages/shared/src/index.ts`

如果新功能必须修改这些文件，优先考虑先做小规模拆分，再接入功能。

### 7.2 不要新增前后端重复推导逻辑

如果某个业务语义已经在后端读模型中存在，前端应直接消费，不要再在 helper 或 view 内重算一遍。

### 7.3 不要继续把控制面状态写回零散 JSON 文件

短期兼容读取可以接受，但新增控制面能力时，应优先往正式数据层方向设计。

### 7.4 不要把 Memory Hub 的 canonical memory 塞回 Mission Control

继续坚持三平面边界：

- runtime truth 在 OpenClaw
- canonical memory 在 Memory Hub
- operator metadata / revisions / audit 在 Mission Control

### 7.5 文档变更要和实现状态保持同步

如果一个实现选择与当前技术文档不一致，应优先更新文档，而不是让漂移继续扩大。

## 8. 推荐后续任务清单

如果要继续推进架构优化，建议按以下顺序开工：

1. 写一份控制面存储迁移设计，明确 SQLite schema 和 repository 划分。
2. 拆分 `apps/server/src/index.ts`，先只做路由层拆分，不同时做业务重写。
3. 为 team workflow 定义结构化 event contract，减少审批 / blocker 的文本识别依赖。
4. 拆分 `packages/shared/src/index.ts`，建立按域组织的 shared contract。
5. 清理前端 `console-types` 与 shared 的重复定义。
6. 补 `lint + CI + docs sync` 基础治理。

## 9. 最终结论

这个项目现在最重要的判断是：

> 架构方向正确，但实现已经进入“必须补边界”的阶段。

继续增加功能不是不行，但从投入产出比看，接下来最值钱的工作是：

- 把控制面正式化
- 把读模型收口
- 把合同层收紧
- 把工程治理补上

谁先把这四件事做好，后面的功能开发速度和稳定性都会明显提升。
