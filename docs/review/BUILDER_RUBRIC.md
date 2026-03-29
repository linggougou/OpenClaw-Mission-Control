# Builder Rubric v1

镜像源：

- `/Users/ling/.openclaw/workspace/review/BUILDER_RUBRIC.md`

## Hard Gates

- 相关 typecheck 通过
- 相关测试通过，或明确说明未跑原因与风险
- 产物与 brief 范围一致
- 无明显无关改动
- 必须给出：
  - 变更文件
  - 验证步骤
  - 已知风险

## 评分维度

- `Correctness`
- `Constraint Fit`
- `Simplicity`
- `Maintainability`
- `Verification Quality`
- `Handoff Quality`

## 关键维度

- `Correctness`
- `Constraint Fit`

## 默认通过标准

- Hard Gates 全通过
- 关键维度都 >= `4/5`
- 总评建议 >= `4.2/5`
- 无重大 `Anti-Slop` 惩罚

