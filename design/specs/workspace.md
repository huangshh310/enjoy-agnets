# spec/workspace

> 工作区是 Agent 的磁盘边界。最后更新：2026-12-10（设置页按完整路径搜索、区分空态并切换已登记项目）；2026-10-27（监视丢掉 node_modules 等噪声目录；文件树防抖刷新）；2026-10-10（归档结清 cancelled；无项目空态；stale last 按 MRU）

## 当前真相

打开文件夹后，main 记下 `rootPath`，写入 `workspaces` 表。`kind=local` 时所有相对路径相对该根；`kind=ssh` 时 jail 在 `remote_path`，host 走 SSH 适配器（见 [`remote`](./remote.md)）。工具与 `readFile` / `listDir` / `diff` / `changes` 不得逃出根。

当前能力：

- 打开 / 列出 / 移除工作区。创建弹窗第一步选本地 / 远程。本地：先 `workspace.pickFolder` 只选路径，点「创建项目」才 `workspace.open({ path, name })`。远程：选已存主机或手填 SSH 字段 + **已有**远端路径，点「连接」走 `workspace.openSsh` + `connect`，不 `mkdir`、不调本机 `pickFolder`。`workspace.remove` 只删应用档案与该项目下会话，不删磁盘文件夹；SSH 由 main 先 `dropSshPool` 再删行，回 `{ id, lastWorkspaceId }`（按 `recentWorkspaceIds` MRU 排除已删项，没有再名单第一个），不依赖 renderer 切走 disconnect。真实切换走 `loadWorkspace` → `workspace.remember`：撞到 `Unknown workspace` 必须中止并刷新名单，不要继续 `setWorkspace`；其它 remember 失败仍不挡住切换。`open` / `openSsh` / 前台用户开跑也会写入 MRU；心跳 / 续跑 / 自动化 / workflow-step-agent / `ai.generate` 不写。`nextWorkspaceIdAfterRemove` 删的是当前 last 时改写指针；last 已不在剩余名单（stale）时也一并改写成 MRU 下一项。`workspace.open` / `openSsh` 成功后 `loadWorkspace` 立刻 `setQueryData(["workspaces"])`。启动对齐只在启动时跑一次，且只在 `workspaceId == null` 时发生：有项目进 `lastWorkspaceId`（已失效则按 `recentWorkspaceIds` 顺序，再没有才名单第一个），无项目 `clear`，禁止自动建工作区或替用户选文件夹。侧栏「新对话」无项目时 `landEmptyHome`，不弹系统选夹窗。
- 工作区设置（`#/settings/workspace`）只列已登记项目或已有完整根路径的真实当前项目；未选工作区不造占位行。当前项目置顶，显示完整本机或 SSH 位置并按项目名、路径搜索；搜索无匹配可一键清除，与从未添加项目的空态分开。已登记项目通过与侧栏相同的 `loadWorkspace` 切换，不把路径当成本机目录再次打开；「打开本机文件夹」仍走原有入口。设置列表不显示没有数据的 Git 分支列。
- 会话可归档：`session.archive` **先 abort 该会话仍在内存的活泵**，再把未决审批结成 `cancelled`（不是用户 deny；`settlePendingApprovalsForSession`），并把助手信封里对应工具从 `approval-requested` 折成已停止，解开档不得再弹出死卡；再戳 `archived_at`；回可选 `deniedApprovals`。侧栏不再显示，设置 `#/settings/archived` 可恢复或删除。归档 / 恢复只写 `archived_at`，不 bump `updated_at`。若归档或删除的是历史当前页，落到该窗口 past 末尾；past 空则回到空的新聊天，不 `session.create`。不是当前页只从历史两侧拿掉。移除当前项目**只剪**该项目在历史里的条目（`pruneHistory`），不弹栈、不落到 past 里的设置页；**当前条目被剪时** `pruneHistoryPages` 导航到 fallback（`showCurrent`）。归档是先落地再剪，当前已不在被剪集合，保持静默。一个不剩则 `setWorkspace(null)` 并 `landEmptyHome()` 回 `#/` 主区空态，不自动新建。不 `loadWorkspace` / `loadSession(sessions[0])` / `createAndOpenSession`。切到的 next 若是 SSH，只 `connect`，main 不会按需 lazy 建连。自动切到另一个项目时弹轻 toast「已切换到「A」」（`chat.switchedToProject`，`showAppToast` 默认 2400ms）；删光不弹。`navigateEntry` 落到路由页也要丢掉悬空 `workspaceId`。设置模块下 `ContextColumn` 换成 `ModuleNav`（`SettingsShell` 分段），**没有**项目行；删除入口只在 Chat 模块的 `AiChatSidebar` → `ProjectPopover`。切换器、面包屑、主区都读这份指针；`workspaceId == null` 时主区走无项目空态，Composer 不得再打已删 id。工作区目录管理在 `#/settings/workspace`（旧 `#/workspaces` redirect）。
- 列目录、读文件（`workspace.readFile` 必须 jail，禁止根外绝对路径直读）
- Git 变更列表 + 单文件 diff（Review 栏作用域：上一轮 / 未提交 / 未暂存 / 已暂存 / 分支；porcelain 保留 XY）。`workspace.changes` 回 `{ files, gitRepo? }`：`gitRepo: false` 是「这个文件夹没有用 Git 管理」，不要和干净仓库的空 `files` 混成「没有未提交改动」。审查空态走 `chat.reviewNotGit` + `chat.reviewNotGitHint`（「本轮改过的文件仍会列在下面。」），可列出本轮账本路径；**不要**「初始化 Git」。`gitRepo === false` 时 `ReviewView` 直接挂 `ReviewNotGitEmpty`，不跑 diff / 自动选文件。旧客户端若只收到数组，当作未知是否 git。
- 线性 Git 提交列表 + 用户快捷提交 / 推送 / 复制 patch / 改动条撤销 / 按文件或按已展开目录暂存 / **底栏切分支**（`workspace.gitLog` / `gitCommit` / `gitPush` / `gitPatch` / `gitRestore` / `gitStage` / `gitBranches` / `gitSwitch`）
- 底栏项目选择：已打开工作区列表 + 添加项目（`workspace.list` / `open` / `pickFolder`），对标 Synara ProjectPicker，不扫整个家目录
- Agent host 只读 `gitStatus` / `gitDiff` / `gitLog`（porcelain 文本，默认 20 条、上限 100，path jail）；写 `gitCommit`（默认不 `add -A`）/ `gitBranch` / `gitPush` 走 Git 审批。Agent `git_log` **不是** Review 栏 structured `commits[]`
- Agent `bash`：cwd 锁工作区、禁 shell 包装器、默认禁网二进制。macOS 再套 Seatbelt（写盘限工作区 + tmp）。不要把字符串过滤写成「沙箱已隔离」。
- 写盘检查点列表与还原（`workspace.listCheckpoints` / `previewCheckpoint` / `restoreCheckpoint`）：Review 第 7 个作用域 `checkpoints`。每轮开流记 `kind=baseline`（commit subject 带 session/run）。Enjoy Local 写盘与 ACP `file.changed` 记 `kind=turn`。列表项可带 `sessionId` / `runId` / `kind`；旧检查点没有这些字段。助手气泡下「本轮改动」按目录两级树，点开审查。用户气泡「从这里重来」只给 Enjoy Local：先还原该轮 baseline（失败则停），再截对话；不移动 HEAD。ACP 不能 rewind CLI 上下文，按钮禁用。
- 工作区绑定的 pty 终端（`terminal.open` / `write` / `resize` / `close`）：main `node-pty`，renderer `@xterm/xterm` ^5.5 + FitAddon，以及精确钉版本的 `@xterm/addon-webgl@0.18.0`（失败 / context loss 回落 DOM，禁止白屏）、`@xterm/addon-search@0.15.0`（终端聚焦 ⌘/Ctrl+F，查找条 `data-terminal-pane`，不抢本会话查找）、`@xterm/addon-web-links@0.11.0`（**仅用户点击**走 `window.openExternal` → main `shell.openExternal`，禁止 renderer `window.open`，禁止程序化调用）、`@xterm/addon-unicode11@0.8.0`（`unicode.activeVersion = "11"`）。原始按键进 PTY，不按行补 `\n`。这是工作区壳，不是 M4 ACP PTY 登录兜底。禁止装 xterm 6 系 addon。
- 完成条「在浏览器打开」（`workspace.openPreview`）：工作区 `*.html` 转 `file://`，或本会话本机预览 URL，经 `shell.openExternal` 打开系统浏览器。不嵌右栏 Browser，不起 dev server。

