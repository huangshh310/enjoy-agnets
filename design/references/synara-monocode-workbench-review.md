# Enjoy Agents：Synara × Monocode 工作台调研与落地方案

> 2026-12-10。以仓库源码、官方截图和设计契约为依据；不把 README 功能清单当成本机实测。Enjoy 对照基线为验收分支 `12e51f6`，不是把未合并的 PR 写成主分支能力。

## 产品方向

**外观与导航主要学 Synara，工作区与会话分工借鉴 Monocode，保留 Enjoy 现有 Electron、BoardUI、本地数据和审批边界。** 不重做聊天引擎。先让已有工具好找、工作上下文清楚，再补真正缺失的工作区能力。

```text
┌─────────┬──────────────────┬─────────────────────────┬──────────────────┐
│ 模块窄轨 │ 项目与会话       │ 项目 / 会话 / 已打开的标签 │ 可收起的工具工作台 │
│          │ 置顶、最近、待处理│ 对话和本轮产出            │ 查看与审阅         │
│          │ 搜索当前上下文   │                         │ 运行与预览         │
│          │                  │ 草稿、引擎、发送/停止     │                   │
└─────────┴──────────────────┴─────────────────────────┴──────────────────┘
```

这是宽窗结构，不是固定四栏。窄窗优先留住对话和审批操作，工具退成现有抽屉；不默认展开、不给子助手或每个功能再加一列。顶部只显示真实的项目、会话、绑定到本会话的工作目录及状态，不能拿当前选中的全局项目冒充会话执行上下文。

## Synara：值得学的界面与交互

