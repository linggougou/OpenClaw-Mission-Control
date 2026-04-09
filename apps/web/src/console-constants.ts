import type { AgentStatus } from "@openclaw-mission-control/shared";
import type { ProductViewKey, Tone } from "./console-types";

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
  ProductViewKey,
  {
    eyebrow: string;
    title: string;
    description: string;
  }
> = {
  today: {
    eyebrow: "每日阅读",
    title: "今日",
    description: "先看今天最值得读的晨报、要点和继续跟踪线索。"
  },
  archive: {
    eyebrow: "历史回看",
    title: "归档",
    description: "按日期、期次、来源和主题回翻已经入档的晨报。"
  },
  search: {
    eyebrow: "内容发现",
    title: "检索",
    description: "搜索记忆与归档，把需要的线索重新找回来。"
  },
  system: {
    eyebrow: "维护入口",
    title: "接入与系统",
    description: "查看接入状态、归档目录、检索接线和调试刷新信息。"
  }
};

export const navItems: Array<{
  id: ProductViewKey;
  short: string;
  label: string;
}> = [
  {
    id: "today",
    short: "今",
    label: "今日"
  },
  {
    id: "archive",
    short: "档",
    label: "归档"
  },
  {
    id: "search",
    short: "索",
    label: "检索"
  }
];

export const healthyStatuses: AgentStatus[] = ["online-idle", "online-running"];