Agent 写盘与 bash 不走 renderer：审批通过后由 workspace host / `command.ts` 在 main 执行。bash 的 cwd 锁在工作区，模型侧输出按头尾截断（见 [agent-runtime](./agent-runtime.md)），Windows 下 `windowsHide: true`。`writeFile` / `editFile` 成功后记 `refs/enjoy/checkpoints/<stamp>`（临时 `GIT_INDEX_FILE` + `commit-tree`，含未跟踪新文件），**不**改用户当前分支、不碰工作区 index、不自动 `git commit`。非仓库、或 `.git` 落在工作区外（嵌在别人的仓库里）则跳过。

右侧栏视图（Inspector 检查器）：Context / Review / Files / Terminal / Browser。Review 栏对齐 Codex 审查工作台，提交历史是线性 log 不是拓扑图：
- 顶层控制栏：7 个审查作用域（上一轮 `last-turn`、未提交 `uncommitted`、未暂存 `unstaged`、已暂存 `staged`、已提交 `commits`、分支 `branch`、检查点 `checkpoints`）；全局 `+N -M`；分支对比副行（**真实上游** `@{upstream}` → 当前分支，上游失败显示「无上游」，禁止写死 `main`）；`...` 更多（自动换行、隐藏空白、文字级差异、折叠大文件、复制完整 patch）；展开/折叠全部差异；Ctrl+P / ⌘P 跳文件；文件树开关；「提交或推送」只在改动作用域（检查点 / 提交历史不画这颗主 CTA）。`checkpoints` 只列 `refs/enjoy/checkpoints/*`，不走 diff 流。空态贴顶短文，禁止居中大图标。还原先 `previewCheckpoint` 列出快照外未跟踪文件，ConfirmDialog 写明**不移动 HEAD / 不是分支回退**，有未跟踪删除必须显式确认；真正还原用临时 `GIT_INDEX_FILE` + `checkout-index`，不改用户暂存区。成功后**留在检查点时间线**，禁止偷切「未提交」。未暂存 / 已暂存文件树可按文件 `+` 暂存 / `−` 取消暂存，已展开目录行可暂存或取消暂存该前缀下当前列出的变更（`workspace.gitStage`，字面 pathspec）。Review 底栏提交默认 `stageAll: false`，只提交已暂存；无已暂存则禁用，文案「提交已暂存」。Agent `git_commit` 同样默认 staged-only，`stageAll: true` 才 `add -A`。
- 变更工作台：默认 **左当前文件满高 FileDiff、右文件树**（对齐 Codex）。树宽可拖（`enjoy-agents-review-tree-split`，最小 140px，默认 200px，最大 50%）。无选中自动打开第一项。提交底栏贴底：输入框右上角 sparkle 用当前模型 `ai.generate` kind=`completion` 根据 patch 填 Conventional Commit 说明（renderer 不碰密钥）；提交/推送收到芯片行，推送用 ghost，禁止再竖排两颗大按钮。「展开全部差异」才用 compact 卡片叠放（禁止 `fill`）。`FileDiff` 的 `fill` 只给单文件主区。
- 提交历史：`git log` 线性列表 + 单轨竖线。没有 parent 图，禁止用 index 伪装多色车道。没有远程 PR / CI。空仓库空态，禁止 mock 提交。
Context 双模式：仪表盘 / 原始载荷。仪表盘画 Token 视窗（用量：消息字符、常驻规则拼装、已连 MCP 的 name+description、技能索引（`formatSkillCatalog`，不含 SKILL.md 正文）、启用芯片的 snippet，按 3.8 字/token 折算；**上限**取当前模型 `contextWindow`：ACP `usage_update.size` > 探测目录 > Gateway `/v1/models` > 档案手填 > 厂商价目表家族（`deepseek-flash` 为 1M），价目表没有的 id 不猜，未知则「— / 窗口未知」）。Limits 卡 / SessionMeter / Context **共用** `estimateContextWindowStats`，按当前 `runtimeId` 投影：ACP / 沙箱不计 Enjoy 常驻规则；`hostMcp` / `hostSkills` 为透传或索引时计入宿主 MCP 与技能桶。禁止 720 / 260 假地板。会话压缩卡片（展示压缩状态、**压缩前/后 Tokens**、节省量、事实摘要与再次压缩/清除；未压缩态不编造预计节省）、有遥测或 `thoughtSeconds` 才画的单轮耗时、挂载芯片（可临时排除）、本轮 sources/tools、模型底栏。输入框底栏状态栏配备手动压缩按钮，支持一键触发当前会话上下文压缩并即时联动看板。原始载荷走 `agent.inspectPrompt`：已压缩会话将较早历史替换为一条 `[CONVERSATION SUMMARY]`（不插虚构助手句）；有本会话泵时快照且 `capturedAt >= compactedAt` 则标「本轮实发」；压缩后快照过期则回落 preview。preview 为库内消息 `toModelMessages` + 当前模式系统提示词，不落库。`captureOpenStreamPrompt` 只在开流**成功**后写入，失败不得留下假 last-run。

