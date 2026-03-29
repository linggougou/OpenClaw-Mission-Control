# Review Policy v1

本文件是镜像文档。标准以 `/Users/ling/.openclaw/workspace/review/REVIEW_POLICY.md` 为主。

## 核心原则

**生成者永远不能宣布自己过关。**

## 角色

- `Generator`: 负责产出，不拥有最终通过权
- `Verifier`: 只做硬检查
- `Strict Judge`: 负责质量评分
- `Anti-Slop Judge`: 负责 AI 痕迹惩罚
- `Chief Reviewer`: 负责最终裁决

## 统一规则

- 所有生成型 agent 都受本机制约束
- 子 agent 不能直接推进到 `done`
- 主 agent 不能跳过 judge
- 评审默认新会话、盲审、证据驱动
- 评审输出必须包含 `scorecard.json + verdict.md`
- 最终裁决只有：
  - `PASS`
  - `REVISE`
  - `REJECT`

## 任务分级

- `L1`: 草稿、低风险内部整理
- `L2`: 代码交付、内部文档、SOP、配置变更
- `L3`: 对外发布、高风险文本、关键生产改动

## 与状态机关系

外部保持：

- `inbox`
- `doing`
- `blocked`
- `review`
- `done`

内部 `review` 默认包含：

- `review.verifier`
- `review.judge`
- `review.chief`

