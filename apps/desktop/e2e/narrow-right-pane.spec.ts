/**
 * 窄窗（768 及以下）右侧改动面板 / 「去审查」打开的审查面板不能宽 0、画在窗外（g157b-25 / pr157-gate-05-768：
 * 按钮已显示「收起改动面板」但什么都看不到，x=775）。
 * 中英文 × 768x654 / 733x480（窄窗：覆盖式抽屉，Esc 和按钮都能关）+ 1024x670 / 1440x900（宽窗：照旧并排，按钮关）。
 * 断言：面板宽度 > 0（≥ 240）且完全在视口内；关闭后面板不再占视口、主区宽度复原。
 * 另两条（luna / jojo main157-patrol-08~15、m157-20/21：窄窗把面板压成 0 后放宽也回不来，「去审查」要点两次开关才找回）：
 *   ① 1440 打开、把分隔条拖到自己的宽度 → 拖窄到 800（抽屉）→ 放宽回 1440：面板回到拖窄前用户自己的宽度（±4px，不是固定 38%）；
 *   ② 800 打开 → 放宽到 1024 → 关闭 → 点一次「去审查」就打开；
 *   ③ 1024 开着时把分隔条拖到窗外、面板被压成 0（开关仍是「开」），不先关，直接点一次「去审查」宽度就恢复（leo e40edfb0 BLOCK）。
 * 窄窗抽屉开着时来了审批：抽屉自动收起，审批卡按钮露出、点得到；审批期间手动再开抽屉不被收回。
 * 截图：设 ENJOY_E2E_SHOTS_DIR 时落盘，文件名前缀 ENJOY_E2E_SHOT_TAG（默认 after）。
 */
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { stripVTControlCharacters } from "node:util"
import { expect, test, type Locator, type Page } from "@playwright/test"
import { closeForRelaunch, firstWindow, relaunchElectron } from "./approval-restart-helpers"
import { sendComposer } from "./send-composer"

const shotsDir = process.env.ENJOY_E2E_SHOTS_DIR
const shotTag = process.env.ENJOY_E2E_SHOT_TAG ?? "after"
if (shotsDir) mkdirSync(shotsDir, { recursive: true })

const SIZES = [
  { width: 768, height: 654, narrow: true },
  { width: 733, height: 480, narrow: true },
  { width: 1024, height: 670, narrow: false },
  { width: 1440, height: 900, narrow: false }
]

const COPY = {
  zh: { expand: "展开改动面板", collapse: "收起改动面板" },
  en: { expand: "Expand changes pane", collapse: "Collapse changes pane" }
} as const

type Box = { x: number; y: number; width: number; height: number }

async function boxOf(page: Page, selector: string): Promise<Box | null> {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel)
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: r.x, y: r.y, width: r.width, height: r.height }
  }, selector)
}

/** 面板在视口内可见的宽度（画在窗外 / 宽 0 都算 0）。 */
async function paneVisibleWidth(page: Page): Promise<number> {
  return page.evaluate(() => {
    const el = document.querySelector('[data-testid="right-pane-shell"]')
    if (!el) return 0
    const r = el.getBoundingClientRect()
    if (r.height <= 0) return 0
    return Math.max(0, Math.min(r.right, window.innerWidth) - Math.max(r.left, 0))
  })
}

async function expectPaneUsable(page: Page, tag: string, size: { width: number; height: number }) {
  await expect
    .poll(() => paneVisibleWidth(page), { message: `${tag} pane visible width`, timeout: 3_000 })
    .toBeGreaterThanOrEqual(240)
    .catch(() => undefined)
  const box = await boxOf(page, '[data-testid="right-pane-shell"]')
  expect.soft(box, `${tag} pane box`).not.toBeNull()
  if (!box) return
  expect.soft(box.width, `${tag} pane width`).toBeGreaterThanOrEqual(240)
  expect.soft(box.x, `${tag} pane left`).toBeGreaterThanOrEqual(0)
  expect.soft(box.x + box.width, `${tag} pane right`).toBeLessThanOrEqual(size.width)
  expect.soft(box.y, `${tag} pane top`).toBeGreaterThanOrEqual(0)
  expect.soft(box.y + box.height, `${tag} pane bottom`).toBeLessThanOrEqual(size.height)
  // 盖在最上面：中心和靠底部（composer 那一带）点到的都是面板自己，不被主区盖住。
  const points = [
    { x: box.x + box.width / 2, y: box.y + box.height / 2 },
    { x: box.x + box.width / 2, y: box.y + box.height - 40 }
  ]
  for (const p of points) {
    const onTop = await page.evaluate(({ x, y }) => {
      const hit = document.elementFromPoint(x, y)
      return Boolean(hit?.closest('[data-testid="right-pane-shell"]'))
    }, p)
    expect.soft(onTop, `${tag} pane on top at (${Math.round(p.x)},${Math.round(p.y)})`).toBe(true)
  }
}

/** 顶栏开关必须整颗在窗内（之前 768 宽时被「已完成」小签挤到 x≈781）；在窗内就真点，不在就软失败后用 DOM click 继续取证。 */
async function clickToggle(page: Page, toggle: Locator, tag: string, size: { width: number; height: number }) {
  const box = await toggle.boundingBox()
  const inside = Boolean(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= size.width && box.y + box.height <= size.height)
  expect.soft(inside, `${tag} header toggle inside viewport ${JSON.stringify(box)}`).toBe(true)
  if (inside) await toggle.click()
  else await toggle.evaluate((el) => (el as HTMLElement).click())
}

/** 覆盖式抽屉：打开时主区不被挤（x、宽度和关着时一样，分隔条也不占位）。 */
async function expectMainUntouched(page: Page, tag: string, before: Box | null) {
  const now = await boxOf(page, '[data-testid="chat-conversation"]')
  expect.soft(now && before ? Math.abs(now.width - before.width) : -1, `${tag} main width untouched`).toBeLessThanOrEqual(1)
  expect.soft(now && before ? Math.abs(now.x - before.x) : -1, `${tag} main x untouched`).toBeLessThanOrEqual(1)
}

async function expectRestored(page: Page, tag: string, before: Box | null) {
  await expect.poll(() => paneVisibleWidth(page), { message: `${tag} pane closed`, timeout: 3_000 }).toBe(0)
  const after = await boxOf(page, '[data-testid="chat-conversation"]')
  expect.soft(after && before ? Math.abs(after.width - before.width) : -1, `${tag} main width restored`).toBeLessThanOrEqual(1)
  expect.soft(after && before ? Math.abs(after.x - before.x) : -1, `${tag} main x restored`).toBeLessThanOrEqual(1)
}

