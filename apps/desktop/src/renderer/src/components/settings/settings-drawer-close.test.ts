/**
 * 抽屉关闭：Esc 与关闭钮 no-drag。
 */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import {
  handleDrawerClosePointer,
  isSettingsDrawerOpen,
  shouldLeaveSettingsOnEscape
} from "./settings-drawer-close.ts"

const dir = dirname(fileURLToPath(import.meta.url))

test("settings drawer uses the shared modal layer, not a window Escape listener", () => {
  const src = readFileSync(join(dir, "settings-side-drawer.tsx"), "utf8")
  assert.match(src, /<Dialog open=\{open\} onOpenChange=/)
  assert.match(src, /<DialogSurface/)
  assert.match(src, /onCloseAutoFocus=/)
  assert.match(src, /data-settings-drawer="open"/)
  assert.match(src, /data-app-region="no-drag"/)
  assert.match(src, /aside[\s\S]*z-10/)
  assert.match(src, /top-9/)
  assert.doesNotMatch(src, /addEventListener\("keydown"|<button/)
})

test("Esc 在供应商抽屉只关抽屉，不离开设置", () => {
  const src = readFileSync(join(dir, "providers/provider-editor-drawer.tsx"), "utf8")
  assert.match(src, /SettingsSideDrawer/)
  assert.equal(
    shouldLeaveSettingsOnEscape({
      key: "Escape",
      defaultPrevented: true,
      drawerOpen: true,
      overlayModule: true
    }),
    false
  )
})

test("Esc 在智能体配置抽屉只关抽屉，不离开设置", () => {
  const src = readFileSync(join(dir, "agent-tools/agent-tool-config-drawer.tsx"), "utf8")
  assert.match(src, /SettingsSideDrawer/)
  assert.equal(
    shouldLeaveSettingsOnEscape({
      key: "Escape",
      defaultPrevented: false,
      drawerOpen: true,
      overlayModule: true
    }),
    false
  )
})

test("Esc 无抽屉仍离开设置", () => {
  assert.equal(
    shouldLeaveSettingsOnEscape({
      key: "Escape",
      defaultPrevented: false,
      drawerOpen: false,
      overlayModule: true
    }),
    true
  )
  const nav = readFileSync(join(dir, "../app-shell/routing/use-shell-navigation.ts"), "utf8")
  assert.match(nav, /isSettingsDrawerOpen/)
  assert.match(nav, /shouldLeaveSettingsOnEscape/)
})

test("the settings route can identify an open drawer", () => {
  assert.equal(isSettingsDrawerOpen({ querySelector: (sel) => sel.includes("data-settings-drawer") ? {} : null }), true)
  assert.equal(isSettingsDrawerOpen({ querySelector: () => null }), false)
})

test("关闭钮 pointerdown 先 preventDefault 再关，右键不关", () => {
  const calls: string[] = []
  handleDrawerClosePointer(
    { button: 0, preventDefault: () => calls.push("prevent") },
    () => calls.push("close")
  )
  assert.deepEqual(calls, ["prevent", "close"])
  const ignored: string[] = []
  handleDrawerClosePointer(
    { button: 2, preventDefault: () => ignored.push("prevent") },
    () => ignored.push("close")
  )
  assert.deepEqual(ignored, [])
})

test("自动化抽屉 X 带 no-drag 且点击关闭", () => {
  const src = readFileSync(
    join(dir, "../automations/components/automation-drawer.tsx"),
    "utf8"
  )
  const mark = src.indexOf('data-testid="automation-drawer-close"')
  assert.ok(mark >= 0)
  const close = src.slice(Math.max(0, mark - 280), mark + 320)
  assert.match(close, /onPointerDown=\{/)
  assert.match(close, /handleDrawerClosePointer/)
  assert.match(close, /onClick=\{onClose\}/)
  assert.match(close, /data-app-region="no-drag"/)
  assert.match(close, /\[app-region:no-drag\]/)
  assert.match(close, /APP_REGION_NO_DRAG_STYLE|WebkitAppRegion/)
})

test("供应商抽屉 X 同样 pointerdown 关闭，避免失焦吞第一次 click", () => {
  const src = readFileSync(join(dir, "providers/provider-editor-drawer-chrome.tsx"), "utf8")
  assert.match(src, /onPointerDown=\{/)
  assert.match(src, /handleDrawerClosePointer/)
  assert.match(src, /onClick=\{onClose\}/)
})

test("其它共用抽屉头的关闭钮也标 no-drag", () => {
  const files = [
    "providers/provider-editor-drawer-chrome.tsx",
    "agent-tools/agent-tool-config-dialog-chrome.tsx",
    "agent-tools/custom-acp-agent-dialog.tsx",
    "../ai-chat/thread/sources/source-detail-sheet.tsx"
  ]
  for (const name of files) {
    const src = readFileSync(join(dir, name), "utf8")
    assert.match(src, /data-app-region="no-drag"/, `${name} missing no-drag`)
    assert.match(src, /\[app-region:no-drag\]/, `${name} missing CSS no-drag`)
  }
})

test("自动化列表不画空闲徽章", () => {
  const src = readFileSync(
    join(dir, "../automations/components/automation-row.tsx"),
    "utf8"
  )
  assert.match(src, /if \(status === "idle"\) return null/)
  assert.doesNotMatch(src, /statusIdle/)
})
