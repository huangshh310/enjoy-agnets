import { existsSync } from "node:fs"
import { createRequire } from "node:module"
import { join } from "node:path"
import { expect, test } from "@playwright/test"

test("fixed-size approval layout releases the compact attachment tray after its queue folds or disappears", async () => {
  const chrome = [
    process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium", "/usr/bin/chromium-browser"
  ].find((file) => file && existsSync(file))
  if (process.env.CI) expect(chrome, "Desktop CI must run the tray geometry harness").toBeTruthy()
  test.skip(!chrome, "no Chrome/Chromium executable for the tray geometry harness")
  const require = createRequire(join(process.cwd(), "package.json"))
  const esbuild = createRequire(require.resolve("vite"))("esbuild") as typeof import("esbuild")
  const compiled = await esbuild.build({
    entryPoints: [join(process.cwd(), "e2e/composer-approval-queue-geometry-harness.tsx")],
    tsconfig: join(process.cwd(), "tsconfig.web.json"),
    bundle: true,
    write: false,
    format: "iife",
    define: { "process.env.NODE_ENV": '"development"' },
    plugins: [{
      name: "isolated-approval",
      setup(build) {
        build.onResolve({ filter: /^@renderer\/(hooks\/composer-assets|stores\/chat-store)$/ }, ({ path }) => ({ path, namespace: "tray-fixture" }))
        build.onLoad({ filter: /.*/, namespace: "tray-fixture" }, ({ path }) => ({
          contents: path.endsWith("chat-store")
            ? "export const useChatStore = (select) => select({ pendingApproval: {} })"
            : "export const listComposerAssets = () => [{}]; export const subscribeComposerAssets = () => () => {}"
        }))
      }
    }]
  })

  const { chromium } = await import("playwright")
  const browser = await chromium.launch({ executablePath: chrome!, headless: true, args: ["--no-sandbox"] })
  try {
    for (const action of ["Fold queue", "Remove queue"]) {
      const page = await browser.newPage({ viewport: { width: 733, height: 480 } })
      try {
        await page.setContent('<main id="root"></main>')
        await page.addScriptTag({ content: compiled.outputFiles[0]!.text })
        await expect(page.getByTestId("clip-state")).toHaveText("true")
        await expect(page.getByTestId("test-tray")).toHaveCSS("height", "53px")
        const dock = page.getByTestId("permission-dock")
        await expect(dock).toHaveCSS("height", "59px")
        await page.getByRole("button", { name: action }).click()
        await expect(page.getByTestId("clip-state")).toHaveText("false")
        await expect(page.getByTestId("test-tray")).toHaveCSS("height", "73px")
        await expect(dock).toHaveCSS("height", "59px")
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser.close()
  }
})