Files 视图是 **左树右预览**。树与预览之间有可拖拽分隔条（`react-resizable-panels`，热区 12px，`cursor-col-resize`）：

- 默认树宽 240px，最小 160px，最大占 Files 栏 55%
- 布局写入 `localStorage` 键 `enjoy-agents-files-tree-split`
- 顶栏文件夹按钮在路径左侧，可整栏收起树（收起后只留预览）
- 树条目可拖进文件夹（或拖到文件上 = 进该文件所在目录；空白处 = 工作区根）。`workspace.move` `{ from, toDir }`，路径 jail，`fs.rename`。目标已存在 / 进自己 / 同位置会拒。这不是多标签资源管理器，也不做跨工作区拖拽。

## 不变量

- 路径必须规范化并限制在 `rootPath` 内（`..` 逃逸视为错误）。比较、切段、显示名同时认 `/` 与 `\`。
- Git / 监视 / 终端实现必须能在 Win / macOS / Linux 工作；Windows 监视走指纹轮询，不要假装 inotify。
- renderer 不直接 `fs`，不拼用户磁盘绝对路径当秘密通道。
- `git_commit` 与写文件一样默认要审批。
- 代码编辑器必须是本地视图，禁止 Monaco CDN「Loading…」空洞。

## 代码入口

- 工作区档案：`apps/desktop/src/main/services/workspace.ts`
- host（读写 / glob / grep / bash）：`workspace-host.ts`；检查点：`workspace-git-checkpoint.ts`、`workspace-git-checkpoint-plan.ts`、`workspace-git-checkpoint-restore.ts`；Review 列表：`right-pane/views/review/checkpoints/`
- Git 变更 / diff / 线性 log / 提交 / 上游 / patch / 撤销 / 按文件或目录暂存 / 列分支 / 切换：`workspace-git.ts`、`workspace-git-status.ts`、`workspace-git-log.ts`、`workspace-git-remote.ts`、`workspace-git-restore.ts`、`workspace-git-stage.ts`、`workspace-git-branches.ts`；Agent porcelain log：`workspace-git-agent-log.ts`
- 底栏选择器：`ai-chat/status-bar/status-project-picker.tsx`、`status-branch-picker.tsx`
- 创建后侧栏名单：`hooks/plan-boot-workspace.ts`（启动对齐，只跑一次 / 只在无当前工作区时；有项目 last，stale 则 `recentWorkspaceIds` 顺序，否则第一个）、`hooks/plan-new-session.ts`（无项目不弹选夹）、`hooks/workspace-pointer.ts`（删除收口：main 返回的 MRU `lastWorkspaceId` 或名单第一个，空则清空）、`hooks/remove-project.ts`（假 IDE 可驱动；不 `loadWorkspace`；当前被剪才导航；删光 `landEmptyHome`；切走弹 toast）、`hooks/switched-project-toast.ts`、`hooks/nav-history/nav-history.ts` `pruneHistory`、`nav-history-controller.ts` `pruneHistoryPages` / `landEmptyHome`、`hooks/refresh-workspaces.ts`（全量灌入；最新一次失败时保留最近成功的名单）；`hooks/pick-foreground-session.ts`（`loadWorkspace` 当前 id 不在名单 keep，禁止 `?? sessions[0]`）；`loadWorkspace` 立刻 `setQueryData(["workspaces"])` 并 `rememberWorkspaceOnLoad`（`Unknown workspace` 中止刷新；其它失败不挡住切换）；main MRU：`workspace-mru.ts` / `workspace-remember.ts`（开跑只前台用户、且在 session 校验之后；`BACKGROUND_AGENT_TRUST` 的工作流 / ai.generate 不写；删的不是 last 且 last 仍在名单则不改写；stale last 一并改写）
- 删除入口布局：`app-shell/chrome/context-column.tsx`（Chat=`AiChatSidebar`，其它=`ModuleNav`）、`activity-bar.tsx` / `module-registry.ts`（对话轨 `#/`，设置轨 `#/settings/general`）、`sidebar/project-popover.tsx`
- 命令执行：`apps/desktop/src/main/services/command.ts`
- 终端：`apps/desktop/src/main/services/terminal.ts`；renderer `right-pane/views/workspace-terminal.tsx` + `views/terminal/`（addons / WebGL 回落 / 查找 / 外链）
- 文件监视：`workspace-watch.ts` + Windows 指纹 `workspace-watch-fingerprint.ts`。噪声路径：`@enjoy-agents/ipc-contract/workspace-event-path`
- 右侧栏：`apps/desktop/src/renderer/src/components/ai-chat/right-pane/`
- 系统浏览器预览：`workspace-open-preview.ts`、`composer/session-review/preview-open/`

