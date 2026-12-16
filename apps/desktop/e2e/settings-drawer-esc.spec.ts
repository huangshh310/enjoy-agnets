/**
 * 抽屉开着时 Esc 只关抽屉，设置页还在。
 */
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { expect, test, type Locator, type Page } from "@playwright/test"

import { forceTheme } from "./base-p0-1-launch"

const mainEntry = join(process.cwd(), "out/main/index.js")

test("供应商抽屉 Esc 只关抽屉，设置还在", async () => {
  const window = await launchSettingsWindow()
  if (!window) return
  const { page, app } = window
  try {
    await page.evaluate(() => {
      location.hash = "#/settings/providers"
    })
    await page.setViewportSize({ width: 733, height: 480 })
    await forceTheme(page, "dark")
    const edit = page.getByRole("button", { name: "编辑", exact: true }).first()
    await edit.focus({ timeout: 15_000 })
    await page.keyboard.press("Enter")
    const drawer = page.locator('[data-settings-drawer="open"]').getByRole("dialog")
    await expect(drawer).toBeVisible()
    await expect(drawer).toHaveAccessibleName(/编辑/)
    await expect(drawer.getByTestId("provider-editor-close")).toBeInViewport({ ratio: 1 })
    await expect(drawer.getByTestId("provider-editor-cancel")).toBeInViewport({ ratio: 1 })
    await assertKeyboardCycles(page, drawer)
    await captureSettingsDrawer(page, "zh-dark-733x480-provider-settings.png")

    await drawer.getByRole("tab", { name: "模型", exact: true }).click()
    const model = drawer.locator('[data-slot="popover-trigger"]').first()
    await model.focus()
    await page.keyboard.press("Enter")
    const popover = page.locator('[data-slot="popover-content"][data-state="open"]')
    await expect(popover).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(popover).toHaveCount(0)
    await expect(drawer).toBeVisible()
    await expect(model).toBeFocused()

    await page.keyboard.press("Escape")
    await expect(page.locator('[data-settings-drawer="open"]')).toHaveCount(0)
    await expect.poll(() => page.evaluate(() => location.hash)).toBe("#/settings/providers")
    await expect(page.getByRole("heading", { name: "模型供应商" })).toBeVisible()
    await expect(edit).toBeFocused()
  } finally {
    await app.close()
  }
})

test("智能体配置抽屉 Esc 只关抽屉，设置还在", async () => {
  const window = await launchSettingsWindow()
  if (!window) return
  const { page, app } = window
  try {
    await page.evaluate(() => {
      location.hash = "#/settings/agent"
    })
    await page.setViewportSize({ width: 1100, height: 720 })
    await forceTheme(page, "light")
    const configure = page.getByRole("button", { name: "配置", exact: true }).first()
    await configure.focus({ timeout: 15_000 })
    await page.keyboard.press("Enter")
    const drawer = page.locator('[data-settings-drawer="open"]').getByRole("dialog")
    await expect(drawer).toBeVisible()
    await expect(drawer).toHaveAccessibleName(/\S/)
    await assertKeyboardCycles(page, drawer)
    await captureSettingsDrawer(page, "zh-light-1100x720-agent-settings.png")
    await page.keyboard.press("Escape")
    await expect(page.locator('[data-settings-drawer="open"]')).toHaveCount(0)
    await expect.poll(() => page.evaluate(() => location.hash)).toBe("#/settings/agent")
    await expect(page.getByRole("heading", { name: "助手", exact: true, level: 1 })).toBeVisible()
    await expect(configure).toBeFocused()
  } finally {
    await app.close()
  }
})

// Use actual keyboard presses, not locator.press (which silently refocuses).
async function assertKeyboardCycles(page: Page, drawer: Locator) {
  const focused = drawer.locator(":focus")
  await expect(focused).toHaveCount(1)
  const start = await focused.elementHandle()
  if (!start) throw new Error("No focused element in settings drawer")
  try {
    for (const key of ["Tab", "Shift+Tab"]) {
      let visited = 0
      do {
        await page.keyboard.press(key)
        await expect(focused).toHaveCount(1)
        visited++
      } while (visited < 60 && !await start.evaluate((el) => el.ownerDocument.activeElement === el))
      expect(visited, key).toBeGreaterThan(2)
      expect(visited, key).toBeLessThan(60)
    }
  } finally {
    await start.dispose()
  }
}

async function captureSettingsDrawer(page: Page, file: string) {
  if (process.env.ENJOY_E2E_WORKBENCH_EVIDENCE !== "1") return
  const out = join(process.cwd(), "test-results", "workbench-evidence")
  mkdirSync(out, { recursive: true })
  await page.screenshot({ path: join(out, file), animations: "disabled", scale: "css" })
  writeFileSync(join(out, file + ".json"), JSON.stringify({
    checkout: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    viewport: page.viewportSize(), platform: process.platform, file
  }, null, 2) + "\n")
}

async function launchSettingsWindow(): Promise<{ page: Page; app: { close: () => Promise<void> } } | null> {
  test.skip(!existsSync(mainEntry), "out/main/index.js missing; run desktop build first")
  const playwright = await import("playwright")
  const electron = playwright._electron
  if (!electron?.launch) {
    test.skip(true, "playwright electron launcher unavailable")
    return null
  }
  const workspace = mkdtempSync(join(tmpdir(), "enjoy-esc-ws-"))
  const userData = mkdtempSync(join(tmpdir(), "enjoy-esc-ud-"))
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
      ENJOY_E2E_USERDATA: userData
    }
  })
  const page = await app.firstWindow()
  await page.waitForSelector("#root", { timeout: 20_000 })
  await page.waitForFunction(() => (document.querySelector("#root")?.childElementCount ?? 0) > 0, undefined, {
    timeout: 20_000
  })
  return { page, app: { close: async () => {
    try { await app.close() } finally {
      rmSync(workspace, { recursive: true, force: true })
      rmSync(userData, { recursive: true, force: true })
    }
  } } }
}
