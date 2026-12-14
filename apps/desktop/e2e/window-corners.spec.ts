/**
 * 验实际应用样式的透明层次，不把 Electron 内容截图当作 Windows 桌面合成结果。
 * 非 Windows CI 先核对本机启动标记，再同页覆盖 Windows 选择器；只在 Windows 上实际放大还原。
 */
import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { expect, test } from "@playwright/test"
import { closeForRelaunch, firstWindow, relaunchElectron } from "./approval-restart-helpers"

test("Windows 普通窗：软件合成或尚无 GPU 标记时也不补平方角", async () => {
  test.setTimeout(60_000)
  const root = mkdtempSync(join(tmpdir(), "enjoy-corners-"))
  const workspace = join(root, "workspace")
  mkdirSync(workspace)
  mkdirSync(join(root, "profile"))
  const app = await relaunchElectron({
    ...process.env,
    ENJOY_E2E_WORKSPACE: workspace,
    ENJOY_E2E_STUB: "1",
    ENJOY_E2E_CHAT_READY: "key",
    ENJOY_E2E_USERDATA: join(root, "profile"),
    ENJOY_DEV_USERDATA: ""
  })
  try {
    const page = await firstWindow(app)
    const html = page.locator("html")
    const frame = page.getByTestId("window-frame")
    const windows = process.platform === "win32"
    expect(await html.getAttribute("data-window-platform")).toBe(windows ? "win32" : null)
    const native = await app.browserWindow(page)
    await native.evaluate((win) => {
      if (win.isMaximized()) win.unmaximize()
      win.setBounds({ x: 60, y: 60, width: 880, height: 600 })
    })
    await expect(frame).toHaveClass(/rounded-2xl/)

    const results = await frame.evaluate((element) => {
      const root = document.documentElement
      root.dataset.windowPlatform = "win32"
      root.dataset.skin = "classic"
      const samples = []
      for (const dark of [false, true]) {
        root.classList.toggle("dark", dark)
        for (const gpu of ["off", "on", "missing"]) {
          if (gpu === "missing") delete root.dataset.gpuCompositing
          else root.dataset.gpuCompositing = gpu
          const style = getComputedStyle(element)
          samples.push({
            label: [dark ? "dark" : "light", gpu].join("/"),
            layers: [root, document.body, document.getElementById("root")!].map((node) => getComputedStyle(node).backgroundColor),
            radii: [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomLeftRadius, style.borderBottomRightRadius],
            background: style.backgroundColor,
            clip: style.overflow
          })
        }
      }
      return samples
    })
    const transparent = "rgba(0, 0, 0, 0)"
    for (const sample of results) {
      expect(sample.layers, sample.label).toEqual(Array(3).fill(transparent))
      expect(sample.radii, sample.label).toEqual(Array(4).fill("8px"))
      expect(sample.background, sample.label).not.toBe(transparent)
      expect(sample.clip, sample.label).toBe("hidden")
    }
    if (windows) {
      await page.evaluate(() => { document.documentElement.dataset.gpuCompositing = "off" })
      await page.evaluate(() => window.ide.window.toggleMaximize())
      await expect(frame).toHaveCSS("border-radius", "0px")
      await page.evaluate(() => window.ide.window.toggleMaximize())
      await expect(frame).toHaveCSS("border-radius", "8px")
    }
  } finally {
    await closeForRelaunch(app)
    rmSync(root, { recursive: true, force: true })
  }
})
