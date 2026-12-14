/**
 * luna main-155 巡检 P2（patrol-16/17）：会话右侧刻度 ThreadPreviewRail 外框约 256×256、pointer-events:auto，
 * 透明处也吃掉点击。1100 宽下用户消息的编辑 / 改到这里 / 复制、编辑框的保存 / 取消，真实鼠标点都没反应。
 * 出现条件：会话里 ≥2 条带文字的用户消息、且没有本轮账本（没改文件）。
 * 视口用 1099：stub 会报 token → hasLedger 为真，产品在 ≥1100 藏刻度给账本腾位；1099 仍能测到刻度外框吃点击。
 * 断言：真实鼠标 page.mouse.click 坐标点击（不 force）都生效；elementFromPoint 命中的就是按钮本身；
 * 刻度按钮不与消息操作按钮 / 编辑框重叠；刻度自己仍能悬停出预览、点击滚到对应消息。
 * 截图：设 ENJOY_E2E_SHOTS_DIR 时落盘。
 */
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { expect, test, type ElectronApplication, type Locator, type Page } from "@playwright/test"
import { closeForRelaunch, firstWindow, mainEntry, relaunchElectron } from "./approval-restart-helpers"
import { sendComposer } from "./send-composer"

const shotsDir = process.env.ENJOY_E2E_SHOTS_DIR
type Box = { x: number; y: number; width: number; height: number }

