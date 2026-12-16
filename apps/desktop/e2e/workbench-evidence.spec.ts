/** 只拍隔离的 Electron 夹具。正常最小视口和放宽下限的压力视口不是同一种验收。 */
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { expect, test, type Locator, type Page } from "@playwright/test"
import { bootPendingApproval, closeForRelaunch, firstWindow, relaunchElectron, stubPath } from "./approval-restart-helpers"
import { forceTheme } from "./base-p0-1-launch"
import { sendComposer } from "./send-composer"

const output = join(process.cwd(), "test-results", "workbench-evidence")
const wide = { width: 1100, height: 720, lang: "zh", theme: "light", mode: "normal-minimum" } as const
const narrow = { width: 733, height: 480, lang: "en", theme: "dark", mode: "stub-stress" } as const
type Fixture = Omit<typeof wide | typeof narrow, "lang"> & { lang: "zh" | "en" }
const wideTitles = ["整理项目导航", "检查深色主题对比度", "优化工作台布局"]
const narrowTitles = [
  "Inspect workspace navigation with a long title", "Validate permissions in a long-running session",
  "Keep the reference thread easy to find", "Review changes to the working tree",
  "Trace composer focus on a tight layout", "Polish the session strip on a narrow desktop"
]

async function withWorkbench(
  fixture: Fixture,
  inspect: (page: Page) => Promise<void>,
  beforePane?: (page: Page) => Promise<void>
) {
  const titles = fixture.lang === "zh" ? wideTitles : narrowTitles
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
    ENJOY_E2E_SESSION_COUNT: String(titles.length)
  })
  try {
    const page = await firstWindow(app)
    expect(await page.evaluate(() => window.enjoyE2eStub)).toBe(true)
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await expect(page.getByTestId("chat-breadcrumb-project")).toHaveText("Orbit Studio")
    // 先在完整的项目树里真实打开标签，随后把测试窗缩成压力视口。
    await page.setViewportSize({ width: wide.width, height: wide.height })
    await nameSessions(page, titles)
    await page.setViewportSize({ width: fixture.width, height: fixture.height })
    await forceTheme(page, fixture.theme)
    await beforePane?.(page)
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
async function nameSessions(page: Page, titles: string[]) {
  const rows = page.locator('[data-testid="sidebar-session-row"][data-session-surface="tree"]')
  await expect(rows).toHaveCount(titles.length)
  const ids = await rows.evaluateAll((items) => items.map((row) => row.getAttribute("data-session-id") ?? ""))
  expect(ids.every(Boolean)).toBe(true)
  expect(new Set(ids).size).toBe(titles.length)
  const entries = ids.map((id, index) => ({ id, title: titles[index] }))
  const workspaceId = await page.evaluate(async () => {
    const workspaces = (await window.ide.workspace.list()) as Array<{ id: string; name: string }>
    return workspaces.find(({ name }) => name === "Orbit Studio")?.id
  })
  if (!workspaceId) throw new Error("Missing fixture workspace")
  const fixtureDraft = "保留测试会话"
  await page.evaluate(async ({ entries, draft }) => {
    for (const { id, title } of entries) {
      await window.ide.session.rename({ sessionId: id, title })
      // 只有标题的空会话仍会被清理；用真实落盘的草稿保留三个可切换样本。
      window.ide.session.drafts.save({ sessionId: id, text: draft })
    }
  }, { entries, draft: fixtureDraft })
  await expect.poll(() => page.evaluate((ids) => {
    const drafts = window.ide.session.drafts.loadSync()
    return ids.map((id) => drafts[id])
  }, ids)).toEqual(titles.map(() => fixtureDraft))
  const readTitles = () => page.evaluate(async ({ workspaceId, ids }) => {
    const all = (await window.ide.session.list({ workspaceId })) as Array<{ id: string; title: string }>
    return ids.map((id) => ({ id, title: all.find((row) => row.id === id)?.title }))
  }, { workspaceId, ids })
  await expect.poll(readTitles).toEqual(entries)
  await page.reload()
  await expect.poll(readTitles).toEqual(entries)
  const tabs = page.getByTestId("session-tab")
  // 用真实手势打开会话标签；按 ID 查找，不依赖更新时间导致的重排。
  for (const { id, title } of entries) {
    const scope = page.locator(`[data-session-id="${id}"]`)
    const row = rows.and(scope)
    await expect(row).toHaveAttribute("data-session-name", title)
    const select = row.locator(":scope > button").first()
    await expect(select).toContainText(title)
    await select.click({ modifiers: [process.platform === "darwin" ? "Meta" : "Control"] })
    await expect(page.getByTestId("chat-breadcrumb-title")).toHaveText(title)
    await expect(row).toHaveAttribute("data-active", "true")
    await expect(tabs.and(scope)).toHaveAttribute("data-active", "true")
  }
  await expect(tabs).toHaveCount(titles.length)
  await expect(page.locator('[data-testid="session-tab"][data-active="true"]')).toHaveCount(1)
  // 活跃标签就绪后清掉用于保留会话的夹具草稿，截图仍是空画布和空编辑器。
  const composer = page.getByTestId("composer-input")
  await expect(composer).toHaveValue(fixtureDraft)
  await composer.fill("")
  await expect(composer).toHaveValue("")
}

async function expectHeaderGeometry(page: Page, tabCount: number, stacked: boolean, drawer = false) {
  const header = page.getByTestId("chat-stage-header")
  const rail = header.getByTestId("session-tab-strip")
  await expect(header).toHaveAttribute("data-tabs-layout", stacked ? "stacked" : "inline")
  const active = rail.locator('[data-testid="session-tab"][data-active="true"]')
  const toggle = header.getByTestId("right-pane-toggle")
  await expect(rail.getByRole("tab")).toHaveCount(tabCount)
  await expect(active).toBeInViewport({ ratio: 0.98 })
  await expect(toggle).toBeInViewport({ ratio: 1 })
  await expect(header.getByTestId("chat-breadcrumb-title")).toHaveCount(1)
  const [h, a, t] = await Promise.all([header.boundingBox(), active.boundingBox(), toggle.boundingBox()])
  if (!h || !a || !t) throw new Error("Missing header geometry")
  const windowLevel = await header.evaluate((el) => Boolean(el.closest("#window-workbench-title")))
  expect(h.height).toBeCloseTo(windowLevel ? 36 : 48, 0)
  await expect(page.getByTestId("window-title-bar").locator('button[title="Switch to English"], button[title="切换为中文"]')).toHaveCount(0)
  if (stacked) {
    const railBox = await rail.boundingBox()
    if (!railBox) throw new Error("Missing stacked tabs geometry")
    expect(Math.abs(railBox.y - h.y - h.height)).toBeLessThanOrEqual(1)
    expect(railBox.height).toBeCloseTo(36, 0)
  } else {
    expect(Math.abs((a.y + a.height / 2) - (t.y + t.height / 2))).toBeLessThanOrEqual(2)
  }
  if (tabCount > 3) expect(await rail.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  if (drawer) {
    const host = page.getByTestId("inspector-host")
    await expect(host).toHaveAttribute("data-drawer", "open")
    const drawerTop = await host.evaluate((el) => el.getBoundingClientRect().top)
    expect(Math.abs(drawerTop - h.y - h.height)).toBeLessThanOrEqual(1)
  }
}

async function capture(page: Page, fixture: Fixture, state: string, focus?: Locator) {
  const { lang, theme, width, height } = fixture
  const file = `${lang}-${theme}-${width}x${height}-${state}.png`
  await page.evaluate(async () => { await document.fonts.ready })
  if (state === "project-picker" || state === "sidebar-overlay" || state === "wide-conversation") {
    // 等选中后滚动定位提示结束再截常态；保留实际键盘焦点环和产品的减少动态效果设置。
    await expect(page.locator('[data-session-scroll-flash="true"]')).toHaveCount(0)
  }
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

async function exerciseDockedSidebar(page: Page) {
  const toolbar = page.getByTestId("sidebar-command-bar")
  const search = toolbar.getByTestId("sidebar-quick-search")
  const board = toolbar.getByTestId("sidebar-kanban")
  const automation = toolbar.getByTestId("sidebar-automations")
  const [s, b, a] = await Promise.all([search.boundingBox(), board.boundingBox(), automation.boundingBox()])
  if (!s || !b || !a) throw new Error("Missing sidebar command targets")
  expect(Math.abs(s.y - b.y)).toBeLessThanOrEqual(1)
  expect(Math.abs(b.y - a.y)).toBeLessThanOrEqual(1)
  expect(s.x + s.width).toBeLessThanOrEqual(b.x)
  expect(b.x + b.width).toBeLessThanOrEqual(a.x)
  await search.click()
  const dialog = page.getByRole("dialog").filter({ has: page.getByRole("combobox") })
  await expect(dialog).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(dialog).toHaveCount(0)
  const row = page.locator('[data-session-surface="tree"][data-active="true"]')
  const menu = row.getByTestId("session-row-menu")
  const select = row.locator(":scope > button").first()
  const title = select.locator("span.truncate")
  const idle = await title.boundingBox()
  await select.focus()
  await page.keyboard.press("Tab")
  await expect(menu).toBeFocused()
  await expect(menu).toHaveCSS("opacity", "1")
  expect(await title.boundingBox()).toEqual(idle)
}

async function exerciseSidebarOverlay(page: Page, takeScreenshot: () => Promise<void>) {
  const nav = page.getByTestId("nav-card")
  const toggle = page.getByTestId("sidebar-toggle")
  const composer = page.getByTestId("composer-input")
  const before = await composer.boundingBox()
  if (!before) throw new Error("Missing chat area before opening navigation")
  await expect(nav).toHaveAttribute("data-collapsed", "true")
  await toggle.focus()
  await page.keyboard.press("Enter")
  await expect(nav).toHaveAttribute("data-overlay", "true")
  await expect.poll(() => nav.getByTestId("sidebar-command-bar").evaluate((el) =>
    el.contains(document.activeElement)
  )).toBe(true)
  expect((await composer.boundingBox())?.width).toBeCloseTo(before.width, 0)
  const toolbar = nav.getByTestId("sidebar-command-bar")
  const workspace = toolbar.getByRole("button", { name: "Orbit Studio", exact: true })
  const create = toolbar.getByTestId("sidebar-new-session")
  const [w, n] = await Promise.all([workspace.boundingBox(), create.boundingBox()])
  if (!w || !n) throw new Error("Missing workspace and new session controls")
  expect(n.x - (w.x + w.width)).toBeGreaterThanOrEqual(3)
  expect(n.width).toBeGreaterThanOrEqual(32)
  await page.mouse.move(1, 1)
  await takeScreenshot()
  await page.keyboard.press("Escape")
  await expect(nav).toHaveAttribute("data-overlay", "false")
  await expect(toggle).toBeFocused()
  for (const [id, target] of [["sidebar-kanban", "kanban-board"], ["sidebar-automations", "page-automations"]]) {
    await toggle.click()
    await expect(nav).toHaveAttribute("data-overlay", "true")
    await nav.getByTestId(id).click()
    await expect(page.getByTestId(target)).toBeVisible()
    await expect(nav).toHaveAttribute("data-overlay", "false")
    await page.getByTestId("rail-chat").click()
    await expect(composer).toBeVisible()
  }
}

async function exerciseSessionTabOverflow(page: Page) {
  const strip = page.getByTestId("session-tab-strip")
  const chooser = page.getByTestId("session-tab-overflow")
  const active = strip.locator('[data-testid="session-tab"][data-active="true"]')
  const previousId = await active.getAttribute("data-session-id")
  if (!previousId) throw new Error("Missing foreground tab")
  const previous = strip.locator(`[data-session-id="${previousId}"]`).getByRole("tab")
  const composer = page.getByTestId("composer-input")
  const readIds = () => strip.getByTestId("session-tab").evaluateAll((tabs) => tabs.map((tab) => tab.dataset.sessionId))
  const ids = await readIds()
  const draft = "Overflow selection must preserve this draft"
  await composer.fill(draft)
  await expect(chooser).toBeInViewport({ ratio: 1 })
  const originalWidth = (await strip.boundingBox())?.width
  for (const width of [710, 820]) {
    await page.setViewportSize({ width, height: narrow.height })
    await page.setViewportSize({ width: narrow.width, height: narrow.height })
    await expect(chooser).toBeInViewport({ ratio: 1 })
    await expect.poll(async () => (await strip.boundingBox())?.width).toBe(originalWidth)
  }

  await chooser.focus()
  await page.keyboard.press("Enter")
  const menu = page.getByRole("menu")
  await expect(menu).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(chooser).toBeFocused()

  // 菜单打开期间放宽后，触发钮会消失；Esc 将焦点交给仍选中的标签。
  await page.keyboard.press("Enter")
  await expect(menu).toBeVisible()
  await page.setViewportSize({ width: 1900, height: narrow.height })
  await expect.poll(() => strip.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  await page.keyboard.press("Escape")
  await expect(previous).toBeFocused()
  await expect(chooser).toHaveCount(0)
  await page.setViewportSize({ width: narrow.width, height: narrow.height })
  await expect(chooser).toBeInViewport({ ratio: 1 })
  await chooser.focus()
  await page.keyboard.press("Enter")
  const hidden = menu.locator("[data-hidden-session-id]").first()
  await expect(hidden).toBeFocused()
  const id = await hidden.getAttribute("data-hidden-session-id")
  if (!id || id === previousId) throw new Error("Expected a different clipped tab")
  const chosen = strip.locator(`[data-session-id="${id}"]`)
  expect(await chosen.evaluate((el) => {
    const rect = el.getBoundingClientRect()
    const viewport = el.parentElement!.getBoundingClientRect()
    return rect.left < viewport.left - 1 || rect.right > viewport.right + 1
  })).toBe(true)
  await page.keyboard.press("Enter")
  await expect(chosen).toHaveAttribute("data-active", "true")
  await expect(chosen.getByRole("tab")).toBeFocused()
  await expect(chosen).toBeInViewport({ ratio: 0.98 })
  expect(await readIds()).toEqual(ids)
  await previous.click()
  await expect(active).toHaveAttribute("data-session-id", previousId)
  await expect(composer).toHaveValue(draft)
  await composer.clear()
}

async function exerciseInspectorReopen(page: Page, fixture: Fixture) {
  const host = page.getByTestId("inspector-host")
  const shell = page.getByTestId("right-pane-shell")
  const strip = shell.getByTestId("right-pane-tab-strip")
  const zh = fixture.lang === "zh"
  const context = zh ? "上下文" : "Context"
  const files = zh ? "文件" : "Files"
  const add = shell.getByTestId("right-pane-add-tab")
  // 空工作台先从工具列表打开首个标签；「+」只存在于已打开的标签条。
  const firstTool = shell.getByTestId("pane-pick-context")
  await expect(firstTool).toBeVisible()
  await firstTool.focus()
  await page.keyboard.press("Enter")
  const labels = strip.locator("button[data-pane-tab-id]")
  await expect(labels).toHaveCount(1)
  await expect(labels.first()).toHaveText(context)
  await expect(labels.first()).toBeFocused()
  // 同类标签保留独立 ID。
  const titles = [context, files, context, files, context, files]
  for (const title of titles.slice(1)) {
    await add.click()
    await page.getByRole("menuitem").filter({ has: page.getByText(title, { exact: true }) }).click()
    await expect(page.getByRole("menu")).toHaveCount(0)
  }
  const current = labels.and(strip.locator('[aria-current="true"]'))
  await expect(labels).toHaveCount(titles.length)
  await expect(current).toHaveText(`${files} 3`)
  await expect(add).toBeInViewport({ ratio: 1 })
  const ids = await labels.evaluateAll((buttons) => buttons.map((button) => button.getAttribute("data-pane-tab-id")))
  expect(ids.every(Boolean) && new Set(ids).size === titles.length).toBe(true)
  const chooser = shell.getByTestId("right-pane-hidden-tabs")
  await chooser.focus()
  await page.keyboard.press("Enter")
  const hidden = page.getByRole("menu").locator("[data-hidden-pane-id]").first()
  await expect(hidden).toBeFocused()
  const activeId = await hidden.getAttribute("data-hidden-pane-id")
  if (!activeId) throw new Error("Missing hidden tool")
  await page.keyboard.press("Enter")
  await expect(current).toHaveAttribute("data-pane-tab-id", activeId)
  await expect(current).toBeFocused()
  const toggle = page.getByTestId("right-pane-toggle")
  if (zh) await toggle.click()
  else await page.keyboard.press("Escape")
  await expect(host).toHaveAttribute("inert", "")
  await toggle.click()
  await expect(host).not.toHaveAttribute("inert", "")
  await expect(current).toHaveAttribute("data-pane-tab-id", activeId)
  expect(await labels.evaluateAll((buttons) => buttons.map((button) => button.getAttribute("data-pane-tab-id")))).toEqual(ids)
  await expect(current).toBeInViewport({ ratio: 0.98 })
  await expect(chooser).toBeInViewport({ ratio: 1 })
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
    await expectHeaderGeometry(page, wideTitles.length, false)
    const movedHeader = page.getByTestId("chat-stage-header")
    const focusedTab = movedHeader.getByRole("tab", { selected: true })
    await expect(page.getByTestId("window-title-bar").getByTestId("chat-stage-header")).toBeVisible()
    const frame = page.getByTestId("window-frame")
    const grabZone = page.getByTestId("window-titlebar-grab")
    await expect(grabZone).toBeInViewport({ ratio: 1 })
    await expect.poll(() => grabZone.evaluate((el) => el.getBoundingClientRect().width)).toBeGreaterThanOrEqual(44)
    await expect(grabZone).toHaveCSS("app-region", "drag")
    await expect(page.getByTestId("window-title-bar")).toHaveCSS("app-region", "drag")
    await expect(movedHeader).toHaveCSS("app-region", "no-drag")
    const beforeTabClick = await frame.getAttribute("class")
    await focusedTab.dblclick()
    await expect(frame).toHaveAttribute("class", beforeTabClick!)
    await expect(focusedTab).toHaveAttribute("aria-selected", "true")
    const sameTab = await focusedTab.elementHandle()
    await focusedTab.focus()
    await page.setViewportSize({ width: 959, height: wide.height })
    await expect(page.getByTestId("window-title-bar").getByTestId("chat-stage-header")).toHaveCount(0)
    await expect(focusedTab).toBeFocused()
    await page.setViewportSize({ width: wide.width, height: wide.height })
    await expect(page.getByTestId("window-title-bar").getByTestId("chat-stage-header")).toBeVisible()
    await expect(focusedTab).toBeFocused()
    expect(await focusedTab.evaluate((el, old) => el === old, sameTab)).toBe(true)
    await sameTab?.dispose()

    // Classic docked chat shares one seam; the app rail stays outside the inset surface.
    const nav = page.getByTestId("nav-card")
    const stage = page.locator('[data-chat-stage="true"]')
    await expect.poll(async () => {
      const [n, content, work] = await Promise.all([
        nav.boundingBox(), nav.locator("[data-nav-context]").boundingBox(), stage.boundingBox()
      ])
      if (!n || !content || !work) return false
      return Math.abs(content.x + content.width - work.x) <= 1 && content.x > n.x &&
        Math.abs(content.y - work.y) <= 1 && Math.abs(content.height - work.height) <= 1
    }).toBe(true)
    await expect(stage).toHaveCSS("border-top-left-radius", "0px")
    await expect(stage).toHaveCSS("border-top-right-radius", "13px")
    await expect(nav.locator("[data-nav-context]")).toHaveCSS("border-top-left-radius", "13px")
    const title = page.getByTestId("chat-breadcrumb-title")
    await expect(title).toHaveText(wideTitles[wideTitles.length - 1]!)
    await expect.poll(() => title.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
    const emptyHeading = page.getByTestId("empty-session-heading")
    await expect(emptyHeading.getByRole("heading", { level: 1 })).toHaveText("从一个想法开始")
    await expect(emptyHeading.getByText("Orbit Studio", { exact: true })).toBeHidden()
    await expect(emptyHeading.locator(".empty-landing-mark")).toBeVisible()
    const startHint = emptyHeading.locator(".empty-landing-hint")
    await expect(startHint).toHaveText("问问这个项目，或者说说你想做的改动。")
    await expect(startHint).toBeVisible()
    shots.push(await capture(page, wide, "project-picker"))
    // 对照上游主场景：关闭 Inspector 时对话仍连到同一条缝，输入区确实拿回空间。
    const composer = page.getByTestId("composer-input")
    const toggle = page.getByTestId("right-pane-toggle")
    const inputShell = stage.locator("[data-composer-shell]")
    await expect(composer).toHaveCSS("min-height", "48px")
    await expect(inputShell).toHaveCSS("border-top-left-radius", "12px")
    await expect(inputShell).toHaveCSS("background-color", await stage.evaluate((el) => getComputedStyle(el).backgroundColor))
    await expect(page.getByTestId("composer-surface-toggle")).toBeInViewport({ ratio: 1 })
    const before = await composer.boundingBox()
    if (!before) throw new Error("Composer unavailable before closing the inspector")
    await toggle.click()
    await expect(toggle).toHaveAttribute("aria-pressed", "false")
    await expect.poll(async () => (await composer.boundingBox())?.width ?? 0).toBeGreaterThan(before.width)
    await expect.poll(async () => {
      const [content, work] = await Promise.all([
        nav.locator("[data-nav-context]").boundingBox(), stage.boundingBox()
      ])
      return !!content && !!work && Math.abs(content.x + content.width - work.x) <= 1
    }).toBe(true)
    await page.mouse.move(1, 1)
    shots.push(await capture(page, wide, "wide-conversation"))
    // 同一个输入框随布局过断点，不丢字或焦点，也不会在空态再挂一份。
    await composer.fill("保留在同一个输入框的草稿")
    await expect(composer).toBeFocused()
    await page.setViewportSize({ width: 899, height: wide.height })
    await expect(composer).toHaveCSS("min-height", "72px")
    await expect(composer).toHaveValue("保留在同一个输入框的草稿")
    await expect(composer).toBeFocused()
    await page.setViewportSize({ width: wide.width, height: wide.height })
    await expect(composer).toHaveCSS("min-height", "48px")
    await expect(composer).toHaveValue("保留在同一个输入框的草稿")
    await expect(composer).toBeFocused()
    await composer.clear()
    await exerciseDockedSidebar(page)
    await toggle.click()
    await expect(toggle).toHaveAttribute("aria-pressed", "true")
    await exerciseInspectorReopen(page, wide)
    const dock = page.getByTestId("right-pane-shell")
    await expect(dock).toHaveCSS("border-top-left-radius", "0px")
    await expect(dock).toHaveCSS("border-bottom-right-radius", "13px")
    shots.push(await capture(page, wide, "inspector-tabs-overflow"))
    await toggle.click()
    await expect(toggle).toHaveAttribute("aria-pressed", "false")
    const promptText = "梳理这个项目的目录结构。"
    await sendComposer(page, composer, promptText)
    await expect(page.getByTestId("user-bubble")).toContainText(promptText)
    const transcript = page.locator("[data-thread-reading-column]")
    await expect(transcript).toContainText("stub-ok")
    const inputCluster = page.locator("[data-chat-composer-cluster]")
    const alignedWidth = async () => {
      const [reading, input] = await Promise.all([transcript.boundingBox(), inputCluster.boundingBox()])
      if (!reading || !input || Math.abs(reading.x - input.x) > 2 || Math.abs(reading.width - input.width) > 2) return 0
      return Math.round(reading.width)
    }
    await expect.poll(alignedWidth).toBe(736)
    await page.setViewportSize({ width: 1440, height: wide.height })
    await expect.poll(alignedWidth).toBeGreaterThan(950)
    await page.setViewportSize({ width: 733, height: 480 })
    await expect(transcript).toHaveCSS("max-width", "none")
    await expect(inputCluster).toHaveCSS("max-width", "none")
    await page.setViewportSize({ width: wide.width, height: wide.height })
    await expect.poll(alignedWidth).toBe(736)
    const composerShell = page.locator("[data-composer-shell]")
    await expect(composerShell).toHaveCSS("border-top-left-radius", "12px")
    const footer = page.getByTestId("composer-footer-row")
    await expect(footer).toHaveAttribute("data-composer-simple", "true")
    const mode = footer.getByTestId("composer-surface-toggle")
    await expect(mode).toBeVisible()
    const execute = mode.getByTestId("composer-surface-execute")
    const explore = mode.getByTestId("composer-surface-explore")
    await execute.focus()
    await page.keyboard.press("ArrowLeft")
    await expect(explore).toBeFocused()
    await expect(explore).toHaveAttribute("aria-checked", "true")
    await page.keyboard.press("ArrowRight")
    await expect(execute).toBeFocused()
    await expect(execute).toHaveAttribute("aria-checked", "true")
    await expect(footer.getByTestId("composer-engine-chip")).toHaveCount(1)
    await expect(footer.getByTestId("composer-model-chip")).toHaveCount(0)
    await expect(footer.getByTestId("prompt-library-button")).toHaveCount(0)
    await expect(footer.getByTestId("composer-preview-toggle")).toHaveCount(0)
    const attach = footer.getByRole("button", { name: "添加照片、文件和来源", exact: true })
    await attach.focus()
    await page.keyboard.press("Shift+Tab")
    await expect(composer).toBeFocused()
    await expect(composerShell).toHaveCSS("outline-width", "2px")
    await expect(composerShell).toHaveCSS("box-shadow", "none")
    await page.mouse.move(1, 1)
    shots.push(await capture(page, wide, "active-conversation", composer))
    const more = footer.getByRole("button", { name: "更多输入选项", exact: true })
    await transcript.click({ position: { x: 6, y: 8 } })
    await expect(composer).not.toBeFocused()
    shots.push(await capture(page, wide, "composer-simple"))
    await composer.fill("**保留草稿**")
    await more.focus()
    await page.keyboard.press("Enter")
    const extras = page.getByTestId("composer-overflow-footer-items")
    await expect(extras.getByTestId("composer-model-chip")).toBeVisible()
    await expect(extras.getByTestId("prompt-library-button")).toBeVisible()
    await extras.getByTestId("composer-preview-toggle").click()
    const preview = page.getByTestId("composer-preview-pane")
    await expect(preview).toBeFocused()
    await expect(preview).toContainText("保留草稿")
    await expect(extras).toHaveCount(0)
    await expect(footer.getByTestId("composer-preview-toggle")).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(composer).toBeFocused()
    await expect(composer).toHaveValue("**保留草稿**")
    await page.evaluate(() => window.ide.settings.savePromptLibraryEntry({
      text: "追加一条可编辑提示",
      starred: true
    }))
    await more.click()
    await extras.getByTestId("prompt-library-button").click()
    await expect(page.getByTestId("prompt-library-search")).toBeFocused()
    await page.getByTestId("prompt-library-starred")
      .getByRole("button", { name: "追加一条可编辑提示", exact: true }).click()
    await expect(extras).toHaveCount(0)
    await expect(composer).toBeFocused()
    await expect(composer).toHaveValue("**保留草稿**\n\n追加一条可编辑提示")
    // Preferences remain real Settings pages; the kept-alive chat must not leak its title into them.
    await page.evaluate(() => { location.hash = "#/settings/appearance" })
    const darkMode = page.getByRole("checkbox", { name: "使用深色模式" })
    await expect(darkMode).toBeVisible()
    await expect(page.getByTestId("window-title-bar").getByTestId("chat-stage-header")).toHaveCount(0)
    await page.getByTitle("深色模式", { exact: true }).click()
    await expect(page.locator("html")).toHaveClass(/dark/)
    await expect(page.getByRole("checkbox", { name: "使用浅色模式" })).toBeChecked()
    await page.getByTitle("浅色模式", { exact: true }).click()
    await expect(page.locator("html")).not.toHaveClass(/dark/)
    await expect(darkMode).not.toBeChecked()
    await page.evaluate(() => { location.hash = "#/settings/general" })
    await expect(page.getByText("语言", { exact: true }).last()).toBeVisible()
    await page.evaluate(() => { location.hash = "#/" })
    await expect(page.getByTestId("window-title-bar").getByTestId("chat-stage-header")).toBeVisible()
    await expect(composer).toHaveValue("**保留草稿**\n\n追加一条可编辑提示")
  })
  await withWorkbench(narrow, async (page) => {
    await expectHeaderGeometry(page, narrowTitles.length, true, true)
    const shell = page.getByTestId("right-pane-shell")
    await expect(page.getByTestId("inspector-host")).toHaveCSS("border-top-left-radius", "0px")
    await expect(shell).toHaveCSS("border-top-left-radius", "0px")
    const context = shell.getByTestId("pane-pick-context")
    await context.focus()
    await page.keyboard.press("Enter")
    const tab = shell.locator("button[data-pane-tab-id]").filter({ hasText: /^Context$/ })
    await expect(tab).toBeFocused()
    const contextTile = shell.locator("[data-context-inspector-dashboard] > section").first()
    await expect(contextTile).toHaveCSS("border-top-left-radius", "0px")
    await page.keyboard.press("Tab")
    const close = shell.getByRole("button", { name: "Close Context", exact: true })
    shots.push(await capture(page, narrow, "close-focused", close))
    await page.keyboard.press("Enter")
    shots.push(await capture(page, narrow, "picker-return", context))
    await exerciseInspectorReopen(page, narrow)
    shots.push(await capture(page, narrow, "inspector-tabs-overflow"))
  }, async (page) => {
    const active = page.locator('[data-testid="session-tab"][data-active="true"]')
    const id = await active.getAttribute("data-session-id")
    if (!id) throw new Error("Missing active session before resizing")
    await page.setViewportSize({ width: narrow.width, height: 601 })
    await expectHeaderGeometry(page, narrowTitles.length, false)
    await page.setViewportSize({ width: narrow.width, height: narrow.height })
    await expectHeaderGeometry(page, narrowTitles.length, true)
    await expect(page.locator('[data-chat-stage="true"]')).not.toHaveCSS("border-top-left-radius", "0px")
    await expect(active).toHaveAttribute("data-session-id", id)
    const emptyHeading = page.getByTestId("empty-session-heading")
    await expect(emptyHeading.getByRole("heading", { level: 1 })).toBeVisible()
    await expect(emptyHeading.getByText("Orbit Studio", { exact: true })).toBeHidden()
    await expect(emptyHeading.getByText("Ask about this project or describe a change you’d like to make.", { exact: true })).toBeHidden()
    await expect(page.getByTestId("composer-input")).toHaveCSS("min-height", "72px")
    await exerciseSessionTabOverflow(page)
    const moreTabs = page.getByTestId("session-tab-overflow")
    await moreTabs.focus()
    await page.keyboard.press("Enter")
    await expect(page.getByRole("menu").locator("[data-hidden-session-id]").first()).toBeFocused()
    shots.push(await capture(page, narrow, "chat-tabs-overflow"))
    await page.keyboard.press("Escape")
    shots.push(await capture(page, narrow, "chat-tabs"))
    await exerciseSidebarOverlay(page, async () => {
      await expect(page.getByTestId("nav-card")).toHaveCSS("border-top-left-radius", "0px")
      shots.push(await capture(page, narrow, "sidebar-overlay"))
    })
    await expect(active).toHaveAttribute("data-session-id", id)
  })
  const manifest = {
    checkout: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    platform: process.platform,
    fixture: "Electron, isolated stub workspace and profile; CSS viewport sizes, not OS window frames",
    shots
  }
  writeFileSync(join(output, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n")
})

test("项目首页不把空会话当历史，起草进入新会话而不发送", async () => {
  test.setTimeout(100_000)
  const root = mkdtempSync(join(tmpdir(), "enjoy-project-home-"))
  const profile = join(root, "profile")
  const workspace = join(root, "Orbit Studio")
  mkdirSync(profile)
  mkdirSync(workspace)
  const app = await relaunchElectron({
    ...process.env,
    ENJOY_E2E_STUB: "1",
    ENJOY_E2E_CHAT_READY: "key",
    ENJOY_E2E_LANG: "zh",
    ENJOY_E2E_USERDATA: profile,
    ENJOY_DEV_USERDATA: "",
    ENJOY_E2E_WORKSPACE: workspace
  })
  try {
    const page = await firstWindow(app)
    await page.setViewportSize({ width: 1100, height: 720 })
    const composer = page.getByTestId("composer-input")
    await expect(page.getByTestId("chat-breadcrumb-project")).toHaveText("Orbit Studio")
    await page.getByTestId("rail-home").click()
    const home = page.getByTestId("project-home")
    await expect(home.getByRole("heading", { name: "想在 Orbit Studio 做什么？" })).toBeVisible()
    await expect(home.getByRole("heading", { name: "继续上次" })).toHaveCount(0)
    await expect(home.getByTestId("project-home-followups")).toHaveCount(0)
    const homeComposer = home.getByTestId("project-home-composer")
    const scene = home.getByTestId("project-home-scene")
    await expect(scene).toBeVisible()
    await expect(scene).toHaveCSS("pointer-events", "none")
    await expect.poll(async () => {
      const [stage, form, heading] = await Promise.all([
        home.boundingBox(), homeComposer.boundingBox(), home.getByRole("heading").boundingBox()
      ])
      return Boolean(stage && form && heading && form.width <= 738 &&
        Math.abs(form.x + form.width / 2 - stage.x - stage.width / 2) < 2 &&
        Math.abs(stage.y + stage.height - form.y - form.height - 16) < 3 &&
        Math.abs(heading.y + heading.height / 2 - (stage.y + form.y) / 2) < 44)
    }).toBe(true)
    await page.setViewportSize({ width: 733, height: 480 })
    await expect(homeComposer).toBeInViewport({ ratio: 1 })
    await expect(home.getByRole("heading")).toBeInViewport({ ratio: 1 })
    const collapsedNav = page.getByTestId("nav-card")
    const homeButton = collapsedNav.getByTestId("rail-home")
    const railShots: Awaited<ReturnType<typeof capture>>[] = []
    await expect(collapsedNav).toHaveAttribute("data-collapsed", "true")
    await expect(collapsedNav).not.toHaveClass(/\brounded-3xl\b/)
    for (const theme of ["light", "dark"] as const) {
      await forceTheme(page, theme)
      await expect(collapsedNav).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
      await expect(collapsedNav).toHaveCSS("border-top-width", "0px")
      await expect(collapsedNav).toHaveCSS("border-top-left-radius", "0px")
      await expect(collapsedNav).toHaveCSS("box-shadow", "none")
      await expect(homeButton).toHaveAttribute("aria-current", "page")
      await expect(homeButton).toBeInViewport({ ratio: 1 })
      if (process.env.ENJOY_E2E_WORKBENCH_EVIDENCE === "1") {
        mkdirSync(output, { recursive: true })
        const fixture = theme === "dark" ? { ...narrow, lang: "zh" as const } :
          { ...wide, width: 733, height: 480, mode: "stub-stress" as const }
        railShots.push(await capture(page, fixture, "project-home-empty"))
      }
    }
    if (railShots.length) {
      writeFileSync(join(output, "collapsed-nav-manifest.json"), JSON.stringify({
        checkout: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
        platform: process.platform, shots: railShots
      }, null, 2) + "\n")
    }
    await page.setViewportSize({ width: 1100, height: 720 })
    await page.getByTestId("rail-chat").click()
    await sendComposer(page, composer, "记录首页验证")
    await expect(page.getByText("stub-ok", { exact: false }).first()).toBeVisible()
    await composer.fill("旧会话保留的草稿")
    await page.getByTestId("rail-home").click()
    await expect(home.getByRole("heading", { name: "继续上次" })).toBeVisible()
    if (process.env.ENJOY_E2E_WORKBENCH_EVIDENCE === "1") {
      mkdirSync(output, { recursive: true })
      await forceTheme(page, "light")
      const wideHome = await capture(page, wide, "project-home")
      await page.setViewportSize({ width: 733, height: 480 })
      await forceTheme(page, "dark")
      const narrowFile = "zh-dark-733x480-project-home.png"
      await page.screenshot({ path: join(output, narrowFile), animations: "disabled" })
      const narrowHome = { ...narrow, lang: "zh", state: "project-home", file: narrowFile }
      writeFileSync(join(output, "project-home-manifest.json"), JSON.stringify({
        checkout: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
        platform: process.platform,
        shots: [wideHome, narrowHome, { ...narrow, lang: "zh", state: "project-home-empty", file: "zh-dark-733x480-project-home-empty.png" }]
      }, null, 2) + "\n")
      await page.setViewportSize({ width: 1100, height: 720 })
    }
    const recent = home.locator('section[aria-labelledby="project-home-recent"]').getByRole("button").first()
    const previousTitle = await recent.innerText()
    await home.getByRole("textbox").fill("只起草新的会话")
    await page.getByTestId("rail-chat").click()
    await expect(composer).toHaveValue("旧会话保留的草稿")
    await page.getByTestId("rail-home").click()
    await expect(home.getByRole("textbox")).toHaveValue("只起草新的会话")
    const continueDraft = home.getByRole("button", { name: "去新对话", exact: true })
    await expect(continueDraft).toHaveText("去新对话")
    await continueDraft.click()
    await expect(home).toHaveCount(0)
    await expect(composer).toHaveValue("只起草新的会话")
    await expect(page.getByTestId("user-bubble")).toHaveCount(0)
    await page.getByTestId("rail-home").click()
    await expect(home.getByRole("textbox")).toHaveValue("")
    await home.getByRole("button", { name: previousTitle, exact: true }).click()
    await expect(composer).toHaveValue("旧会话保留的草稿")
    await expect(page.getByTestId("user-bubble")).toHaveCount(1)
  } finally {
    await closeForRelaunch(app)
    rmSync(root, { recursive: true, force: true })
  }
})

test("项目首页待办只导航到原待审批，不替用户决定", async () => {
  test.setTimeout(90_000)
  const { app, userData, workspace } = await bootPendingApproval()
  try {
    const page = await firstWindow(app)
    await page.setViewportSize({ width: 1100, height: 720 })
    const approval = page.getByTestId("permission-dock")
    await page.getByTestId("rail-home").click()
    const home = page.getByTestId("project-home")
    const attention = home.getByRole("region", { name: "待我处理" })
    await expect(attention.getByRole("button")).toHaveCount(1)
    await expect(approval).toBeHidden()
    expect(existsSync(stubPath(workspace))).toBe(false)
    await home.getByRole("textbox").fill("保留首页草稿")
    await expect(home.getByRole("region", { name: "继续上次" }).getByRole("button").first()).toBeVisible()
    const continueDraft = home.getByRole("button", { name: "去新对话", exact: true })
    await expect(continueDraft).toHaveText("去新对话")
    if (process.env.ENJOY_E2E_WORKBENCH_EVIDENCE === "1") {
      mkdirSync(output, { recursive: true })
      await forceTheme(page, "light")
      const wideDraft = await capture(page, wide, "project-home-pending-draft")
      await page.setViewportSize({ width: 733, height: 480 })
      await forceTheme(page, "dark")
      await expect(continueDraft).toBeInViewport({ ratio: 1 })
      await expect(attention.getByRole("button")).toBeInViewport({ ratio: 1 })
      const narrowDraft = await capture(page, { ...narrow, lang: "zh" }, "project-home-pending-draft")
      writeFileSync(join(output, "project-home-pending-manifest.json"), JSON.stringify({
        checkout: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
        platform: process.platform,
        shots: [wideDraft, narrowDraft]
      }, null, 2) + "\n")
      await page.setViewportSize({ width: 1100, height: 720 })
    }
    await attention.getByRole("button").click()
    await expect(home).toHaveCount(0)
    await expect(approval).toBeVisible()
    await expect(approval).toContainText("e2e-stub.txt")
    expect(existsSync(stubPath(workspace))).toBe(false)
    await page.getByTestId("approval-deny").click()
    await expect(page.getByText("已拒绝，本次未执行", { exact: true }).first()).toBeVisible()
    await page.getByTestId("rail-home").click()
    await expect(attention).toHaveCount(0)
    await expect(home.getByRole("textbox")).toHaveValue("保留首页草稿")
    expect(existsSync(stubPath(workspace))).toBe(false)
  } finally {
    await closeForRelaunch(app)
    rmSync(userData, { recursive: true, force: true })
    rmSync(workspace, { recursive: true, force: true })
  }
})

test("本轮账本按真实命令状态显示，输出可用键盘开合", async () => {
  test.setTimeout(90_000)
  const root = mkdtempSync(join(tmpdir(), "enjoy-command-ledger-"))
  const profile = join(root, "profile")
  const workspace = join(root, "Orbit Studio")
  mkdirSync(profile)
  mkdirSync(workspace)
  const app = await relaunchElectron({
    ...process.env,
    ENJOY_E2E_STUB: "1",
    ENJOY_E2E_CHAT_READY: "key",
    ENJOY_E2E_LANG: "zh",
    ENJOY_E2E_LEDGER: "1",
    ENJOY_E2E_USERDATA: profile,
    ENJOY_DEV_USERDATA: "",
    ENJOY_E2E_WORKSPACE: workspace
  })
  try {
    const page = await firstWindow(app)
    await page.setViewportSize({ width: 1100, height: 720 })
    await forceTheme(page, "light")
    const chat = page.getByTestId("sidebar-session-row").filter({ hasText: "本轮账本" }).first()
    await chat.getByRole("button").first().click()
    const toggle = page.getByTestId("run-ledger-toggle")
    await expect(toggle).toBeVisible()
    await toggle.click()
    const rail = page.getByTestId("run-ledger-rail")
    const commands = rail.locator('[data-testid="run-ledger-group"][data-kind="command"]')
    await expect(rail.getByText("1 个失败", { exact: true })).toBeVisible()
    await commands.getByRole("button").click()
    const allRows = commands.getByTestId("run-ledger-row")
    await expect(allRows).toHaveCount(6)
    // Cold history seals a previously pending approval; only a live turn may look actionable.
    await expect(commands.getByText("待审批", { exact: true })).toHaveCount(0)
    await expect(commands.getByText("未执行", { exact: true })).toHaveCount(2)
    for (const [command, status] of [
      ["echo fixture-approval", "未执行"],
      ["echo fixture-denied", "未执行"],
      ["echo fixture-pending", "未返回结果"]
    ]) {
      const row = allRows.filter({ hasText: command })
      await expect(row.getByText(status, { exact: true })).toBeVisible()
      await expect(row).not.toHaveAttribute("aria-expanded", /.+/)
      expect(await row.evaluate((el) => el.tagName)).toBe("DIV")
    }

    const confirmed = commands.getByRole("button", { name: /通过/ }).first()
    const failure = commands.getByRole("button", { name: /失败/ })
    await expect(confirmed).toHaveAttribute("aria-expanded", "false")
    await confirmed.focus()
    await page.keyboard.press("Enter")
    await expect(confirmed).toHaveAttribute("aria-expanded", "true")
    await expect(commands.getByTestId("run-ledger-command-output")).toHaveText("tsc ok")
    await page.keyboard.press("Space")
    await expect(confirmed).toHaveAttribute("aria-expanded", "false")
    await expect(confirmed).toBeFocused()
    await expect(commands.getByTestId("run-ledger-command-output")).toHaveCount(0)

    await failure.focus()
    await page.keyboard.press("Space")
    await expect(commands.getByTestId("run-ledger-command-output")).toHaveText("failed")
    expect(await rail.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    if (process.env.ENJOY_E2E_WORKBENCH_EVIDENCE === "1") {
      mkdirSync(output, { recursive: true })
      const shot = await capture(page, wide, "command-ledger")
      writeFileSync(join(output, "command-ledger-manifest.json"), JSON.stringify({
        checkout: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
        platform: process.platform,
        shots: [shot]
      }, null, 2) + "\n")
    }
    await rail.getByRole("button", { name: "关闭账本" }).click()
    await expect(toggle).toBeFocused()
    await expect(rail).toHaveCount(0)
    await page.setViewportSize({ width: 733, height: 480 })
    await expect(toggle).toBeHidden()
  } finally {
    await closeForRelaunch(app)
    rmSync(root, { recursive: true, force: true })
  }
})