for (const lang of ["zh", "en"] as const) {
  test(`窄窗右侧面板有可用宽度、完全在窗内，Esc / 按钮能关（${lang}）`, async () => {
    test.setTimeout(240_000)
    const copy = COPY[lang]
    const workspace = mkdtempSync(join(tmpdir(), "enjoy-e2e-nrp-ws-"))
    const userData = mkdtempSync(join(tmpdir(), "enjoy-e2e-nrp-ud-"))
    writeFileSync(join(workspace, "readme.md"), "# e2e\n")
    const app = await relaunchElectron({
      ...process.env,
      ENJOY_E2E_STUB: "1",
      ENJOY_E2E_LANG: lang,
      ENJOY_E2E_CHAT_READY: "key",
      ENJOY_E2E_WORKSPACE: workspace,
      ENJOY_E2E_USERDATA: userData
    })
    try {
      const page = await firstWindow(app)
      await page.setViewportSize({ width: 1024, height: 670 })
      const composer = page.locator('[data-testid="composer-input"]')
      // 改一个文件 → 出现「未自动提交 · 去审查」。
      await sendComposer(page, composer, "please write a note")
      await page.locator('[data-testid="approval-allow"]').click({ timeout: 15_000 })
      await expect(page.getByText("stub-ok", { exact: false }).first()).toBeVisible({ timeout: 15_000 })
      const review = page.locator('[data-testid="review-gate-open"]')
      await expect(review).toBeVisible({ timeout: 10_000 })
      // 聊天顶栏的改动面板开关（运行账本按钮的 title 也叫「收起改动面板」，按 aria-label 精确取顶栏这一个）。
      const expand = page.locator(`header button[aria-label="${copy.expand}"]`)
      const collapse = page.locator(`header button[aria-label="${copy.collapse}"]`)
      // 起点：面板收起。
      if (await collapse.count()) await collapse.evaluate((el) => (el as HTMLElement).click())
      await expect(expand).toHaveCount(1)

      for (const size of SIZES) {
        const tag = `${lang} ${size.width}x${size.height}`
        await page.setViewportSize({ width: size.width, height: size.height })
        await page.waitForTimeout(500)
        const before = await boxOf(page, '[data-testid="chat-conversation"]')

        // 1) 页头按钮打开 → 按钮关。
        await clickToggle(page, expand, `${tag} open`, size)
        await expect(collapse).toHaveCount(1)
        await page.waitForTimeout(400)
        if (shotsDir) await page.screenshot({ path: join(shotsDir, `${shotTag}-panel-${lang}-${size.width}x${size.height}-toggle.png`) })
        await expectPaneUsable(page, `${tag} toggle`, size)
        if (size.narrow) await expectMainUntouched(page, `${tag} toggle drawer`, before)
        await clickToggle(page, collapse, `${tag} close`, size)
        await expect(expand).toHaveCount(1)
        await expectRestored(page, `${tag} toggle→button`, before)

        // 2) 「去审查」打开 → 窄窗 Esc 关 / 宽窗按钮关。
        await review.click()
        await expect(collapse).toHaveCount(1)
        await page.waitForTimeout(400)
        if (shotsDir) await page.screenshot({ path: join(shotsDir, `${shotTag}-panel-${lang}-${size.width}x${size.height}-review.png`) })
        await expectPaneUsable(page, `${tag} review`, size)
        if (size.narrow) await expectMainUntouched(page, `${tag} review drawer`, before)
        if (size.narrow) {
          await page.keyboard.press("Escape")
        } else {
          await clickToggle(page, collapse, `${tag} close`, size)
        }
        await expect.soft(expand, `${tag} closed`).toHaveCount(1, { timeout: 3_000 })
        if (await collapse.count()) await collapse.evaluate((el) => (el as HTMLElement).click())
        await expectRestored(page, `${tag} review→${size.narrow ? "Esc" : "button"}`, before)
        if (shotsDir) await page.screenshot({ path: join(shotsDir, `${shotTag}-panel-${lang}-${size.width}x${size.height}-closed.png`) })
      }
    } finally {
      await closeForRelaunch(app)
    }
  })
}

async function launchWithChange(lang: "zh" | "en") {
  const workspace = mkdtempSync(join(tmpdir(), "enjoy-e2e-nrp-ws-"))
  const userData = mkdtempSync(join(tmpdir(), "enjoy-e2e-nrp-ud-"))
  writeFileSync(join(workspace, "readme.md"), "# e2e\n")
  const app = await relaunchElectron({
    ...process.env,
    ENJOY_E2E_STUB: "1",
    ENJOY_E2E_LANG: lang,
    ENJOY_E2E_CHAT_READY: "key",
    ENJOY_E2E_WORKSPACE: workspace,
    ENJOY_E2E_USERDATA: userData
  })
  const page = await firstWindow(app)
  await page.setViewportSize({ width: 1024, height: 670 })
  const composer = page.locator('[data-testid="composer-input"]')
  await sendComposer(page, composer, "please write a note")
  await page.locator('[data-testid="approval-allow"]').click({ timeout: 15_000 })
  await expect(page.getByText("stub-ok", { exact: false }).first()).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('[data-testid="review-gate-open"]')).toBeVisible({ timeout: 10_000 })
  const copy = COPY[lang]
  const expand = page.locator(`header button[aria-label="${copy.expand}"]`)
  const collapse = page.locator(`header button[aria-label="${copy.collapse}"]`)
  if (await collapse.count()) await collapse.evaluate((el) => (el as HTMLElement).click())
  await expect(expand).toHaveCount(1)
  return { app, page, expand, collapse, review: page.locator('[data-testid="review-gate-open"]') }
}

async function shot(page: Page, name: string) {
  if (shotsDir) await page.screenshot({ path: join(shotsDir, `${shotTag}-${name}.png`) })
}

