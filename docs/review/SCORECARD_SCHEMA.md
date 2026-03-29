# Scorecard Schema v1

镜像源：

- `/Users/ling/.openclaw/workspace/review/SCORECARD_SCHEMA.md`

## 必须输出

- `scorecard.json`
- `verdict.md`

## scorecard 必需字段

- `review_id`
- `task_id`
- `lane`
- `review_level`
- `rubric_id`
- `artifact_refs`
- `hard_gates`
- `dimensions`
- `penalties`
- `totals`
- `verdict`
- `required_fixes`
- `nice_to_have`
- `reviewers`
- `reviewed_at`

## 系统要求

- `done` 必须有 scorecard
- L3 必须有 anti-slop 结果
- `REVISE / REJECT` 必须进入 Memory Hub

