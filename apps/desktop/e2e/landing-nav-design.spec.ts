/** Native evidence for the shared module navigation and an empty local conversation. */
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { expect, test, type Locator, type Page } from "@playwright/test"
import { closeForRelaunch, firstWindow, mainEntry, relaunchElectron } from "./approval-restart-helpers"
import { forceTheme } from "./base-p0-1-launch"
import { sendComposer } from "./send-composer"

const output = join(process.cwd(), "test-results", "workbench-evidence")

test("新会话居中但编辑器仍贴底；资产侧栏鼠标无黑框、键盘焦点可见", async () => {
  test.setTimeout(150_000)
  test.skip(!existsSync(mainEntry), "out/main/index.js missing; run desktop build first")
  const root = mkdtempSync(join(tmpdir(), "enjoy-landing-nav-"))
  const profile = join(root, "profile")
  mkdirSync(profile)
  const app = await relaunchElectron({
    ...process.env,
    ENJOY_E2E_STUB: "1",
    ENJOY_E2E_CHAT_READY: "key",
    ENJOY_E2E_LANG: "zh",
    ENJOY_E2E_USERDATA: profile,
    ENJOY_DEV_USERDATA: "",
    ENJOY_E2E_WORKSPACE: join(root, "Orbit Studio"),
    ENJOY_E2E_WORKSPACES: "1",
    ENJOY_E2E_SESSION_COUNT: "1"
  })
  try {
    const page = await firstWindow(app)
    await page.setViewportSize({ width: 1100, height: 720 })
    await forceTheme(page, "light")
    const upper = page.getByTestId("empty-start-upper")
    const hero = page.getByTestId("empty-session-heading")
    const composer = page.getByTestId("composer-input")
    const art = hero.locator(".empty-landing-mark")
    await expect(art).toBeVisible()
    await expect(upper).toHaveCSS("background-image", "none")
    await expect.poll(() => upper.evaluate((el) => getComputedStyle(el, "::before").pointerEvents)).toBe("none")
    await expect.poll(() => upper.evaluate((el) => getComputedStyle(el, "::before").maskImage)).toContain("linear-gradient")
    await expect.poll(() => upper.evaluate((el) => getComputedStyle(el, "::after").backgroundImage)).toContain("repeating-radial-gradient")
    await expect(hero.getByRole("heading", { level: 1 })).toHaveText("从一个想法开始")
    await expect(hero.getByText("问问这个项目，或者说说你想做的改动。", { exact: true })).toBeVisible()
    await expect.poll(async () => {
      const [u, heroBox, input] = await Promise.all([upper.boundingBox(), hero.boundingBox(), composer.boundingBox()])
      if (!u || !heroBox || !input) return false
      return Math.abs(u.x + u.width / 2 - (heroBox.x + heroBox.width / 2)) <= 2 &&
        Math.abs(u.y + u.height / 2 - (heroBox.y + heroBox.height / 2)) <= 38 &&
        heroBox.y + heroBox.height < input.y
    }).toBe(true)
    mkdirSync(output, { recursive: true })
    await page.mouse.move(2, 2)
    await page.screenshot({ path: join(output, "zh-light-1100x720-landing-center.png"), animations: "disabled" })
    const suggestion = page.getByTestId("empty-start-suggestions").getByRole("button", { name: "审查改动", exact: true })
    await suggestion.focus()
    await page.keyboard.press("Enter")
    await expect(composer).toBeFocused()
    await expect(composer).toHaveValue(/请审查当前工作区中的未提交改动/)
    await expect(page.getByTestId("user-bubble")).toHaveCount(0)
    await forceTheme(page, "dark")
    await expect.poll(() => upper.evaluate((el) => getComputedStyle(el, "::before").backgroundImage)).toContain("66, 112, 218")
    await page.screenshot({ path: join(output, "zh-dark-1100x720-landing-center.png"), animations: "disabled" })
    await forceTheme(page, "light")
    const draft = "换布局也保留的草稿"
    await composer.fill(draft)
    await page.setViewportSize({ width: 733, height: 480 })
    await expect(art).toBeHidden()
    await expect.poll(() => upper.evaluate((el) => getComputedStyle(el, "::before").backgroundImage)).toContain("radial-gradient")
    await expect(hero.getByRole("heading", { level: 1 })).toBeInViewport()
    await expect(composer).toBeInViewport()
    await expect(composer).toHaveValue(draft)
    await page.setViewportSize({ width: 1100, height: 720 })
    await expect(art).toBeVisible()
    await expect(composer).toHaveValue(draft)
    await page.emulateMedia({ forcedColors: "active" })
    await expect.poll(() => upper.evaluate((el) => getComputedStyle(el, "::before").backgroundImage)).toBe("none")
    await expect(hero.getByRole("heading", { level: 1 })).toBeInViewport()
    await page.emulateMedia({ forcedColors: "none" })

    await page.getByTestId("rail-media").click()
    const nav = page.getByTestId("module-nav-scroll")
    const image = nav.getByTestId("module-nav-image")
    const audio = nav.getByTestId("module-nav-audio")
    const current = nav.locator('button[aria-current="page"]')
    const rowHeight = await image.evaluate((row) => row.getBoundingClientRect().height)
    await expectDockedModule(page)
    await expect(page.getByTestId("media-studio-console")).toHaveCSS("box-shadow", "none")
    await image.click()
    await expect(image).toHaveAttribute("aria-current", "page")
    await expect(current).toHaveCount(1)
    await expect(image).toHaveCSS("border-top-left-radius", "6px")
    await expectNoPointerFrame(image, rowHeight)
    await page.mouse.move(2, 2)
    await page.screenshot({ path: join(output, "zh-light-1100x720-media-selection.png"), animations: "disabled" })
    await page.keyboard.press("Tab")
    await expect(audio).toBeFocused()
    await expect(audio).toHaveCSS("outline-width", "2px")
    await page.keyboard.press("Enter")
    await expect(audio).toBeFocused()
    await expect(audio).toHaveAttribute("aria-current", "page")
    await expect(current).toHaveCount(1)
    await forceTheme(page, "dark")
    await expect(audio).toHaveCSS("outline-width", "2px")
    await page.screenshot({ path: join(output, "zh-dark-1100x720-media-keyboard.png"), animations: "disabled" })

    // 检查同一主容器确实贯穿各模块，而不是只给资产页打补丁。
    for (const id of ["knowledge", "workflows", "mcp", "skills", "inbox", "settings"]) {
      const rail = page.getByTestId(`rail-${id}`)
      await rail.click()
      await expect(rail).toHaveAttribute("aria-current", "page")
      await expectDockedModule(page)
      await page.screenshot({ path: join(output, `zh-dark-1100x720-module-${id}.png`), animations: "disabled" })
    }
    const summary = page.getByTestId("settings-summary")
    await expect(summary).toBeVisible()
    await expect(summary).toHaveCSS("box-shadow", "none")
    await expect(summary.getByRole("heading", { level: 2 })).toBeVisible()
    const stats = summary.getByTestId("settings-summary-stat")
    await expect(stats).toHaveCount(3)
    await expect(stats.first()).toHaveCSS("border-top-width", "0px")
    const permissionMode = page.getByRole("combobox", { name: "权限模式", exact: true })
    await expect(permissionMode).toBeVisible()
    await page.setViewportSize({ width: 733, height: 480 })
    await permissionMode.scrollIntoViewIfNeeded()
    await permissionMode.focus()
    await page.keyboard.press("Enter")
    await expect(page.getByRole("listbox")).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(permissionMode).toBeFocused()
    await page.setViewportSize({ width: 1100, height: 720 })

    await page.getByTestId("rail-chat").click()
    await expect(composer).toHaveValue(draft)
    await sendComposer(page, composer, "确认新会话只能送出一次")
    await expect(page.getByTestId("user-bubble")).toContainText("确认新会话只能送出一次")
    await expect(hero).toHaveCount(0)
    await expect(page.locator("[data-empty-landing]")).toHaveCount(0)
    await expect(page.locator("body")).toContainText("stub-ok")
    await page.getByTestId("right-pane-toggle").click()
    await page.getByTestId("pane-pick-terminal").click()
    const terminal = page.locator("[data-terminal-pane]")
    const terminalInput = terminal.locator(".xterm-helper-textarea")
    await expect(terminal).toContainText("Orbit Studio")
    await terminalInput.focus()
    await page.keyboard.press("ControlOrMeta+f")
    const termFind = terminal.getByTestId("terminal-find-bar")
    await expect(termFind.getByRole("textbox")).toBeFocused()
    await termFind.getByRole("textbox").fill("Orbit")
    const [findBox, termBox] = await Promise.all([
      termFind.boundingBox(), terminal.locator("[data-xterm-renderer]").boundingBox()
    ])
    expect(findBox!.y + findBox!.height).toBeLessThanOrEqual(termBox!.y + 1)
    await page.screenshot({ path: join(output, "zh-dark-1100x720-terminal-find.png"), animations: "disabled" })
    await page.keyboard.press("Escape")
    await expect(termFind).toHaveCount(0)
    await expect(terminalInput).toBeFocused()
    await terminal.getByRole("button", { name: "在终端查找…" }).click()
    await expect(termFind.getByRole("textbox")).toHaveValue("")
    await page.keyboard.press("Escape")
    await page.screenshot({ path: join(output, "zh-dark-1100x720-terminal.png"), animations: "disabled" })

  } finally {
    await closeForRelaunch(app)
    rmSync(root, { recursive: true, force: true })
  }
})