for (const lang of ["zh", "en"] as const) {
  test(`1440 打开 → 拖窄到 800 → 放宽回 1440，面板自动回到拖窄前的宽度（${lang}）`, async () => {
    test.setTimeout(180_000)
    const { app, page, expand, collapse } = await launchWithChange(lang)
    try {
      const wide = { width: 1440, height: 900 }
      await page.setViewportSize(wide)
      await page.waitForTimeout(400)
      await clickToggle(page, expand, `${lang} 1440 open`, wide)
      await expect(collapse).toHaveCount(1)
      await expectPaneUsable(page, `${lang} 1440 opened`, wide)
      // 先把分隔条往左拖 160px，审查栏变成用户自己的宽度（不是默认 38%）：放宽回来要回到这个宽度。
      const defaultWidth = await inspectorPanelWidth(page)
      const sep = await inspectorSeparatorBox(page)
      expect(sep, `${lang} separator present`).not.toBeNull()
      const sy = sep!.y + sep!.height / 2
      await page.mouse.move(sep!.x + sep!.width / 2, sy)
      await page.mouse.down()
      await page.mouse.move(sep!.x + sep!.width / 2 - 160, sy, { steps: 12 })
      await page.mouse.up()
      await page.waitForTimeout(400)
      const userWidth = await inspectorPanelWidth(page)
      // 前提：拖出来的宽度和默认 38% 明显不同，否则测不出「回到的是固定 38%」。
      expect(Math.abs(userWidth - defaultWidth), `${lang} dragged ${defaultWidth}→${userWidth}`).toBeGreaterThan(80)
      await shot(page, `patrol1-${lang}-1440-open`)
      for (const w of [1200, 1000, 900, 800]) {
        await page.setViewportSize({ width: w, height: 654 })
        await page.waitForTimeout(150)
      }
      await page.waitForTimeout(400)
      // 前提：800 时确实进了抽屉模式（分栏里的 Panel 收起、审查栏画成抽屉）。
      await expect(page.locator('[data-testid="inspector-host"]'), `${lang} 800 drawer`).toHaveAttribute("data-drawer", "open")
      await shot(page, `patrol1-${lang}-800-dragged`)
      for (const w of [900, 1000, 1200, 1440]) {
        const step = { width: w, height: w === 1440 ? 900 : 654 }
        await page.setViewportSize(step)
        await page.waitForTimeout(150)
        // 一离开抽屉（1000 起并排放得下）面板就要有可用宽度，不能「开着」却是 0、一直等到 1440 才出来。
        if (w >= 1000) await expectPaneUsable(page, `${lang} widen step ${w}`, step)
      }
      await page.waitForTimeout(500)
      await shot(page, `patrol1-${lang}-1440-widened`)
      await expect(collapse, `${lang} still open`).toHaveCount(1)
      await expectPaneUsable(page, `${lang} 1440 widened`, wide)
      // 放宽回 1440：回到拖窄前用户自己的宽度（库按收起前的百分比 expand），不是固定 38%。
      await expect
        .poll(async () => Math.round(Math.abs((await inspectorPanelWidth(page)) - userWidth)), {
          message: `${lang} widened back to user width ${userWidth} (default ${defaultWidth})`,
          timeout: 3_000
        })
        .toBeLessThanOrEqual(4)
    } finally {
      await closeForRelaunch(app)
    }
  })

  test(`800 打开 → 放宽到 1024 → 关闭 → 点一次「去审查」就打开（${lang}）`, async () => {
    test.setTimeout(180_000)
    const { app, page, expand, collapse, review } = await launchWithChange(lang)
    try {
      const narrow = { width: 800, height: 654 }
      await page.setViewportSize(narrow)
      await page.waitForTimeout(400)
      await review.click()
      await expect(collapse).toHaveCount(1)
      await expectPaneUsable(page, `${lang} 800 opened`, narrow)
      await shot(page, `patrol2-${lang}-800-open`)
      const mid = { width: 1024, height: 670 }
      await page.setViewportSize(mid)
      await page.waitForTimeout(500)
      await shot(page, `patrol2-${lang}-1024-widened`)
      await expectPaneUsable(page, `${lang} 1024 widened`, mid)
      await clickToggle(page, collapse, `${lang} 1024 close`, mid)
      await expect(expand).toHaveCount(1)
      // 只点一次「去审查」。
      await review.click()
      await expect(collapse).toHaveCount(1)
      await page.waitForTimeout(400)
      await shot(page, `patrol2-${lang}-1024-review-once`)
      await expectPaneUsable(page, `${lang} 1024 review once`, mid)
    } finally {
      await closeForRelaunch(app)
    }
  })
}

/** 分栏里审查栏 Panel 的实际宽度（不看抽屉）。 */
async function inspectorPanelWidth(page: Page): Promise<number> {
  return page.evaluate(() => {
    const panel = document.querySelector('[data-testid="inspector-host"]')?.closest("[data-panel]")
    return panel ? panel.getBoundingClientRect().width : -1
  })
}

async function inspectorSeparatorBox(page: Page): Promise<Box | null> {
  return page.evaluate(() => {
    const sep = document.querySelector('[data-testid="inspector-host"]')?.closest("[data-panel]")?.previousElementSibling
    if (!sep || sep.getAttribute("role") !== "separator") return null
    const r = sep.getBoundingClientRect()
    return { x: r.x, y: r.y, width: r.width, height: r.height }
  })
}

