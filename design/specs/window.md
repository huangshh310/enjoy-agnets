# spec/window

> 无边框桌面窗：系统按钮在渲染进程，操作在主进程。最后更新：2026-12-14（Windows 普通窗口四角）；2026-10-27（gpu-info-update 不再回叫 getGPUInfo；加载中不排 executeJavaScript；macOS 关光窗口不 flush）

## 当前真相

`BrowserWindow` 配置（`apps/desktop/src/main/index.ts`）：

- `frame: false`、`transparent: true`、`hasShadow: false`
- `backgroundColor: "#00000000"`。macOS 注入 `vibrancy: "fullscreen-ui"`。Windows **不要** `backgroundMaterial: "acrylic"`：acrylic 铺满矩形 HWND，CSS `rounded-2xl` 切不掉四角。磨砂只走 `WindowFrame` + `skins/glass.css`。
- 默认 1440×920，最小 1100×720。`ENJOY_E2E_STUB=1` 且未打包时最小降到 400×300，便于 733×480 巡检；正式包仍是 1100×720
- `autoHideMenuBar: true`
- `webPreferences.additionalArguments` 带 `--enjoy-gpu-compositing=on|off`。`app.whenReady` 后读 `app.getGPUFeatureStatus()` **和** `app.getGPUInfo("complete")`：`gpu_compositing` / `webgl` 必须是硬件 `enabled*` 才写 `on`。`disableHardwareAcceleration` / `--disable-gpu` / SwiftShader / LLVMpipe / `--use-gl=disabled` / `--use-angle=swiftshader` 一律 `off`。`child-process-gone` type=GPU 立刻 off；`gpu-info-update` 只读已经更新的 `getGPUFeatureStatus()`，不再在回调里调用 `getGPUInfo("complete")`。页面 `isLoading` 时不 `executeJavaScript`。`dom-ready` 用当时旗标写一次；加载过程中旗标又变了，同一 `webContents` 只挂一次 `did-finish-load`，加载结束后补写最新旗标。禁止改挂 `did-stop-loading`。preload 启动时写到 `html[data-gpu-compositing]`，不新开 IPC。e2e stub 默认仍 `disableHardwareAcceleration()`；`ENJOY_E2E_ALLOW_GPU=1` 才跳过。

路由根用 `WindowFrame` 包一层：外框默认 `rounded-2xl` + `border-border-button-default` + `bg-background-full`；Windows 经典皮肤普通窗四角 8px，最大化仍 `rounded-none border-0` 贴边。Windows 启动时由 `navigator.platform` 设置 `html[data-window-platform="win32"]`；不论 GPU 状态，`html` / `body` / `#root` 保持透明，软件合成的实心底从 `WindowFrame` 和内部画布开始。Windows 仍由透明窗和 CSS 裁角，不依赖 DWM 的自动圆角，不改变贴靠、双击、缩放或其他系统行为。顶栏 `WindowTitleBar`（高 36px）；内容区可选择文本。

标题栏：

- 整条 `-webkit-app-region: drag`，双击切换最大化
- 侧栏折叠、页面后退/前进、辅助开关、窗口按钮 `no-drag`
- 左侧不再放 `AppMark` / `AppWordmark`。紧跟 macOS 红绿灯（Win / Linux 无红绿灯，从左边距起）是侧栏折叠和后退/前进。不改 `titleBarStyle`，也不加原生 `hiddenInset` 的约 78px：自绘红绿灯已经占着左上角，再留一段空白会把按钮推离红绿灯
- 后退/前进是应用内页面历史，不是 `webContents.goBack()`。每个窗口一份栈，不持久化、不跨窗口共享。新窗口的渲染进程只 seed 当前页，不复制来源窗口的 past/future。拖出标签成新窗口这条路径没有做
- 鼠标侧键在 `mouseup` 上走应用内栈；`mousedown` 只 `preventDefault`。Windows 另在主进程 `app-command` 上拦住 `browser-backward` / `browser-forward`，避免 Chromium 再 `history.back()`。内容区 150ms 位移：后退向右，前进向左。是否位移在改栈的同一刻决定：当前页 `running`，或目标会话的 parked run 仍在输出，或系统减少动效时，不做位移
- 删除当前页落到 past 末尾。past 空则回到空的新聊天（不 `session.create`）。空项目页同样只切工作区并清前台会话，不打开第一条会话，也不新建
- 窗口标题走 `BrowserWindow.setTitle`（Win 任务栏、macOS 程序坞窗口列表和调度中心、Linux 同一套）。Chat 走 `displaySessionTitle`：真会话题，或占位「新对话」/ `New agent`（按界面语言）；不要把库里的 `New agent` 摊给中文用户，也不再用工作区名顶会话题。设置、知识库等模块恢复 `Enjoy Agents`。renderer 只传 `label`（去掉换行，最长 80），main 写成 `{label} — Enjoy Agents`；空串恢复品牌名。renderer 不能传入完整标题。macOS 屏幕左上角菜单栏里的应用名不走 `setTitle`，那是 bundle 名，见 `brand` spec
- 右侧：有更新时先画「有更新」芯片（`no-drag`，点开发行说明），再接小号昼/夜与语言胶囊（`--toggle-size: 10px`）。Win / Linux 最后才是最小化 / 最大化·还原 / 关闭，线标，顺序从左到右是最小化、缩放、关闭
- macOS 不画这三颗线标。窗口按钮在左上角，侧栏折叠和历史按钮跟在后面：三颗 12px 圆点，顺序是关闭（红）、最小化（黄）、缩放（绿）。悬停才露出符号；窗口失焦时三颗变灰。renderer 用 `navigator.platform` 判断，不读 `process.platform`。仍然是自绘按钮，不改 `frame: false`，也不开原生标题栏 overlay
- 任务栏 / 最小化缩略图走 `BrowserWindow.icon`（Windows 用 `resources/icon.ico`）。macOS Dock / Cmd+Tab 另走 `app.dock.setIcon`，窗标选项在 Darwin 上无效。详见 `brand` spec。

