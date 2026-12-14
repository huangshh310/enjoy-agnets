/**
 * luna #155 巡检 P2（main c849e3f4）：Composer 上方的待验收条「未自动提交 · 1 个文件已改」
 * 盖住附件托盘，图片缩略图下半截被挡。1024 / 768 宽都能复现。
 * 根因：附件托盘靠 -mb 把底边塞进输入框下面，却排在待验收条上方，于是把待验收条拉上来叠在缩略图上。
 * 断言：有已改文件的待验收条 + 一张图片附件时，1024 / 768 / 733×480 下缩略图与条不重叠、整张可见，
 * 输入框完整可见、没被挤没；审核条按钮（去审查/打回/通过、全部撤销/全部保留/审查）可见且 elementFromPoint
 * 命中按钮本身；托盘展开 + 733×480 也一样。截图：设 ENJOY_E2E_SHOTS_DIR 时按尺寸落盘，另截一张深色。
 * #224 补强：733×480 邻域（733×479 / 733×470 / 732×480 / 734×480）同样断言；对话区 ≥ 保底 min-height（不再是
 * 恒真的 >40）、发送底边离状态栏 ≥ 8px；第二张图片加进来后每张缩略图都要命中自己的 IMG（待验收 + keep-row 两态）。
 */
import { existsSync, mkdirSync } from "node:fs"
import { join } from "node:path"
import { expect, test, type Locator, type Page } from "@playwright/test"
import {
  bootPendingApproval,
  closeForRelaunch,
  firstWindow,
  mainEntry,
  stubPath
} from "./approval-restart-helpers"
import { forceTheme } from "./base-p0-1-launch"

const SIZES = [
  { width: 1024, height: 654 },
  { width: 768, height: 654 },
  { width: 733, height: 480 }
] as const
// 733×480 契约的邻域：高再矮 1 / 10px、宽差 ±1px，不能只在恰好 733×480 时成立。
const NEIGHBOUR_SIZES = [
  { width: 733, height: 479 },
  { width: 733, height: 470 },
  { width: 732, height: 480 },
  { width: 734, height: 480 }
] as const
/** 发送底边与状态栏顶之间至少留这么多（#224：实测 733×480 约 17px）。 */
const SEND_STATUS_GAP = 8
const shotsDir = process.env.ENJOY_E2E_SHOTS_DIR

// 160x100 蓝色 PNG（与 first-send-image-only 同一张）。
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAKAAAABkCAIAAACO1KzYAAAAsUlEQVR42u3RAQkAAAgEsY9jRBObwxoig0twS/XocbEAsAALsAALsAALMGABFmABFmABFmDAAizAAizAAizAAgxYgAVYgAVYgAUYsAALsAALsAALMGABFmABFmABFmABBizAAizAAizAAgxYgAVYgAVYgAUYsAuABViABViABViAAQuwAAuwAAuwAAMWYAEWYAEWYAEWYMACLMACLMACLMCABViABViABViAAQuwAOteC5G5PJKX/77QAAAAAElFTkSuQmCC",
  "base64"
)

type Box = { x: number; y: number; width: number; height: number }
type DockButton = { name: string; locate: (window: Page) => Locator }

// 待验收态：去审查 / 打回 / 通过（composer-review-gate-parts）。
const GATE_BUTTONS: DockButton[] = [
  { name: "去审查", locate: (w) => w.locator('[data-testid="review-gate-open"]') },
  { name: "打回", locate: (w) => w.locator('[data-testid="review-gate-reject"]') },
  { name: "通过", locate: (w) => w.locator('[data-testid="review-gate-approve"]') }
]
// 普通改动态：全部撤销 / 全部保留 / 审查（composer-live-changes.tsx KeepRowActions）。
const KEEP_BUTTONS: DockButton[] = [
  { name: "全部撤销", locate: (w) => w.locator('[data-testid="composer-live-changes"]').getByRole("button", { name: "全部撤销" }) },
  { name: "全部保留", locate: (w) => w.locator('[data-testid="composer-live-changes"]').getByRole("button", { name: "全部保留" }) },
  { name: "审查", locate: (w) => w.locator('[data-testid="session-review-open"]') }
]