for (const lang of ["zh", "en"] as const) {
  test(`1024 面板开着被压成 0（不关）→ 直接点一次「去审查」宽度恢复（${lang}）`, async () => {
    test.setTimeout(180_000)
    const { app, page, collapse, review } = await launchWithChange(lang)
    try {
      const mid = { width: 1024, height: 670 }
      await page.setViewportSize(mid)
      await page.waitForTimeout(400)
      await review.click()
      await expect(collapse).toHaveCount(1)
      await expectPaneUsable(page, `${lang} 1024 opened`, mid)
      // 把分隔条拖到窗外右缘：库把可折叠的审查栏压成 0。onResize 兜底每次打开最多补 3 次，
      // 反复拖到它补不动为止；全程不点开关，store 里一直是「开」。
      for (let i = 0; i < 8; i++) {
        if ((await inspectorPanelWidth(page)) < 1) {
          await page.waitForTimeout(600)
          if ((await inspectorPanelWidth(page)) < 1) break
        }
        const sep = await inspectorSeparatorBox(page)
        if (!sep) break
        const y = sep.y + sep.height / 2
        await page.mouse.move(sep.x + sep.width / 2, y)
        await page.mouse.down()
        await page.mouse.move(mid.width - 2, y, { steps: 12 })
        await page.mouse.up()
        await page.waitForTimeout(600)
      }
      await expect(collapse, `${lang} still open (not closed)`).toHaveCount(1)
      expect(await inspectorPanelWidth(page), `${lang} squashed to 0`).toBeLessThan(1)
      await shot(page, `squash-${lang}-1024-squashed`)
      // 只点一次「去审查」，不先关、不碰开关。
      await review.click()
      await expect
        .poll(() => inspectorPanelWidth(page), { message: `${lang} review restores width`, timeout: 3_000 })
        // 1024 宽时默认 38% 约 275px；和其它用例一样按「可用宽度 ≥ 240」判。
        .toBeGreaterThanOrEqual(240)
      await expect(collapse).toHaveCount(1)
      await page.waitForTimeout(300)
      await shot(page, `squash-${lang}-1024-review-restored`)
      await expectPaneUsable(page, `${lang} 1024 review restored`, mid)
    } finally {
      await closeForRelaunch(app)
    }
  })

  test(`窄窗抽屉开着时来了审批：抽屉自动收起，审批按钮露出可点（${lang}）`, async () => {
    test.setTimeout(180_000)
    const { app, page, expand, collapse, review } = await launchWithChange(lang)
    try {
      const narrow = { width: 768, height: 654 }
      await page.setViewportSize(narrow)
      await page.waitForTimeout(400)
      const host = page.locator('[data-testid="inspector-host"]')
      await review.click()
      await expect(host).toHaveAttribute("data-drawer", "open")
      await expectPaneUsable(page, `${lang} 768 drawer open`, narrow)
      await shot(page, `approval-drawer-${lang}-768-before`)
      // 抽屉开着时再要一次写盘审批（上一次只点了「允许」，不是本会话总是允许，所以还会再弹卡）。
      const composer = page.locator('[data-testid="composer-input"]')
      await composer.fill("please write a note")
      await page.waitForFunction(
        () => {
          const label = document.querySelector('[data-testid="composer-send"]')?.getAttribute("aria-label") ?? ""
          return label === "Send" || label === "发送"
        },
        undefined,
        { timeout: 15_000 }
      )
      await composer.press("Enter")
      const allow = page.locator('[data-testid="approval-allow"]')
      await expect(allow).toBeVisible({ timeout: 15_000 })
      await expect(host, `${lang} drawer auto-closed`).toHaveAttribute("data-drawer", "closed", { timeout: 3_000 })
      await expect(expand).toHaveCount(1)
      await page.waitForTimeout(300)
      await shot(page, `approval-drawer-${lang}-768-approval`)
      for (const id of ["approval-allow", "approval-deny"]) {
        const button = page.locator(`[data-testid="${id}"]`)
        const box = await button.boundingBox()
        expect(box, `${lang} ${id} box`).not.toBeNull()
        const hitsSelf = await button.evaluate(
          (el, p) => {
            const hit = document.elementFromPoint(p.x, p.y)
            return Boolean(hit && (hit === el || el.contains(hit)))
          },
          { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 }
        )
        expect.soft(hitsSelf, `${lang} ${id} not covered by drawer`).toBe(true)
      }
      // 审批期间自己再打开抽屉：不会被立刻收回去。
      await clickToggle(page, expand, `${lang} 768 reopen during approval`, narrow)
      await expect(collapse).toHaveCount(1)
      await page.waitForTimeout(500)
      await expect(host, `${lang} manual reopen sticks`).toHaveAttribute("data-drawer", "open")
    } finally {
      await closeForRelaunch(app)
    }
  })
}

test("recorded review: same-file writes stay separate across sessions and restart", async () => {
  test.setTimeout(150_000)
  const fixture = mkdtempSync(join(tmpdir(), "enjoy-e2e-review-scope-"))
  const workspace = join(fixture, "workspace")
  mkdirSync(workspace)
  const sharedFile = join(workspace, "recorded-review.txt")
  const manualFile = join(workspace, "manual.txt")
  const env = {
    ...process.env,
    ENJOY_E2E_STUB: "1",
    ENJOY_E2E_LANG: "en",
    ENJOY_E2E_CHAT_READY: "key",
    ENJOY_E2E_RECORDED_REVIEW: "1",
    ENJOY_E2E_WORKSPACE: workspace,
    ENJOY_E2E_USERDATA: join(fixture, "profile")
  }
  let app: Awaited<ReturnType<typeof relaunchElectron>> | undefined
  try {
    writeFileSync(sharedFile, "original\n")
    writeFileSync(manualFile, "original\n")
    execFileSync("git", ["init", "--quiet"], { cwd: workspace })
    execFileSync("git", ["add", "--", "recorded-review.txt", "manual.txt"], { cwd: workspace })
    execFileSync("git", [
      "-c", "user.name=Enjoy E2E", "-c", "user.email=enjoy@local",
      "commit", "--quiet", "--no-gpg-sign", "-m", "Seed review workspace"
    ], { cwd: workspace })

    app = await relaunchElectron(env)
    const page = await reviewTestWindow(app)
    writeFileSync(manualFile, "manually edited\n")
    const alpha = await writeReviewFixture(page, "alpha")
    expect(readFileSync(sharedFile, "utf8")).toBe("recorded-review-alpha\n")
    await page.getByTestId("sidebar-new-session").click()
    const bravo = await writeReviewFixture(page, "bravo")
    expect(bravo).not.toBe(alpha)
    expect(readFileSync(sharedFile, "utf8")).toBe("recorded-review-bravo\n")

    await openRecordedReview(page)
    await expectRecordedWrite(page, "bravo")
    await page.getByTestId("review-session-to-workspace").click()
    const panel = page.getByTestId("right-pane-shell")
    await expect(panel.getByText("manual.txt", { exact: true }).first()).toBeVisible()
    await expectDuplicateReviewScope(page, panel)
    await openRecordedReview(page)

    await selectReviewSession(page, alpha)
    await expectRecordedWrite(page, "alpha")
    await selectReviewSession(page, bravo)
    await expectRecordedWrite(page, "bravo")
    await page.getByTestId("review-session-patches").locator("summary").click()
    await shot(page, "recorded-review-session-bravo")
    await closeForRelaunch(app)
    app = undefined

    app = await relaunchElectron(env)
    const restarted = await reviewTestWindow(app)
    await selectReviewSession(restarted, alpha)
    await openRecordedReview(restarted)
    await expectRecordedWrite(restarted, "alpha")
    await selectReviewSession(restarted, bravo)
    await expectRecordedWrite(restarted, "bravo")

    // Alpha is in the chat paint cache. A rejected refresh must not report cached diffs or an empty history.
    const pane = restarted.getByTestId("review-session-patches")
    await app.evaluate(() => { process.env.ENJOY_E2E_SESSION_MESSAGES_FAULT = "error" })
    await selectReviewSession(restarted, alpha)
    await expect(pane.getByRole("status")).toContainText("This chat's history couldn't be loaded.")
    await expect(pane.locator("details")).toHaveCount(0)
    await expect(pane.getByText("No recorded write diffs in the loaded history.")).toHaveCount(0)
    await app.evaluate(() => { delete process.env.ENJOY_E2E_SESSION_MESSAGES_FAULT })
    await pane.getByRole("button", { name: "Reload history" }).click()
    await expectRecordedWrite(restarted, "alpha")
    await selectReviewSession(restarted, bravo)
    await expectRecordedWrite(restarted, "bravo")
  } finally {
    if (app) await closeForRelaunch(app)
    rmSync(fixture, { recursive: true, force: true })
  }
})

