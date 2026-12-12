import assert from "node:assert/strict"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { setE2eStubPackagedForTest } from "./e2e-stub-gate.ts"
import { stubRecordedReviewParts } from "./e2e-stub-write.ts"

test("recorded review fixture is opt-in and reports actual text replacements", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "enjoy-review-fixture-"))
  const path = join(workspace, "recorded-review.txt")
  const env = {
    ENJOY_E2E_STUB: "1",
    ENJOY_E2E_USERDATA: join(workspace, "isolated"),
    ENJOY_E2E_WORKSPACE: workspace,
    ENJOY_E2E_RECORDED_REVIEW: "0"
  }
  const saved = Object.keys(env).map((key) => [key, process.env[key]] as const)
  Object.assign(process.env, env)
  setE2eStubPackagedForTest(false)
  try {
    await writeFile(path, "original\n")
    assert.equal(await stubRecordedReviewParts("fixture recorded-review alpha", "call-a"), null)
    assert.equal(await readFile(path, "utf8"), "original\n")

    process.env.ENJOY_E2E_RECORDED_REVIEW = "1"
    assert.equal(await stubRecordedReviewParts("fixture recorded-review ../../x", "call-x"), null)
    const alpha = await stubRecordedReviewParts("fixture recorded-review alpha", "call-a")
    const bravo = await stubRecordedReviewParts("fixture recorded-review bravo", "call-b")
    assert.deepEqual(alpha?.map((part) => [part.type, part.toolCallId]), [
      ["tool-call", "call-a"], ["tool-result", "call-a"]
    ])
    const output = bravo?.[1]?.output as { additions: number; deletions: number; diff: string }
    assert.equal(output.additions, 1)
    assert.equal(output.deletions, 1)
    assert.match(output.diff, /^--- .*\n\+\+\+ .*\n@@ /u)
    assert.match(output.diff, /^-recorded-review-alpha$/mu)
    assert.match(output.diff, /^\+recorded-review-bravo$/mu)
    assert.equal(await readFile(path, "utf8"), "recorded-review-bravo\n")

    setE2eStubPackagedForTest(true)
    assert.equal(await stubRecordedReviewParts("fixture recorded-review alpha", "call-c"), null)
    assert.equal(await readFile(path, "utf8"), "recorded-review-bravo\n")
  } finally {
    setE2eStubPackagedForTest(undefined)
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
    await rm(workspace, { recursive: true, force: true })
  }
})
