# 日报结果导入设计

## 目标

把 `myOpenclaw` 的职责收敛为“接收 `openclaw` 已生成的日报结果并归档展示”，不承担抓取、调度和摘要执行，也不要求与 `openclaw` 同时在线。

## 职责边界

- `openclaw`
  - 生成并执行自己的定时任务
  - 抓取来源内容
  - 清洗、筛选、汇总并生成最终日报 Markdown
  - 调用仓库脚本将 Markdown 写入 `~/.openclaw/exports/daily-digests/inbox`
- `myOpenclaw`
  - 定期或按需读取 inbox
  - 将结果写入本地归档目录
  - 提供归档列表、详情读取、阅读 UI 与后续检索能力

## 主协议与解耦

默认桥接协议是“frontmatter Markdown 文件 + inbox 目录”：

1. `openclaw` 输出日报源文件到 `~/.openclaw/reports/daily-digests-src`
2. 调用 `node /Users/ling/codeHome/myOpenclaw/scripts/import-daily-digest.mjs --mode inbox <日报文件绝对路径>`
3. 脚本将文件复制到 `~/.openclaw/exports/daily-digests/inbox`
4. `myOpenclaw` 在读取日报列表或详情前自动吸收 inbox，并写入 `~/.openclaw/mission-control/daily-digests`

`myOpenclaw` 只提供：

- `POST /api/daily-digests/import`

请求体：

```json
{
  "digest": {
    "id": "digest-2026-04-09",
    "slug": "linux-do-morning-paper",
    "title": "4 月 9 日晨报",
    "summary": "今天聚焦工作流编排与归档协议。",
    "publishedAt": "2026-04-09T08:00:00.000+08:00",
    "editionLabel": "2026.04.09 / 第 002 期",
    "readingTimeMinutes": 7,
    "sourceLabels": ["linux.do", "github"],
    "keyTopics": ["工作流", "归档协议"],
    "dateline": "上海 · 周四晨报",
    "sources": [
      {
        "id": "linux.do",
        "label": "linux.do",
        "itemCount": 16
      },
      {
        "id": "github",
        "label": "GitHub",
        "itemCount": 4
      }
    ],
    "references": [
      {
        "id": "linux-do-ccg-v1755",
        "title": "【开源】CCG v1.7.55：Claude Code 编排三 CLI 协作",
        "url": "https://linux.do/t/123456",
        "sourceId": "linux.do",
        "sourceLabel": "linux.do"
      },
      {
        "id": "github-auto-dev",
        "title": "让 AI 24 小时自动写代码：开源工具 autodev",
        "url": "https://github.com/example/autodev",
        "sourceId": "github",
        "sourceLabel": "GitHub"
      }
    ],
    "markdown": "# 4 月 9 日晨报\n\n## 今日概览\n\n- 第一条\n- 第二条\n"
  }
}
```

成功响应：

```json
{
  "ok": true,
  "requestId": "daily_digest_import_xxx",
  "data": {
    "digestId": "digest-2026-04-09",
    "slug": "linux-do-morning-paper",
    "archiveFile": "linux-do-morning-paper.md",
    "storedAt": "2026-04-08T15:00:00.000Z"
  }
}
```

> 生产链路应只由 `openclaw` 写入 inbox，HTTP 接口保留作为调试/回填手段，不作为日常自动化路径。这保证 `myOpenclaw` 不依赖 `openclaw` 在线状态，任何时候都可以吸收已有的 inbox 文件。

## 归档格式

- 归档目录仍使用 `MISSION_CONTROL_DIGEST_ARCHIVE_PATH`
- 默认目录：`~/.openclaw/mission-control/daily-digests`
- inbox 目录默认：`~/.openclaw/exports/daily-digests/inbox`
- failed 目录默认：`~/.openclaw/exports/daily-digests/failed`
- 每期日报落为一个 Markdown 文件
- 元数据放在 frontmatter 中
- `sources` 以单行 JSON 持久化，确保来源计数可完整读回
- `references` 以单行 JSON 持久化，承载“一个日报对应多条原帖链接”的结构化跳转线索
- inbox 文件吸收失败时移动到 failed 目录，避免阻塞后续日报处理

## 原帖跳转协议补充

- `references` 是 detail 级字段，不放入列表项。
- `references` 每一项建议包含：
  - `id`：稳定标识
  - `title`：原帖标题
  - `url`：可直接跳转的原帖链接
  - `sourceId` / `sourceLabel`：可选，用于和 `sources` 聚合信息建立映射
- 如果 `openclaw` 还没升级到输出 `references`，至少应在 Markdown 的 `## 原文线索` 或 `## 原帖链接` 小节中写出 `- [标题](url)`，这样 `myOpenclaw` 可以做兼容提取。

## 设计取舍

### 方案 A：`openclaw` 投递 inbox，`myOpenclaw` 异步吸收

- 优点：边界最干净，两个项目不需要同时在线，排障也最直观
- 缺点：`openclaw` 侧必须保证结果字段完整，`myOpenclaw` 侧需要处理吸收失败
- 结论：采用

### 方案 B：`openclaw` 直接 HTTP 调用 `myOpenclaw`

- 优点：看上去链路更短
- 缺点：会把两个项目绑成同步在线关系，定时执行时机和消费时机耦合过紧
- 结论：不采用为默认方案，仅保留 HTTP 接口做手动调试

### 方案 C：`myOpenclaw` 接收原始抓取结果再自己组装日报

- 优点：服务端能自己二次加工
- 缺点：会让 `myOpenclaw` 重新变成执行层，违背当前职责边界
- 结论：不采用

## 后续扩展

- `openclaw` 可继续把不同来源的日报都投递到同一 inbox
- `myOpenclaw` 后续只需扩展：
  - 归档检索
  - 多来源筛选
  - 报纸式专题页
  - 期次比较视图
