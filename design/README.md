# design/ — Spec 目录

本目录是 Enjoy Agents 的**设计契约**。代码可以演进，但变更必须先对照这里，再同步回去。

| 层 | 路径 | 角色 |
|---|---|---|
| **Spec（当前真相）** | `design/specs/*.md` | 按领域拆开的短契约。实现、修 bug、改行为时先读对应 spec。 |
| **Reference（背景）** | `design/references/*` | 长文、选型备忘、视觉全书。过时可以修，但不能单独当实现依据。 |
| **入口** | 仓库根 `AGENTS.md` | Agent 工作手册：读哪份 spec、何时必须改文档。 |
| **设计规约** | 仓库根 `DESIGN.md` | Agent 权威设计系统规约（Token 词表、Bento 布局、8 大命名 Anti-patterns）。 |

---

## Spec 分类

| ID | 文件 | 管什么 | 主要代码 |
|---|---|---|---|
| `product` | [specs/product.md](./specs/product.md) | 产品边界、分期、明确不做 | 仓库级决策 |
| `architecture` | [specs/architecture.md](./specs/architecture.md) | 进程模型、包职责、安全基线、Win/macOS/Linux | `apps/desktop/src/main`、`packages/*`、`detect/probe.ts` |
| `ui` | [specs/ui.md](./specs/ui.md) | 三卡片布局、token、组件来源 | `apps/desktop/.../ai-chat`、`packages/ui` |
| `affectui-pattern-adoption` | [specs/affectui-pattern-adoption.md](./specs/affectui-pattern-adoption.md) | 项目首页、工具账本、待审批交互参考 | `project-home/`、`run-ledger/`、`inbox/` |
| `agent-runtime` | [specs/agent-runtime.md](./specs/agent-runtime.md) | Agent 循环、工具、审批、模式 | `packages/agent-core`、`main/services/agent-runner.ts` |
| `computer-use` | [specs/computer-use.md](./specs/computer-use.md) | Enjoy Local 本机其它应用：观察账本、三端执行器、审批 | `builtin-tools/computer-use/`、`native/computer-use/` |
| `appsnap` | [specs/appsnap.md](./specs/appsnap.md) | macOS 独立窗口截图，贴进 Composer，不操控 | `native/appsnap/`、`services/appsnap/`、`settings/appsnap/` |
| `agent-cli` | [specs/agent-cli.md](./specs/agent-cli.md) | 本机 CLI 工具箱、ACP、探测 | `packages/agent-harness/src/agent-tools`、`acp/` |
| `providers` | [specs/providers.md](./specs/providers.md) | 协议工厂、vault、探测 | `packages/providers`、`main/services/secrets.ts` |
| `ipc` | [specs/ipc.md](./specs/ipc.md) | Zod 合约、频道、流事件 | `packages/ipc-contract`、`main/ipc.ts`、`preload` |
| `workspace` | [specs/workspace.md](./specs/workspace.md) | 工作区、文件、Git、终端 | `main/services/workspace.ts`、`terminal.ts` |
| `remote` | [specs/remote.md](./specs/remote.md) | SSH 远程工作区（位置不是引擎） | `main/services/ssh/`、`workspace-host-factory.ts` |
| `window` | [specs/window.md](./specs/window.md) | 无边框窗口、标题栏、窗口 IPC | `main/index.ts`、`components/layout` |
| `brand` | [specs/brand.md](./specs/brand.md) | 应用 logo、任务栏 / 打包图标 | `enjoy-ui-kit`、`AppMark`、`build/icon.*` |
| `settings` | [specs/settings.md](./specs/settings.md) | 设置 / Automations / Customize 路由 | `router.tsx`、`components/settings` |
| `ai-capabilities` | [specs/ai-capabilities.md](./specs/ai-capabilities.md) | AiRuntime、StreamEvent v2、UIMessage | `agent-core/runtime`、`ipc-contract` |
| `knowledge` | [specs/knowledge.md](./specs/knowledge.md) | 来源、索引、本地检索 | `packages/knowledge` |
| `media` | [specs/media.md](./specs/media.md) | 资产库、导出审批、Realtime | `packages/assets` |
| `workflow` | [specs/workflow.md](./specs/workflow.md) | Durable run、checkpoint | `agent-core/agents/workflow` |
| `mcp` | [specs/mcp.md](./specs/mcp.md) | Server、权限、隔离 App | `packages/mcp` |
| `observability` | [specs/observability.md](./specs/observability.md) | 本地指标、脱敏、OTEL | `telemetry-service` |
| `cli-usage` | [specs/cli-usage.md](./specs/cli-usage.md) | 本机 CLI transcript 扫描（12 源）；UI 合同仍以 `m1-usage` + `observability` 为准 | `cli-transcript-usage/`、`observability/components/cli-usage/` |
| `i18n` | [specs/i18n.md](./specs/i18n.md) | 中英界面语言，默认中文 | `renderer/src/i18n`、`packages/ui/i18n` |
| `skills` | [specs/skills.md](./specs/skills.md) | 技能生态、Agent 专属整备舱、Bento 集市与同步投影 | `components/skills`、`main/services/skills-service.ts` |
| `updates` | [specs/updates.md](./specs/updates.md) | 自动更新、发行说明、GitHub Releases | `main/services/app-update.ts`、`components/app-update/` |
| `m1-usage` | [specs/m1-usage-and-capabilities.md](./specs/m1-usage-and-capabilities.md) | 三路命名、Usage L1–L4、能力矩阵、配置边界 | `runtime-capabilities.ts`、`ai-chat/usage/`、`settings/agent-tools/` |
| `m2-attention` | [specs/m2-attention.md](./specs/m2-attention.md) | AttentionStrip、PermissionDock、Inbox 档案 | `stores/attention/`、`ai-chat/attention/`、`inbox/` |
| `m3-handoff` | [specs/m3-engine-handoff.md](./specs/m3-engine-handoff.md) | 换引擎 handoff、空态 checklist（同引擎换模是 I1，不是 handoff） | `agent-picker`、`empty-state` |
| `m4-registry` | [specs/m4-acp-registry.md](./specs/m4-acp-registry.md) | ACP Registry、自定义 agent、comingSoon 升级 | `agent-tools`、ACP spawn |
找不到对应 ID 时：先在本表加一行和空 spec，再写代码。不要把新领域塞进无关 spec。