test("有已改文件的待验收条 + 一张图片附件：缩略图不被条挡住，输入框不被挤没", async () => {
  test.setTimeout(180_000)
  test.skip(!existsSync(mainEntry), "out/main/index.js missing; run desktop build first")
  const env = await bootPendingApproval()
  try {
    const window = await firstWindow(env.app)
    await window.locator('[data-testid="approval-allow"]').click({ timeout: 15_000, force: true })
    await expect.poll(() => existsSync(stubPath(env.workspace)), { timeout: 20_000 }).toBe(true)
    await expect(window.locator("body")).toContainText("stub-ok allowed write", { timeout: 20_000 })
    const gate = window.locator('[data-testid="review-gate-card"]')
    await expect(gate).toBeVisible({ timeout: 20_000 })
    await expect(gate).toContainText("未自动提交")

    await window.locator('[data-testid="composer-attach"]').setInputFiles({
      name: "blue.png",
      mimeType: "image/png",
      buffer: PNG
    })
    const chip = window.locator('[data-testid="composer-asset-chip"]')
    await expect(chip).toHaveCount(1, { timeout: 8_000 })
    await expect(chip.locator("img")).toBeVisible({ timeout: 8_000 })
    await window.locator('[data-testid="composer-input"]').fill("看看这张蓝图")

    for (const theme of ["light", "dark"] as const) {
      await setTheme(window, theme)
      for (const size of SIZES) {
        await window.setViewportSize(size)
        await window.waitForTimeout(500)
        const label = `${size.width}x${size.height} ${theme}`
        await expect(gate).toContainText("1 个文件已改")
        await expectTrayClear(window, label, size)
        await expectDockButtons(window, label, GATE_BUTTONS)
        await expectSendAboveStatusBar(window, label)
        if (size.width === 733 && size.height === 480) await expectThumbHitsImg(window, `${label} compact`)
        if (theme === "light" || size.width === 1024) {
          await snap(window, `${size.width}x${size.height}-dock-tray-${theme}`)
        }
      }
    }
    await setTheme(window, "light")
    for (const size of NEIGHBOUR_SIZES) {
      await window.setViewportSize(size)
      await window.waitForTimeout(500)
      const label = `${size.width}x${size.height} neighbour`
      await expect(gate).toContainText("1 个文件已改")
      await expectTrayClear(window, label, size)
      await expectDockButtons(window, label, GATE_BUTTONS)
      await expectSendAboveStatusBar(window, label)
      await expectThumbHitsImg(window, `${label} compact`)
    }

    // 展开的附件托盘 + 最小窗 733×480：托盘变高也不能顶到审核条上、按钮照样点得到。
    const small = { width: 733, height: 480 }
    await window.setViewportSize(small)
    const tray = window.locator('[data-testid="composer-attachment-tray"]')
    await tray.getByRole("button", { name: /1 张图片/ }).click()
    await expect(tray.getByRole("button", { name: /收起/ })).toBeVisible({ timeout: 5_000 })
    await window.waitForTimeout(500)
    await expect(gate).toContainText("1 个文件已改")
    await expectTrayClear(window, "733x480 expanded", small)
    await expectDockButtons(window, "733x480 expanded", GATE_BUTTONS)
    await expectSendAboveStatusBar(window, "733x480 expanded")
    await expectThumbHitsImg(window, "733x480 expanded")
    await snap(window, "733x480-dock-tray-expanded-light")
    await tray.getByRole("button", { name: /收起/ }).click()

    // 不在待验收（workflow 非 needs_review）时条是「全部撤销 / 全部保留 / 审查」：三种尺寸下也得露出来、命中自己。
    await window.setViewportSize(SIZES[0])
    await window.evaluate(() => window.__enjoyE2e?.setReviewChrome({ workflowStatus: "in_progress" }))
    const live = window.locator('[data-testid="composer-live-changes"]')
    await expect(live).toBeVisible({ timeout: 15_000 })
    for (const size of [...SIZES, ...NEIGHBOUR_SIZES]) {
      await window.setViewportSize(size)
      await window.waitForTimeout(500)
      const label = `${size.width}x${size.height} keep-row`
      await expectTrayClear(window, label, size)
      await expectDockButtons(window, label, KEEP_BUTTONS)
      await expectSendAboveStatusBar(window, label)
      if (size.height <= 480) await expectThumbHitsImg(window, `${label} compact`)
      await snap(window, `${size.width}x${size.height}-dock-tray-keep-row-light`)
    }

    // 多图：再加一张，733×480 下 keep-row 与待验收两态里每张缩略图都整张可见、命中自己的 IMG。
    await window.locator('[data-testid="composer-attach"]').setInputFiles({
      name: "blue-2.png",
      mimeType: "image/png",
      buffer: PNG
    })
    await expect(chip).toHaveCount(2, { timeout: 8_000 })
    await expect(chip.nth(1).locator("img")).toBeVisible({ timeout: 8_000 })
    await window.setViewportSize(small)
    await window.waitForTimeout(500)
    await expectTrayClear(window, "733x480 keep-row 2 images", small)
    await expectDockButtons(window, "733x480 keep-row 2 images", KEEP_BUTTONS)
    await expectSendAboveStatusBar(window, "733x480 keep-row 2 images")
    await expectThumbHitsImg(window, "733x480 keep-row 2 images", 2)
    await window.evaluate(() => window.__enjoyE2e?.setReviewChrome({ workflowStatus: "needs_review" }))
    await expect(gate).toBeVisible({ timeout: 15_000 })
    await window.waitForTimeout(500)
    await expectTrayClear(window, "733x480 gate 2 images", small)
    await expectDockButtons(window, "733x480 gate 2 images", GATE_BUTTONS)
    await expectSendAboveStatusBar(window, "733x480 gate 2 images")
    await expectThumbHitsImg(window, "733x480 gate 2 images", 2)
    await snap(window, "733x480-dock-tray-2-images-light")
  } finally {
    await closeForRelaunch(env.app)
  }
})