test("1099 宽、两条带字用户消息、无文件账本：右侧刻度不吃点击，编辑/复制/保存/取消真实鼠标都生效", async () => {
  test.setTimeout(180_000)
  test.skip(!existsSync(mainEntry), "out/main/index.js missing; run desktop build first")
  const workspace = mkdtempSync(join(tmpdir(), "enjoy-e2e-rail-ws-"))
  const userData = mkdtempSync(join(tmpdir(), "enjoy-e2e-rail-ud-"))
  writeFileSync(join(workspace, "readme.md"), "# e2e workspace\n")
  const app = await relaunchElectron({
    ...process.env,
    ENJOY_E2E_STUB: "1",
    ENJOY_E2E_LANG: "zh",
    ENJOY_E2E_CHAT_READY: "key",
    ENJOY_E2E_WORKSPACE: workspace,
    ENJOY_E2E_USERDATA: userData
  })
  try {
    const window = await firstWindow(app)
    // 1099：避开 hasLedger 时 min-[1100px]:hidden；内容区仍够宽让编辑按钮落在刻度外框下。
    await window.setViewportSize({ width: 1099, height: 720 })
    const composer = window.locator('[data-testid="composer-input"]')
    for (const text of ["第一句 alpha", "第二句 beta"]) {
      await sendComposer(window, composer, text)
      await expect(window.locator("body")).toContainText(`stub-ok ${text}`, { timeout: 20_000 })
      await expect(window.locator('[data-testid="composer-send"]')).toHaveAttribute("aria-label", /Send|发送/, {
        timeout: 20_000
      })
    }
    // 刻度出现：两条带字用户消息、没有本轮账本。
    const ticks = window.locator('[data-slot="preview-rail-item"]')
    await expect(ticks).toHaveCount(2, { timeout: 10_000 })
    await expect(window.locator('[data-testid="turn-changed-files"]')).toHaveCount(0)
    await window.waitForTimeout(600)

    // 按消息 id 锁定：编辑框里改了字以后 hasText 就对不上了。
    // 锚点只在 DeferredThreadTurn；再限定 .is-user，避免 stub-ok 回显把助手轮也滤进来。
    const messageHit = window
      .locator("[data-thread-message]")
      .filter({ has: window.locator(".is-user") })
      .filter({ hasText: "第二句 beta" })
    await expect(messageHit).toHaveCount(1)
    const messageId = await messageHit.getAttribute("data-thread-message")
    expect(messageId).toBeTruthy()
    const message = window.locator(`[data-thread-message="${messageId}"]`)
    const rail = window.locator('[data-testid="thread-preview-rail"]')
    await expect(rail).toBeVisible()
    const railBox = await box(rail)
    const edit = message.getByRole("button", { name: "编辑消息" })
    const copy = message.getByRole("button", { name: "复制消息" })
    // #207 起「改到这里」迁到助手 ⋯ 菜单，用户气泡上已没有；本测只覆盖用户气泡编辑/复制可点。
    await message.hover()
    // 前提：这些按钮确实落在刻度外框里，否则测不到被吃点击。
    const editBox = await box(edit)
    expect(intersects(editBox, railBox), `edit not under rail box ${JSON.stringify({ editBox, railBox })}`).toBe(true)
    await expectTicksClear(ticks, [edit, copy], "actions")
    for (const [name, button] of [["edit", edit], ["copy", copy]] as const) {
      // 悬停后操作条有淡入过渡：等它落定再测命中（刻度真吃点击时一直是 false，照样红）。
      await expect
        .poll(() => hitsSelf(button), { timeout: 3_000, message: `${name}: elementFromPoint not the button` })
        .toBe(true)
    }
    await snap(window, "1100x720-rail-actions")

    // 复制：真实鼠标点，剪贴板拿到正文。
    await app.evaluate(({ clipboard }) => clipboard.writeText(""))
    await clickCenter(window, copy)
    await expect.poll(() => readClipboard(app), { timeout: 5_000 }).toBe("第二句 beta")

    // 编辑 → 取消。
    await clickCenter(window, edit)
    const editor = message.locator("textarea")
    await expect(editor).toBeVisible({ timeout: 5_000 })
    const cancel = message.getByRole("button", { name: "取消" })
    const save = message.getByRole("button", { name: "保存并重新发送" })
    await expectTicksClear(ticks, [editor, cancel, save], "editor")
    // 编辑框展开会让列表滚一下：virtua 滚动期间整层 pointer-events:none（neo #226 定位），一次性命中测试会撞上。
    // 和 L76 一样 poll 到落定；最终必须命中按钮本身，没命中时把命中元素的 outerHTML 打进失败信息。
    for (const [name, button] of [["cancel", cancel], ["save", save]] as const) {
      await expect
        .poll(() => hitSelfOrWhat(button), { timeout: 3_000, message: `${name}: elementFromPoint not the button` })
        .toBe(true)
    }
    await snap(window, "1100x720-rail-editor")
    await clickCenter(window, cancel)
    await expect(editor).toHaveCount(0, { timeout: 5_000 })
    await expect(message).toContainText("第二句 beta")

    // 编辑 → 改字 → 保存并重新发送。
    await message.hover()
    await clickCenter(window, edit)
    await expect(editor).toBeVisible({ timeout: 5_000 })
    await editor.fill("第二句 gamma")
    await clickCenter(window, save)
    await expect(window.locator("body")).toContainText("stub-ok 第二句 gamma", { timeout: 20_000 })
    await expect(
      window
        .locator("[data-thread-message]")
        .filter({ has: window.locator(".is-user") })
        .filter({ hasText: "第二句 gamma" })
    ).toHaveCount(1)
    await snap(window, "1100x720-rail-after-save")
  } finally {
    await closeForRelaunch(app)
  }
})

