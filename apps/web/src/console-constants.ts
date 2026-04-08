import type { AgentStatus } from "@openclaw-mission-control/shared";
import type { Tone, ViewKey } from "./console-types";

export const statusMeta: Record<
  AgentStatus,
  {
    label: string;
    tone: Tone;
    description: string;
  }
> = {
  "online-idle": {
    label: "在线 / 空闲",
    tone: "mint",
    description: "连接正常，等待下一条操作命令。"
  },
  "online-running": {
    label: "在线 / 运行中",
    tone: "teal",
    description: "正在处理会话、工具调用或后台任务。"
  },
  degraded: {
    label: "降级",
    tone: "amber",
    description: "仍可访问，但运行态或策略边界需要关注。"
  },
  disconnected: {
    label: "断开连接",
    tone: "rust",
    description: "当前没有可信的实时信号。"
  },
  restarting: {
    label: "重启中",
    tone: "amber",
    description: "服务刚刚发布或重启，等待恢复确认。"
  },
  "pending-apply": {
    label: "待应用",
    tone: "amber",
    description: "期望配置已经改变，但运行态尚未跟上。"
  },
  "config-error": {
    label: "配置错误",
    tone: "rust",
    description: "草稿或当前配置未通过校验。"
  }
};

export const viewMeta: Record<
  ViewKey,
  {
    eyebrow: string;
    title: string;
    description: string;
  }
> = {
  "command-deck": {
    eyebrow: "控制台总览",
    title: "指挥台",
    description: "先看系统健康度、待处理动作和当前会话。"
  },
  digest: {
    eyebrow: "晨读归档",
    title: "日报",
    description: "查看每日抓取归档、切换期次，并用报纸版式阅读摘要正文。"
  },
  queue: {
    eyebrow: "值班待办",
    title: "待办台",
    description: "把异常、审批阻塞、发布恢复和观察名单集中处理。"
  },
  agents: {
    eyebrow: "智能体运营",
    title: "智能体",
    description: "按状态筛选智能体，并进入详情和关联会话。"
  },
  team: {
    eyebrow: "团队协作",
    title: "团队控制台",
    description: "先看 owner、状态、阻塞原因和最近交接，再区分工作流问题与记忆治理。"
  },
  "agent-detail": {
    eyebrow: "单体钻取",
    title: "智能体详情",
    description: "聚焦单个智能体的配置、风险和当前动作。"
  },
  "docs-memory": {
    eyebrow: "知识与记忆",
    title: "Docs and Memory",
    description: "看全局记忆健康、跨智能体检索，以及这套记忆现在是如何被召回的。"
  },
  sessions: {
    eyebrow: "会话与运行态",
    title: "聊天与会话",
    description: "在运营工作流内查看对话、工具事件和人工干预点。"
  },
  audit: {
    eyebrow: "可追溯性",
    title: "审计时间线",
    description: "查看最近操作、重启结果和阻塞链路。"
  },
  settings: {
    eyebrow: "环境与护栏",
    title: "设置",
    description: "确认接线状态、护栏与恢复策略。"
  }
};

export const navItems: Array<{
  id: ViewKey;
  short: string;
  label: string;
}> = [
  {
    id: "command-deck",
    short: "指",
    label: "指挥台"
  },
  {
    id: "digest",
    short: "报",
    label: "日报"
  },
  {
    id: "queue",
    short: "待",
    label: "待办台"
  },
  {
    id: "agents",
    short: "智",
    label: "智能体"
  },
  {
    id: "team",
    short: "队",
    label: "团队控制台"
  },
  {
    id: "docs-memory",
    short: "忆",
    label: "Docs & Memory"
  },
  {
    id: "sessions",
    short: "会",
    label: "聊天与会话"
  },
  {
    id: "audit",
    short: "审",
    label: "审计"
  },
  {
    id: "settings",
    short: "设",
    label: "设置"
  }
];

export const healthyStatuses: AgentStatus[] = ["online-idle", "online-running"];