## 已知坑

- **隐患**：终端 WebGL context loss 不解掉 addon 会留下白画布。正确做法：`onContextLoss` 立刻 `dispose`，回落 xterm DOM renderer；`loadAddon` 抛错同样回落，不要重试死循环。
- **隐患**：终端查找条聚焦后 `activeElement` 不再是 `.xterm`，⌘F 会被 `chat.find`（`!terminalFocus`）抢走，甚至冒出 Chromium 页内查找。正确做法：`data-terminal-pane` 也算终端焦点；查找热键 capture + `preventDefault`。

- Files 预览已接 `WorkspaceEditor`（本地 monaco，不走 CDN）+ `workspace.writeFile`。⌘/Ctrl+S 与顶栏保存同一条路径。这是单文件编辑，不是多标签 LSP IDE。`workspace.watch` 用 `fs.watch` recursive；Windows 另开指纹轮询（最多 200 条）补漏事件，不要假装 inotify。`node_modules`、`.git`、`dist`、`out`、`.next`、`.turbo`、`coverage`、`build` 不发 `workspace.changed`，Git 失效和文件树也不吃这些路径。文件树连续变更合并成一次（250ms），不要每条事件用新 `key` 拆掉整棵树。
- Files 树拖拽走 `workspace.move`（`workspace-move.ts` / `workspace-rename.ts` + `workspace-move-plan.ts`）。renderer 不 `fs.rename`。不要和 Review 改宽分隔条、也不要和 Composer 附件 drop 搞混。
- Agent `git_log`（`workspace-git-agent-log.ts`）是线性 porcelain 文本，limit 默认 20、上限 100，path jail。`git_diff` 的 path 同样走 `resolveInsideWorkspace`。不要和 Review `workspace.gitLog` 的 structured `commits[]` 混用。
- **隐患**：路径 jail 只做字符串相对检查时，工作区内指向外部的符号链接会跟着写出去。正确做法：`resolveInsideWorkspace` 对已存在前缀 `realpath`。`toWorkspaceRelative` 必须 **两边** 都跟 realpath：macOS `/tmp` → `/private/tmp`，只解析根会把工作区文件显示成 `../../../tmp/...`。
- **隐患**：`resolveInsideWorkspace` 对**根**是无条件 `realpathSync`，根不存在直接抛 `ENOENT`。`toWorkspaceRelative` 已经用 `existsSync` 包了一层，这里没有。后果不是越界（抛错即拒绝，fail-closed），而是错误码被降级：`workspace.openPreview` 打开一个确实不存在的 html 时，调用方拿到 `PREVIEW_NOT_ALLOWED` 而不是 `PREVIEW_NOT_FOUND`。生产里根恒为已登记的真实目录，所以只在单测里露出来——测这条链路必须用 `mkdtemp` 的真根，别用 `/tmp/ws` 这种假想路径。
- PR / 远程 / 提交拓扑图仍是后续。MCP / Knowledge / 资产导出已有路由，sidebar 必须 `navigate`，不能 no-op。
- 资产导出与知识库路径同样不得逃出 `rootPath`。
- **隐患**：新建项目在侧栏闪一下就没了。根因：创建走 `workspace.open` + `loadWorkspace` hydrate store，但 `["workspaces"]` query 常仍是启动时的 `[]`；随后 `settings` refetch 重跑启动对齐，把空名单当成「没有项目」并 `setWorkspace(null)`，而 null 会清空 `repositories`。用「store 里已有项目」启发式（`hasLiveWorkspace`）挡这次清空，会让删除后的真·空名单也被当成 noop，指针停在已删除的 id 上。正确做法：启动对齐只跑一次、且只在 `workspaceId == null` 时发生；打开成功立刻 `setQueryData(["workspaces"])`；删除当前项目按 main 返回的 `lastWorkspaceId`（仍在剩余名单里）或名单第一个收口，一个不剩则 `setWorkspace(null)`，不自动新建、不 `loadWorkspace`；`navigateEntry` 丢掉悬空指针；刷新代数在最新一次失败时保留最近成功的名单。
- **隐患**：删除 SSH 项目后远端连接还挂着。根因：`settleWorkspaceAfterRemove` 先 `setWorkspace(next)`，随后 `loadWorkspace` 的 `disconnectPreviousSsh` 读到的「上一个」已经是 next，删空 / drop 路径也根本不走 disconnect；main 旧 `removeWorkspace` 本身不断开。正确做法：main `removeWorkspace` 先 `dropSshPool` 再删行，回新的 `lastWorkspaceId`；renderer 只收口指针，不要再靠切走 disconnect，也不要读旧 `["settings"]` 缓存。切到 SSH next 时只 `connectSshIfNeeded`，main IO 没有 lazy acquire。别的窗口删项目或外部删 DB 行导致指针悬空仍是原问题，这次不收。
- **隐患**：删当前项目后落到名单第一个（刚建的 C），而不是上次用过的 A。根因：`lastWorkspaceId` 是当前指针（或最后打开 / 开跑），删掉自己以后不能当「上一个」；`listWorkspaces` 按 `updated_at DESC`，新项目会排第一。正确做法：settings `recentWorkspaceIds` JSON MRU（上限 20），真实切换经 `workspace.remember`（`loadWorkspace`）写入，`open` / `openSsh` / 开跑也会记；`removeWorkspace` 用 `pickRecentWorkspaceAfterRemove` 排除已删项，没有再名单第一个。
- **隐患**：删光最后一个项目会停在设置页，空指针露出英文 “No workspace” / “open a folder”。根因：历史 past 若有 `#/settings/workspace`，`forgetHistory` 回落到那一页。正确做法：剩余为空时 `landEmptyHome()` 落到 `#/` 主区空态。不要改 `EMPTY_WORKSPACE_POINTER` 那两句英文默认串。
- **隐患**：主区删除当前项目却跳到「设置 › 工作区」。根因：进过设置会把路由条目推进 past；回到对话后删当前会话页，`forgetHistory` + `showCurrent` 回落到设置。设置模块的情境栏是 `ModuleNav`（`SettingsShell` 分段），**没有** `AiChatSidebar` 项目行，不能在设置页里删项目。正确做法：删除走 `pruneHistory` / `pruneHistoryPages`，只剪已删项目的条目，不弹栈、不落到 past 设置页；fallback 是空对话 `#/`。当前条目被剪时才 `showCurrent`。真实点击路径：轨道设置图标（`ActivityBar` → `#/settings/general`）→ 轨道对话图标回到 Chat（`#/`，`ContextColumn` 恢复 `AiChatSidebar`）→ 项目行 `ProjectPopover` ⋯ → 移除项目。
- **隐患**：`loadWorkspace` 对已删项目继续灌会话。根因：`workspace.remember` 抛 `Unknown workspace` 被一律 catch。正确做法：这条错误刷新名单并中止，不要 `setWorkspace`。
- 创建项目弹窗选文件夹必须走 `workspace.pickFolder`，不要 `workspace.open`，否则未点创建也会写入 `workspaces`。换目录时项目名称按「未手改则跟随新 basename」更新；创建时把 `projectName` 传给 `open.name`。
- **隐患**：侧栏「创建项目」第一次点击没反应。根因不是 IPC 丢结果，而是 Dialog 把这次 pointer 当成外点立刻关上，或侧栏重挂把本地 `open` 状态清掉。正确做法：`requestCreateProject` 在 pointerdown 先 `preventDefault`，再微任务打开；窗只挂 `CreateProjectHost`（应用壳一份），不要跟 `SidebarRepos` 一起卸。
- Git 当前分支来自 `git branch --show-current`。上游来自 `rev-parse --abbrev-ref @{upstream}`。失败返回空串，UI 显示「未检出分支」/「无上游」，禁止回落 `main`。底栏曾经写死 `Main`，现走 `gitBranches.current`。`gitSwitch` 遇未提交改动返回 `GIT_SWITCH_DIRTY`，禁止 `switch -f`。
- 会话上次发送时的分支记在 renderer（`session-cwd-branch`，可 localStorage），不迁 SQLite。切走且该会话已有用户轮时，Composer 上画横幅「发送后这条会话会跟到当前分支」+ `旧 → 新`。记录只在 `agent.run` 认领成功后更新；开流失败横幅仍在。空会话 / 非 git / 脏树拒切 不画横幅。
- `workspace.gitRestore` 按 porcelain 拆已跟踪 / 未跟踪。对不上任何 path 抛 `RESTORE_NOTHING_MATCHED`，禁止 `{ok:true, restored:0}` 后让改动条藏掉。路径 jail 走 `resolveInsideWorkspace`。
- `workspace.openPreview` 点了若走 `openBrowserUrl` 会进右栏 `<webview>`，不是系统浏览器。必须 main `shell.openExternal`。html 必须 jail + 后缀校验 + 文件存在；URL 只认环回。禁止远程、禁止自动 `vite` / dev server。探索态不禁用。由 `preview-open-invariants` 守门。
- **隐患**：夹具工作区不是 git 仓库时，`git status` 失败被当成「没有未提交改动」，右侧审查空态与对话「本轮改动」打架。正确做法：`detectGitRepo`（`rev-parse --is-inside-work-tree`）把 `gitRepo: false` 与干净仓库拆开；空态走 `chat.reviewNotGit` + hint。停跑后 `describeReviewFiles` 有写盘 path 就用 `run.tools` 的 path；与 git 表求交为空（父仓 + 未跟踪目录）必须回落 path，禁止占位句。
- **隐患**：非 git 打开「审查」或 Ctrl+Shift+G（`pane.review`）整页白屏 `Maximum update depth exceeded`，新聊天也会。根因有两层：selector 里 `pathsFromLastTurn` 每次新数组；以及 `ReviewDiffPane` 在 `gitRepo === false` 早退之前对合成 last-turn 行调用不稳定的 `onSelectFile`。正确做法：selector 只订稳定引用；`gitRepo === false` 时 `ReviewView` 只挂空态，自动选文件 effect 直接 return；`onSelectFile` 用 `useCallback`。菜单「审查」和快捷键都要覆盖。
- **隐患**：归档只 deny 未决审批、不 abort 活泵，泵会在已归档会话里继续生成。`denyStored` 若在 decide 失败后兜底，活泵仍在。正确做法：先 `abortActiveRunMemory(..., { reason: "archive" })`，再 deny；run 仍在内存且 decide 失败则抛错中止归档。归档 abort 的 `turn.attention` 必须是 `neutral`。
- 审查栏 `gitCommit` 成功后必须 invalidate `["changes", workspaceId]`（改动条和 Review 共用这一份）。不要写成 `workspace-changes`，那条 query 不存在，提交后改动条会继续挂着已进 HEAD 的文件。
- 用户点 Review 提交：`requireCommitApproval`（默认开）时弹 `ConfirmDialog` 列出**已暂存**数量与说明，再调 `workspace.gitCommit`（默认 `stageAll: false`，禁止再默认 `git add -A`）。Agent `git_commit` 仍走 HMAC，并可 `add -A`。空工作树 main 直接拒。推送走 `workspace.gitPush`，无上游即拒。按文件或已展开目录暂存走 `workspace.gitStage`，成功后 invalidate `["changes", workspaceId]`。目录只把当前 porcelain 里该前缀下的**文件**交给 Git（展开用 `status --porcelain --untracked-files=all`，避免未跟踪目录被收成 `dir/` 后再整目录 add）。调用带 `--literal-pathspecs`（文件名里的 `*` `?` `[` 不当通配符）；不 `git add -A`，不把目录路径本身交给 git，不碰前缀外的文件。没有文件行抛 `STAGE_NOTHING_MATCHED`。SSH 暂存同一套参数。审查树「暂存此文件夹」包含工作区仍有改动的叶子，含索引和工作区都脏的文件。
- Review 主区出现横向空条纹：把全部 changed files 展开成 `FileDiff` 卡片流，且组件用 `flex-1` + `max-h-full`。滚动列给不出确定高度，diff 行塌成发丝。默认只渲染当前文件并 `fill`；叠放时必须 `compact`，禁止 `fill`。
- 右栏 tab 用 `hidden` 保活，不卸载。审查栏若订整份 `messages`、绑全局 `Ctrl+P`/`Ctrl+Enter`、或每次渲染 `parseUnifiedDiff`，流式输出会拖死整窗。隐藏时 `active=false`：不订 messages、不听快捷键、不发 `gitLog`。`Ctrl+P` 仍是打开 Files，不要截走。分支对比才拉 `upstream...HEAD`。
- 移除项目不是删文件夹。归档不是删除；永久删除走 `session.delete` / `session.deleteArchived`。
- Context 检查器禁止 Fake-Status-Chrome：不要写死 RAG 相似度、Prompt Cache %、HMAC 空闲守卫、3200 系统 token 地板，或未压缩卡 `usedTokens * 0.6` 的预计节省。`CitedSource` 没有 score；`TelemetryMetric` 没有 cache 字段。
- 会话芯片 `takeSessionContextChips` 只取走 `enabled !== false` 的项。排除芯片必须留在队列，否则发送后无法再点亮。
- `agent.inspectPrompt` 的 last-run 快照只在 main 进程内存，按 sessionId 覆盖。重启后回落 preview，不要写成已落库。压缩会 `clearInspectPromptSnapshot`；若快照仍在但早于 `compactedAt`，也走 preview。Enjoy Local 的 instructions = `systemPromptFor` + `customInstructions` + AGENTS.md 链（全局 → 根 → cwd，32KiB，见 `agent-runtime`）+ 其余常驻项目规则（`pickAlwaysOnRules`，预算 24k；有链时剥掉同名 AGENTS/CLAUDE/GEMINI）+ 技能索引（`formatSkillCatalog`，预算 8k，不含 SKILL.md 正文）。已压缩则 instructions 头带重读说明。ACP 检查器不得假装走了 ToolLoop 提示词，也不得列出 Enjoy 的 `write_file` 等工具名。preview 的 runtime 必须 `resolveRuntimeId`（会话覆盖 > 偏好），禁止只读 `prefs.runtimeId`。检查器 queryKey 要带 `runtimeId`，否则切引擎后仍吃旧缓存。带 globs 且未 `alwaysApply` 的规则不注入。全局技能没有工作区相对路径，模型不能 `read_file` 出 jail。
- 写盘检查点是 `refs/enjoy/checkpoints/*`，不是用户分支上的 commit。不要 `git commit` 到当前分支当「自动保存」，也不要 OpenHands 云沙箱。`git stash create` **不含未跟踪文件**（`write_file` 新建的正好是这类），必须用临时 `GIT_INDEX_FILE` + `read-tree HEAD` + `add -A` + `write-tree` + `commit-tree`。失败不得让写盘工具抛错。
- Windows runner 默认 `core.autocrlf` 会把检查点 / 暂存单测里的 `dirty\\n` 变成 `dirty\\r\\n`。fixture 仓库必须显式 `core.autocrlf=false` + `core.eol=lf`，不要改产品 Git 配置。
- Windows 文件名不能含 `*`。`gitStage`「字面 pathspec 不展开」只在 POSIX 上落盘 `wild*.txt`；Win 上跳过创建与暂存该文件，产品仍走 `--literal-pathspecs`。
- `restoreCheckpoint` 不是 `git reset --hard`，也不 `git clean -fd`（会扫到 ignored）。校验 `^refs/enjoy/checkpoints/\\d+$`，否则 `CHECKPOINT_REF_INVALID`。记账与还原都用临时 `GIT_INDEX_FILE`：`read-tree <sha>` + `checkout-index -a -f` **不得**写用户 `.git/index`，暂存区保持还原前状态。先 `previewCheckpoint` 列出快照外已跟踪 / 未跟踪路径。`restoreCheckpoint` 未带 `confirmDeleteUntracked: true` 且有未跟踪删除时**不改盘**，返回 `{ ok:false, code:CHECKPOINT_CONFIRM_REQUIRED, untrackedToDelete }`。确认后才删「当时 git 知道、但不在快照树里」的路径（`resolveInsideWorkspace` jail）。HEAD / 当前分支不动，文案禁止写成分支回退。找不到 `.git` 或 ref 抛 `CHECKPOINT_NOT_FOUND`。成功后 UI 必须 invalidate `["changes", workspaceId]`，**留在检查点作用域**看时间线，禁止偷切「未提交」。ACP 写盘不走 host，靠 `file.changed` / `run.end` 记账（每 run 最多一条），并 invalidate `["checkpoints", workspaceId]`。
- `@xterm/addon-unicode11` 会读 `term.unicode`（xterm 5 proposed API）。`new Terminal()` 不设 `allowProposedApi: true` 时 `loadAddon(Unicode11Addon)` 抛错，React effect 把整窗打成「Something went wrong」白屏。不要只在 addon 调用处 try/catch 当修复；构造终端时就要开旗。
- `open-terminal-link`「唯一 `window.openExternal` 调用点」扫描用 `path.relative`。Windows 产出反斜杠，和 posix 期望对不上，CI `check (windows-latest)` 会红。比较前必须 `split(sep).join("/")`，与 `repo-test-harness-invariants` 同一写法。
