/** Workspace controls share the real project/branch actions; no mocked branch list or Git switch. */
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { expect, test } from "@playwright/test"
import { closeForRelaunch, firstWindow, relaunchElectron } from "./approval-restart-helpers"
import { sendComposer } from "./send-composer"

test("工作台输入区项目 / 分支：键盘、真实 Git、防脏切换与草稿", async () => {
  test.setTimeout(75_000)
  const root = mkdtempSync(join(tmpdir(), "enjoy-workbench-tools-"))
  const gitRoot = join(root, "Orbit Studio")
  const profile = join(root, "profile")
  mkdirSync(gitRoot)
  mkdirSync(profile)
  const git = (...args: string[]) => execFileSync("git", args, { cwd: gitRoot, encoding: "utf8" }).trim()
  git("init", "-b", "main")
  git("config", "user.email", "workbench-test@example.invalid")
  git("config", "user.name", "Workbench test")
  writeFileSync(join(gitRoot, "readme.md"), "# e2e workspace\nhello knowledge\n")
  git("add", "readme.md")
  git("commit", "-m", "Seed workbench")
  const main = git("rev-parse", "HEAD")
  git("switch", "-c", "layout-review")
  writeFileSync(join(gitRoot, "layout.md"), "# Fixture branch\n")
  git("add", "layout.md")
  git("commit", "-m", "Add fixture branch")
  const review = git("rev-parse", "HEAD")
  git("switch", "main")

  try {
    const app = await relaunchElectron({
      ...process.env,
      ENJOY_E2E_STUB: "1",
      ENJOY_E2E_CHAT_READY: "key",
      ENJOY_E2E_LANG: "en",
      ENJOY_E2E_USERDATA: profile,
      ENJOY_DEV_USERDATA: "",
      ENJOY_E2E_WORKSPACE: gitRoot,
      ENJOY_E2E_WORKSPACES: "2",
      ENJOY_E2E_SESSION_COUNT: "1"
    })
    try {
      const page = await firstWindow(app)
      await page.setViewportSize({ width: 1100, height: 720 })
      const row = page.getByTestId("composer-workspace-tools")
      const branch = page.getByTestId("status-branch-picker")
      const project = page.getByTestId("status-project-picker")
      const composer = page.getByTestId("composer-input")
      await expect(row.getByTestId("status-project-picker")).toHaveText("Orbit Studio")
      await expect(row.getByTestId("status-branch-picker")).toHaveText("main")
      await expect(project).toHaveCount(1)
      await expect(branch).toHaveCount(1)
      await expect.poll(async () => {
        const [a, b] = await Promise.all([row.boundingBox(), composer.boundingBox()])
        return Boolean(a && b && a.y + a.height <= b.y)
      }).toBe(true)
      expect(git("status", "--porcelain")).toBe("")
      await project.focus()
      await page.keyboard.press("Tab")
      await expect(branch).toBeFocused()
      await page.keyboard.press("Enter")
      const search = page.getByPlaceholder("Search branches", { exact: true })
      await expect(search).toBeFocused()
      await page.keyboard.press("Escape")
      await expect(branch).toBeFocused()
      await branch.click()
      await page.getByRole("button", { name: "layout-review", exact: true }).click()
      await expect(branch).toHaveText("layout-review")
      expect(git("rev-parse", "HEAD")).toBe(review)
      expect(review).not.toBe(main)

      writeFileSync(join(gitRoot, "untracked.md"), "Do not discard me")
      await branch.click()
      await page.getByRole("button", { name: "main", exact: true }).click()
      await expect(page.getByText("Uncommitted changes. Commit or stash before switching.", { exact: true })).toBeVisible()
      expect(git("rev-parse", "HEAD")).toBe(review)
      expect(git("status", "--porcelain")).toBe("?? untracked.md")
      await page.keyboard.press("Escape")

      const foreground = page.getByTestId("session-tab-strip").locator('[data-active="true"][data-session-id]')
      const originalSession = await foreground.getAttribute("data-session-id")
      expect(originalSession).toBeTruthy()
      await composer.fill("Keep this project's draft")
      const projects = page.getByTestId("status-project-menu")
      await project.click()
      await projects.getByRole("button", { name: "Orbit Studio-b", exact: true }).click()
      await expect(project).toHaveText("Orbit Studio-b")
      await expect(branch).toHaveCount(0)
      await expect(composer).toHaveValue("")
      await expect(foreground).toHaveCount(1)
      await expect(foreground).not.toHaveAttribute("data-session-id", originalSession!)
      await composer.fill("Separate draft for the second project")
      await project.click()
      await projects.getByRole("button", { name: "Orbit Studio", exact: true }).click()
      await expect(project).toHaveText("Orbit Studio")
      await expect(foreground).toHaveAttribute("data-session-id", originalSession!)
      await expect(composer).toHaveValue("Keep this project's draft")
      await expect(branch).toHaveText("layout-review")
      const evidence = join(process.cwd(), "test-results", "workbench-evidence")
      mkdirSync(evidence, { recursive: true })
      await page.screenshot({ path: join(evidence, "en-light-1100x720-workspace-branch.png"), animations: "disabled" })
      await branch.focus()
      await page.keyboard.press("Enter")
      await expect(search).toBeFocused()
      await page.setViewportSize({ width: 733, height: 480 })
      await expect(row).toHaveCount(0)
      await expect(project).toHaveCount(1)
      await expect(branch).toHaveCount(1)
      await expect(composer).toHaveValue("Keep this project's draft")
      await expect(search).toHaveCount(0)
      await expect(branch).toBeInViewport()
      await expect(branch).toBeFocused()
      await composer.focus()
      await page.setViewportSize({ width: 1100, height: 720 })
      await expect(row).toBeVisible()
      await expect(composer).toBeFocused()
      await sendComposer(page, composer, "please write a note")
      const deny = page.getByTestId("approval-deny")
      await expect(deny).toBeInViewport()
      await expect(row).toHaveCount(0)
      await expect(project).toHaveCount(1)
      await expect(branch).toHaveCount(1)
      await deny.click()
      await expect(deny).toHaveCount(0)
      expect(git("rev-parse", "HEAD")).toBe(review)
    } finally {
      await closeForRelaunch(app)
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
