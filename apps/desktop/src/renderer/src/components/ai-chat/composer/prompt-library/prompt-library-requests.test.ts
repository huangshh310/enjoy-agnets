import assert from "node:assert/strict"
import { test } from "node:test"
import type { PromptLibraryEntry } from "@enjoy-agents/ipc-contract"
import { createPromptLibraryRequests } from "./prompt-library-requests.ts"

const saved: PromptLibraryEntry = {
  id: "prompt-1",
  text: "整理工作区",
  starred: true,
  createdAt: 1,
  updatedAt: 1
}

test("打开时先显示加载，读失败保留已知收藏，并允许重试", async () => {
  let fail = false
  const request = createPromptLibraryRequests({
    read: async () => {
      if (fail) throw new Error("disk")
      return [saved]
    },
    save: async () => [saved]
  })
  const initial = request.refresh()
  assert.equal(request.getSnapshot().read, "loading")
  await initial
  assert.deepEqual(request.getSnapshot().entries, [saved])
  fail = true
  await request.refresh()
  assert.equal(request.getSnapshot().read, "error")
  assert.deepEqual(request.getSnapshot().entries, [saved])
  fail = false
  await request.refresh()
  assert.equal(request.getSnapshot().read, "ready")
})

test("拒绝重复星标写入和并发读取；失败不假装保存", async () => {
  let saveCalls = 0
  let readCalls = 0
  let finish: (value: unknown) => void = () => {}
  let fail: (error: Error) => void = () => {}
  const request = createPromptLibraryRequests({
    read: async () => {
      readCalls++
      return [saved]
    },
    save: () => {
      saveCalls++
      return new Promise((resolve, reject) => {
        finish = resolve
        fail = reject
      })
    }
  })
  await request.refresh()
  const row = { ...saved, source: "library" as const }
  const first = request.toggleStar(row)
  assert.equal(request.getSnapshot().saving, true)
  await request.toggleStar(row)
  await request.refresh()
  assert.equal(saveCalls, 1)
  assert.equal(readCalls, 1)
  fail(new Error("read only"))
  await first
  assert.equal(request.getSnapshot().saving, false)
  assert.equal(request.getSnapshot().saveFailed, true)
  assert.deepEqual(request.getSnapshot().entries, [saved])
  const retry = request.toggleStar(row)
  finish([{ ...saved, starred: false }])
  await retry
  assert.equal(request.getSnapshot().saveFailed, false)
  assert.equal(request.getSnapshot().entries[0]?.starred, false)
})

test("非列表的响应不是空收藏库", async () => {
  const request = createPromptLibraryRequests({ read: async () => null, save: async () => [] })
  await request.refresh()
  assert.equal(request.getSnapshot().read, "error")
})
