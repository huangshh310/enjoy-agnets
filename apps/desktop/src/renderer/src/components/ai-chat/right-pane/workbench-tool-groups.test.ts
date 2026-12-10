import assert from "node:assert/strict"
import test from "node:test"
import { RIGHT_PANE_KINDS } from "./right-pane.types.ts"
import { WORKBENCH_TOOL_GROUPS } from "./workbench-tool-groups.ts"

test("工作台按用途展示全部真实工具，且每项只出现一次", () => {
  const expected = [...RIGHT_PANE_KINDS].sort()
  const grouped = WORKBENCH_TOOL_GROUPS.flatMap((group) => group.kinds)
  assert.deepEqual([...grouped].sort(), expected)
  assert.equal(new Set(grouped).size, grouped.length)
  assert.equal(grouped[0], "review")
})
