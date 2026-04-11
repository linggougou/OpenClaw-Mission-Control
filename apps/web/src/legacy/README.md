# Legacy 模块说明

这里曾存放 `myOpenclaw` 早期作为 Mission Control 运维控制台时遗留下来的界面与 workflow 代码。

当前正式产品主线已经收敛为：

- `今日`
- `归档`
- `检索`
- `接入与系统`

这些 legacy 模块已经在当前仓库工作路径中删除，因为它们不再参与正式用户路径，也没有剩余代码引用。

当前目录只保留这份说明文档，用于：

- 说明旧控制台能力已经完成下线
- 保留产品范围收敛的历史边界
- 避免后续把旧运维模块误接回主产品

后续原则：

- 新功能不要继续写进 `legacy/`
- 当前产品只在 `App.tsx`、`console-shell.tsx`、`console-topbar-actions.tsx`、`views/console-stage-view.tsx` 和阅读中枢相关视图内演进
- 如果后续需要追溯旧实现，请优先依赖 Git 历史，而不是在主工作树中重新放回旧控制台代码