- [当前主分支截图](https://github.com/Emanuele-web04/synara/blob/0682a6cbbd56e7f337cb5ca5ff8430192a166da6/docs/pr-screenshots/sidebar-subagent-anchor/after.png) 可见窄模块轨、相邻的任务列表、浅选中底色、紧凑标签带和底部输入胶囊。以此为主参考；[深色分屏截图](https://github.com/Emanuele-web04/synara/blob/0682a6cbbd56e7f337cb5ca5ff8430192a166da6/assets/prod/readme-split-view-dark.png) 是另一版本的布局，主要参考低眩光层级和细分隔线，不按它还原侧栏。
- 任务不是聊天气泡的集合：[项目、线程、运行会话、工具面](https://github.com/Emanuele-web04/synara/blob/0682a6cbbd56e7f337cb5ca5ff8430192a166da6/docs/core-concepts.md) 分层。选中任务后，查看改动、终端和预览不需要离开线程。
- 好用的细节是**低噪声**：左边先看到活跃任务和待处理项，归档/置顶在行的焦点或悬停动作中；右边展示正在审阅的真实差异或工具，不放抽象的状态大牌。窄窗不能靠把按钮裁掉换取“清爽”。
- 右栏策略参考 [Environment 工具归类](https://github.com/Emanuele-web04/synara/blob/0682a6cbbd56e7f337cb5ca5ff8430192a166da6/apps/web/src/components/chat/environment/EnvironmentPanel.tsx)、[RightDock](https://github.com/Emanuele-web04/synara/blob/0682a6cbbd56e7f337cb5ca5ff8430192a166da6/apps/web/src/components/chat/RightDock.tsx) 和 [按 host/thread 保存视图状态](https://github.com/Emanuele-web04/synara/blob/0682a6cbbd56e7f337cb5ca5ff8430192a166da6/apps/web/src/rightDockStore.ts)。这里借鉴的是入口与布局，不宣称复刻对方所有工具。例如移动模拟器不属于当前实现。
- 对应实现：[工作台路由与可调布局](https://github.com/Emanuele-web04/synara/blob/0682a6cbbd56e7f337cb5ca5ff8430192a166da6/apps/web/src/routes/_chat.tsx)、[模块轨](https://github.com/Emanuele-web04/synara/blob/0682a6cbbd56e7f337cb5ca5ff8430192a166da6/apps/web/src/components/AppRail.tsx)、[差异面板](https://github.com/Emanuele-web04/synara/blob/0682a6cbbd56e7f337cb5ca5ff8430192a166da6/apps/web/src/components/DiffPanel.tsx)、[托管 worktree](https://github.com/Emanuele-web04/synara/blob/0682a6cbbd56e7f337cb5ca5ff8430192a166da6/apps/server/src/managedWorktrees.ts)。

## Monocode：值得学的工程与功能

- 生产主线是 React/Tauri，持久化由 Rust/SQLite 承担；原生 GPUI 和移动端不是生产主线已具备同等能力的证明。对 Enjoy 的启发是保持渲染器薄、用稳定的任务 ID 续回上下文，不是迁移应用框架。
- [布局模型](https://github.com/hardbeat920/monocode/blob/09d04436babb39ad72198cdf22f735067027fc04/src/features/workspace/model/layout.ts#L22-L52) 加上[工作区快照](https://github.com/hardbeat920/monocode/blob/09d04436babb39ad72198cdf22f735067027fc04/src/features/workspace/model/workspaceSnapshot.ts#L59-L94)，把标签、分屏、焦点的恢复与 UI 结构分开；[会话状态](https://github.com/hardbeat920/monocode/blob/09d04436babb39ad72198cdf22f735067027fc04/src/features/sessions/model/sessionStateStore.ts#L55-L137) 与单个渲染组件分离。
- [统一适配器契约](https://github.com/hardbeat920/monocode/blob/09d04436babb39ad72198cdf22f735067027fc04/src/integrations/harness/core/registry.ts#L53-L105) 按 provider 表达能力，不把 CLI 登录、选模型、发起/恢复、停止和权限合并成一个“支持”勾选。[注册表](https://github.com/hardbeat920/monocode/blob/09d04436babb39ad72198cdf22f735067027fc04/src/integrations/harness/core/register.ts#L1-L29) 有 11 项，不等于每项、每个平台都自行实测。
- [worktree 实际实现](https://github.com/hardbeat920/monocode/blob/09d04436babb39ad72198cdf22f735067027fc04/src-tauri/src/worktrees.rs#L190-L250) 与[会话级差异](https://github.com/hardbeat920/monocode/blob/09d04436babb39ad72198cdf22f735067027fc04/src/features/source-control/ui/SessionChangesDiff.tsx#L44-L110) 有专门实现。相比把整个项目 Git 状态塞进某个会话，这能区分该会话改了什么。
- 其他可查实现：[编辑器](https://github.com/hardbeat920/monocode/blob/09d04436babb39ad72198cdf22f735067027fc04/src/features/files/ui/FileEditor.tsx)、[终端](https://github.com/hardbeat920/monocode/blob/09d04436babb39ad72198cdf22f735067027fc04/src/features/terminal/ui/TerminalView.tsx)、[全局搜索](https://github.com/hardbeat920/monocode/blob/09d04436babb39ad72198cdf22f735067027fc04/src/features/search/ui/SearchView.tsx)、[工件查看](https://github.com/hardbeat920/monocode/blob/09d04436babb39ad72198cdf22f735067027fc04/src/features/artifacts/ui/HtmlArtifactFrame.tsx)、[调度持久化](https://github.com/hardbeat920/monocode/blob/09d04436babb39ad72198cdf22f735067027fc04/src-tauri/src/automations.rs)。这些入口有源码，不等于其全部平台和集成已达可交付标准。
- 远程、移动端和原生优先列为观察项：[远程边界](https://github.com/hardbeat920/monocode/blob/09d04436babb39ad72198cdf22f735067027fc04/docs/remote-access.md) 不是目录同步；[原生对齐表](https://github.com/hardbeat920/monocode/blob/09d04436babb39ad72198cdf22f735067027fc04/docs/native/parity.md) 也明确有未验证或未对齐的路径。

## 功能差距与优先级

| 能力 | 参考做法 | Enjoy 当前基线 | 下一步 |
| --- | --- | --- | --- |
| 工作台壳 | Synara 窄轨、任务列表、对话与右侧工具 | 已有模块轨、对话 Stage、可收起 Inspector；窄窗是抽屉 | P0 调整视觉与信息层级，不拆壳重写 |
| 工作台快捷入口 | Synara 工具留在上下文；Monocode 有独立工具面 | Review / Files / Context / Terminal / Browser / Desktop 已接入口 | **本批**把六个现有工具按工作目的分组，保留真实开页回调 |
| 项目/会话、置顶、归档、状态 | 两者都有项目与会话层 | 已有项目树、置顶、归档/撤销、Attention、快捷搜索；归档和长消息搜索的修复在验收分支 | P0 收敛列表密度与状态标签，保留中文、键盘和过滤 |
| 标签与恢复 | Synara 紧凑任务标签；Monocode 保存面板布局、选中项 | 已有会话标签；Inspector 宽度保存，但换工作区时默认清理工具标签 | P1 仅恢复安全的 UI 偏好；不自动恢复终端、浏览器页面或真实执行 |
| Git、差异与交付 | Synara 审查和 PR；Monocode 会话差异 | 已有 Review、Git 分支/暂存/提交、PR 关联及本轮改动 | P1 将“本会话 / 工作树全部改动”明确分开，标注未跟踪、改名、失败态 |
| 工作目录隔离 | 两者都有真正的 Git worktree | 已有普通目录、Git 分支与 SSH 工作区；原产品契约明确未做托管 worktree | P1 单独评审后做本地手动创建、显示/恢复真实绑定，先不做自动清理 |
| 并行与分屏 | Synara 线程并排及 Side Chat；Monocode 面板树 | 现有对话 + Inspector，不等于两个实时会话并排 | P2 再做受控的双会话，只选现有会话、隔离草稿/执行/权限状态 |
| 引擎与模型 | 本机原生 provider，各有能力 | 已有 Enjoy Local 及多种外部 CLI/ACP、同引擎换模、换引擎手动 handoff | P0 把可用性、登录状态、所选模型与实际能力讲清；不显示未实测的能力 |
| 停止、审批、状态 | 分开执行、待处理与完成 | 现有 Stop/收尾、审批停靠和跨会话提醒 | 保持已有约束，不因换皮扩大授权，不把等待当完成 |
| 文件、终端、浏览器 | 同任务内看改动与运行结果 | 文件与 Monaco、PTY、浏览器预览均有入口；有权限/环境边界 | 提升入口与上下文提示；先验证正常流程，不为对齐功能表另外造一套 |
| 自动化、MCP、知识、产物 | Synara 外部 MCP 与调度；Monocode 工件和调度 | Enjoy 已有对应本地模块；覆盖和成熟度不一 | P2 做可靠性和边界验证，不先增加自动授权、远程执行或移动端 |
| 路线扩展 | Kanban、跨项目 PR Inbox、远程控制、模拟器 | 未作为本改版已实现能力 | 不纳入首轮，另开目标与平台验证 |

本表的 Enjoy 依据：[产品范围](../specs/product.md)、[UI 规格](../specs/ui.md)、[工作区](../specs/workspace.md)、[引擎交接](../specs/m3-engine-handoff.md)、[Inspector 实现](../../apps/desktop/src/renderer/src/components/ai-chat/right-pane/right-pane.tsx)、[现有浏览器视图](../../apps/desktop/src/renderer/src/components/ai-chat/right-pane/views/browser-view.tsx)。避免用路由名字推断所有平台已有等价实现。

## 实施与验收

1. **P0 界面**：先统一 Inspector 工具入口；然后统一左侧会话列表密度、项目/线程标题行和顶栏按钮，现有功能仍可键盘访问。检查真实 733 窗口和 1440 宽窗，Inspector 在窄窗按抽屉处理，保持草稿、审批、排队按钮可见。主题用 BoardUI 语义色，不硬写另一套颜色。
2. **P1 任务上下文**：先在只读 UI 明确当前会话绑定、分支和差异范围，保持绑定与既有会话数据向后兼容。托管 worktree 作为独立功能，先验证 Git 可用性、路径和会话绑定，用户显式挑「当前目录」或「隔离目录」。不默认迁移未提交内容、不自动删除目录、不自动提交或推送。真机门：两个会话分别绑定不同目录，其中一个修改文件时，另一个原目录及审查范围不变；重启后仍回到各自绑定。
3. **P2 多会话视图**：分屏只展示可独立持有状态的真实会话，焦点决定快捷键目标。必须测试 A 待审批、B 可编辑的场景，停止/发送只能命中对应会话，切走再切回保留各自草稿与焦点。没有隔离工作区的两个可见会话不标成“隔离并行”。

**授权与许可**：参考仓库均提供 MIT 许可：[Synara](https://github.com/Emanuele-web04/synara/blob/0682a6cbbd56e7f337cb5ca5ff8430192a166da6/LICENSE)、[Monocode](https://github.com/hardbeat920/monocode/blob/09d04436babb39ad72198cdf22f735067027fc04/LICENSE)。本批自己写交互与样式，不带入对方代码、商标、图片或另外许可的素材。若后续复用实质代码，保留对应版权和许可声明，并另查资产/第三方声明。云端是开发位置，不是把用户本机 Agent 处理搬到云端。