async function expectDuplicateReviewScope(page: Page, panel: Locator) {
  const active = panel.locator("[data-inspector-tab-body]:not([hidden])")
  const row = (file: string) => active.locator(`[data-testid="review-file-tree-file"][data-path="${file}"]`)
  await row("manual.txt").click()
  await panel.getByRole("button", { name: "Open a pane", exact: true }).click()
  await page.getByRole("menuitem").filter({ has: page.getByText("Review", { exact: true }) }).click()
  await active.getByRole("button", { name: "Workspace changes", exact: true }).click()
  await page.getByRole("menuitemradio", { name: "Last turn", exact: true }).click()
  await expect(page.getByRole("menu")).toHaveCount(0)
  for (const tab of ["Review 2", "Review", "Review 2"]) {
    await panel.getByRole("button", { name: tab, exact: true }).click()
    await expect(active.getByRole("button", { name: "Last turn", exact: true })).toBeVisible()
    await expect(row("recorded-review.txt")).toBeVisible()
    await expect(row("manual.txt")).toHaveCount(0)
    await expect(active.locator('[data-review-diff-path="recorded-review.txt"]')).toBeVisible()
  }
  await captureDockSurface(page, "review-last-turn")
}

async function captureDockSurface(page: Page, name: string) {
  if (process.env.ENJOY_E2E_WORKBENCH_EVIDENCE !== "1") return
  const output = join(process.cwd(), "test-results", "workbench-evidence")
  mkdirSync(output, { recursive: true })
  await page.screenshot({ path: join(output, `${name}.png`), animations: "disabled", scale: "css" })
}

test("Files uses a compact tree at narrow widths and saves only from the focused editor", async () => {
  test.setTimeout(90_000)
  const root = mkdtempSync(join(tmpdir(), "enjoy-dock-files-"))
  const workspace = join(root, "workspace")
  mkdirSync(workspace)
  const note = join(workspace, "note.txt")
  const large = join(workspace, "large.txt")
  writeFileSync(note, "original")
  writeFileSync(large, "x".repeat(200_001))
  writeFileSync(join(workspace, "slow.txt"), "")
  writeFileSync(join(workspace, "fast.txt"), "")
  const app = await relaunchElectron({
    ...process.env,
    ENJOY_E2E_STUB: "1", ENJOY_E2E_LANG: "en", ENJOY_E2E_CHAT_READY: "key",
    ENJOY_E2E_WORKSPACE: workspace, ENJOY_E2E_USERDATA: join(root, "profile")
  })
  try {
    const page = await firstWindow(app)
    await page.setViewportSize({ width: 375, height: 520 })
    await page.getByRole("button", { name: "Expand changes pane", exact: true }).click()
    const shell = page.getByTestId("right-pane-shell")
    await shell.locator('[data-pane-pick="files"]').click()
    const active = shell.locator("[data-inspector-tab-body]:not([hidden])")
    const row = (file: string) => active.locator(`[data-testid="files-tree-row"][data-path="${file}"]`)
    const editor = active.getByTestId("files-document-editor")
    const lines = editor.locator(".view-lines")
    await row("note.txt").click()
    const expandTree = active.getByRole("button", { name: "Expand file tree", exact: true })
    const hideTree = active.getByRole("button", { name: "Hide file tree", exact: true })
    await expect(expandTree).toBeVisible()
    await expect(lines).toContainText("original")
    await lines.click()
    await page.keyboard.press("ControlOrMeta+a")
    await page.keyboard.insertText("updated")
    await expect(lines).toContainText("updated")
    await expandTree.click()
    const filter = active.getByTestId("files-tree-filter")
    await filter.focus()
    await page.keyboard.press("ControlOrMeta+s")
    expect(readFileSync(note, "utf8")).toBe("original")
    await hideTree.click()
    await expect(lines).toContainText("updated")
    await lines.click()
    await page.keyboard.press("ControlOrMeta+s")
    await expect.poll(() => readFileSync(note, "utf8")).toBe("updated")
    await expect(active.getByRole("button", { name: "Save", exact: true })).toBeDisabled()
    await captureDockSurface(page, "files-compact-editor")
    await expandTree.click()
    await row("large.txt").click()
    await expect(active.getByRole("status")).toHaveText("Large file · read-only preview")
    await expect(editor).toHaveCount(0)
    await expect(active.getByRole("button", { name: "Save", exact: true })).toHaveCount(0)
    expect(readFileSync(large, "utf8")).toHaveLength(200_001)

    // 只替换本测试隔离进程的读取。快文件先显示，慢文件结果迟到时不可覆盖。
    await app.evaluate(({ ipcMain }) => {
      const bridge = globalThis as typeof globalThis & { finishSlowFile?: (text: string) => void }
      ipcMain.removeHandler("workspace.readFile")
      ipcMain.handle("workspace.readFile", (_event, request: { path: string }) => {
        if (request.path === "slow.txt") return new Promise<string>((resolve) => { bridge.finishSlowFile = resolve })
        return request.path === "fast.txt" ? "fast contents" : ""
      })
    })
    await expandTree.click()
    await row("slow.txt").click()
    await expect(active.getByRole("status")).toHaveText("Loading file…")
    await expect.poll(() => app.evaluate(() => "finishSlowFile" in globalThis)).toBe(true)
    await expandTree.click()
    await row("fast.txt").click()
    await expect(lines).toContainText("fast contents")
    await app.evaluate(() => {
      const bridge = globalThis as typeof globalThis & { finishSlowFile?: (text: string) => void }
      bridge.finishSlowFile?.("stale contents")
    })
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
    await expect(lines).toContainText("fast contents")
    await expect(active.getByTestId("files-toolbar")).toContainText("fast.txt")
  } finally {
    await closeForRelaunch(app)
    rmSync(root, { recursive: true, force: true })
  }
})

async function reviewTestWindow(app: Awaited<ReturnType<typeof relaunchElectron>>): Promise<Page> {
  const page = await firstWindow(app)
  await page.setViewportSize({ width: 1440, height: 900 })
  return page
}

function reviewSessionRows(page: Page) {
  return page.locator('[data-testid="sidebar-session-row"][data-session-surface="tree"]')
}

async function writeReviewFixture(page: Page, marker: "alpha" | "bravo"): Promise<string> {
  await sendComposer(page, page.getByTestId("composer-input"), `fixture recorded-review ${marker}`)
  await expect(page.getByText(`fixture recorded-review ${marker}`, { exact: true }).first())
    .toBeVisible({ timeout: 15_000 })
  await expect(page.getByText("stub-ok recorded review", { exact: true }).last())
    .toBeVisible({ timeout: 15_000 })
  await expect(page.getByTestId("composer-stop")).toHaveCount(0)
  const row = reviewSessionRows(page).and(page.locator('[data-active="true"]'))
  await expect(row).toBeVisible()
  const id = await row.getAttribute("data-session-id")
  if (!id) throw new Error("Active review fixture session has no ID")
  return id
}

