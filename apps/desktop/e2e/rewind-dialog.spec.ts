/**
 * 「改到这里」弹窗按 luna 定稿（= 实际行为）：
 * - Git 工作区：取消 · 连文件一起还原（描边）· 只改聊天（主按钮最右），正文下灰字。
 * - 二次确认删本轮新文件：N≤5 全列；N>5 列 5 个 +「还有 N 个」；拿不到 N 换不带数字的标题；删掉并还原是 danger。
 *   点「删掉并还原」后：新文件真的删了、这条消息和之后的对话移除、原话回到输入框。
 * - 还原失败（本轮开始前的记录被删掉 / 列记录出错）：弹窗里灰色兜底句，聊天没动。
 * - 还原中途出错（restoreCheckpoint 抛带原文的错）：琥珀色一句 +「去审查」，界面上看不到原文；截断抛原文只显示通用句。
 *   重试跑着的时候「去审查」置灰，硬点也不收窗（leo S1）。
 * - 取消 / Esc 后重开回到第一步；跑着的时候 Esc 不收窗。
 * - 非 Git 工作区：没有还原按钮，取消 · 改到这里；点了只清对话，文件不动。
 * - 不知道是不是 Git（workspace.changes 不带 gitRepo）：同样隐藏还原按钮，中性正文。
 * - setComposer 与 #136 按会话保存草稿：重来后原话在输入框，切到新对话是空的，切回来原话还在。
 * - 跑着的时候：点的那颗按钮转圈 +「正在还原…」，置灰的「取消」看得出置灰（#159 F1 / luna g159 ⑪）。
 * - ACP 会话（会话绑 Amp）：消息上没有「改到这里」入口，也没有置灰的（#159 F1 / leo soft 8）。
 * 中英文都断言不出现 检查点 / HEAD / commit / 快照 / checkpoint。
 * 截图：设 ENJOY_E2E_SHOTS_DIR 时落盘（1440x900 与 733x480），文件名前缀 ENJOY_E2E_SHOT_TAG（默认 after）。
 */
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { expect, test, type ElectronApplication, type Locator, type Page } from "@playwright/test"
import { closeForRelaunch, firstWindow, relaunchElectron, stubPath } from "./approval-restart-helpers"
import { sendComposer } from "./send-composer"

const shotsDir = process.env.ENJOY_E2E_SHOTS_DIR
const shotTag = process.env.ENJOY_E2E_SHOT_TAG ?? "after"
if (shotsDir) mkdirSync(shotsDir, { recursive: true })

const BANNED = /检查点|HEAD|commit|快照|checkpoint/i

const COPY = {
  zh: {
    action: "改到这里",
    title: "改到这里？",
    gitBody: "该点之后的对话会移除。这条助手回合对应的用户原话（若有）会放回输入框，改好再发。",
    gitHint: "只动本轮相关改动，不是整仓回退。",
    gitCheckbox: "连本轮文件一起还原",
    gitRisk: "会按本轮记录还原相关文件；新建的未跟踪文件可能被删掉（删前还会再问）。",
    gitButtons: ["取消", "改到这里"],
    gitButtonsWithFiles: ["取消", "改到这里并还原文件"],
    notGitBody: "该点之后的对话会移除。这条助手回合对应的用户原话（若有）会放回输入框。这个文件夹没用 Git 管理，改过的文件不会还原。",
    notGitButtons: ["取消", "改到这里"],
    untrackedTitle: (_n: number) => `这些新文件会删掉，删了找不回`,
    untrackedUnknown: "这些新文件会删掉，删了找不回",
    untrackedBody: "本轮开始后新出现的文件（含你自己新建的），还原时会删掉：",
    more: (n: number) => `还有 ${n} 个`,
    untrackedButtons: ["取消", "删掉并还原"],
    failure: "没能还原文件：找不到这一轮开始前的记录。聊天没有改动。",
    partial: "文件可能只还原了一部分。聊天没有改动，请到「审查」里核对。",
    goReview: "去审查",
    neutralBody: "该点之后的对话会移除。这条助手回合对应的用户原话（若有）会放回输入框。改过的文件不会还原。",
    genericError: "改到这里失败",
    restoring: "正在还原…",
    review: "审查",
    oldRestore: "改到这里并还原文件",
    oldChatOnly: "改到这里"
  },
  en: {
    action: "Edit from here",
    title: "Edit from here?",
    gitBody: "Everything after this point will be removed. The user message for this assistant turn (if any) goes back into the message box so you can edit and resend.",
    gitHint: "Only this turn's related changes — not a full-repo rollback.",
    gitCheckbox: "Also restore this turn's files",
    gitRisk: "Related files will be restored from this turn's record. New untracked files may be deleted (you'll be asked first).",
    gitButtons: ["Cancel", "Edit from here"],
    gitButtonsWithFiles: ["Cancel", "Edit from here and restore files"],
    notGitBody:
      "Everything after this point will be removed. The user message for this assistant turn (if any) goes back into the message box. This folder isn't tracked by Git, so file changes won't be undone.",
    notGitButtons: ["Cancel", "Edit from here"],
    untrackedTitle: (_n: number) => "These new files will be deleted and can't be recovered",
    untrackedUnknown: "These new files will be deleted and can't be recovered",
    untrackedBody:
      "Files that appeared after this turn started (including any you created) will be deleted on restore:",
    more: (n: number) => `${n} more`,
    untrackedButtons: ["Cancel", "Delete and restore"],
    failure: "Couldn't restore files: there's no record of how they looked before this turn. The chat wasn't changed.",
    partial: "Files may have been only partly restored. The chat wasn't changed. Check Review to see where things stand.",
    goReview: "Go to Review",
    neutralBody:
      "Everything after this point will be removed. The user message for this assistant turn (if any) goes back into the message box. File changes won't be undone.",
    genericError: "Could not edit from here",
    restoring: "Restoring…",
    review: "Review",
    oldRestore: "Edit from here and restore files",
    oldChatOnly: "Edit from here"
  }
} as const