---

## Reference

| 文件 | 内容 |
|---|---|
| [references/visual-system.md](./references/visual-system.md) | 原 `DESIGN.md`：色彩、字体、组件皮肤、Providers 交互全书 |
| [references/tech-stack.md](./references/tech-stack.md) | 原技术栈说明书：选型理由、禁令、分期 |
| [references/vercel-ai-sdk-7-feature-matrix.md](./references/vercel-ai-sdk-7-feature-matrix.md) | AI SDK 7 能力对照 + Enjoy Agents 落地状态 |
| [references/Enjoy Agents：Vercel AI SDK 7 全能力落地计划.md](./references/Enjoy Agents：Vercel AI SDK 7 全能力落地计划.md) | 全能力落地计划 |
| [references/acp-protocol.md](./references/acp-protocol.md) | ACP 官方协议摘录（stdio、configOptions / thought_level、Registry 国产 CLI）；落地以 agent-cli 为准 |
| [references/Enjoy Agents：ACP 多引擎宿主开发实现计划.md](./references/Enjoy Agents：ACP 多引擎宿主开发实现计划.md) | ACP 多引擎宿主分期；落地以 specs 为准 |
| [references/gap-audit-vs-github-agents.md](./references/gap-audit-vs-github-agents.md) | 对照 Orca / Cline / OpenHands / Goose / Hermes：假实现、半成品、该重设计的点 |
| [references/oss-agent-landscape-2026.md](./references/oss-agent-landscape-2026.md) | 2026 高星 Agent 星数榜与设计课；Enjoy 该加深的 seam（不是空壳清单） |
| [references/peer-qm-craft-synara-zeron.md](./references/peer-qm-craft-synara-zeron.md) | 对照 QM / Craft / Synara / Zeron：能在现有壳里展示什么（不是抄云/worktree/PR） |
| [references/multica-gap.md](./references/multica-gap.md) | 对照 Multica：抄会话工单节奏，不抄团队看板架构；落地以 specs 为准 |
| [references/cli-bind-ux.md](./references/cli-bind-ux.md) | CLI × 供应商引用的交互逻辑（对照 Cline / OpenCode / CC Switch；落地以 agent-cli 为准） |
| [references/emerging-agent-innovation.md](./references/emerging-agent-innovation.md) | 新兴 Agent 创新清单与 I1–I7 backlog（产品第一稿；落地以 specs 为准） |
| [references/i1-mid-model-switch.md](./references/i1-mid-model-switch.md) | I1 同引擎中途换模型短锁（Jojo；≠ M3 handoff；视觉真源见预览；不是当前真相，边界见 m3 spec） |
| [references/i4-automations.md](./references/i4-automations.md) | I4 本机 Automations 短锁（Jojo；手动/cron P0；webhook/保存后/工作单后置；local-only；视觉真源见 [`previews/i4-automations.html`](./previews/i4-automations.html)；不是当前真相，边界见 settings） |
| [references/i4-p1-webhook-onsave.md](./references/i4-p1-webhook-onsave.md) | I4-P1 Automations 保存后 / 本机 webhook 短锁（Jojo；仍 local-only、关应用不补跑、无云隧道默认开；视觉真源见 [`previews/i4-p1-webhook-onsave.html`](./previews/i4-p1-webhook-onsave.html)；接线已落 settings / ipc 当前真相；本文不是当前真相） |
| [references/auto-p2-missed-runs.md](./references/auto-p2-missed-runs.md) | AUTO-P2 错过运行诚实化短锁（Jojo Top5 ②；记跳过+原因，补跑最近一次默认关；视觉真源见 [`previews/auto-p2-missed-runs.html`](./previews/auto-p2-missed-runs.html)；基 `cb882a52`；实现等 ①；不是当前真相，边界见 settings） |
| [references/cost-p3-estimated-cost.md](./references/cost-p3-estimated-cost.md) | COST-P3 模型单价 + 估算成本短锁（Jojo Top5 ③；Enjoy Local 按单价估算，未知画「—」；视觉真源见 [`previews/cost-p3-estimated-cost.html`](./previews/cost-p3-estimated-cost.html)；基 main `cd48767d`；对照短锁原文 `cc718fb`；不是当前真相，边界见 observability / providers / ui / m1-usage） |
| [references/base-p0-locks.md](./references/base-p0-locks.md) | BASE-P0 三把短锁（Jojo；首启连模型 / CU Linux 四态诚实 / 空对话草稿与删除；【视觉真源】[`previews/base-p0-locks.html`](./previews/base-p0-locks.html)；基 main `e46d6c72`；不是当前真相，边界见 ui / settings / computer-use / workspace） |
| [references/i2-extensions-curated.md](./references/i2-extensions-curated.md) | I2 扩展精选短锁（Jojo；P0-H 壳只读精选；一键写入 `#/mcp` / `#/skills` SoT → P0-S；无收费店 / Registry 混入 / 宿主跑插件；视觉真源见 [`previews/i2-extensions-curated.html`](./previews/i2-extensions-curated.html)；接线已落 settings 当前真相；不是当前真相，边界见 settings） |
| [references/p0-composer-chrome-regression.md](./references/p0-composer-chrome-regression.md) | P0 Composer 铬条回归短锁（Jojo；C1 默认全引擎露出；视觉真源见预览；**呈现密度**冲突让路 [`p0-composer-slim.md`](./references/p0-composer-slim.md)；不是当前真相） |
| [references/p0-composer-slim.md](./references/p0-composer-slim.md) | P0 Composer 瘦身短锁（Jojo；常驻探索\|执行 + 单一引擎模型芯片 + 输入；P0-S 一行芯片；删脚注墙/双 Grok/目标阶段常驻；插队高于 I2；【视觉真源】[`previews/p0-composer-slim.html`](./previews/p0-composer-slim.html)；密度冲突以本锁为准，落地见 ui 当前真相） |
| [references/p2-agent-display-name.md](./references/p2-agent-display-name.md) | P2 命名身份短锁（Jojo；引擎可选显示名；芯片/列表/Inbox 用人话；空回退品牌名+模型；不抄小队/看板；【视觉真源】[`previews/p2-agent-display-name.html`](./previews/p2-agent-display-name.html)，锁 tip `8d43ae9`；不是当前真相，边界见 ui / settings / m2 / m3） |
| [references/m-cbd-f1-review-taxonomy.md](./references/m-cbd-f1-review-taxonomy.md) | M-CBD-F1：失败/取消勿挤待验收（产品短锁；落地以 m2-attention / ui 当前真相为准） |
| [references/m-d-g-ledger-sources-readable.md](./references/m-d-g-ledger-sources-readable.md) | 账本/来源可读性短锁；视觉真源见 `m-d-g-ledger-sources.html`（锁 tip `b1721a7`） |
| [references/plugin-extensions-hub.md](./references/plugin-extensions-hub.md) | 插件 / 扩展 / 技能 / MCP 仓库方案（产品第一稿；落地以 specs 为准） |
| [references/p0-s-skills-mcp-inject.md](./references/p0-s-skills-mcp-inject.md) | P0-S Skills/MCP 宿主透传短锁（Jojo；视觉真源见预览；不是当前真相） |
| [references/p0-r-remote.md](./references/p0-r-remote.md) | P0-R 远程第一刀：SSH 远程工作区（本机 UI，远端文件/CLI）；不是云 harness / 沙箱上轨 / worktree |
| [references/dev-plan-p0-h-i-r.md](./references/dev-plan-p0-h-i-r.md) | 执行计划：P0-H 扩展壳 + I2 精选 + I1 换模型 + P0-R SSH；落地以 specs 为准，本文不是当前真相 |
| [references/computer-use-codex-parity.md](./references/computer-use-codex-parity.md) | P0 Computer Use × Codex 对标短锁（Jojo；§3.2a–e Hard locks：TTL 重拍二次确认 / appKey / doctor=当前 helper / resume / Win·Linux 门；【视觉真源】[`previews/p0-computer-use.html`](./previews/p0-computer-use.html)；对标 tip `86228f9`；不是当前真相，边界见 computer-use spec） |
| [references/cu-p1-a-always-allow.md](./references/cu-p1-a-always-allow.md) | CU-P1-A Always-allow 短锁（Jojo；本机按应用持久簿 + Dock「始终允许此应用」；`allow_always` 只写簿、撤销只清簿；**2026-10-09 默认值改本会话**，见 [`cu-p1-p-polish.md`](./references/cu-p1-p-polish.md)；【视觉真源·写入规则】[`previews/cu-p1-a-always-allow.html`](./previews/cu-p1-a-always-allow.html)；默认高亮以 P 预览为准；基线 tip `63e5d8f`；不是当前真相，边界见 computer-use spec） |
| [references/cu-p1-p-polish.md](./references/cu-p1-p-polish.md) | CU-P1-P 体感打磨短锁（Jojo；审批默认收紧本会话 · 敏感警示+藏始终允许 · 空态真实应用示例 · 人话通知不泄输入；【视觉真源】[`previews/cu-p1-p-polish.html`](./previews/cu-p1-p-polish.html)；基 main `1893fa5`；不是当前真相，边界见 computer-use spec） |
| [references/cu-p0-c-overlay.md](./references/cu-p0-c-overlay.md) | CU-P0-C / CU-P1-O Overlay 短锁（Jojo 正式全文；冷静蓝边 + 右栏跟观察 + 一键/Esc 停；Dock 同宇宙；Explore 无 desktop_*；【视觉真源】[`previews/cu-p0-c-overlay.html`](./previews/cu-p0-c-overlay.html)；基线 tip `e7cdeb0`；不是当前真相，边界见 computer-use spec） |
| [references/cu-p1-b-composer-mention.md](./references/cu-p1-b-composer-mention.md) | CU-P1-B Composer `@桌面` / `@应用` 短锁（Jojo；偏置宿主 `desktop_*`，非插件店，不跳过审批；【视觉真源】[`previews/cu-p1-b-composer-mention.html`](./previews/cu-p1-b-composer-mention.html)；不是当前真相，边界见 computer-use spec） |
| [previews/explore-execute-p0.html](./previews/explore-execute-p0.html) | P0 探索/执行 + Sources 视觉真源（锁 tip `80faf22`） |
| [previews/cli-a-official-login.html](./previews/cli-a-official-login.html) | CLI-A 仅官方四家登录闭环视觉真源（锁 tip `a0ac8f5`；检测中 / 打开授权中 / 已登录 / 失败人话） |
| [previews/local-cli-dense-p0.html](./previews/local-cli-dense-p0.html) | 本机 CLI 密表唯一视觉真源（锁 tip `8bd7f6e`；预览内容 `add29a4`） |
| [previews/local-cli-dense-v2.html](./previews/local-cli-dense-v2.html) | 过程稿 stub（`8bd7f6e` 起）；勿按此路径接线 |
| [previews/local-cli-power-source.html](./previews/local-cli-power-source.html) | 动力源同构 + 抽屉同壳（历史预览） |
| [previews/p0-add-provider-discover.html](./previews/p0-add-provider-discover.html) | 绑定下拉发现性：菜单只列档案，添加在菜单外（锁 tip `033838f`） |
| [previews/cli-b-registry-install.html](./previews/cli-b-registry-install.html) | CLI-B Registry / 安装未就绪视觉真源（未找到 / 检测中 / 安装中 / 安装失败 / 仅复制 / 已就绪；锁 tip `6c02931`） |
| [previews/p0-b-drawer-trust.html](./previews/p0-b-drawer-trust.html) | 抽屉信任摘要：健康体检 + 本月用量（【视觉真源】P0-B，锁 tip `f48ab0d`） |
| [previews/p0-d-approval-discover.html](./previews/p0-d-approval-discover.html) | 智能体设置审批发现性：本机 CLI / 默认项共享摘要条，跳已有权限卡（【视觉真源】P0-D，锁 tip `1a435e4`） |
| [previews/p0-e-cli-outdated.html](./previews/p0-e-cli-outdated.html) | CLI 过旧/不兼容警告：永不绿灯就绪，次行例外与发送闸（【视觉真源】P0-E，锁 tip `4d33f07`） |
| [previews/p0-f-preview-open.html](./previews/p0-f-preview-open.html) | 完成条「在浏览器打开」（【视觉真源】P0-F，锁 tip `9a1a4ca`；系统浏览器，不嵌 Chromium） |
| [previews/p0-g-sources-detail.html](./previews/p0-g-sources-detail.html) | 气泡底脚芯片 → 右/底 sheet「本轮来源」（【视觉真源】P0-G，锁 tip `76b5ecd`；文件/技能/MCP，无来源无底脚） |
| [previews/p0-h-extensions-hub.html](./previews/p0-h-extensions-hub.html) | 扩展发现壳：设置两列 MCP \| Skills + 添加深链（【视觉真源】P0-H） |
| [previews/i2-extensions-curated.html](./previews/i2-extensions-curated.html) | H 同页精选：MCP\|Skills 卡写入 SoT + catalog 失败空态（【视觉真源】I2，设计锁，不宣称应用 1:1） |
| [previews/p0-s-skills-mcp-inject.html](./previews/p0-s-skills-mcp-inject.html) | Skills/MCP 宿主透传：已启用 SoT / 已注入本轮 / 引擎不支持（【视觉真源】P0-S，锁 tip `5282c60`） |
| [previews/p0-r-remote-workspace.html](./previews/p0-r-remote-workspace.html) | SSH 远程工作区：抽屉 / 顶条 /「远程 ≠ 引擎」（【视觉真源】P0-R，锁 tip `3a3e00b`） |
| [previews/m-cbd-session-ops.html](./previews/m-cbd-session-ops.html) | Multica P0 会话作业：安静 Inbox × 验收闸 × 运行账本（【视觉真源】M-CBD；账本+来源列密日志观感已被 `m-d-g-ledger-sources.html` 取代） |
| [previews/m-d-g-ledger-sources.html](./previews/m-d-g-ledger-sources.html) | M-D + P0-G 账本/来源可读性：分组折叠、文件名优先、诚实空态（【视觉真源】，锁 tip `b1721a7`；M-CBD 产品锁其余不变，F1 不在范围） |
| [previews/i1-mid-model-switch.html](./previews/i1-mid-model-switch.html) | 同引擎中途换模型：芯片 / 已切换 / 不支持 / 失败（【视觉真源】I1，锁 tip `6dfac6c`） |
| [previews/p0-composer-chrome.html](./previews/p0-composer-chrome.html) | P0 Composer 铬条回归：探索\|执行常在（C1）· 思考按能力 · 引擎/模型图标（【视觉真源】，锁 tip `f0187a6`；**密度/布局**让路 `p0-composer-slim`） |
| [previews/p0-composer-slim.html](./previews/p0-composer-slim.html) | P0 Composer 输入区瘦身：单一引擎·模型芯片 · 扩展一行 · 勿画反例（【视觉真源】P0 Composer 输入区瘦身 · Luna；密度冲突压过 chrome） |
| [previews/p2-agent-display-name.html](./previews/p2-agent-display-name.html) | P2 命名身份：芯片/侧栏/Inbox 人话显示名 · 空回退品牌名+模型 · 设置或 Picker 重命名 · 悬停见真名 · 勿画小队/看板（【视觉真源】P2 · Luna；锁 tip `8d43ae9`；设计锁，不宣称应用 1:1） |
| [previews/i4-automations.html](./previews/i4-automations.html) | I4 本机 Automations：紧凑列表 / 380px 抽屉 / 运行中 / 失败进 Inbox（【视觉真源】；加深现有壳，不宣称应用 1:1） |
| [previews/i4-p1-webhook-onsave.html](./previews/i4-p1-webhook-onsave.html) | I4-P1 webhook + 保存后：列表徽章 / 本机端口 :8765 / 脚注非公网 / 反例划掉（【视觉真源】；沿 I4 壳，不宣称应用 1:1） |
| [previews/auto-p2-missed-runs.html](./previews/auto-p2-missed-runs.html) | AUTO-P2 错过运行诚实化：已跳过三态 / 错过 N 次 / 补跑开关默认关 / 补跑标 / Dock 来源句（【视觉真源】AUTO-P2 · Luna；基 `cb882a52`；设计锁，不宣称应用 1:1） |
| [previews/cost-p3-estimated-cost.html](./previews/cost-p3-estimated-cost.html) | COST-P3 估算成本：用量行六态 / meter 已知部分 / 供应商单价栏 / trace 不再恒 0 / 反例划掉（【视觉真源】COST-P3 · Luna；基 main `cd48767d`；产品锁见 [`references/cost-p3-estimated-cost.md`](./references/cost-p3-estimated-cost.md)；示例数字，不宣称应用 1:1） |
| [previews/base-p0-locks.html](./previews/base-p0-locks.html) | BASE-P0 首启/CU Linux/空对话：连模型步五变体 / 末屏诚实 / 无密钥非红 / CU 四态 / 草稿不进列表 / 删除确认（【视觉真源】BASE-P0 · Luna；基 main `e46d6c72`；产品锁见 [`references/base-p0-locks.md`](./references/base-p0-locks.md)；设计锁，不宣称应用 1:1） |
| [previews/p0-computer-use.html](./previews/p0-computer-use.html) | P0 Computer Use：doctor=当前 helper · 本会话任意桌面默认关折叠 · 允许一次/本会话允许此应用/拒绝 · §3.2a stale→重拍→二次确认 · act 蓝边 + 右栏名片 · Explore 无 desktop_act（【视觉真源】P0 · Luna；反例：无第二套遥控器、无脚注墙、无双引擎条、无空「已连接」） |
| [previews/cu-p1-r-second-confirm.html](./previews/cu-p1-r-second-confirm.html) | CU-P1-R `needs_second_confirm` 并排二次确认：批前观察\|重拍后缩略图 · 缺图诚实失败禁静默 click · 人为换窗进此卡（【视觉真源】CU-P1-R · Luna；补厚 p0 §3.2a；基线 tip `ac12110`） |
| [previews/cu-p1-a-always-allow.html](./previews/cu-p1-a-always-allow.html) | CU-P1-A Always-allow：Dock 四态 + 无稳 appKey 隐藏第三项 · 设置「始终允许的应用」撤销/空态 · 硬每次问不被簿盖住（【视觉真源】CU-P1-A 写入规则 · Luna；默认高亮已过时，见 [`cu-p1-p-polish.html`](./previews/cu-p1-p-polish.html)；基线 tip `63e5d8f`；产品锁见 [`references/cu-p1-a-always-allow.md`](./references/cu-p1-a-always-allow.md)） |
| [previews/cu-p1-p-polish.html](./previews/cu-p1-p-polish.html) | CU-P1-P 体感打磨：本会话默认 · 敏感警示 · 空态真实 `@应用` · 人话通知四态 · 反例划掉（【视觉真源】CU-P1-P · Luna；基 main `1893fa5`；产品锁见 [`references/cu-p1-p-polish.md`](./references/cu-p1-p-polish.md)；不宣称应用 1:1） |
| [previews/cu-p0-c-overlay.html](./previews/cu-p0-c-overlay.html) | CU-P0-C / CU-P1-O Overlay：A 主态蓝边+右栏同步 · 停/Esc 熄 · 空态不装在控 · Explore 桌面仅执行 · 反例含空成功条（【视觉真源】overlay SoT · Luna；jojo 正式短锁；基线 tip `e7cdeb0`；产品锁见 [`references/cu-p0-c-overlay.md`](./references/cu-p0-c-overlay.md)） |

---

## 文档更新协议

**代码与文档必须同一次改动里对齐。** 触发条件见根目录 `AGENTS.md`「何时必须更新文档」。

每份 spec 保持同一骨架，方便扫：

```markdown
# spec/<id>

> 一句话职责。最后更新：YYYY-MM-DD

## 当前真相
## 不变量
## 代码入口
## 已知坑
```

- **当前真相**：现在代码实际怎么做，不是愿景。
- **不变量**：打破就会出安全 / 架构事故的规则。
- **已知坑**：修 bug 或踩坑后必须补的条目（现象 → 根因 → 正确做法）。
- 愿景、第二期能力写在 `product` 分期或 `references/tech-stack.md`，不要假装已经落地。