/** 发送整颗在状态栏之上：send.bottom ≤ 状态栏 top，中心命中发送，不得命中状态栏。form.bottom ≤ 视口高必要但不充分。 */
async function expectSendAboveStatusBar(window: Page, label: string): Promise<void> {
  const geom = await window.evaluate(() => {
    const send = document.querySelector('[data-testid="composer-send"]')
    const form = document.querySelector("form[data-composer]")
    const meter = document.querySelector('[data-testid="status-context-meter"]')
    const bar = meter?.closest("[data-toast-clearance]")
    if (!send || !form) {
      return { missing: true as const }
    }
    const sendBox = send.getBoundingClientRect()
    const formBox = form.getBoundingClientRect()
    const barTop = bar ? bar.getBoundingClientRect().top : null
    const at = document.elementFromPoint(sendBox.left + sendBox.width / 2, sendBox.top + sendBox.height / 2)
    const hitSend = !!at && (at === send || send.contains(at))
    const hitBar = !!(bar && at && bar.contains(at) && !send.contains(at))
    return {
      missing: false as const,
      sendBottom: sendBox.bottom,
      formBottom: formBox.bottom,
      barTop,
      hitSend,
      hitBar,
      hitBy: at ? `${at.tagName}.${at.getAttribute("data-testid") ?? ""}` : "none",
      vp: window.innerHeight
    }
  })
  expect(geom.missing, `${label}: send or form missing`).toBe(false)
  if (geom.missing) return
  expect(geom.formBottom, `${label}: composer cut off formBottom=${geom.formBottom}`).toBeLessThanOrEqual(geom.vp)
  expect(geom.barTop, `${label}: status bar present`).toEqual(expect.any(Number))
  expect(
    geom.sendBottom,
    `${label}: send.bottom ${geom.sendBottom} must be ≤ statusBar.top ${geom.barTop} − ${SEND_STATUS_GAP}`
  ).toBeLessThanOrEqual((geom.barTop ?? 0) - SEND_STATUS_GAP + 0.5)
  expect(geom.hitBar, `${label}: send center hit status bar (${geom.hitBy})`).toBe(false)
  expect(geom.hitSend, `${label}: send center hit ${geom.hitBy}`).toBe(true)
}

/**
 * 733×480 待验收（展开 / 紧凑）：托盘转横向单行条（毛高 52–56、mb=0），每张缩略图 ≥36，
 * 四角（各向内收 5px）与中心 elementFromPoint 都命中「这一张」缩略图里的 IMG，不是表单卡片、模式切换或隔壁那张。
 * expectedChips：附件张数，防止只剩 1 张时空转通过。
 */