type Lang = keyof typeof COPY

function git(cwd: string, ...args: string[]) {
  return execFileSync("git", args, { cwd, encoding: "utf8" })
}

function makeWorkspace(withGit: boolean): string {
  const ws = mkdtempSync(join(tmpdir(), withGit ? "enjoy-e2e-rwd-git-" : "enjoy-e2e-rwd-plain-"))
  writeFileSync(join(ws, "readme.md"), "# e2e\n")
  if (withGit) {
    git(ws, "init", "-q")
    git(ws, "config", "user.name", "Enjoy E2E")
    git(ws, "config", "user.email", "e2e@example.com")
    git(ws, "add", "-A")
    git(ws, "commit", "-q", "-m", "init")
  }
  return ws
}

async function launch(lang: Lang, workspace: string, nativeWindow = false) {
  const app = await relaunchElectron({
    ...process.env,
    ENJOY_E2E_STUB: "1",
    ENJOY_E2E_LANG: lang,
    ENJOY_E2E_CHAT_READY: "key",
    ENJOY_E2E_WORKSPACE: workspace,
    ENJOY_E2E_USERDATA: mkdtempSync(join(tmpdir(), "enjoy-e2e-rwd-ud-"))
  })
  const page = await firstWindow(app)
  if (!nativeWindow) await page.setViewportSize({ width: 1440, height: 900 })
  return { app, page }
}

async function writeTurn(page: Page) {
  const composer = page.locator('[data-testid="composer-input"]')
  await sendComposer(page, composer, "please write a note")
  await page.locator('[data-testid="approval-allow"]').click({ timeout: 15_000 })
  await expect(page.getByText("stub-ok", { exact: false }).first()).toBeVisible({ timeout: 15_000 })
}

/** 悬停第一条助手气泡并打开它的 ⋯ 菜单（#207 起「改到这里」的入口）。 */
async function openAssistantMore(page: Page) {
  const assistant = page.locator(".is-assistant").first()
  await assistant.hover()
  await page.getByTestId("message-more").first().click()
  await expect(page.getByTestId("extract-object")).toBeVisible()
}

async function openDialog(page: Page, _lang: Lang): Promise<Locator> {
  // P1 主入口：助手气泡 ⋯ →「改到这里」
  await openAssistantMore(page)
  await page.getByTestId("rewind-from-here").click()
  const dialog = page.getByRole("dialog")
  await expect(dialog).toBeVisible()
  await page.waitForTimeout(350)
  return dialog
}

/** 勾选「连本轮文件一起还原」并点主钮。 */
async function confirmWithFiles(dialog: Locator, lang: Lang) {
  const box = dialog.getByTestId("rewind-restore-files-checkbox")
  await box.check()
  await button(dialog, "confirm", COPY[lang].oldRestore).click()
}

/** 1440x900 与 733x480 各截一张，回到 1440。 */
async function shots(page: Page, name: string) {
  if (!shotsDir) return
  await page.screenshot({ path: join(shotsDir, `${shotTag}-${name}-1440x900.png`) })
  await page.setViewportSize({ width: 733, height: 480 })
  await page.waitForTimeout(350)
  await page.screenshot({ path: join(shotsDir, `${shotTag}-${name}-733x480.png`) })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.waitForTimeout(200)
}