IPC：`window.minimize` | `toggleMaximize` | `isMaximized` | `close` | `forceQuit` | `setTaskbarTitle` | `openExternal`。最大化状态用 `window.maximized-changed` 推送，renderer 另听 `resize` 做一次校对。Windows 透明无边框不信 `BrowserWindow.isMaximized()`：放大按显示器 `workArea` `setBounds`，还原用放大前矩形；标题栏 drag 双击走 `WM_NCLBUTTONDBLCLK`。`openExternal` 入参 Zod `WindowOpenExternalInput`，只收 http(s)，拒 userinfo 凭据；main `URL` 复验后 `shell.openExternal`。失败回 `{ ok: false, code }`，不抛。`window.openExternal` **只能**从用户手势回调调用（目前是终端 WebLinks 点击）；禁止程序化 / 自动打开。

关窗 / ⌘Q：有 `running`、当前或后台 `pendingApproval` / Attention 审批时弹出 ConfirmDialog，确认才 `forceQuit`（`markQuitAllowed` 后 `app.quit`）。空闲标题栏关闭仍走 `window.close`（macOS 可留 Dock）。`before-quit` 未放行时 `preventDefault` 并推 `window.quit-requested`；清理改到 `will-quit`。`flushActiveRuns({ failClosed: true })` **只**在真退出：`will-quit`，以及非 darwin `window-all-closed`（随后 `app.quit`）。macOS 关光窗口应用还在 Dock：`shouldFlushRunsOnWindowAllClosed("darwin")===false`，不写库、不 fail-closed。Win / Linux 关最后一扇窗是真退出。

单实例：`registerAssetScheme` 之后立刻 `app.requestSingleInstanceLock()`（`single-instance.ts`）。拿不到锁的进程 `markQuitAllowed()` 后 `app.exit(0)`（不是 `quit()`，避免再进 `will-quit` 碰共享库）。`will-quit` / `before-quit` / `window-all-closed` 都先看 `isPrimaryInstance()`。拿到锁的实例听 `second-instance`：已有窗则 `restore` + `show` + `focus`；无窗且 `app.isReady()` 才 `createWindow`。孤儿续跑挂第一扇窗的 `webContents.once("did-finish-load")`（`restore-after-load.ts`），每个进程一次；`createWindow` 当下和窗口重建都不再跑。三端差异：Windows / Linux 二次启动走 `second-instance`；macOS 点 Dock 重开已在跑的应用走 `activate`（无窗才重建），命令行再拉起第二份进程才走 `second-instance`。E2E 仍拿锁，并给独立 `ENJOY_E2E_USERDATA`。

## 不变量

- 窗口控制不经过业务 agent 频道。preload 的 `ide.window` 是唯一入口。
- 可点击控件必须 `no-drag`，否则 Windows 上点不中。
- 最大化时 `WindowFrame` 去掉圆角与边框贴边。不要把 `frame: true` 开回去。
- 不要引入第二套原生标题栏或 OS caption overlay（除非补一份新 spec）。

## 代码入口

- 创建窗口：`apps/desktop/src/main/index.ts`
- 单实例锁：`apps/desktop/src/main/services/single-instance.ts`（`index.ts` 在 `whenReady` 之前调用）
- 孤儿续跑时机：`apps/desktop/src/main/services/restore-after-load.ts`（首窗 `did-finish-load`）
- IPC：`apps/desktop/src/main/ipc.ts`、`packages/ipc-contract/src/window.ts`；外链 `main/services/window-open-external.ts`
- 放大/还原：`apps/desktop/src/main/services/window-maximize.ts`
- UI：`apps/desktop/src/renderer/src/components/layout/window-frame.tsx`、`window-title-bar.tsx`、`window-chrome.ts`、`mac-traffic-lights.tsx`、`window-glyph-controls.tsx`、`title-bar-toggles.tsx`
- 页面历史逻辑：`apps/desktop/src/renderer/src/hooks/nav-history/`（纯栈 `nav-history.ts`，观察与恢复 `nav-history-controller.ts`）。标题栏按钮和位移在 `components/layout/nav-history/`
- 拦住 Windows 原生侧键：`apps/desktop/src/main/services/block-native-history.ts`
- 调用：`apps/desktop/src/renderer/src/lib/window-control.ts`
- 退出确认：`main/services/window-quit.ts`、`layout/window-quit-guard.tsx`

