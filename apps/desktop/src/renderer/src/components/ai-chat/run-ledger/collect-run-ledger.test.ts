import assert from "node:assert/strict"
import { test } from "node:test"
import type { ThreadToolCall } from "@enjoy-agents/ipc-contract"
import { DESKTOP_ACT_BARE_COORDS_DISABLED } from "@enjoy-agents/ipc-contract/desktop-act-codes"
import {
  collectRunLedger,
  groupRunLedger,
  lastAssistantTurn,
  turnHasLedger,
  visibleLedgerEntries
} from "./collect-run-ledger.ts"
import { ledgerGroupDefaultOpen, ledgerOpensSources } from "./format-ledger-entry.ts"
import { ledgerFixtureTools } from "../../../../../main/services/e2e-stub-ledger-data.ts"

function tool(partial: Partial<ThreadToolCall> & Pick<ThreadToolCall, "id" | "name">): ThreadToolCall {
  return { state: "output-available", ...partial }
}

test("最后一条助手轮，没有则 null", () => {
  const last = lastAssistantTurn([
    { id: "u", role: "user", content: "hi", createdAt: 1 },
    { id: "a", role: "assistant", content: "ok", createdAt: 2 }
  ])
  assert.equal(last?.id, "a")
  assert.equal(lastAssistantTurn([]), null)
})

test("最后一条助手若无工具，回落到最近一条带工具的助手", () => {
  const last = lastAssistantTurn([
    {
      id: "a1",
      role: "assistant",
      content: "改了",
      createdAt: 2,
      tools: [{ id: "t1", name: "edit_file", state: "output-available", args: { path: "a.ts" } }]
    },
    { id: "a2", role: "assistant", content: "总结", createdAt: 3 }
  ])
  assert.equal(last?.id, "a1")
})

test("按 kind 收人话行：读/改/命令/错，不编造耗时，不带 stdout", () => {
  const rows = collectRunLedger({
    id: "a",
    tools: [
      tool({ id: "t1", name: "read_file", args: { path: "src/auth/LoginForm.tsx" } }),
      tool({ id: "t2", name: "bash", args: { command: "npm test" }, result: { stdout: "FAIL\nexpect(1).toBe(2)" } }),
      tool({
        id: "t3",
        name: "edit_file",
        args: { path: "src/auth/auth.ts" },
        state: "output-error",
        errorText: "boom\nstack"
      }),
      tool({ id: "t4", name: "edit_file", args: { path: "src/auth/LoginForm.tsx" } })
    ]
  })
  assert.deepEqual(
    rows.map((row) => [row.kind, row.title, row.fileName, row.durationMs, row.failed, row.output != null]),
    [
      ["command", "npm test", undefined, undefined, false, true],
      ["error", "auth.ts", "auth.ts", undefined, true, false],
      ["edit", "LoginForm.tsx", "LoginForm.tsx", undefined, false, false]
    ]
  )
  assert.equal(rows[2]?.pathHint, "src/auth/…")
  assert.equal(rows[0]?.title.includes("FAIL"), false)
  assert.equal(rows[1]?.detail, "boom")
})

test("desktop_act 硬拒账本不露工程码", () => {
  const rows = collectRunLedger({
    id: "a",
    tools: [
      tool({
        id: "act",
        name: "desktop_act",
        state: "output-error",
        errorText: DESKTOP_ACT_BARE_COORDS_DISABLED,
        result: { success: false, code: DESKTOP_ACT_BARE_COORDS_DISABLED }
      })
    ]
  })
  const row = rows[0]
  assert.ok(row)
  assert.equal(row.failed, true)
  assert.doesNotMatch(row.detail ?? "", /bare_coords_disabled/)
  assert.doesNotMatch(row.title, /bare_coords_disabled/)
})

test("失败命令留在命令组，摘要是 bash · 命令 · 失败，不是错误组 dump", () => {
  const rows = collectRunLedger({
    id: "a",
    tools: [
      tool({
        id: "t1",
        name: "bash",
        args: { command: "npm test" },
        result: { exitCode: 1, stdout: "AssertionError: expected true" }
      })
    ]
  })
  assert.equal(rows[0]?.kind, "command")
  assert.equal(rows[0]?.failed, true)
  assert.equal(rows[0]?.title, "npm test")
  assert.equal(rows[0]?.toolLabel, "bash")
  const grouped = groupRunLedger(rows)
  assert.deepEqual(
    grouped.groups.map((group) => [group.kind, group.entries.length]),
    [["command", 1]]
  )
})

test("stub 本轮账本夹具能收成命令与文件行", () => {
  const rows = collectRunLedger({ id: "a", tools: ledgerFixtureTools() })
  assert.ok(rows.filter((row) => row.kind === "command").length >= 3)
  assert.ok(rows.some((row) => row.kind === "read"))
  assert.ok(rows.some((row) => row.kind === "edit"))
})

test("没有真实 token 就不画用量行", () => {
  assert.equal(collectRunLedger({ id: "a", tools: [] }).length, 0)
  assert.equal(collectRunLedger({ id: "a", tools: [] }, 0).length, 0)
  assert.equal(collectRunLedger({ id: "a", tools: [] }, 1200)[0]?.kind, "usage")
})