async function selectReviewSession(page: Page, id: string) {
  const row = reviewSessionRows(page).and(page.locator(`[data-session-id="${id}"]`))
  await row.getByRole("button").first().click()
  await expect(row).toHaveAttribute("data-active", "true")
}

async function openRecordedReview(page: Page) {
  const recorded = page.getByTestId("review-session-patches")
  if (await recorded.isVisible()) return
  const expand = page.getByRole("button", { name: "Expand changes pane", exact: true })
  if (await expand.isVisible()) await expand.click()
  const panel = page.getByTestId("right-pane-shell")
  const scope = panel.getByRole("button", { name: /^(Workspace changes|Last turn)$/, exact: true })
  await scope.click()
  await page.getByRole("menuitemradio", { name: "Session changes", exact: true }).click()
  await expect(recorded).toBeVisible()
}

async function expectRecordedWrite(page: Page, marker: "alpha" | "bravo") {
  const pane = page.getByTestId("review-session-patches")
  const record = pane.locator("details")
  const added = marker === "alpha" ? /(?:^|\n)\+recorded-review-alpha(?:\n|$)/u
    : /(?:^|\n)\+recorded-review-bravo(?:\n|$)/u
  const otherAdded = marker === "alpha" ? /(?:^|\n)\+recorded-review-bravo(?:\n|$)/u
    : /(?:^|\n)\+recorded-review-alpha(?:\n|$)/u
  await expect(record).toHaveCount(1)
  const pre = record.locator("pre")
  await expect.poll(() => pre.textContent()).toMatch(added)
  expect(await pre.textContent()).not.toMatch(otherAdded)
  await expect(pane.getByText("manual.txt", { exact: true })).toHaveCount(0)
}