## 已知坑

- **隐患**：`gpu-info-update` 里再调 `app.getGPUInfo("complete")` 会把同一事件打回来。每次发布都 `executeJavaScript`，页面还在加载时 Electron 用 `once('did-stop-loading')` 排队，启动日志出现 `11 did-stop-loading listeners`，随后监听一直涨，窗口转不动。正确做法：这个事件只读 `getGPUFeatureStatus()`；`getGPUInfo("complete")` 只在启动时拉一次，且进行中不重入。`isLoading()` 为真时不排脚本。`dom-ready` 写当时的旗标；若 complete info 在 `dom-ready` 之后、加载结束之前才到，不能把这次发布丢掉，否则硬件合成会停在 off。加载中记住最新旗标，`did-finish-load` 补写一次。不要在加载中 `executeJavaScript`，也不要改用 `did-stop-loading`。
- `transparent: true` + 无阴影时，圆角靠 `WindowFrame` 的 `overflow-hidden` + `rounded-2xl` 裁切。`html`/`body` 若再铺 `background-full`，四角会露出方块。Windows 不要开 acrylic 抢 HWND。特别是软件渲染或 GPU 标记未就绪时，通用样式会以更高权重在 `body` 和 `#root` 填充实心底，单改外框半径不能解决；检查 `app.css` 的 Windows 透明覆盖及 `e2e/window-corners.spec.ts`。桌面实测另需 Windows 本机在深浅背景检查普通窗 → 最大化 → 还原，不能把页面截图当成系统合成结果。
- Windows 透明无边框上 `isMaximized()` 常为 false，`unmaximize()` 空操作，标题栏 drag 双击也不会还原。按钮仍显示 □。切换必须按 workArea 记忆 bounds，不要只调用 `maximize()`/`unmaximize()`。
- 在 drag 区域里放输入框 / 下拉必须单独标 `no-drag`，否则无法聚焦。
- macOS `activate` 会在无窗时重建窗口；IPC 必须能重新 `registerIpc`（先 `unregister` 或靠守卫）。Dock 重开不是 `second-instance`，不要把两件事写成一条路径。
- 第二实例若走 `app.quit()`，`will-quit` 会 `stopAutomationScheduler` → `stampAutomationAlive` → `getDatabase`，可能对主实例的库跑迁移或覆盖 `scanFromAt`。必须 `app.exit(0)`，且退出钩子先看是不是主实例。
- 第二实例若先注册 `before-quit` 再退出，退出确认会 `preventDefault` 把失败者卡住。必须先 `markQuitAllowed()`，且不要给失败者挂 `whenReady` 调度。
- `before-quit` 里 `preventDefault` 必须同步。放行旗 `isQuitAllowed` 未立时不要跑 `flushActiveRuns`；确认后走 `forceQuit`。空闲关最后一扇窗会再进 `before-quit`：窗口已毁则直接放行，不要对着 destroyed `webContents` 推事件。
- `autoUpdater.quitAndInstall` 也会进 `before-quit`。安装前必须 `markQuitAllowed()`，否则更新会被退出确认卡住。非 darwin 最后一扇窗 `window-all-closed` 里同样要先放行再 `app.quit()`。
- **隐患**：macOS `window-all-closed` 曾调用 `flushActiveRuns`，关光窗口应用还在时写检查点失败会 fail-closed 结清未决。正确做法：只有 `will-quit` / 非 darwin 关最后一扇窗才 flush + fail-closed；darwin 关窗不碰库。测试：`flush-agent-run.test.ts`。
- 页面历史在渲染进程内存里。刷新或新开窗口不会带回 past/future。删除当前会话或项目时落到 past 末尾；past 空则回到空的新聊天，不创建会话。项目已不在时只清工作区指针。不要把滚动、草稿、流式半截写进条目。
- 侧键不要只绑 `mousedown`。Chromium 在 `mouseup` 上后退；只在按下时 `preventDefault` 拦不住，应用内 `navigate` 推上去的条目会被原生 `history.back()` 弹掉。
- 内容区位移不要等恢复完成再看 `running`。`loadSession` 会把前台 run 停进 park，effect 里再读已经是 false，正在输出的页面仍会滑。要在 `back` / `forward` / `jump` 改栈时决定，结果放在 `slide`。