test("刻度本身仍可用：真实鼠标悬停出预览卡，点击滚到对应消息", async () => {
  test.setTimeout(180_000)
  test.skip(!existsSync(mainEntry), "out/main/index.js missing; run desktop build first")
  const workspace = mkdtempSync(join(tmpdir(), "enjoy-e2e-rail-ws-"))
  const userData = mkdtempSync(join(tmpdir(), "enjoy-e2e-rail-ud-"))
  writeFileSync(join(workspace, "readme.md"), "# e2e workspace\n")
  const app = await relaunchElectron({
    ...process.env,
    ENJOY_E2E_STUB: "1",
    ENJOY_E2E_LANG: "zh",
    ENJOY_E2E_CHAT_READY: "key",
    ENJOY_E2E_SESSION_COUNT: "2",
    ENJOY_E2E_WORKSPACE: workspace,
    ENJOY_E2E_USERDATA: userData
  })
  try {
    const window = await firstWindow(app)
    await window.setViewportSize({ width: 1099, height: 720 })
    const composer = window.locator('[data-testid="composer-input"]')
    const savedTabs = window.getByTestId("session-tab-strip")
    const foreground = savedTabs.locator('[data-active="true"]')
    const initialId = await foreground.getAttribute("data-session-id")
    if (!initialId) throw new Error("Expected a foreground tab")
    const rows = window.locator('[data-session-surface="tree"][data-session-id]')
    await expect(rows).toHaveCount(2)
    const otherId = await rows.and(window.locator(`:not([data-session-id="${initialId}"])`)).getAttribute("data-session-id")
    if (!otherId) throw new Error("Expected a second seeded chat")
    const firstTitle = "会话位置甲"
    const secondTitle = "会话位置乙"
    await window.evaluate(async ([initial, second, firstName, secondName]) => {
      for (const [id, title] of [[initial, firstName], [second, secondName]] as const) {
        await globalThis.ide.session.rename({ sessionId: id, title })
        // 只改标题的空会话切走即删。给两边目标，让真实切换保留夹具且不预填待测草稿。
        await globalThis.ide.session.patch({ id, goal: "保留会话阅读位置" })
      }
    }, [initialId, otherId, firstTitle, secondTitle] as const)
    await window.reload()
    const firstTab = savedTabs.locator(`[data-session-id="${initialId}"]`)
    const secondTab = savedTabs.locator(`[data-session-id="${otherId}"]`)
    const firstRow = rows.and(window.locator(`[data-session-id="${initialId}"]`))
    const secondRow = rows.and(window.locator(`[data-session-id="${otherId}"]`))
    // 等启动把实际两个会话的名称装入侧栏，而不是点仍在回灌的空名字占位。
    // 此处只固定夹具的前置状态；真实点击切换、读锚点和另一会话的草稿断言不变。
    await expect(firstRow).toContainText(firstTitle)
    await expect(secondRow).toContainText(secondTitle)
    await firstRow.locator(":scope > button").first().click({
      modifiers: [process.platform === "darwin" ? "Meta" : "Control"]
    })
    await expect(firstTab).toHaveAttribute("data-active", "true")
    await expect(firstTab.getByRole("tab", { name: firstTitle, exact: true })).toBeVisible()
    const openSecond = secondRow.locator(":scope > button").first()
    await expect(openSecond).toContainText(secondTitle)
    await openSecond.click({ modifiers: [process.platform === "darwin" ? "Meta" : "Control"] })
    await expect(secondTab).toHaveAttribute("data-active", "true")
    await composer.fill("另一个会话的未发送草稿")
    await firstTab.getByRole("tab", { name: firstTitle, exact: true }).click()
    await expect(firstTab).toHaveAttribute("data-active", "true")
    const filler = "，这一句故意写长一点好把会话撑出一屏".repeat(12)
    const prompts = ["刻度一号 alpha", "刻度二号 beta", "刻度三号 gamma", "刻度四号 delta", "刻度五号 epsilon"]
    let firstId: string | null = null
    for (const head of prompts) {
      await sendComposer(window, composer, `${head}${filler}`)
      await expect(window.locator("body")).toContainText(`stub-ok ${head}`, { timeout: 20_000 })
      await expect(window.locator('[data-testid="composer-send"]')).toHaveAttribute("aria-label", /Send|发送/, {
        timeout: 20_000
      })
      if (!firstId) {
        // 线程是 virtua 虚拟列表：「第一个 [data-thread-message]」只是第一个已挂载的行，滚动后会变。
        // 第一句刚发完、一定挂着时按消息 id 锁定，后面都按这个 id 找。
        const firstHit = window
          .locator("[data-thread-message]")
          .filter({ has: window.locator(".is-user") })
          .filter({ hasText: prompts[0] })
        await expect(firstHit).toHaveCount(1)
        firstId = await firstHit.getAttribute("data-thread-message")
      }
    }
    expect(firstId).toBeTruthy()
    const firstSelector = `[data-thread-message="${firstId}"]`
    const ticks = window.locator('[data-slot="preview-rail-item"]')
    await expect(ticks).toHaveCount(prompts.length, { timeout: 10_000 })
    await expect(window.locator('[data-testid="thread-preview-rail"]')).toBeVisible()
    await window.waitForTimeout(800)
    // 前提：第一句已经滚出可视区，否则测不出「点刻度滚过去」。贴底滚动可能还没落定，先滚到最后一句再等。
    // StickToBottom.Content 的外层 div 就是传给 Virtua 的 scrollRef，不要滚动侧栏或消息内的代码块。
    const scroller = window.locator("[data-thread-root] > [role=log] > div:has(#thread-turn-end)")
    await expect(scroller).toHaveCount(1)
    await scroller.evaluate((el) => {
      el.scrollTop = el.scrollHeight
    })
    // 没挂载（被 virtua 卸掉）也算不在可视区，但必须确实已滚动。
    await expect
      .poll(() => threadPosition(scroller, firstSelector), { timeout: 8_000, message: "first message should start offscreen" })
      .toMatchObject({ scrolled: true, visible: false })

    const tick = ticks.first()
    expect(await hitsSelf(tick), "tick: elementFromPoint not the tick").toBe(true)
    const t = await box(tick)
    await window.mouse.move(t.x + t.width / 2, t.y + t.height / 2)
    const card = window.locator('[data-slot="preview-rail-card"]')
    await expect(card).toBeVisible({ timeout: 3_000 })
    await expect(card).toContainText("刻度一号")
    await snap(window, "1100x720-rail-tick-hover")

    // 预览展开后重新量中心，只点一次。记录真实事件落点，把「没点中」和「点中但没滚到」分开。
    expect(await threadPosition(scroller, firstSelector), "hover alone should not scroll").toMatchObject({ visible: false })
    const click = await tick.evaluateHandle((el) => {
      const result = { trusted: false, hitTick: false, target: "no click" }
      document.addEventListener("click", (event) => {
        result.trusted = event.isTrusted
        result.hitTick = event.composedPath().includes(el)
        result.target = event.target instanceof Element ? event.target.outerHTML.slice(0, 160) : "unknown"
      }, { capture: true, once: true })
      return result
    })
    const scrollTrace = await scroller.evaluateHandle((el) => {
      const samples = [{ ms: 0, top: el.scrollTop, height: el.scrollHeight }]
      const started = performance.now()
      const record = () => {
        if (samples.length < 64) samples.push({
          ms: Math.round(performance.now() - started),
          top: el.scrollTop,
          height: el.scrollHeight
        })
      }
      el.addEventListener("scroll", record, { passive: true })
      return { samples, stop: () => el.removeEventListener("scroll", record) }
    })
    await clickCenter(window, tick)
    const delivery = await click.jsonValue()
    await click.dispose()
    expect(delivery, `physical click should reach the hovered tick: ${delivery.target}`).toMatchObject({ trusted: true, hitTick: true })
    try {
      await expect
        .poll(async () => {
          const position = await threadPosition(scroller, firstSelector)
          if (!position.visible) return position
          // A transient first frame is not a completed jump. The captured failure
          // hit the target and then drifted away within the follow animation.
          await window.waitForTimeout(600)
          const settled = await threadPosition(scroller, firstSelector)
          return settled.visible || settled
        }, { timeout: 8_000, message: "clicked tick should scroll to the first message" })
        .toBe(true)
    } catch (error) {
      // A delivered click can still be ignored or be followed by a jump back to bottom.
      const positions = await scrollTrace.evaluate(({ samples }) => samples)
      console.info("THREAD_RAIL_SCROLL", JSON.stringify(positions))
      throw error
    } finally {
      await scrollTrace.evaluate(({ stop }) => stop())
      await scrollTrace.dispose()
    }
    await expect(tick).toHaveAttribute("aria-current", "location")
    await snap(window, "1100x720-rail-tick-click-scrolled")

    // 移开后预览收起，不残留在消息上。
    await window.mouse.move(200, 300)
    await expect(card).toHaveCount(0, { timeout: 3_000 })

    // 真切两次会话标签：B 不泄漏 A 的历史，返回 A 要留在旧消息，而不是回到末尾。
    await composer.fill("第一页旧消息旁的草稿")
    const before = await threadPosition(scroller, firstSelector)
    expect(before).toMatchObject({ visible: true })
    await secondTab.getByRole("tab").click()
    await expect(secondTab).toHaveAttribute("data-active", "true")
    await expect(composer).toHaveValue("另一个会话的未发送草稿")
    await expect(window.locator(firstSelector)).toHaveCount(0)
    await window.emulateMedia({ reducedMotion: "reduce" })
    await firstTab.getByRole("tab").click()
    await expect(firstTab).toHaveAttribute("data-active", "true")
    await expect(composer).toHaveValue("第一页旧消息旁的草稿")
    await expect.poll(async () => {
      const actual = await threadPosition(scroller, firstSelector)
      if (!actual.visible) return false
      await window.waitForTimeout(600)
      const settled = await threadPosition(scroller, firstSelector)
      return Boolean(settled.visible && "rowTop" in settled && "rowTop" in before &&
        Math.abs(settled.rowTop! - before.rowTop!) <= 24)
    }).toBe(true)
    expect(await window.locator("[data-thread-root]").evaluate((el) => el.getAnimations().length)).toBe(0)
    await snap(window, "1099x720-conversation-tab-restore")
  } finally {
    await closeForRelaunch(app)
  }
})