test("工作台键盘打开工具后，Tab 到关闭按钮可见、可按，关闭后返回工作台", async () => {
  test.setTimeout(90_000)
  const workspace = mkdtempSync(join(tmpdir(), "enjoy-e2e-picker-ws-"))
  const userData = mkdtempSync(join(tmpdir(), "enjoy-e2e-picker-ud-"))
  const app = await relaunchElectron({
    ...process.env,
    ENJOY_E2E_STUB: "1",
    ENJOY_E2E_LANG: "en",
    ENJOY_E2E_CHAT_READY: "key",
    ENJOY_E2E_WORKSPACE: workspace,
    ENJOY_E2E_USERDATA: userData
  })
  try {
    const page = await firstWindow(app)
    await page.setViewportSize({ width: 733, height: 480 })
    await page.locator(`header button[aria-label="${COPY.en.expand}"]`).click()
    const shell = page.getByTestId("right-pane-shell")
    const picker = shell.getByTestId("workbench-picker")
    await expect(picker).toBeVisible()
    await expect(picker.getByRole("button")).toHaveCount(6)
    await expect(picker.getByTestId("pane-pick-desktop")).toBeInViewport({ ratio: 1 })
    expect(await picker.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    const context = picker.getByRole("button", { name: "Context", exact: true })
    const tab = shell.locator("button[data-pane-tab-id]").and(shell.getByRole("button", { name: "Context", exact: true }))
    // 只定位一次起点；locator.press 会先聚焦，掩盖卸载后的焦点丢失。
    await page.mouse.move(1, 1)
    await context.focus()
    await page.keyboard.press("Enter")
    await expect(tab).toBeFocused()
    const dashboard = shell.locator("[data-context-inspector-dashboard]")
    await expect(dashboard.locator("dt")).toHaveCount(5)
    expect(await dashboard.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    await expect(shell.getByRole("button", { name: "Dashboard", exact: true })).toHaveAttribute("aria-pressed", "true")
    const close = shell.getByRole("button", { name: "Close Context", exact: true })
    await expect(close).toBeAttached()
    // 不让 hover 兜底；Playwright 的 toBeVisible 本身无法识别 opacity: 0。
    await page.keyboard.press("Tab")
    await expect(close).toBeFocused()
    await expect(close).toHaveCSS("opacity", "1")
    await page.keyboard.press("Enter")
    await expect(picker).toBeVisible()
    await expect(context).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(tab).toBeFocused()

    // 关闭当前项后，焦点应落在仍选中的 Files 标签。
    await shell.getByRole("button", { name: "Open a pane", exact: true }).click()
    await page.getByRole("menuitem").filter({ has: page.getByText("Files", { exact: true }) }).click()
    await expect(page.getByRole("menu")).toHaveCount(0)
    const files = shell.locator("button[data-pane-tab-id]").and(shell.getByRole("button", { name: "Files", exact: true }))
    await expect(files).toHaveAttribute("aria-current", "true")
    // 仅移动焦点，不用方向键切走正在运行的工具；确认键才激活。
    await files.focus()
    await page.keyboard.press("ArrowLeft")
    await expect(tab).toBeFocused()
    await expect(files).toHaveAttribute("aria-current", "true")
    await page.keyboard.press("End")
    await expect(files).toBeFocused()
    await page.keyboard.press("Home")
    await expect(tab).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(tab).toHaveAttribute("aria-current", "true")
    await page.keyboard.press("Tab")
    await expect(close).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(files).toBeFocused()
    await expect(files).toHaveAttribute("aria-current", "true")

    // 标签溢出时只滚标签；新增与收起按钮固定。
    const strip = shell.getByTestId("right-pane-tab-strip")
    const add = shell.getByRole("button", { name: "Open a pane", exact: true })
    const collapse = shell.getByRole("button", { name: "Collapse changes pane", exact: true })
    const collapseX = (await collapse.boundingBox())!.x
    for (const name of ["Context", "Files", "Context", "Files"]) {
      await add.click()
      await page.getByRole("menuitem").filter({ has: page.getByText(name, { exact: true }) }).click()
      await expect(page.getByRole("menu")).toHaveCount(0)
    }
    await expect(strip.locator("button[data-pane-tab-id]")).toHaveCount(5)
    await expect.poll(() => strip.evaluate((el) => {
      const active = el.querySelector("[data-pane-tab-active]")?.getBoundingClientRect()
      const bounds = el.getBoundingClientRect()
      return el.scrollLeft > 0 && !!active &&
        active.left >= bounds.left - 1 && active.right <= bounds.right + 1
    })).toBe(true)
    const scrolled = await strip.evaluate((el) => el.scrollLeft)
    const addX = (await add.boundingBox())!.x
    await strip.hover()
    await page.mouse.wheel(0, -80)
    await expect.poll(() => strip.evaluate((el) => el.scrollLeft)).toBeLessThan(scrolled)
    expect((await add.boundingBox())!.x).toBe(addX)
    await expect(add).toBeInViewport({ ratio: 1 })
    await add.click({ trial: true })
    expect((await collapse.boundingBox())!.x).toBe(collapseX)
    await expect(strip.getByRole("button", { name: "Context 2", exact: true })).toHaveCount(1)
    await expect(strip.getByRole("button", { name: "Files 3", exact: true })).toHaveCount(1)
    await expect(strip.getByRole("button", { name: "Close Files 3", exact: true })).toHaveCount(1)
    const chooser = shell.getByTestId("right-pane-hidden-tabs")
    await expect(chooser).toBeInViewport({ ratio: 1 })
    await chooser.focus()
    await page.keyboard.press("Enter")
    const hidden = page.getByRole("menu").locator("[data-hidden-pane-id]").first()
    await expect(hidden).toBeFocused()
    const chosen = await hidden.getAttribute("data-hidden-pane-id")
    if (!chosen) throw new Error("Missing hidden tab ID")
    const selected = strip.locator(`button[data-pane-tab-id="${chosen}"]`)
    expect(await selected.evaluate((button) => {
      const box = button.parentElement!.getBoundingClientRect()
      const viewport = button.closest('[data-testid="right-pane-tab-strip"]')!.getBoundingClientRect()
      return box.left < viewport.left - 1 || box.right > viewport.right + 1
    })).toBe(true)
    await page.keyboard.press("Enter")
    await expect(selected).toBeFocused()
    await expect(selected).toHaveAttribute("aria-current", "true")
    await expect(selected).toBeInViewport({ ratio: 1 })
    if (process.env.ENJOY_E2E_WORKBENCH_EVIDENCE === "1") {
      const output = join(process.cwd(), "test-results", "workbench-evidence")
      const file = "en-733x480-right-dock-tabs.png"
      mkdirSync(output, { recursive: true })
      await page.screenshot({ path: join(output, file), animations: "disabled", scale: "css" })
      writeFileSync(join(output, "right-dock-tabs-manifest.json"), JSON.stringify({
        checkout: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
        platform: process.platform,
        file,
        viewport: page.viewportSize()
      }, null, 2) + "\n")
    }

    // Keep keyboard focus visible across an in-place drawer resize, even
    // when focus and selection point to opposite ends of the tab list.
    const tabButtons = strip.locator("button[data-pane-tab-id]")
    const firstTab = tabButtons.first()
    const lastTab = tabButtons.last()
    await lastTab.focus()
    await page.keyboard.press("Enter")
    await expect(lastTab).toHaveAttribute("aria-current", "true")
    await page.keyboard.press("Home")
    await expect(firstTab).toBeFocused()
    await expect(firstTab).toBeInViewport({ ratio: 1 })
    const stripWidth = await strip.evaluate((el) => el.clientWidth)
    const hostBeforeResize = page.getByTestId("inspector-host")
    await expect(hostBeforeResize).toHaveAttribute("data-drawer", "open")
    await page.setViewportSize({ width: 480, height: 480 })
    await expect(hostBeforeResize).toHaveAttribute("data-drawer", "open")
    await expect.poll(() => strip.evaluate((el) => el.clientWidth)).toBeLessThan(stripWidth - 16)
    // Read geometry after ResizeObserver delivery, without refocusing a locator.
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
    await expect(firstTab).toBeFocused()
    await expect(firstTab).toBeInViewport({ ratio: 1 })
    await expect(firstTab).not.toHaveAttribute("aria-current", "true")
    await expect(lastTab).toHaveAttribute("aria-current", "true")
    await page.keyboard.press("Enter")
    await expect(firstTab).toHaveAttribute("aria-current", "true")

    // 收起整个抽屉不能把焦点送进仍挂在 DOM 的隐藏工具。
    await page.keyboard.press("Escape")
    const host = page.getByTestId("inspector-host")
    await expect(host).toHaveAttribute("data-drawer", "closed")
    await expect(host).toHaveAttribute("inert", "")
    await expect.poll(() => host.evaluate((el) => el.contains(document.activeElement))).toBe(false)
  } finally {
    await closeForRelaunch(app)
    rmSync(userData, { recursive: true, force: true })
    rmSync(workspace, { recursive: true, force: true })
  }
})

test("普通选择可临时往返，键盘关闭最后一枚后台标签不清空前台草稿", async () => {
  const root = mkdtempSync(join(tmpdir(), "enjoy-session-rail-"))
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
    ENJOY_E2E_SESSION_COUNT: "2"
  })
  try {
    const page = await firstWindow(app)
    const rows = reviewSessionRows(page)
    await expect(rows).toHaveCount(2)
    await rows.evaluateAll(async (items) => {
      for (const [index, row] of items.entries()) {
        const sessionId = row.getAttribute("data-session-id")
        if (!sessionId) throw new Error("Missing fixture session ID")
        await window.ide.session.rename({ sessionId, title: "标签回归 " + index })
        // 目标让测试会话在切走时保存，且不污染下面独立验证的输入框草稿。
        await window.ide.session.patch({ id: sessionId, goal: "标签切换回归" })
      }
    })
    await page.reload()
    const rail = page.getByTestId("session-tab-strip")
    const saved = rail.locator('[data-preview="false"]')
    const preview = rail.locator('[data-preview="true"]')
    await expect(saved).toHaveCount(1)
    const id = await saved.getAttribute("data-session-id")
    if (!id) throw new Error("Missing saved tab")
    const other = rows.and(page.locator(`:not([data-session-id="${id}"])`))
    await other.locator(":scope > button").first().click()
    await expect(other).toHaveAttribute("data-active", "true")
    await expect(preview).toHaveAttribute("data-active", "true")
    const breadcrumb = page.getByTestId("chat-breadcrumb-title")
    const title = await other.getAttribute("data-session-name")
    if (!title) throw new Error("Missing foreground title")
    await expect(breadcrumb).toHaveText(title)
    await expect(preview.getByRole("tab")).toHaveText(title)
    const savedTab = saved.getByRole("tab")
    const previewTab = preview.getByRole("tab")
    const composer = page.getByTestId("composer-input")
    await previewTab.focus()
    await page.keyboard.press("ArrowLeft")
    await expect(savedTab).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(saved).toHaveAttribute("data-active", "true")
    await expect(savedTab).toBeFocused()
    await expect(preview).toHaveAttribute("data-session-id", (await other.getAttribute("data-session-id")) ?? "")
    await expect(preview).toHaveAttribute("data-active", "false")
    await page.keyboard.press("ArrowRight")
    await expect(previewTab).toBeFocused()
    await page.keyboard.press("Space")
    await expect(other).toHaveAttribute("data-active", "true")
    await expect(previewTab).toBeFocused()
    await page.keyboard.press("ArrowLeft")
    await expect(savedTab).toBeFocused()
    await savedTab.click()
    await expect(saved).toHaveAttribute("data-active", "true")
    await expect(composer).toBeFocused()
    await page.keyboard.type("x")
    await expect(composer).toHaveValue("x")
    await composer.fill("")
    await previewTab.click()
    await expect(other).toHaveAttribute("data-active", "true")
    await expect(composer).toBeFocused()
    await composer.fill("切换后留在当前对话")
    await saved.getByRole("tab").focus()
    await page.keyboard.press("Tab")
    const close = saved.getByTestId("session-tab-close")
    await expect(close).toBeFocused()
    await expect(close).toHaveCSS("opacity", "1")
    await page.keyboard.press("Enter")
    await expect(rail).toHaveCount(0)
    await expect(breadcrumb).toHaveText(title)
    await expect(composer).toBeFocused()
    await page.keyboard.type("!")
    await expect(composer).toHaveValue("切换后留在当前对话!")
  } finally {
    await closeForRelaunch(app)
    rmSync(root, { recursive: true, force: true })
  }
})

