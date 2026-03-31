# Scorecard Schema v1

> Mirror source: `/Users/ling/.openclaw/workspace/review/SCORECARD_SCHEMA.md`

## 目标

统一所有评审输出格式，便于：

- OpenClaw 状态机使用
- Memory Hub 存储
- Mission Control 展示

## 必须输出

每次评审至少输出：

- `scorecard.json`
- `verdict.md`

## V1 Wiring Notes

- `scorecard.json` 是单次 review 的 canonical structured record。
- `verdict.md` 是给人看的派生解释，不是主存储。
- `task_id` 用来把同一个任务的多次 review 串起来。
- `review_id` 必须在单次 review run 内唯一且稳定。
- `artifact_refs` 和 `evidence_refs` 应该指向稳定的文件路径或可解析 URI，不能只写口语化描述。
- `reviewers` 记录角色结论，不承担身份或作者归属的长期存储职责。
- `reviewed_at` 必须是带时区的 ISO 8601 时间。
- `REVISE / REJECT` 结果必须进入 Memory Hub，并在 Mission Control 中可被投影出来。
- `reviewers` 中每个角色至少要包含 `status` 与可选 `reason`，不能只依赖未定义的裸字符串。

## scorecard.json 结构

```json
{
  "review_id": "rev_20260329_001",
  "task_id": "TASK-2026-03-29-001",
  "lane": "builder",
  "review_level": "L2",
  "rubric_id": "builder.v1",
  "artifact_refs": [
    "/abs/path/file1.ts",
    "/abs/path/file2.md"
  ],
  "hard_gates": [
    {
      "id": "typecheck",
      "status": "pass",
      "evidence": "pnpm typecheck passed"
    }
  ],
  "dimensions": [
    {
      "id": "correctness",
      "score": 4,
      "max_score": 5,
      "reason": "核心目标已完成，但边界条件覆盖一般",
      "evidence_refs": ["/abs/path/file1.ts:42"]
    }
  ],
  "penalties": [
    {
      "id": "slop_overstructured",
      "severity": "medium",
      "deduction": 2,
      "reason": "结构过度工整但信息密度不足",
      "evidence_refs": ["/abs/path/file2.md:8"]
    }
  ],
  "totals": {
    "raw_score": 4,
    "penalty_total": 2,
    "final_score": 2
  },
  "verdict": "REVISE",
  "required_fixes": [
    "删除无必要抽象层",
    "补充边界条件验证"
  ],
  "nice_to_have": [
    "补一条更贴近用户视角的例子"
  ],
  "reviewers": {
    "verifier": {
      "status": "pass",
      "reason": "hard gates passed"
    },
    "strict_judge": {
      "status": "revise",
      "reason": "quality score below pass threshold"
    },
    "anti_slop_judge": {
      "status": "revise",
      "reason": "medium slop penalty applied"
    },
    "chief_reviewer": {
      "status": "revise",
      "reason": "return to doing with required fixes"
    }
  },
  "reviewed_at": "2026-03-29T10:00:00+08:00"
}
```

## 字段说明

### 基础字段

- `review_id`: 本次评审唯一 ID
- `task_id`: 对应任务 ID
- `lane`: 所属 lane
- `review_level`: `L1 / L2 / L3`
- `rubric_id`: 使用的 rubric 版本

### hard_gates

- `id`
- `status`: `pass / fail / skipped`
- `evidence`

### dimensions

- `id`
- `score`
- `max_score`
- `reason`
- `evidence_refs`

### penalties

- `id`
- `severity`: `light / medium / severe`
- `deduction`
- `reason`
- `evidence_refs`

### totals

- `raw_score`
- `penalty_total`
- `final_score`
- `final_score = raw_score - penalty_total`

### verdict

- `PASS`
- `REVISE`
- `REJECT`

### reviewers

记录每个评审角色的结论。

每个 reviewer 项至少包含：

- `status`: `pass / revise / reject / skipped`
- `reason`: 可选，说明该角色为什么给出该结论

## verdict.md 结构

建议固定四段：

- `结论`
- `为什么`
- `必须修改`
- `证据`

## 系统要求

- `done` 必须有 scorecard
- L3 必须有 anti-slop 结果
- `REVISE / REJECT` 必须进入 Memory Hub
- Mission Control 只消费投影，不把任务文件当作 review 的主数据源