/** 只算线程滚动视口内露出的部分；失败时保留滚动位置和挂载状态，区分虚拟行缺失与位置错误。 */
async function threadPosition(scroller: Locator, selector: string) {
  return scroller.evaluate((el, sel) => {
    const { scrollTop, clientHeight, scrollHeight } = el
    const viewport = el.getBoundingClientRect()
    const row = el.querySelector(sel)?.getBoundingClientRect()
    const metrics = { scrollTop, clientHeight, scrollHeight, scrolled: scrollTop > 0 }
    if (!row) return { ...metrics, mounted: false, visible: false }
    const top = Math.max(row.top, viewport.top, 0)
    const bottom = Math.min(row.bottom, viewport.bottom, globalThis.innerHeight)
    const visible = bottom - top > Math.min(40, row.height / 2)
    return { ...metrics, mounted: true, rowTop: row.top - viewport.top, rowHeight: row.height, visible }
  }, selector)
}

/**
 * 真实鼠标点中心。先等落定：位置稳定（两次量到的框一致）且中心 elementFromPoint 命中自己。
 * 打开编辑框 / 发完消息后线程还在滚动落位、悬停后操作条还在淡入，量完就点会点偏或点空。
 * 刻度真吃点击时中心永远命中不到按钮，这里照样超时红。
 */