async function expectThumbHitsImg(window: Page, label: string, expectedChips = 1): Promise<void> {
  const geom = await window.evaluate(() => {
    const tray = document.querySelector('[data-testid="composer-attachment-tray"]')
    const chips = Array.from(document.querySelectorAll('[data-testid="composer-asset-chip"]'))
    if (!tray || chips.length === 0) return { missing: true as const }
    const t = tray.getBoundingClientRect()
    const inset = 5
    const perChip = chips.map((chip, index) => {
      const r = chip.getBoundingClientRect()
      const points = [
        [r.left + inset, r.top + inset],
        [r.right - inset, r.top + inset],
        [r.left + inset, r.bottom - inset],
        [r.right - inset, r.bottom - inset],
        [r.left + r.width / 2, r.top + r.height / 2]
      ]
      const hits = points.map(([x, y]) => {
        const hit = document.elementFromPoint(x, y)
        return {
          x,
          y,
          ok: !!hit && hit.tagName === "IMG" && chip.contains(hit),
          hit: hit ? `${hit.tagName}.${hit.getAttribute("data-testid") ?? ""}` : "none"
        }
      })
      return { index, thumb: Math.min(r.width, r.height), hits }
    })
    return {
      missing: false as const,
      strip: tray.getAttribute("data-tray-strip") === "true",
      trayHeight: t.height,
      marginBottom: parseFloat(getComputedStyle(tray).marginBottom),
      perChip
    }
  })
  expect(geom.missing, `${label}: tray or chip missing`).toBe(false)
  if (geom.missing) return
  expect(geom.perChip.length, `${label}: chip count`).toBe(expectedChips)
  expect(geom.strip, `${label}: tray should switch to single-row strip`).toBe(true)
  expect(geom.trayHeight, `${label}: strip height ${geom.trayHeight}`).toBeGreaterThanOrEqual(52)
  expect(geom.trayHeight, `${label}: strip height ${geom.trayHeight}`).toBeLessThanOrEqual(56)
  expect(geom.marginBottom, `${label}: strip must not overlap form (mb=${geom.marginBottom})`).toBe(0)
  for (const chip of geom.perChip) {
    expect(chip.thumb, `${label}: thumbnail #${chip.index} too small`).toBeGreaterThanOrEqual(36)
    for (const hit of chip.hits) {
      expect(hit.ok, `${label}: thumbnail #${chip.index} IMG not hit at (${hit.x},${hit.y}) by ${hit.hit}`).toBe(true)
    }
  }
}

/** 审核条上的按钮：可见、整颗在视口内、中心 elementFromPoint 命中按钮本身（没被托盘或别的层盖住）。 */
async function expectDockButtons(window: Page, label: string, buttons: DockButton[]): Promise<void> {
  for (const button of buttons) {
    const locator = button.locate(window)
    await expect(locator, `${label}: ${button.name} visible`).toBeVisible()
    const b = await box(locator)
    const vp = window.viewportSize()
    expect(b.y, `${label}: ${button.name} above viewport`).toBeGreaterThanOrEqual(0)
    expect(b.x + b.width, `${label}: ${button.name} beyond right edge`).toBeLessThanOrEqual((vp?.width ?? 0) + 0.5)
    const hit = await locator.evaluate((el) => {
      const r = el.getBoundingClientRect()
      const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      return { ok: !!at && (at === el || el.contains(at)), by: at ? `${at.tagName}.${at.getAttribute("data-testid") ?? ""}` : "none" }
    })
    expect(hit.ok, `${label}: ${button.name} covered by ${hit.by}`).toBe(true)
  }
}