/** 页脚按钮：文案（左→右）、样式（data-variant），且在 733x480 也是左到右排列、整颗在窗内。 */
async function expectFooter(page: Page, dialog: Locator, tag: string, labels: readonly string[], variants: string[]) {
  const footer = dialog.locator('[data-slot="dialog-footer"] button')
  for (const size of [{ width: 1440, height: 900 }, { width: 733, height: 480 }]) {
    const domState = async () => page.evaluate(() => {
      const modal = document.querySelector('[data-testid="rewind-dialog"]')
      const active = document.activeElement
      return {
        viewport: [innerWidth, innerHeight],
        modal: modal ? {
          state: modal.getAttribute("data-state"),
          kind: modal.getAttribute("data-state-kind"),
          role: modal.getAttribute("role"),
          hiddenAncestor: Boolean(modal.closest('[aria-hidden="true"], [inert], [hidden]')),
          display: getComputedStyle(modal).display,
          visibility: getComputedStyle(modal).visibility,
          buttons: modal.querySelectorAll('[data-slot="dialog-footer"] button').length
        } : null,
        active: active?.getAttribute("data-testid") ?? active?.tagName,
        chat: Boolean(document.querySelector('[data-testid="chat-conversation"]')),
        turnActions: document.querySelectorAll('[data-testid="message-more"]').length
      }
    })
    const before = await domState()
    await page.setViewportSize(size)
    await page.waitForTimeout(250)
    const info = await footer.evaluateAll((els) =>
      els
        .map((el) => {
          const r = el.getBoundingClientRect()
          return { text: (el.textContent ?? "").trim(), variant: el.getAttribute("data-variant") ?? "", x: r.x, right: r.right, bottom: r.bottom }
        })
        .sort((a, b) => a.x - b.x)
    )
    if (info.length !== labels.length) {
      const diagnostic = JSON.stringify({ before, after: await domState() })
      console.log(`REWIND_RESIZE ${tag} ${size.width} ${diagnostic}`)
      await test.info().attach(`rewind-${tag}-${size.width}`, {
        body: diagnostic,
        contentType: "application/json"
      })
      await page.screenshot({ path: test.info().outputPath(`rewind-${tag}-${size.width}.png`) })
    }
    expect.soft(info.map((b) => b.text), `${tag} ${size.width} button labels left→right`).toEqual([...labels])
    expect.soft(info.map((b) => b.variant), `${tag} ${size.width} button variants`).toEqual(variants)
    for (const b of info) {
      expect.soft(b.right <= size.width && b.bottom <= size.height, `${tag} ${size.width} ${b.text} inside`).toBe(true)
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 })
}

async function expectNoBanned(dialog: Locator, tag: string) {
  expect.soft(await dialog.innerText(), `${tag} banned words`).not.toMatch(BANNED)
}

function button(dialog: Locator, id: string, fallback: string): Locator {
  return dialog.getByTestId(`rewind-${id}`).or(dialog.getByRole("button", { name: fallback, exact: true })).first()
}

async function overrideRestore(app: ElectronApplication, result: unknown) {
  await app.evaluate(({ ipcMain }, value) => {
    ipcMain.removeHandler("workspace.restoreCheckpoint")
    ipcMain.handle("workspace.restoreCheckpoint", async () => value)
  }, result)
}

/** 让某个 ipc 通道抛出带原始文本的错误（主进程里 throw，渲染层收到 "Error invoking remote method …"）。 */
async function throwFrom(app: ElectronApplication, channel: string, raw: string) {
  await app.evaluate(
    ({ ipcMain }, { channel, raw }) => {
      ipcMain.removeHandler(channel)
      ipcMain.handle(channel, async () => {
        throw new Error(raw)
      })
    },
    { channel, raw }
  )
}

/** 第一步（还没点任何按钮时）的样子：标题、Git 正文、三钮，没有文件名单、没有失败提示。 */
async function expectFirstStep(page: Page, dialog: Locator, lang: Lang, tag: string) {
  const c = COPY[lang]
  await expect(dialog, `${tag} state kind`).toHaveAttribute("data-state-kind", "confirm")
  await expect(dialog.getByRole("heading").first(), `${tag} title`).toHaveText(c.title)
  await expect(dialog, `${tag} body`).toContainText(c.gitBody)
  await expect(dialog.getByTestId("rewind-files"), `${tag} no file list`).toHaveCount(0)
  await expect(dialog.getByTestId("rewind-failure"), `${tag} no failure line`).toHaveCount(0)
  await expect(dialog.getByTestId("rewind-error"), `${tag} no error line`).toHaveCount(0)
  await expect(dialog.getByTestId("rewind-restore-files-checkbox")).toBeVisible()
  await expect(dialog.getByTestId("rewind-restore-files-checkbox")).not.toBeChecked()
  await expectFooter(page, dialog, tag, c.gitButtons, ["outline", "default"])
}

test("中文 Git 回退：原生窗口缩放保留确认弹窗及键盘焦点", async () => {
  test.setTimeout(90_000)
  const ws = makeWorkspace(true)
  // 真实 Electron 内容尺寸；E2E 窗口的最小尺寸低于发行版。
  const { app, page } = await launch("zh", ws, true)
  try {
    const native = await app.browserWindow(page)
    async function resize(width: number, height: number) {
      await native.evaluate((win, size) => {
        if (win.isMaximized()) win.unmaximize()
        win.setContentSize(size.width, size.height)
      }, { width, height })
      await expect.poll(() => native.evaluate((win) => win.getContentSize())).toEqual([width, height])
      await expect.poll(() => page.evaluate(() => [innerWidth, innerHeight])).toEqual([width, height])
    }
    await resize(1320, 810)
    await writeTurn(page)
    const turns = await page.getByTestId("user-bubble").count()
    const dialog = await openDialog(page, "zh")
    const modal = page.getByTestId("rewind-dialog")
    const footer = modal.locator('[data-slot="dialog-footer"] button')
    async function checkAcrossResizes(kind: string, labels: readonly string[]) {
      await modal.getByTestId("rewind-cancel").focus()
      for (let cycle = 0; cycle < 3; cycle++) {
        for (const [width, height] of [[733, 480], [1320, 810]] as const) {
          await resize(width, height)
          await expect(modal).toHaveAttribute("data-state-kind", kind)
          await expect(dialog).toBeVisible()
          await expect(footer).toHaveText([...labels])
          await expect(modal.getByTestId("rewind-cancel")).toBeFocused()
          for (const el of await footer.all()) {
            const box = await el.boundingBox()
            expect(box).not.toBeNull()
            expect(box!.x).toBeGreaterThanOrEqual(0)
            expect(box!.y).toBeGreaterThanOrEqual(0)
            expect(box!.x + box!.width).toBeLessThanOrEqual(width)
            expect(box!.y + box!.height).toBeLessThanOrEqual(height)
          }
        }
      }
    }
    await checkAcrossResizes("confirm", COPY.zh.gitButtons)
    await overrideRestore(app, { ok: false, code: "CHECKPOINT_CONFIRM_REQUIRED", untrackedToDelete: [] })
    await confirmWithFiles(dialog, "zh")
    await expect(modal).toHaveAttribute("data-state-kind", "untracked")
    await checkAcrossResizes("untracked", COPY.zh.untrackedButtons)
    await page.keyboard.press("Escape")
    await expect(modal).toHaveCount(0)
    await expect(page.getByTestId("user-bubble")).toHaveCount(turns)
    expect(existsSync(stubPath(ws))).toBe(true)
    await openDialog(page, "zh")
    await expect(modal).toHaveAttribute("data-state-kind", "confirm")
    await expect(modal.getByTestId("rewind-restore-files-checkbox")).not.toBeChecked()
  } finally {
    await closeForRelaunch(app)
  }
})

