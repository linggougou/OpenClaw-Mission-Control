# 评审标准文档集

这组文档是 `OpenClaw / Mission Control / Memory Hub` 共用的评审标准镜像。

修改本目录中的任何文档时，必须同步更新源目录：

- `/Users/ling/.openclaw/workspace/review/`

当前文档集包含：

- `JUDGE_HARNESS_IMPLEMENTATION_PLAN.md`
- `REVIEW_POLICY.md`
- `REVIEW_WORKFLOW_INTEGRATION.md`
- `BUILDER_RUBRIC.md`
- `REVENUE_RUBRIC.md`
- `OPS_RUBRIC.md`
- `FINANCE_RUBRIC.md`
- `ANTI_SLOP_PENALTIES.md`
- `SCORECARD_SCHEMA.md`
- `SCORECARD_WIRING_PLAN.md`

其中 `REVIEW_WORKFLOW_INTEGRATION.md` 定义外部五态任务状态机与内部 review 子阶段的映射关系。
其中 `SCORECARD_WIRING_PLAN.md` 定义 OpenClaw、Memory Hub 与 Mission Control 之间的最小 review 数据流边界。

## 当前实现范围

- 已落地：shared `review request / scorecard / verdict` contract
- 已落地：Memory Hub `review_records` canonical record 与 create/list/detail 路由
- 已落地：Mission Control server review-record proxy 与最小测试
- 未落地：OpenClaw 正式发射 review record
- 未落地：Mission Control web review surface