async function expectTrayClear(window: Page, label: string, size: { width: number; height: number }): Promise<void> {
  const dock = await box(window.locator('[data-testid="composer-review-frame"]'))
  const tray = await box(window.locator('[data-testid="composer-attachment-tray"]'))
  const form = await box(window.locator("form[data-composer]"))
  const input = await box(window.locator('[data-testid="composer-input"]'))
  const chips = window.locator('[data-testid="composer-asset-chip"]')
  const chipCount = await chips.count()
  expect(chipCount, `${label}: no attachment chip`).toBeGreaterThan(0)
  for (let i = 0; i < chipCount; i += 1) {
    await expectThumbClear(chips.nth(i), `${label} #${i}`, size, { dock, tray, form, input })
  }

  // 小窗不能把输入框挤没：整个 Composer 在视口内、不被裁，输入框至少一行半高。
  const debug = JSON.stringify({ dock, tray, form, input })
  expect(form.y + form.height, `${label}: composer cut off ${debug}`).toBeLessThanOrEqual(size.height)
  const formFull = await window.locator("form[data-composer]").evaluate((el) => el.scrollHeight <= el.clientHeight + 1)
  expect(formFull, `${label}: composer clipped`).toBe(true)
  expect(input.height, `${label}: input squeezed ${debug}`).toBeGreaterThanOrEqual(40)
  await expect(window.locator('[data-testid="composer-input"]')).toBeVisible()
  // 对话区不低于产品给的保底 min-height（min-h-14 = 56；审批时更高）。原来的 >40 低于保底、恒真。
  const conversation = window.locator('[data-testid="chat-conversation"]')
  const conv = await box(conversation)
  const convFloor = await conversation.evaluate((el) => Number.parseFloat(getComputedStyle(el).minHeight) || 0)
  const floor = Math.max(56, convFloor)
  expect(conv.height, `${label}: messages squeezed below floor ${floor} (h=${conv.height})`).toBeGreaterThanOrEqual(floor - 0.5)
}

async function expectThumbClear(
  chip: Locator,
  label: string,
  size: { width: number; height: number },
  ctx: { dock: Box; tray: Box; form: Box; input: Box }
): Promise<void> {
  const { dock, tray, form } = ctx
  const thumb = await box(chip)
  const debug = JSON.stringify({ ...ctx, thumb })

  // 文档流上下排：条在上、托盘在下，互不覆盖。
  expect(intersects(thumb, dock), `${label}: thumbnail ∩ review dock ${debug}`).toBe(false)
  expect(intersects(tray, dock), `${label}: tray ∩ review dock ${debug}`).toBe(false)
  expect(thumb.y, `${label}: thumbnail above dock bottom ${debug}`).toBeGreaterThanOrEqual(dock.y + dock.height)
  expect(thumb.y + thumb.height, `${label}: thumbnail under composer ${debug}`).toBeLessThanOrEqual(form.y + 0.5)

  // 缩略图整张可见：四角与中心点命中的都是缩略图自己，没被别的层盖住或被裁掉。
  expect(thumb.y, `${label}: thumbnail above viewport`).toBeGreaterThanOrEqual(0)
  expect(thumb.y + thumb.height, `${label}: thumbnail below viewport`).toBeLessThanOrEqual(size.height)
  const hits = await chip.evaluate((el) => {
    const r = el.getBoundingClientRect()
    // 圆角 rounded-xl（12px）：角点往里收 5px 才落在圆角内；底边中点收 2px。
    const inset = 5
    const points = [
      [r.left + inset, r.top + inset],
      [r.right - inset, r.top + inset],
      [r.left + inset, r.bottom - inset],
      [r.right - inset, r.bottom - inset],
      [r.left + r.width / 2, r.top + r.height / 2],
      [r.left + r.width / 2, r.bottom - 2],
      [r.left + 2, r.top + r.height / 2],
      [r.right - 2, r.top + r.height / 2]
    ]
    return points.map(([x, y]) => {
      const hit = document.elementFromPoint(x, y)
      return { x, y, ok: !!hit && el.contains(hit), hit: hit ? `${hit.tagName}.${hit.getAttribute("data-testid") ?? ""}` : "none" }
    })
  })
  for (const hit of hits) {
    expect(hit.ok, `${label}: thumbnail covered at (${hit.x},${hit.y}) by ${hit.hit} ${debug}`).toBe(true)
  }
}

async function box(locator: Locator): Promise<Box> {
  const value = await locator.boundingBox()
  expect(value).toBeTruthy()
  return value as Box
}

function intersects(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

async function setTheme(window: Page, theme: "light" | "dark"): Promise<void> {
  const dark = await window.evaluate(() => document.documentElement.classList.contains("dark"))
  if (dark === (theme === "dark")) return
  // Exercise the same live theme state without leaving the pending review and draft.
  await forceTheme(window, theme)
  await expect
    .poll(() => window.evaluate(() => document.documentElement.classList.contains("dark")))
    .toBe(theme === "dark")
}

async function snap(window: Page, name: string): Promise<void> {
  if (!shotsDir) return
  mkdirSync(shotsDir, { recursive: true })
  await window.screenshot({ path: join(shotsDir, `${name}.png`) })
}
