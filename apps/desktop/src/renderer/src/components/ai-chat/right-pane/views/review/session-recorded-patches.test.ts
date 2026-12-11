import assert from "node:assert/strict"
import { test } from "node:test"
import type { ThreadToolCall } from "@enjoy-agents/ipc-contract"
import type { ThreadMessage } from "../../../../../stores/chat-store.types"
import { sessionRecordedPatches } from "./session-recorded-patches.ts"

function edit(id: string, before: string, after: string, overrides: Partial<ThreadToolCall> = {}): ThreadToolCall {
  return {
    id,
    name: "edit_file",
    state: "output-available",
    result: {
      path: "shared.ts",
      additions: 1,
      deletions: 1,
      diff: `--- a/shared.ts\n+++ b/shared.ts\n@@ -1,1 +1,1 @@\n-${before}\n+${after}`
    },
    ...overrides
  }
}

function assistant(id: string, ...tools: ThreadToolCall[]): ThreadMessage {
  return { id, createdAt: 1, role: "assistant", content: "", tools }
}

test("same path in two sessions stays separate from the other's text and later manual changes", () => {
  const a = [assistant("a1", edit("a", "original-a", "session-a"))]
  const b = [assistant("b1", edit("b", "original-b", "session-b"))]
  const [pa] = sessionRecordedPatches(a)
  const [pb] = sessionRecordedPatches(b)
  assert.equal(pa?.path, pb?.path)
  assert.match(pa!.patch, /session-a/)
  assert.doesNotMatch(pa!.patch, /session-b|manual-change/)
  assert.match(pb!.patch, /session-b/)
  assert.doesNotMatch(pb!.patch, /session-a|manual-change/)
})

test("multiple edits to the same file remain separate and newest first", () => {
  const a = assistant("old", edit("same", "old", "middle"))
  const b = assistant("new", edit("same", "middle", "new"), edit("same", "new", "latest"))
  const rows = sessionRecordedPatches([a, b])
  assert.equal(rows.length, 3)
  assert.match(rows[0]!.patch, /\+latest/)
  assert.match(rows[2]!.patch, /\+middle/)
  assert.equal(new Set(rows.map((r) => r.id)).size, 3)
})

test("unrecorded shell output, missing history, approval receipts and failed or pending writes are not diffs", () => {
  const candidates = [
    edit("denied", "a", "b", { state: "output-denied" }),
    edit("pending", "a", "b", { state: "approval-requested" }),
    edit("failed", "a", "b", { errorText: "failed" }),
    edit("shell", "a", "b", { name: "bash" }),
    edit("approval", "a", "b", { result: { decision: "allow" } }),
    edit("absent", "a", "b", { result: undefined }),
    edit("no-op", "a", "b", { result: {
      path: "shared.ts", diff: "--- a/shared.ts\n+++ b/shared.ts\n", additions: 0, deletions: 0
    } })
  ]
  assert.deepEqual(sessionRecordedPatches([assistant("only", ...candidates)]), [])
  assert.deepEqual(sessionRecordedPatches([]), [])
})