async function expectDockedModule(page: Page) {
  const shell = page.getByTestId("secondary-page-main")
  await expect(shell).toBeVisible()
  await expect(shell).toHaveCSS("border-top-left-radius", "0px")
  await expect(shell).toHaveCSS("border-top-right-radius", "10px")
  await expect(shell).toHaveCSS("box-shadow", "none")
  await expect.poll(async () => {
    const [a, b] = await Promise.all([page.locator("[data-nav-context]").boundingBox(), shell.boundingBox()])
    return a && b ? Math.abs(a.x + a.width - b.x) : Infinity
  }).toBeLessThanOrEqual(1)
}

async function expectNoPointerFrame(row: Locator, height: number) {
  const frames = await row.evaluate(async (el) => {
    const observed = []
    for (let index = 0; index < 8; index += 1) {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
      const { outlineStyle, borderTopWidth, boxShadow, transform, translate } = getComputedStyle(el)
      observed.push([outlineStyle, borderTopWidth, boxShadow, transform, translate, el.getBoundingClientRect().height])
    }
    return observed
  })
  for (const sample of frames) expect(sample).toEqual(["none", "0px", "none", "none", "none", height])
}

test("窄窗：审批和知识库加载失败不显示为空，重试取到真实空结果", async () => {
  test.setTimeout(90_000)
  test.skip(!existsSync(mainEntry), "out/main/index.js missing; run desktop build first")
  const root = mkdtempSync(join(tmpdir(), "enjoy-module-status-"))
  const workspace = join(root, "Orbit Studio")
  const profile = join(root, "profile")
  mkdirSync(workspace)
  mkdirSync(profile)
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
    await page.setViewportSize({ width: 733, height: 480 })
    await app.evaluate(({ ipcMain }) => {
      for (const channel of ["approvals.pending", "knowledge.sources"]) {
        ipcMain.removeHandler(channel)
        ipcMain.handle(channel, () => { throw new Error("fixture: unavailable") })
      }
    })
    const retry = page.getByRole("button", { name: "重试", exact: true })
    await page.getByTestId("rail-inbox").click()
    await expect(page.getByText("暂时无法刷新审批。", { exact: true })).toBeVisible()
    await expect(page.getByTestId("inbox-layout")).toHaveCount(0)
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler("approvals.pending")
      ipcMain.handle("approvals.pending", () => ({ items: [], restoreSettled: false }))
    })
    await retry.click()
    await expect(page.getByText("正在查看待审批项…", { exact: true })).toBeVisible()
    await expect(page.getByTestId("inbox-layout")).toHaveCount(0)
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler("approvals.pending")
      ipcMain.handle("approvals.pending", () => ({ items: [], restoreSettled: true }))
    })
    await expect(page.getByTestId("inbox-layout")).toBeVisible()
    for (const size of [{ width: 733, height: 480 }, { width: 1100, height: 720 }]) {
      await page.setViewportSize(size)
      const inbox = page.getByTestId("inbox-layout")
      await expect.poll(async () => {
        const [canvas, center] = await Promise.all([
          page.getByTestId("secondary-page-main").boundingBox(),
          inbox.getByRole("heading").boundingBox()
        ])
        if (!canvas || !center) return false
        return Math.abs(center.y + center.height / 2 - canvas.y - canvas.height / 2) < 45
      }).toBe(true)
    }
    const filter = page.getByRole("searchbox", { name: "搜索收件箱" })
    await filter.fill("not-a-real-message")
    const empty = page.getByTestId("inbox-layout")
    await expect(empty.getByRole("heading")).toHaveText("没有匹配的消息")
    await empty.getByRole("button", { name: "清除搜索" }).click()
    await expect(filter).toBeFocused()
    await expect(filter).toHaveValue("")
    await page.setViewportSize({ width: 733, height: 480 })

    await page.getByTestId("rail-knowledge").click()
    await expect(page.getByText("暂时无法加载来源。", { exact: true })).toBeVisible({ timeout: 20_000 })
    const discovery = page.getByRole("heading", { name: "工作区资产发现 · 初始化本地检索" })
    await expect(discovery).toHaveCount(0)
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler("knowledge.sources")
      ipcMain.handle("knowledge.sources", () => [])
    })
    await retry.click()
    await expect(discovery).toBeVisible()
  } finally {
    await closeForRelaunch(app)
    rmSync(root, { recursive: true, force: true })
  }
})

