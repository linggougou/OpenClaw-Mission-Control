# Review Workflow Integration

## 目的

这份文档定义 `review plane` 如何挂接到现有的五态任务状态机。

核心约束只有两个：

- 外部队列状态保持不变，仍然只有 `inbox / doing / blocked / review / done`
- `review` 内部可以再细分为多个评审子阶段，但这些子阶段不新增外部状态

## 外部状态与内部评审平面

外部状态机只负责任务流转边界：

- `doing` 代表任务主体仍在产出
- `review` 代表任务主体已完成，进入内部评审平面
- `done` 代表评审通过并收口

进入 `review` 后，评审平面按顺序运行以下内部子阶段：

1. `review.verifier`
2. `review.strict_judge`
3. `review.anti_slop_judge`，仅在需要时启用
4. `review.chief_reviewer`

这些子阶段都属于同一个外部 `review` 状态，不会在任务队列里拆成独立文件夹或独立状态值。

## 子阶段职责

### `review.verifier`

- 只做硬检查
- 核对任务 brief、交付物、验证记录和必要证据是否齐全
- 判断是否存在任何硬门槛失败
- 不负责给“好不好”的主观结论

### `review.strict_judge`

- 依据对应 lane 的 rubric 做质量评分
- 必须给出扣分理由和证据
- 只评价质量是否达到可接受门槛，不替代 verifier

### `review.anti_slop_judge`

- 只在 `L3` 路径或明确要求时启用
- 专门识别模板化、低信息密度、空洞表达和其他明显 slop 信号
- 不负责功能正确性，也不替代 strict judge

### `review.chief_reviewer`

- 汇总 verifier、strict judge、anti-slop judge 的结果
- 统一输出最终 verdict
- 负责把 `PASS / REVISE / REJECT` 映射回任务流转决策

## 任务级别与评审路径

### `L1`

- 默认路径：`review.verifier` 可选，之后由 `review.chief_reviewer` 收口
- 适用对象：草稿、brainstorm、一次性内部摘要、低风险整理
- 如果任务没有可验证的硬门槛，chief reviewer 可以基于最小证据直接裁决

### `L2`

- 默认路径：`review.verifier -> review.strict_judge -> review.chief_reviewer`
- 适用对象：代码交付、配置变更、内部方案文档、SOP、可复用资产
- 这是默认的正式 review 路径

### `L3`

- 默认路径：`review.verifier -> review.strict_judge -> review.anti_slop_judge -> review.chief_reviewer`
- 适用对象：对外发布内容、自动发布内容、高风险财务文本、重要运营承诺、关键生产改动
- 任何存在明显品牌、资金、客户承诺或生产风险的任务，都应进入这条路径

## Verdict 规则

### `PASS`

只有同时满足以下条件时才可 `PASS`：

- verifier 的硬门槛全部通过
- 所有必需的 judge 角色都给出通过结果
- 发现的问题都不构成必须回退的缺陷
- chief reviewer 明确同意收口

`PASS` 的外部动作：

- `review -> done`

### `REVISE`

出现以下情况时使用 `REVISE`：

- 交付方向是对的，但存在可修复缺陷
- 硬门槛没有完全失败，但需要补证据、补验证或补内容
- judge 认为结果不够稳定，但仍适合继续在原任务上修正

`REVISE` 的外部动作：

- `review -> doing`

### `REJECT`

出现以下情况时使用 `REJECT`：

- 硬门槛失败且不适合继续在当前任务上修补
- 任务方向错误、范围错误或风险过高
- 需要重新定题、重新拆分，或升级人工决策

`REJECT` 的外部动作：

- 默认 `review -> blocked`，当需要外部审批、重定范围或人工决策时
- 否则可 `review -> doing`，前提是只需要明确重做而不需要外部输入

## 返工边界

`REVISE` 和 `REJECT` 都不允许直接进入 `done`。

`review.chief_reviewer` 必须明确说明：

- 哪个子阶段给出的结论触发了回退
- 需要补什么证据或修什么问题
- 任务应该回到 `doing` 还是 `blocked`

## 与 scorecard 的关系

评审平面输出仍然遵守现有的 scorecard contract：

- verifier 负责 hard gates
- strict judge 负责质量评分
- anti-slop judge 负责 slop penalties
- chief reviewer 负责最终 verdict

这份集成文档只定义流程，不改 scorecard 结构本身。

## 不变项

- 不新增外部 queue state
- 不把内部评审子阶段映射成独立任务文件夹
- 不允许 generator 自评后直接宣布通过
- 不允许跳过 required reviewer
- 不允许只给结论不给证据