for (const lang of ["zh", "en"] as const) {
  const c = COPY[lang]

  test(`Git 工作区：三钮 + 二次确认（N≤5 / N>5）+ 删掉并还原真的生效（${lang}）`, async () => {
    test.setTimeout(180_000)
    const ws = makeWorkspace(true)
    const { app, page } = await launch(lang, ws)
    try {
      await writeTurn(page)
      // 本轮新建：stub 写的 e2e-stub.txt + 再补两个 → 3 个。
      writeFileSync(join(ws, "new-a.txt"), "a\n")
      writeFileSync(join(ws, "new-b.txt"), "b\n")
      let dialog = await openDialog(page, lang)
      await shots(page, `git-${lang}`)
      await expect.soft(dialog.getByRole("heading").first()).toHaveText(c.title)
      await expect.soft(dialog).toContainText(c.gitBody)
      await expect.soft(dialog.getByTestId("rewind-restore-files")).toContainText(c.gitHint)
      await expect.soft(dialog.getByTestId("rewind-restore-files")).toContainText(c.gitCheckbox)
      await expectFooter(page, dialog, `${lang} git`, c.gitButtons, ["outline", "default"])
      await expectNoBanned(dialog, `${lang} git`)

      await confirmWithFiles(dialog, lang)
      await page.waitForTimeout(500)
      await shots(page, `untracked3-${lang}`)
      await expect.soft(dialog.getByRole("heading").first()).toHaveText(c.untrackedTitle(3))
      await expect.soft(dialog).toContainText(c.untrackedBody)
      await expect.soft(dialog.getByTestId("rewind-files").locator("li")).toHaveCount(3)
      await expect.soft(dialog.getByTestId("rewind-files-more")).toHaveCount(0)
      await expectFooter(page, dialog, `${lang} untracked3`, c.untrackedButtons, ["outline", "destructive"])
      await expectNoBanned(dialog, `${lang} untracked3`)
      await page.keyboard.press("Escape")
      await expect(dialog).toBeHidden()

      // 再补 5 个 → 8 个：列 5 个 +「还有 3 个」。
      for (const name of ["c", "d", "e", "f", "g"]) writeFileSync(join(ws, `new-${name}.txt`), `${name}\n`)
      dialog = await openDialog(page, lang)
      await confirmWithFiles(dialog, lang)
      await page.waitForTimeout(500)
      await shots(page, `untracked8-${lang}`)
      await expect.soft(dialog.getByRole("heading").first()).toHaveText(c.untrackedTitle(8))
      await expect.soft(dialog.getByTestId("rewind-files").locator("li:not([data-testid])")).toHaveCount(5)
      await expect.soft(dialog.getByTestId("rewind-files-more")).toHaveText(c.more(3))
      await expectNoBanned(dialog, `${lang} untracked8`)

      // 删掉并还原：新文件删掉、这条消息和之后的对话移除、原话回到输入框。
      await dialog.getByTestId("rewind-delete-and-restore").click()
      await expect(dialog).toBeHidden({ timeout: 10_000 })
      expect(existsSync(stubPath(ws))).toBe(false)
      expect(existsSync(join(ws, "new-g.txt"))).toBe(false)
      expect(existsSync(join(ws, "readme.md"))).toBe(true)
      await expect(page.locator('[data-testid="user-bubble"]')).toHaveCount(0)
      await expect(page.locator('[data-testid="composer-input"]')).toContainText("please write a note")
    } finally {
      await closeForRelaunch(app)
    }
  })

  test(`Git 工作区：拿不到 N 的二次确认 + 还原失败灰字兜底（${lang}）`, async () => {
    test.setTimeout(180_000)
    const ws = makeWorkspace(true)
    const { app, page } = await launch(lang, ws)
    try {
      await writeTurn(page)
      // 拿不到名单：主进程这次只回「要确认」不带文件。
      await overrideRestore(app, { ok: false, code: "CHECKPOINT_CONFIRM_REQUIRED", untrackedToDelete: [] })
      let dialog = await openDialog(page, lang)
      await confirmWithFiles(dialog, lang)
      await page.waitForTimeout(500)
      await shots(page, `untracked-unknown-${lang}`)
      await expect.soft(dialog.getByRole("heading").first()).toHaveText(c.untrackedUnknown)
      await expect.soft(dialog).toContainText(c.untrackedBody)
      await expect.soft(dialog.getByTestId("rewind-files")).toHaveCount(0)
      await expectFooter(page, dialog, `${lang} unknown`, c.untrackedButtons, ["outline", "destructive"])
      await expectNoBanned(dialog, `${lang} unknown`)
      await page.keyboard.press("Escape")
      await expect(dialog).toBeHidden()

      // 本轮开始前的记录没了 → 还原失败：灰字兜底，聊天没动。
      // 去掉上面的假实现；真把 refs/enjoy/checkpoints 删掉，渲染层列不到本轮记录 → REWIND_NO_CHECKPOINT。
      await app.evaluate(({ ipcMain }) => ipcMain.removeHandler("workspace.restoreCheckpoint"))
      for (const ref of git(ws, "for-each-ref", "--format=%(refname)", "refs/enjoy/checkpoints").split("\n").filter(Boolean)) {
        git(ws, "update-ref", "-d", ref)
      }
      const before = await page.locator('[data-testid="user-bubble"]').count()
      dialog = await openDialog(page, lang)
      await confirmWithFiles(dialog, lang)
      await page.waitForTimeout(600)
      await shots(page, `restore-failed-${lang}`)
      await expect.soft(dialog.getByTestId("rewind-failure")).toHaveText(c.failure)
      await expect.soft(dialog).toBeVisible()
      await expectNoBanned(dialog, `${lang} failed`)
      expect.soft(await page.locator('[data-testid="user-bubble"]').count(), `${lang} chat unchanged`).toBe(before)
      expect.soft(existsSync(stubPath(ws)), `${lang} files unchanged`).toBe(true)
    } finally {
      await closeForRelaunch(app)
    }
  })

  test(`非 Git 工作区：没有还原按钮，改到这里只清对话（${lang}）`, async () => {
    test.setTimeout(180_000)
    const ws = makeWorkspace(false)
    const { app, page } = await launch(lang, ws)
    try {
      await writeTurn(page)
      const dialog = await openDialog(page, lang)
      await shots(page, `notgit-${lang}`)
      await expect.soft(dialog.getByRole("heading").first()).toHaveText(c.title)
      await expect.soft(dialog).toContainText(c.notGitBody)
      await expect.soft(dialog.getByTestId("rewind-hint")).toHaveCount(0)
      await expectFooter(page, dialog, `${lang} notgit`, c.notGitButtons, ["outline", "default"])
      await expectNoBanned(dialog, `${lang} notgit`)
      await button(dialog, "confirm", c.oldChatOnly).click()
      await expect(dialog).toBeHidden({ timeout: 10_000 })
      await expect(page.locator('[data-testid="user-bubble"]')).toHaveCount(0)
      await expect(page.locator('[data-testid="composer-input"]')).toContainText("please write a note")
      // 文件不动。
      expect(existsSync(stubPath(ws))).toBe(true)
    } finally {
      await closeForRelaunch(app)
    }
  })
  test(`取消 / Esc 后重开回到第一步；跑着的时候 Esc 不收窗（${lang}）`, async () => {
    test.setTimeout(180_000)
    const ws = makeWorkspace(true)
    const { app, page } = await launch(lang, ws)
    try {
      await writeTurn(page)
      writeFileSync(join(ws, "new-a.txt"), "a\n")
      // 确认页 → 取消 → 重开 → 第一步。
      let dialog = await openDialog(page, lang)
      await confirmWithFiles(dialog, lang)
      await expect(dialog).toHaveAttribute("data-state-kind", "untracked", { timeout: 10_000 })
      await expect(dialog.getByTestId("rewind-files")).toBeVisible()
      await dialog.getByTestId("rewind-cancel").click()
      await expect(dialog).toBeHidden()
      dialog = await openDialog(page, lang)
      await shots(page, `reopen-after-cancel-${lang}`)
      await expectFirstStep(page, dialog, lang, `${lang} after cancel`)

      // 确认页 → Esc → 重开 → 第一步。
      await confirmWithFiles(dialog, lang)
      await expect(dialog).toHaveAttribute("data-state-kind", "untracked", { timeout: 10_000 })
      await page.keyboard.press("Escape")
      await expect(dialog).toBeHidden()
      dialog = await openDialog(page, lang)
      await expectFirstStep(page, dialog, lang, `${lang} after esc`)

      // 失败提示 → 取消 → 重开：提示不残留。
      await throwFrom(app, "workspace.restoreCheckpoint", "RAW-RESTORE-ERROR at /tmp/secret")
      await confirmWithFiles(dialog, lang)
      await expect(dialog.getByTestId("rewind-failure")).toBeVisible({ timeout: 10_000 })
      await dialog.getByTestId("rewind-cancel").click()
      await expect(dialog).toBeHidden()
      dialog = await openDialog(page, lang)
      await expectFirstStep(page, dialog, lang, `${lang} failure then cancel`)
      await page.keyboard.press("Escape")
      await expect(dialog).toBeHidden()

      // 跑着的时候按 Esc：不收窗，结果回来照常进二次确认。
      await app.evaluate(({ ipcMain }) => {
        ipcMain.removeHandler("workspace.restoreCheckpoint")
        ipcMain.handle("workspace.restoreCheckpoint", async () => {
          await new Promise((resolve) => setTimeout(resolve, 2_000))
          return { ok: false, code: "CHECKPOINT_CONFIRM_REQUIRED", untrackedToDelete: ["slow.txt"] }
        })
      })
      dialog = await openDialog(page, lang)
      await confirmWithFiles(dialog, lang)
      await page.waitForTimeout(300)
      // luna g159 ⑪：点的那颗转圈 +「正在还原…」；置灰的「取消」看得出置灰（半透明）。
      const restoring = dialog.getByTestId("rewind-confirm")
      await expect.soft(restoring, `${lang} busy button`).toHaveAttribute("data-busy", "true")
      await expect.soft(restoring, `${lang} busy label`).toHaveText(c.restoring)
      await expect.soft(restoring.getByTestId("rewind-spinner"), `${lang} spinner`).toBeVisible()
      const cancel = dialog.getByTestId("rewind-cancel")
      await expect.soft(cancel, `${lang} cancel disabled`).toBeDisabled()
      expect.soft(Number(await cancel.evaluate((el) => getComputedStyle(el).opacity)), `${lang} cancel looks disabled`).toBeLessThan(0.8)
      await shots(page, `restoring-${lang}`)
      await page.keyboard.press("Escape")
      await page.waitForTimeout(300)
      await expect(dialog, `${lang} esc while busy keeps dialog`).toBeVisible()
      await expect(dialog).toHaveAttribute("data-state-kind", "untracked", { timeout: 10_000 })
      await expect(dialog.getByTestId("rewind-files")).toContainText("slow.txt")
    } finally {
      await closeForRelaunch(app)
    }
  })

  test(`原始错误不进界面：还原中途出错琥珀色 + 去审查；列记录出错灰色兜底；截断出错只显示通用句（${lang}）`, async () => {
    test.setTimeout(180_000)
    const ws = makeWorkspace(true)
    const { app, page } = await launch(lang, ws)
    try {
      await writeTurn(page)
      const before = await page.locator('[data-testid="user-bubble"]').count()

      // ① restoreCheckpoint 抛原文 → REWIND_RESTORE_FAILED：琥珀色一句 +「去审查」。
      const rawRestore = "RAW-RESTORE-ERROR fatal: cannot lock ref refs/enjoy/abc /Users/me/secret"
      await throwFrom(app, "workspace.restoreCheckpoint", rawRestore)
      let dialog = await openDialog(page, lang)
      await confirmWithFiles(dialog, lang)
      const partial = dialog.getByTestId("rewind-failure")
      await expect(partial).toBeVisible({ timeout: 10_000 })
      await shots(page, `restore-partial-${lang}`)
      await expect(partial).toHaveAttribute("data-failure-kind", "partial")
      await expect(partial).toContainText(c.partial)
      await expect(partial.getByTestId("rewind-go-review")).toHaveText(c.goReview)
      // #207 起弹窗不再画独立的 rewind-hint（说明并进勾选副文）；琥珀色对照改用灰色正文 rewind-body。
      expect(await partial.evaluate((el) => getComputedStyle(el).color)).not.toBe(
        await dialog.getByTestId("rewind-body").evaluate((el) => getComputedStyle(el).color)
      )
      let shown = await dialog.innerText()
      expect(shown).not.toContain("RAW-RESTORE-ERROR")
      expect(shown).not.toMatch(/fatal|secret|remote method/i)
      await expectNoBanned(dialog, `${lang} partial`)
      expect(await page.locator('[data-testid="user-bubble"]').count(), `${lang} chat unchanged`).toBe(before)
      // leo S1：重试跑着的时候「去审查」不能点，硬点也不收窗、不开右栏；结果回来（又抛原文）后恢复可点。
      const rightPane = page.locator('[data-testid="right-pane-shell"]')
      const paneBefore = await rightPane.isVisible()
      await app.evaluate(({ ipcMain }, raw) => {
        ipcMain.removeHandler("workspace.restoreCheckpoint")
        ipcMain.handle("workspace.restoreCheckpoint", async () => {
          await new Promise((resolve) => setTimeout(resolve, 2_500))
          throw new Error(raw)
        })
      }, rawRestore)
      await confirmWithFiles(dialog, lang)
      await expect(partial.getByTestId("rewind-go-review"), `${lang} retrying: go-review disabled`).toBeDisabled({ timeout: 2_000 })
      await shots(page, `restore-partial-retrying-${lang}`)
      await partial.getByTestId("rewind-go-review").click({ force: true })
      await page.waitForTimeout(200)
      await expect(dialog, `${lang} retrying: dialog stays`).toBeVisible()
      expect(await rightPane.isVisible(), `${lang} retrying: right pane unchanged`).toBe(paneBefore)
      await expect(partial.getByTestId("rewind-go-review"), `${lang} settled: go-review enabled`).toBeEnabled({ timeout: 10_000 })
      await expect(partial).toHaveAttribute("data-failure-kind", "partial")
      expect(await dialog.innerText()).not.toContain("RAW-RESTORE-ERROR")
      // 去审查：关窗、打开右栏审查。
      await partial.getByTestId("rewind-go-review").click()
      await expect(dialog).toBeHidden()
      await expect(page.locator('[data-testid="right-pane-shell"]')).toBeVisible({ timeout: 10_000 })
      await expect(page.locator('[data-testid="right-pane-shell"]')).toContainText(c.review)
      await shots(page, `restore-partial-go-review-${lang}`)

      // ② listCheckpoints 抛原文 → 还没碰文件：灰色兜底句（和提示灰字样式不同）。
      await throwFrom(app, "workspace.listCheckpoints", "RAW-LIST-ERROR SQLITE_CORRUPT /tmp/secret.db")
      dialog = await openDialog(page, lang)
      await confirmWithFiles(dialog, lang)
      const missing = dialog.getByTestId("rewind-failure")
      await expect(missing).toBeVisible({ timeout: 10_000 })
      await shots(page, `list-failed-${lang}`)
      await expect(missing).toHaveAttribute("data-failure-kind", "missing")
      await expect(missing).toHaveText(c.failure)
      // 同上：灰色兜底句要有自己的底色，和正文 rewind-body（无底色）区分开。
      const body = dialog.getByTestId("rewind-body")
      const [missingBg, bodyBg] = await Promise.all([
        missing.evaluate((el) => getComputedStyle(el).backgroundColor),
        body.evaluate((el) => getComputedStyle(el).backgroundColor)
      ])
      expect(missingBg, `${lang} failure line has its own background`).not.toBe(bodyBg)
      shown = await dialog.innerText()
      expect(shown).not.toContain("RAW-LIST-ERROR")
      expect(shown).not.toMatch(/SQLITE|secret|remote method/i)
      await page.keyboard.press("Escape")
      await expect(dialog).toBeHidden()

      // ③ truncateFrom 抛原文（只改聊天）→ 只显示通用句。
      await throwFrom(app, "session.truncateFrom", "RAW-TRUNCATE-ERROR SQLITE_BUSY database is locked /tmp/secret.db")
      dialog = await openDialog(page, lang)
      await dialog.getByTestId("rewind-confirm").click()
      const error = dialog.getByTestId("rewind-error")
      await expect(error).toBeVisible({ timeout: 10_000 })
      await shots(page, `truncate-raw-error-${lang}`)
      await expect(error).toHaveText(c.genericError)
      shown = await dialog.innerText()
      expect(shown).not.toContain("RAW-TRUNCATE-ERROR")
      expect(shown).not.toMatch(/SQLITE|secret|remote method/i)
      expect(await page.locator('[data-testid="user-bubble"]').count(), `${lang} chat unchanged`).toBe(before)
    } finally {
      await closeForRelaunch(app)
    }
  })

  test(`不知道是不是 Git（gitRepo 为 null）：隐藏还原按钮，中性正文，改到这里只清对话（${lang}）`, async () => {
    test.setTimeout(180_000)
    const ws = makeWorkspace(true)
    const { app, page } = await launch(lang, ws)
    try {
      // workspace.changes 不带 gitRepo → 渲染层记成 null（不知道）。
      await app.evaluate(({ ipcMain }) => {
        ipcMain.removeHandler("workspace.changes")
        ipcMain.handle("workspace.changes", async () => ({ files: [] }))
      })
      await writeTurn(page)
      await page.evaluate(() => window.dispatchEvent(new Event("focus")))
      const dialog = await openDialog(page, lang)
      await expect(dialog.getByTestId("rewind-confirm")).toBeVisible({ timeout: 15_000 })
      await shots(page, `unknown-git-${lang}`)
      await expect.soft(dialog.getByRole("heading").first()).toHaveText(c.title)
      await expect.soft(dialog.getByTestId("rewind-body")).toHaveText(c.neutralBody)
      await expect.soft(dialog.getByTestId("rewind-hint")).toHaveCount(0)
      await expect(dialog.getByTestId("rewind-restore-files"), `${lang} restore hidden, not disabled`).toHaveCount(0)
      await expectFooter(page, dialog, `${lang} unknown-git`, c.notGitButtons, ["outline", "default"])
      await expectNoBanned(dialog, `${lang} unknown-git`)
      await dialog.getByTestId("rewind-confirm").click()
      await expect(dialog).toBeHidden({ timeout: 10_000 })
      await expect(page.locator('[data-testid="user-bubble"]')).toHaveCount(0)
      await expect(page.locator('[data-testid="composer-input"]')).toContainText("please write a note")
      expect(existsSync(stubPath(ws)), `${lang} files untouched`).toBe(true)
    } finally {
      await closeForRelaunch(app)
    }
  })
}