test("读/命令默认折叠，改/错误默认展开；用量行不开 sheet", () => {
  assert.equal(ledgerGroupDefaultOpen("read"), false)
  assert.equal(ledgerGroupDefaultOpen("command"), false)
  assert.equal(ledgerGroupDefaultOpen("edit"), true)
  assert.equal(ledgerGroupDefaultOpen("error"), true)
  assert.equal(
    ledgerOpensSources({ id: "r", kind: "read", title: "a.ts", path: "a.ts" }),
    true
  )
  assert.equal(ledgerOpensSources({ id: "c", kind: "command", title: "npm test" }), false)
  assert.equal(ledgerOpensSources({ id: "u", kind: "usage", title: "12" }), false)
  assert.equal(
    ledgerOpensSources({ id: "e", kind: "edit", title: "todo_write" }),
    false
  )
})

test("命令组超过 8 条时露出失败和最近几条", () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({
    id: `c${i}`,
    kind: "command" as const,
    title: `cmd ${i}`,
    failed: i === 0
  }))
  const visible = visibleLedgerEntries(rows)
  assert.equal(visible.some((row) => row.id === "c0"), true)
  assert.equal(visible.length, 8)
  assert.equal(visible.at(-1)?.id, "c11")
})

test("todo_write 不进账本", () => {
  const rows = collectRunLedger({
    id: "a",
    tools: [
      tool({ id: "t1", name: "todo_write", args: { todos: [{ title: "改色板" }] } }),
      tool({ id: "t2", name: "edit_file", args: { path: "src/app.css" } })
    ]
  })
  assert.deepEqual(
    rows.map((row) => [row.kind, row.title]),
    [["edit", "app.css"]]
  )
})

test("弱名 command 按 path/diff 拆成读/改，有 shell 才进命令组", () => {
  const rows = collectRunLedger({
    id: "a",
    tools: [
      tool({ id: "t1", name: "command", args: { path: "src/page.tsx" } }),
      tool({
        id: "t2",
        name: "command",
        args: { path: "src/page.tsx", content: "<main />" }
      }),
      tool({ id: "t3", name: "command", args: { command: "pnpm lint" } }),
      tool({ id: "t4", name: "command", args: {} }),
      tool({
        id: "t5",
        name: "bash",
        args: { command: "apply", path: "src/theme.css", content: "body{}" }
      })
    ]
  })
  assert.deepEqual(
    rows.map((row) => [row.kind, row.title]),
    [
      ["edit", "page.tsx"],
      ["command", "pnpm lint"],
      ["edit", "theme.css"]
    ]
  )
})

test("只读的文件保留；同一 path 既读又改时只留改", () => {
  const rows = collectRunLedger({
    id: "a",
    tools: [
      tool({ id: "t1", name: "read_file", args: { path: "src/keep.ts" } }),
      tool({ id: "t2", name: "read_file", args: { path: "src/app.css" } }),
      tool({ id: "t3", name: "edit_file", args: { path: "src/app.css" } })
    ]
  })
  assert.deepEqual(
    rows.map((row) => [row.kind, row.title]),
    [
      ["read", "keep.ts"],
      ["edit", "app.css"]
    ]
  )
})

test("纯用量轮没有工具也能打开账本；没报 token 则不能", () => {
  const message = { id: "a", tools: [] as const }
  assert.equal(turnHasLedger(message), false)
  assert.equal(turnHasLedger(message, 0), false)
  assert.equal(turnHasLedger(message, { tokens: 840 }), true)
  assert.equal(
    turnHasLedger(null, {
      tokens: 12,
      estimatedCost: { status: "local_unbilled" }
    }),
    true
  )
})

test("estimatedCost 进用量行；number 兼容旧签名", () => {
  const withBag = collectRunLedger(
    { id: "a", tools: [] },
    {
      tokens: 1200,
      estimatedCost: { status: "estimated", usd: 0.42, source: "snapshot" },
      costEngineLabel: "Claude Code"
    }
  )
  assert.equal(withBag[0]?.kind, "usage")
  assert.equal(withBag[0]?.estimatedCost?.status, "estimated")
  assert.equal(withBag[0]?.estimatedCost?.usd, 0.42)
  assert.equal(withBag[0]?.costEngineLabel, "Claude Code")

  const legacy = collectRunLedger({ id: "b", tools: [] }, 800)
  assert.equal(legacy[0]?.kind, "usage")
  assert.equal(legacy[0]?.title, "800")
  assert.equal(legacy[0]?.estimatedCost, undefined)
})


test("命令状态忠实于审批和执行结果，不把未执行或未完成画成成功", () => {
  const calls = [
    { state: "input-streaming" },
    { state: "input-available" },
    { state: "approval-requested" },
    { state: "output-denied" },
    { state: "output-error", result: { code: "APPROVAL_ARGS_MISMATCH" } },
    { state: "output-available", result: { decision: "cancelled" } },
    { state: "output-available", result: { exitCode: 0 } },
    { state: "output-available", result: { exitCode: 1 } },
    { state: "output-error", errorText: "Tool invocation failed" },
    { state: "output-error", errorText: "No result received." }
  ] as const
  const rows = calls.map((call, i) => collectRunLedger({
    id: "turn",
    tools: [{ id: String(i), name: "bash", args: { command: "npm test" }, ...call }]
  })[0])
  assert.deepEqual(rows.map((row) => row?.commandOutcome), [
    "awaiting-result", "awaiting-result", "awaiting-approval", "not-executed",
    "not-executed", "not-executed", "succeeded", "failed", "failed", "awaiting-result"
  ])
  assert.equal(rows.at(-1)?.failed, false)
  assert.equal(rows.at(-1)?.output, undefined)
})