test("知识库侧栏直接换项目：上一项目的在途命中不出现在新项目", async () => {
  test.setTimeout(90_000)
  test.skip(!existsSync(mainEntry), "out/main/index.js missing; run desktop build first")
  const root = mkdtempSync(join(tmpdir(), "enjoy-knowledge-isolation-"))
  const workspaceA = join(root, "Workspace A")
  const workspaceB = join(root, "Workspace B")
  const profile = join(root, "profile")
  for (const path of [workspaceA, workspaceB, profile]) mkdirSync(path)
  const app = await relaunchElectron({
    ...process.env,
    ENJOY_E2E_STUB: "1",
    ENJOY_E2E_CHAT_READY: "key",
    ENJOY_E2E_LANG: "zh",
    ENJOY_E2E_USERDATA: profile,
    ENJOY_DEV_USERDATA: "",
    ENJOY_E2E_WORKSPACE: workspaceA
  })
  try {
    const page = await firstWindow(app)
    await page.setViewportSize({ width: 1100, height: 720 })
    await app.evaluate(({ dialog, ipcMain }, target) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [target] })
      const fixture = Object.assign(globalThis, {
        knowledgeIsolation: { first: "", second: "", finishFirst: undefined as (() => void) | undefined }
      }).knowledgeIsolation
      ipcMain.removeHandler("knowledge.sources")
      ipcMain.handle("knowledge.sources", (_event, input: { workspaceId: string }) => [{
        id: input.workspaceId, workspaceId: input.workspaceId, path: ".", kind: "directory",
        status: "ready", documentCount: 1, chunkCount: 1, updatedAt: Date.now()
      }])
      ipcMain.removeHandler("knowledge.search")
      ipcMain.handle("knowledge.search", async (_event, input: { workspaceId: string; query: string }) => {
        const first = input.query === "first question"
        const name = first ? "workspace-a-only" : "workspace-b-only"
        if (first) {
          fixture.first = input.workspaceId
          await new Promise<void>((resolve) => { fixture.finishFirst = resolve })
        } else {
          fixture.second = input.workspaceId
        }
        return { hits: [{
          sourceId: input.workspaceId, chunkId: name, path: name + ".md", snippet: name, score: 1
        }], embeddingKind: "lexical" }
      })
    }, workspaceB)
    await page.getByTestId("rail-knowledge").click()
    const input = page.getByTestId("knowledge-search-input")
    const submit = page.getByTestId("knowledge-search-submit")
    await input.fill("first question")
    await submit.click()
    await expect.poll(() => app.evaluate(() =>
      Boolean((globalThis as unknown as { knowledgeIsolation: { finishFirst?: () => void } }).knowledgeIsolation.finishFirst)
    )).toBe(true)

    await page.locator("[data-nav-context]").getByRole("button", { name: "Enjoy Agents", exact: true }).click()
    await page.getByRole("button", { name: "打开工作区文件夹", exact: true }).click()
    await expect(page).toHaveURL(/#\/knowledge(?:\?.*)?$/)
    await expect(input).toHaveValue("")
    await input.fill("second question")
    await submit.click()
    await expect(page.getByText("workspace-b-only", { exact: true })).toBeVisible()
    const ids = await app.evaluate(() => {
      const fixture = (globalThis as unknown as {
        knowledgeIsolation: { first: string; second: string; finishFirst: () => void }
      }).knowledgeIsolation
      fixture.finishFirst()
      return { first: fixture.first, second: fixture.second }
    })
    expect(ids.first).not.toBe("")
    expect(ids.second).not.toBe("")
    expect(ids.second).not.toBe(ids.first)
    await page.evaluate(() => new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    ))
    await expect(page.getByText("workspace-a-only", { exact: true })).toHaveCount(0)
  } finally {
    await closeForRelaunch(app)
    rmSync(root, { recursive: true, force: true })
  }
})