test("窄窗两个终端各自输出，关闭另一项后保留原会话", async () => {
  test.setTimeout(90_000)
  const workspace = mkdtempSync(join(tmpdir(), "enjoy-pty-pair-ws-"))
  const profile = mkdtempSync(join(tmpdir(), "enjoy-pty-pair-ud-"))
  const app = await relaunchElectron({
    ...process.env,
    ENJOY_E2E_STUB: "1",
    ENJOY_E2E_LANG: "en",
    ENJOY_E2E_CHAT_READY: "key",
    ENJOY_E2E_WORKSPACE: workspace,
    ENJOY_E2E_USERDATA: profile,
    ENJOY_DEV_USERDATA: ""
  })
  try {
    const page = await firstWindow(app)
    await page.setViewportSize({ width: 733, height: 480 })
    await page.evaluate(() => {
      const root = document.documentElement
      window.ide.terminal.onData((event) => {
        const output = JSON.parse(root.dataset.testPtyOutput ?? "{}") as Record<string, string>
        output[event.sessionId] = (output[event.sessionId] ?? "") + event.text
        root.dataset.testPtyOutput = JSON.stringify(output)
      })
      window.ide.terminal.onExit((event) => {
        const exits = JSON.parse(root.dataset.testPtyExits ?? "[]") as string[]
        root.dataset.testPtyExits = JSON.stringify([...exits, event.sessionId])
      })
    })
    const shell = page.getByTestId("right-pane-shell")
    await page.getByRole("button", { name: COPY.en.expand, exact: true }).click()
    await shell.getByTestId("pane-pick-terminal").click()
    const strip = shell.getByTestId("right-pane-tab-strip")
    const firstTab = strip.getByRole("button", { name: "Terminal", exact: true })
    const secondTab = strip.getByRole("button", { name: "Terminal 2", exact: true })
    const activeTerm = shell.locator("[data-inspector-tab-body]:not([hidden]) [data-terminal-pane]")
    const add = shell.getByTestId("right-pane-add-tab")
    async function send(left: string, right: string) {
      const input = activeTerm.locator(".xterm-helper-textarea")
      await input.focus()
      await expect(input).toBeFocused()
      await page.keyboard.type(`printf '%s%s\\n' '${left}' '${right}'`)
      await expect(input).toBeFocused()
      await page.keyboard.press("Enter")
    }
    const ptyOutput = () => page.evaluate(() =>
      JSON.parse(document.documentElement.dataset.testPtyOutput ?? "{}") as Record<string, string>
    )
    const sessionsFor = async (marker: string) =>
      Object.entries(await ptyOutput()).filter(([, body]) =>
        stripVTControlCharacters(body).split(/[\r\n]+/).includes(marker)
      ).map(([id]) => id)
    const waitForReady = async (count: number) => {
      try {
        await expect.poll(async () => (await sessionsFor(readyMarker)).length).toBe(count)
      } catch (error) {
        // This profile only contains synthetic commands; attach escaped tails to diagnose
        // startup, readline control sequences or an unexpected exit without guessing.
        const output = await ptyOutput()
        await test.info().attach("pty-ready-diagnostic.json", {
          contentType: "application/json",
          body: JSON.stringify({
            count,
            output: Object.fromEntries(Object.entries(output).map(([id, body]) => [id, body.slice(-800)])),
            exits: await exits()
          })
        })
        throw error
      }
    }
    const exits = () => page.evaluate(() =>
      JSON.parse(document.documentElement.dataset.testPtyExits ?? "[]") as string[]
    )
    // The stub writes an echo command into the actual PTY after launch. Its completed,
    // separate output line is a readiness barrier: typing earlier can splice both commands.
    const readyMarker = "https://example.com/docs"
    await expect(firstTab).toHaveAttribute("aria-current", "true")
    await waitForReady(1)
    const [firstId] = await sessionsFor(readyMarker)
    await activeTerm.evaluate((node) => { node.setAttribute("data-test-first-terminal", "") })
    await send("LEFT_", "PROOF")
    await expect.poll(() => sessionsFor("LEFT_PROOF")).toEqual([firstId])
    await add.click()
    await page.getByRole("menuitem", { name: /Terminal/ }).click()
    await expect(page.getByRole("menu")).toHaveCount(0)
    await expect(secondTab).toHaveAttribute("aria-current", "true")
    await waitForReady(2)
    const secondId = (await sessionsFor(readyMarker)).find((id) => id !== firstId)
    if (!secondId) throw new Error("Second terminal did not report a distinct ready session")
    await send("RIGHT_", "PROOF")
    await expect.poll(() => sessionsFor("RIGHT_PROOF")).toEqual([secondId])
    await shell.getByRole("button", { name: "Close Terminal 2", exact: true }).click()
    await expect(firstTab).toHaveAttribute("aria-current", "true")
    await expect(secondTab).toHaveCount(0)
    await expect.poll(exits).toEqual([secondId])
    await expect(activeTerm).toHaveAttribute("data-test-first-terminal", "")
    await send("STILL_", "LEFT")
    await expect.poll(() => sessionsFor("STILL_LEFT")).toEqual([firstId])
  } finally {
    await closeForRelaunch(app)
    rmSync(profile, { recursive: true, force: true })
    rmSync(workspace, { recursive: true, force: true })
  }
})