test("重来写回输入框 × #136 按会话保存草稿：切到新对话是空的，切回来原话还在（zh）", async () => {
  test.setTimeout(180_000)
  const ws = makeWorkspace(true)
  const { app, page } = await launch("zh", ws)
  try {
    await writeTurn(page)
    const original = await page.locator('[data-testid="sidebar-session-row"][data-active="true"]').first().getAttribute("data-session-id")
    expect(original).toBeTruthy()
    const dialog = await openDialog(page, "zh")
    await dialog.getByTestId("rewind-confirm").click()
    await expect(dialog).toBeHidden({ timeout: 10_000 })
    const composer = page.locator('[data-testid="composer-input"]')
    await expect(composer).toContainText("please write a note")
    // 切到新对话：输入框是空的（重来写回的字没串过去）。
    await page.getByRole("button", { name: "新对话" }).first().click()
    await expect(page.locator('[data-testid="sidebar-session-row"][data-active="true"]')).not.toHaveAttribute(
      "data-session-id",
      original as string,
      { timeout: 10_000 }
    )
    await page.waitForTimeout(800)
    await expect(composer).not.toContainText("please write a note")
    // 切回原会话：草稿还是重来写回的原话。
    await page.locator(`[data-testid="sidebar-session-row"][data-session-id="${original}"]`).first().click()
    await expect(page.locator(`[data-testid="sidebar-session-row"][data-session-id="${original}"]`).first()).toHaveAttribute(
      "data-active",
      "true",
      { timeout: 10_000 }
    )
    await page.waitForTimeout(800)
    await expect(composer).toContainText("please write a note")
    await expect(page.locator('[data-testid="user-bubble"]')).toHaveCount(0)
    await shots(page, "set-composer-draft-switch-back-zh")
  } finally {
    await closeForRelaunch(app)
  }
})

