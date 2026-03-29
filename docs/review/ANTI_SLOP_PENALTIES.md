# Anti-Slop Penalty Table v1

镜像源：

- `/Users/ling/.openclaw/workspace/review/ANTI_SLOP_PENALTIES.md`

## 分级

- 轻度 `-1`
- 中度 `-2`
- 重度 `-3`

## 自动不通过规则

- 任一重度 penalty，L3 不得 `PASS`
- 两个及以上中度 penalty，不得 `PASS`
- 出现“低信息密度 + 模板腔 + 无证据结论”组合时，可直接 `REJECT`

## 核心要求

所有 penalty 必须带证据，不允许只说“很像 AI”。

