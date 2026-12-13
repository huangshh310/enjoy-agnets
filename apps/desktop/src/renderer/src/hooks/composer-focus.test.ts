import assert from "node:assert/strict"
import { test } from "node:test"
import {
  canClaimComposerFocus,
  focusComposerAfterNewSession,
  focusComposerEndAfterPaint,
  isChatThreadPath,
  pathFromLocation,
  queueComposerFocus,
  registerComposerFocus,
  shouldClaimComposerFocus
} from "./composer-focus.ts"

test("只有对话表面 #/ 才自动对焦", () => {
  assert.equal(isChatThreadPath("/"), true)
  assert.equal(isChatThreadPath(""), true)
  assert.equal(isChatThreadPath("/settings/general"), false)
  assert.equal(isChatThreadPath("/kanban"), false)
  assert.equal(pathFromLocation("#/", "/"), "/")
  assert.equal(pathFromLocation("#/settings/general", "/"), "/settings/general")
})

test("侧栏按钮上的焦点可以抢走，输入框 / 对话框不行", () => {
  assert.equal(shouldClaimComposerFocus({ pathname: "/" }), true)
  assert.equal(shouldClaimComposerFocus({ pathname: "/", activeIsComposer: true }), true)
  assert.equal(shouldClaimComposerFocus({ pathname: "/", activeIsTypingField: true }), false)
  assert.equal(shouldClaimComposerFocus({ pathname: "/", activeInDialog: true }), false)
  assert.equal(shouldClaimComposerFocus({ pathname: "/settings/general" }), false)
})

test("新对话回焦同步调用，已在输入框则不抢", () => {
  const calls: string[] = []
  const unregister = registerComposerFocus(() => {
    calls.push("focus")
  })
  focusComposerAfterNewSession()
  queueComposerFocus()
  assert.deepEqual(calls, ["focus"])
  unregister()
})

test("放回输入框后等一帧再对焦末尾", async () => {
  const calls: string[] = []
  const unregister = registerComposerFocus(() => {
    calls.push("focus")
  })
  focusComposerEndAfterPaint()
  if (typeof requestAnimationFrame === "function") {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  }
  assert.deepEqual(calls, ["focus"])
  unregister()
})

test("会话标签的键盘导航保留焦点，鼠标激活与离开标签条后仍可回焦输入框", () => {
  function canClaim(inRail: boolean, visible: boolean) {
    const activeElement = {
      tagName: "BUTTON",
      closest: (selector: string) => inRail && selector === '[data-testid="session-tab-strip"]:not([data-session-pointer])',
      matches: (selector: string) => visible && selector === ":focus-visible"
    }
    return canClaimComposerFocus({ activeElement } as unknown as Document)
  }
  assert.equal(canClaim(true, true), false)
  assert.equal(canClaim(true, false), true)
  assert.equal(canClaim(false, true), true)
})

test("Electron 首次 loadFile 无 hash 时仍聚焦对话，设置页不能抢焦点", () => {
  function canClaim(hash: string) {
    const location = { protocol: "file:", pathname: "/out/renderer/index.html", hash }
    return canClaimComposerFocus({ activeElement: null, defaultView: { location } } as unknown as Document)
  }
  assert.equal(canClaim(""), true)
  assert.equal(canClaim("#/settings/general"), false)
})