test("ACP 会话（绑 Amp）：消息上没有「改到这里」入口，也没有置灰的；Enjoy 本地会话有（zh）", async () => {
  test.setTimeout(240_000)
  const ws = makeWorkspace(true)
  const userData = mkdtempSync(join(tmpdir(), "enjoy-e2e-rwd-acp-ud-"))
  const env = {
    ...process.env,
    ENJOY_E2E_STUB: "1",
    ENJOY_E2E_LANG: "zh",
    ENJOY_E2E_CHAT_READY: "key",
    ENJOY_E2E_WORKSPACE: ws,
    ENJOY_E2E_USERDATA: userData
  }
  let app = await relaunchElectron(env)
  let page = await firstWindow(app)
  let sessionId: string | null = null
  try {
    await page.setViewportSize({ width: 1440, height: 900 })
    await writeTurn(page)
    sessionId = await page.locator('[data-testid="sidebar-session-row"][data-active="true"]').first().getAttribute("data-session-id")
    expect(sessionId).toBeTruthy()
    // 对照：Enjoy 本地会话的助手气泡 ⋯ 菜单里有「改到这里」（#207 起入口在助手 ⋯，用户气泡上不再有）。
    await openAssistantMore(page)
    await expect(page.getByTestId("rewind-from-here")).toBeVisible()
    await expect(page.getByTestId("rewind-from-here")).toContainText(COPY.zh.action)
    await page.keyboard.press("Escape")
    await expect(page.getByTestId("rewind-from-here")).toHaveCount(0)
    // 把这条会话绑到 Amp（ACP），走正式 IPC；重启后按会话绑定取引擎。
    await page.evaluate(
      (sid) =>
        (globalThis as { ide?: { agentTools?: { setSessionRuntime?: (input: unknown) => Promise<unknown> } } }).ide?.agentTools?.setSessionRuntime?.({
          sessionId: sid,
          runtimeId: "amp"
        }),
      sessionId
    )
  } finally {
    await closeForRelaunch(app)
  }
  app = await relaunchElectron(env)
  page = await firstWindow(app)
  try {
    await page.setViewportSize({ width: 1440, height: 900 })
    const row = page.locator(`[data-testid="sidebar-session-row"][data-session-id="${sessionId}"]`).first()
    await row.click()
    await expect(row).toHaveAttribute("data-active", "true", { timeout: 10_000 })
    await expect
      .poll(async () => page.evaluate(() => window.__enjoyE2e?.getComposerGate?.().runtimeId ?? null), { timeout: 15_000 })
      .toBe("amp")
    const bubble = page.locator('[data-testid="user-bubble"]').first()
    await expect(bubble).toBeVisible({ timeout: 15_000 })
    await bubble.hover()
    await page.waitForTimeout(300)
    // 「编辑消息」还在（不是死路），「改到这里」整个不出（不是置灰）。
    await expect(page.getByRole("button", { name: "编辑消息", exact: true }).first()).toBeVisible()
    await expect(page.getByRole("button", { name: COPY.zh.action, exact: true })).toHaveCount(0)
    // 助手 ⋯ 菜单能打开（有「原始 JSON」项），但里面没有「改到这里」——不出，也不是置灰的。
    await openAssistantMore(page)
    await expect(page.getByTestId("extract-object")).toBeVisible()
    await expect(page.getByTestId("rewind-from-here")).toHaveCount(0)
    await page.keyboard.press("Escape")
    await expect(page.getByRole("dialog")).toHaveCount(0)
    await shots(page, "acp-no-rewind-zh")
  } finally {
    await closeForRelaunch(app)
  }
})
