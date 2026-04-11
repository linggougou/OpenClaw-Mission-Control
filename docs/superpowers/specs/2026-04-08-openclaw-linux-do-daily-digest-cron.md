# OpenClaw Linux.do 日报定时任务说明

## 任务目标

每天早上 08:00 生成一份面向个人晨读的 `linux.do` 日报源文件，使用仓库提供的投递脚本把它直接写入 `~/.openclaw/exports/daily-digests/inbox`，让 `myOpenclaw` 在任意时间吸收并归档。

## 角色边界

- 你是 `openclaw` 的定时任务执行体。
- 你负责抓取、筛选、总结、生成日报源文件，并调用投递脚本把文件拷贝到 `~/.openclaw/exports/daily-digests/inbox`（默认 `scripts/import-daily-digest.mjs --mode inbox`）。
- 你不负责修改 `myOpenclaw` 代码，也不负责创建新的调度器。
- `myOpenclaw` 只负责在未来任意时间读取 inbox、归档、提供阅读/检索/报纸 UI，因此不需要和 `openclaw` 同时在线。

## 固定输出位置

- 日报源文件目录：`/Users/ling/.openclaw/reports/daily-digests-src`
- 日报投递 inbox：`/Users/ling/.openclaw/exports/daily-digests/inbox`
- 文件名格式：`YYYY-MM-DD-linux-do-morning-paper.md`
- 投递脚本：`node /Users/ling/codeHome/myOpenclaw/scripts/import-daily-digest.mjs --mode inbox <日报文件绝对路径>`
- `myOpenclaw` 只在本地读取 `~/.openclaw/exports/daily-digests/inbox` 并归档，不主动调用 `openclaw`，也不依赖 HTTP 同步导入。

## 解耦说明

- `openclaw` 只负责生成源文件、清理旧文件，并把它放到 repository 约定的 inbox；任何后续的归档/展示都由 `myOpenclaw` 在自己的运行周期中吸收。
- 这条链路不依赖网络调用，避免两个项目必须同步在线，只要 `openclaw` 生成并投递，`myOpenclaw` 就会在下一次 API 请求或启动时自动读入并归档。
- 除了脚本手动调试，不要尝试让 `openclaw` 直接调用 `myOpenclaw` 的 HTTP 导入接口。

## 执行步骤

1. 抓取并阅读 `linux.do` 最近 24 小时内值得晨读的内容。
2. 优先筛选：
   - 工具与工作流实践
   - AI 编程、代理、自动化
   - 真实经验、踩坑、成本与效率讨论
3. 生成一份中文日报源文件，必须包含 frontmatter 和 Markdown 正文。
4. 使用投递脚本把日报文件放入 inbox。
5. 清理 `日报源文件目录` 下 7 天前的旧源文件，只保留最近 7 天。

## frontmatter 必填字段

```yaml
---
id: digest-2026-04-09-linux-do-morning-paper
slug: 2026-04-09-linux-do-morning-paper
title: Linux.do 晨报：今天的标题
summary: 120 字以内摘要
publishedAt: 2026-04-09T08:00:00.000+08:00
editionLabel: 2026.04.09 / 第 001 期
readingTimeMinutes: 6
sourceLabels: linux.do
keyTopics: 主题 A | 主题 B | 主题 C
dateline: 上海 · 周四晨报
sources: [{"id":"linux.do","label":"linux.do","itemCount":12}]
references: [{"id":"linux-do-topic-1","title":"帖子标题 1","url":"https://linux.do/t/123456","sourceId":"linux.do","sourceLabel":"linux.do"},{"id":"linux-do-topic-2","title":"帖子标题 2","url":"https://linux.do/t/234567","sourceId":"linux.do","sourceLabel":"linux.do"}]
---
```

说明：

- `sourceLabels` 用 `|` 分隔。
- `keyTopics` 用 `|` 分隔。
- `sources` 必须是一行 JSON。
- `references` 建议是一行 JSON，每一项都应给出真实原帖 URL。
- `readingTimeMinutes` 必须是正整数。
- `references` 用于 `myOpenclaw` 的结构化原文跳转展示；如果暂时无法提供，也至少要在 Markdown 的“原文线索”章节里写成 Markdown 链接。

## Markdown 正文结构

正文尽量采用下面结构：

```markdown
# Linux.do 晨报

> 上海 · 周四晨报

## 今日概览

用 1 到 2 段说明今天最值得读的整体信号。

## 头条

- 要点 1
- 要点 2
- 要点 3

## 分主题摘要

### 1. 主题名称

说明这类讨论为什么值得读。

### 2. 主题名称

说明这类讨论为什么值得读。

## 值得继续跟踪

- 线索 1
- 线索 2

## 原文线索

- [帖子标题或主题线索](https://linux.do/t/123456)
- [帖子标题或主题线索](https://linux.do/t/234567)
```

## 成功条件

- 成功生成源文件
- 成功执行投递脚本
- 投递脚本返回 `ok: true`
- inbox 中出现对应日报文件

## 失败处理

- 如果投递脚本失败，不要删除源文件。
- 明确输出失败原因。
- 不要伪造成功结果。
