import assert from "node:assert/strict"
import { test } from "node:test"
import {
  clearThreadPaintCache,
  messagesForSessionSwitch,
  shouldReplaceThreadPaint,
  threadPaintStamp
} from "./thread-paint-cache.ts"

test("切走再切回先拿回该会话的转录，不拿上一份，也不是空白", () => {
  clearThreadPaintCache()
  const first = messagesForSessionSwitch({
    leavingSessionId: "a",
    leavingMessages: [{ id: "1", content: "from a" }],
    nextSessionId: "b"
  })
  assert.deepEqual(first, [])
  const back = messagesForSessionSwitch({
    leavingSessionId: "b",
    leavingMessages: [{ id: "2", content: "from b" }],
    nextSessionId: "a"
  })
  assert.equal(back[0]?.content, "from a")
  assert.notEqual(back[0]?.content, "from b")
})

test("工具状态或正文变了才重挂", () => {
  const current = [{ id: "1", content: "hi", tools: [{ id: "t", state: "approval-requested" }] }]
  const same = [{ id: "1", content: "hi", tools: [{ id: "t", state: "approval-requested" }] }]
  const decided = [{ id: "1", content: "hi", tools: [{ id: "t", state: "output-available" }] }]
  assert.equal(threadPaintStamp(current), threadPaintStamp(same))
  assert.equal(shouldReplaceThreadPaint(current, same), false)
  assert.equal(shouldReplaceThreadPaint(current, decided), true)
  assert.equal(shouldReplaceThreadPaint(current, current), false)
  assert.equal(shouldReplaceThreadPaint([], [{ id: "1", content: "hi" }]), true)
  assert.equal(shouldReplaceThreadPaint([], []), false)
})

test("工具 ID、状态不变也要刷新补录、变更和撤销的写盘差异；无关输出不重挂", () => {
  const write = { path: "a.txt", diff: "--- a/a.txt\n+++ b/a.txt\n@@ -1 +1 @@\n-a\n+b", additions: 1, deletions: 1 }
  const turn = (result: unknown, name = "edit_file") => [
    { id: "m", tools: [{ id: "t", name, state: "output-available", result }] }
  ]
  assert.equal(shouldReplaceThreadPaint(turn({}), turn(write)), true)
  assert.equal(shouldReplaceThreadPaint(turn(write), turn({ ...write })), false)
  for (const change of [
    { diff: write.diff.replace("+b", "+c") }, { path: "b.txt" }, { additions: 2 }, { deletions: 0 },
    { success: false }, { decision: "cancelled" }, { diff: null }
  ]) {
    assert.equal(shouldReplaceThreadPaint(turn(write), turn({ ...write, ...change })), true)
  }
  assert.equal(shouldReplaceThreadPaint(turn(write, "write_file"), turn({})), true)
  assert.equal(shouldReplaceThreadPaint(turn(write, "bash"), turn({ changed: true }, "bash")), false)
})