async function clickCenter(window: Page, locator: Locator): Promise<void> {
  let last = ""
  await expect
    .poll(
      async () => {
        const now = JSON.stringify(await box(locator))
        const stable = now === last
        last = now
        return stable && (await hitsSelf(locator))
      },
      { timeout: 5_000, intervals: [100, 100, 150, 250], message: "click target never settled / never hit itself" }
    )
    .toBe(true)
  const b = await box(locator)
  await window.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await window.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
}

/** 命中按钮本身返回 true；否则返回命中元素 outerHTML 的前 200 字符（poll 失败时显示在 Received 里）。 */
async function hitSelfOrWhat(locator: Locator): Promise<true | string> {
  return locator.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    if (hit && (hit === el || el.contains(hit))) return true as const
    return `hit: ${hit ? hit.outerHTML.slice(0, 200) : "null"}`
  })
}

async function hitsSelf(locator: Locator): Promise<boolean> {
  return locator.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return !!hit && (hit === el || el.contains(hit))
  })
}

async function expectTicksClear(ticks: Locator, targets: Locator[], label: string): Promise<void> {
  const tickBoxes = await Promise.all((await ticks.all()).map((tick) => box(tick)))
  for (const target of targets) {
    const t = await box(target)
    for (const tick of tickBoxes) {
      expect(intersects(t, tick), `${label}: rail tick overlaps content ${JSON.stringify({ t, tick })}`).toBe(false)
    }
  }
}

async function readClipboard(app: ElectronApplication): Promise<string> {
  return app.evaluate(({ clipboard }) => clipboard.readText())
}

async function box(locator: Locator): Promise<Box> {
  const value = await locator.boundingBox()
  expect(value).toBeTruthy()
  return value as Box
}

function intersects(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

async function snap(window: Page, name: string): Promise<void> {
  if (!shotsDir) return
  mkdirSync(shotsDir, { recursive: true })
  await window.screenshot({ path: join(shotsDir, `${name}.png`) })
}
