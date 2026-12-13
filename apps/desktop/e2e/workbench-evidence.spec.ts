/** 只拍隔离的 Electron 夹具。正常最小视口和放宽下限的压力视口不是同一种验收。 */
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { expect, test, type Locator, type Page } from "@playwright/test"
import { closeForRelaunch, firstWindow, relaunchElectron } from "./approval-restart-helpers"
import { forceTheme } from "./base-p0-1-launch"

const output = join(process.cwd(), "test-results", "workbench-evidence")
const wide = { width: 1100, height: 720, lang: "zh", theme: "light", mode: "normal-minimum" } as const
const narrow = { width: 733, height: 480, lang: "en", theme: "dark", mode: "stub-stress" } as const
type Fixture = typeof wide | typeof narrow

async function withWorkbench(fixture: Fixture, inspect: (page: Page) => Promise<void>) {
  const root = mkdtempSync(join(tmpdir(), "enjoy-workbench-"))
  const profile = join(root, "profile")
  mkdirSync(profile)
  const app = await relaunchElectron({
    ...process.env,
    ENJOY_E2E_STUB: "1",
    ENJOY_E2E_CHAT_READY: "key",
    ENJOY_E2E_LANG: fixture.lang,
    ENJOY_E2E_USERDATA: profile,
    ENJOY_DEV_USERDATA: "",
    ENJOY_E2E_WORKSPACE: join(root, "Orbit Studio"),
    ENJOY_E2E_WORKSPACES: "1",
    ENJOY_E2E_SESSION_COUNT: fixture.lang === "zh" ? "3" : "1"
  })
  try {
    const page = await firstWindow(app)
    expect(await page.evaluate(() => window.enjoyE2eStub)).toBe(true)
    await expect(page.getByTestId("chat-breadcrumb-project")).toHaveText("Orbit Studio")
    await page.setViewportSize({ width: fixture.width, height: fixture.height })
    if (fixture.lang === "zh") await nameSessions(page)
    await forceTheme(page, fixture.theme)
    const expand = fixture.lang === "zh" ? "展开改动面板" : "Expand changes pane"
    await page.locator(`header button[aria-label="${expand}"]`).click()
    await page.mouse.move(1, 1)
    const picker = page.getByTestId("workbench-picker")
    await expect(picker).toBeInViewport()
    await expect(picker.getByRole("button")).toHaveCount(6)
    await inspect(page)
  } finally {
    await closeForRelaunch(app)
    rmSync(root, { recursive: true, force: true })
  }
}

/** 用正常的会话接口给测试数据命名，刷新后由产品自己加载，不改 DOM 文案。 */
async function nameSessions(page: Page) {
  const rows = page.locator('[data-testid="sidebar-session-row"][data-session-surface="tree"]')
  const titles = ["整理项目导航", "检查深色主题对比度", "优化工作台布局"]
  await expect(rows).toHaveCount(titles.length)
  await rows.evaluateAll(async (items, names) => {
    for (const [index, row] of items.entries()) {
      const sessionId = row.getAttribute("data-session-id")
      if (!sessionId) throw new Error("Missing fixture session ID")
      await window.ide.session.rename({ sessionId, title: names[index] })
    }
  }, titles)
  await page.reload()
  const tabs = page.getByTestId("session-tab")
  // 用真实的打开新标签手势种出多会话现场；不直接写状态或伪造截图里的标签。
  for (const title of titles) {
    const row = rows.filter({ hasText: title })
    await row.click({ modifiers: [process.platform === "darwin" ? "Meta" : "Control"] })
    await expect(page.getByTestId("chat-breadcrumb-title")).toHaveText(title)
    await expect(row).toHaveAttribute("data-active", "true")
    await expect(tabs.filter({ hasText: title })).toHaveAttribute("data-active", "true")
  }
  await expect(tabs).toHaveCount(titles.length)
  await expect(page.locator('[data-testid="session-tab"][data-active="true"]')).toHaveCount(1)
}

async function capture(page: Page, fixture: Fixture, state: string, focus?: Locator) {
  const { lang, theme, width, height } = fixture
  const file = `${lang}-${theme}-${width}x${height}-${state}.png`
  await page.evaluate(async () => { await document.fonts.ready })
  expect(await page.evaluate(() => [innerWidth, innerHeight, document.documentElement.classList.contains("dark")]))
    .toEqual([width, height, theme === "dark"])
  if (focus) {
    await expect(focus).toBeFocused()
    await expect(focus).toHaveCSS("opacity", "1")
    await expect(focus).toBeInViewport({ ratio: 1 })
    expect(await focus.evaluate((el) => el.matches(":focus-visible"))).toBe(true)
  }
  await page.screenshot({ path: join(output, file), animations: "disabled", scale: "css" })
  return { ...fixture, state, file }
}

test("工作台云端验收：中文项目和会话、英文深色键盘关闭与焦点返回", async () => {
  test.skip(process.env.ENJOY_E2E_WORKBENCH_EVIDENCE !== "1", "Opt-in Workbench evidence only")
  test.setTimeout(150_000)
  const shots: Awaited<ReturnType<typeof capture>>[] = []
  mkdirSync(output, { recursive: true })
  await withWorkbench(wide, async (page) => {
    await expect(page.getByTestId("sidebar-project-row")).toContainText("Orbit Studio")
    await expect(page.locator('[data-session-surface="tree"][data-active="true"]')).toBeInViewport()
    await expect(page.getByTestId("pane-pick-desktop")).toBeInViewport({ ratio: 1 })
    shots.push(await capture(page, wide, "project-picker"))
  })
  await withWorkbench(narrow, async (page) => {
    const shell = page.getByTestId("right-pane-shell")
    const context = shell.getByTestId("pane-pick-context")
    await context.focus()
    await page.keyboard.press("Enter")
    const tab = shell.locator("button[data-pane-tab-id]").filter({ hasText: /^Context$/ })
    await expect(tab).toBeFocused()
    await page.keyboard.press("Tab")
    const close = shell.getByRole("button", { name: "Close Context", exact: true })
    shots.push(await capture(page, narrow, "close-focused", close))
    await page.keyboard.press("Enter")
    shots.push(await capture(page, narrow, "picker-return", context))
  })
  const manifest = {
    checkout: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    platform: process.platform,
    fixture: "Electron, isolated stub workspace and profile; CSS viewport sizes, not OS window frames",
    shots
  }
  writeFileSync(join(output, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n")
})
