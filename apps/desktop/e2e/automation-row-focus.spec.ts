/**
 * 自动化整行点开抽屉；鼠标打开后 Esc 回焦不留橙环。
 */
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { expect, test } from "@playwright/test"

const mainEntry = join(process.cwd(), "out/main/index.js")
const shots = join(process.cwd(), "test-results", "automation-row-focus")

test("自动化抽屉：Esc 回行且无环；取消放弃恢复编辑焦点", async () => {
  test.setTimeout(120_000)
  test.skip(!existsSync(mainEntry), "out/main/index.js missing; run desktop build first")
  const playwright = await import("playwright")
  const electron = playwright._electron
  if (!electron?.launch) {
    test.skip(true, "playwright electron launcher unavailable")
    return
  }
  mkdirSync(shots, { recursive: true })
  const workspace = mkdtempSync(join(tmpdir(), "enjoy-auto-row-ws-"))
  const userData = mkdtempSync(join(tmpdir(), "enjoy-auto-row-ud-"))
  writeFileSync(join(workspace, "readme.md"), "# e2e\n")
  const app = await electron.launch({
    args: [mainEntry, "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
    cwd: process.cwd(),
    timeout: 45_000,
    env: {
      ...process.env,
      ENJOY_E2E_STUB: "1",
      ENJOY_E2E_CHAT_READY: "key",
      ENJOY_E2E_LANG: "zh",
      ENJOY_E2E_WORKSPACE: workspace,
      ENJOY_E2E_USERDATA: userData,
      ENJOY_DEV_SEED_AUTO_P2: "1"
    }
  })
  try {
    const window = await app.firstWindow()
    await window.waitForSelector("#root", { timeout: 20_000 })
    await window.waitForFunction(() => (document.querySelector("#root")?.childElementCount ?? 0) > 0, undefined, {
      timeout: 20_000
    })
    await window.setViewportSize({ width: 1440, height: 900 })
    await window
      .waitForSelector('button:has-text("跳过设置"), [data-testid="composer-input"]', { timeout: 20_000 })
      .catch(() => undefined)
    const skipGuide = window.getByRole("button", { name: "跳过设置" })
    if ((await skipGuide.count()) > 0) await skipGuide.click()
    await window.evaluate(() => {
      location.hash = "#/automations"
    })
    await window.locator('[data-testid="page-automations"]').waitFor({ timeout: 15_000 })
    const noon = window.locator('[data-testid="automation-row"]').filter({ hasText: "午间改动复盘" })
    await expect(noon).toBeVisible({ timeout: 12_000 })
    const rowBox = await noon.boundingBox()
    expect(rowBox).toBeTruthy()
    // 点行左侧空白，不是标题文字；overlay 必须接到整行点击。
    await window.mouse.click(rowBox!.x + 12, rowBox!.y + rowBox!.height / 2)
    await expect(window.locator("#automation-editor-title")).toBeVisible({ timeout: 12_000 })
    await window.screenshot({ path: join(shots, "p2_automation_row_click.png"), fullPage: true })
    await window.keyboard.press("Escape")
    await expect(window.locator("#automation-editor-title")).toHaveCount(0, { timeout: 8_000 })
    const openBtn = noon.locator('[data-testid="automation-row-open"]')
    await expect(openBtn).toHaveAttribute("data-pointer-return", "")
    await expect.poll(() => openBtn.evaluate((el) => el === document.activeElement)).toBe(true)
    // Esc 仍是键盘 modality，:focus-visible 可能为真；可见环必须被 pointer-return 压掉。
    expect(await openBtn.evaluate(hasVisibleFocusRing)).toBe(false)
    await window.screenshot({ path: join(shots, "p2_automation_esc_no_ring.png"), fullPage: true })

    await openBtn.click()
    const drawer = window.locator('[data-settings-drawer-surface]')
    const name = drawer.getByRole("textbox", { name: "名称", exact: true })
    await expect(name).toBeVisible()
    await name.fill("午间改动复盘（未保存）")
    const discard = window.getByRole("dialog", { name: "放弃未保存的修改？" })
    await window.keyboard.press("Escape")
    // Deliberately press Escape on first visibility, before waiting for modal autofocus.
    await expect(discard).toBeVisible()
    await window.keyboard.press("Escape")
    await expect(discard.and(window.locator('[data-state="open"]'))).toHaveCount(0)
    await expect(discard).toHaveCount(0)
    await expect(name).toBeFocused()
    await expect(name).toHaveValue("午间改动复盘（未保存）")
    await window.keyboard.press("Tab")
    await expect(drawer.locator(":focus")).toHaveCount(1)

    await window.keyboard.press("Escape")
    await expect(discard).toBeVisible()
    await expect(discard.getByRole("button", { name: "继续编辑", exact: true })).toBeFocused()
    await discard.getByRole("button", { name: "放弃", exact: true }).click()
    await expect(drawer).toHaveCount(0)
    await expect(openBtn).toBeFocused()
    expect(await openBtn.evaluate(hasVisibleFocusRing)).toBe(false)
    await expect(noon).not.toContainText("未保存")
  } finally {
    const proc = app.process()
    await Promise.race([app.close(), new Promise((resolve) => setTimeout(resolve, 1_500))]).catch(() => undefined)
    try {
      proc?.kill("SIGKILL")
    } catch {
      /* already gone */
    }
    rmSync(workspace, { recursive: true, force: true })
    rmSync(userData, { recursive: true, force: true })
  }
})

function hasVisibleFocusRing(el: Element) {
  const style = getComputedStyle(el)
  if (style.outlineStyle !== "none" && Number.parseFloat(style.outlineWidth) > 0) return true
  const shadows = style.boxShadow
  if (!shadows || shadows === "none") return false
  return [...shadows.matchAll(/(-?\d+(?:\.\d+)?)px/g)]
    .map((match) => Number(match[1]))
    .some((value) => Math.abs(value) > 0.1)
}
