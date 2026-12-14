import assert from "node:assert/strict"
import { test } from "node:test"
import {
  beginThreadTabJump,
  cancelThreadTabJump,
  registerThreadVirtuaScroller,
  takeThreadTabPosition
} from "./thread-virtua-scroll.ts"

test("切回已读标签时只恢复该会话的消息与视口位置", () => {
  const reading = { kind: "message", id: "old-turn", inset: 37 } as const
  registerThreadVirtuaScroller({
    sessionId: "read-A",
    scrollToMessageId: () => false,
    readPosition: () => reading
  })
  beginThreadTabJump("read-A", "read-B")
  assert.equal(takeThreadTabPosition("read-B"), undefined)
  registerThreadVirtuaScroller({
    sessionId: "read-B",
    scrollToMessageId: () => false,
    readPosition: () => ({ kind: "bottom" })
  })
  beginThreadTabJump("read-B", "read-A")
  assert.equal(takeThreadTabPosition("wrong-C"), undefined)
  assert.deepEqual(takeThreadTabPosition("read-A"), reading)
  assert.equal(takeThreadTabPosition("read-A"), undefined)
  beginThreadTabJump("read-A", "read-B")
  assert.deepEqual(takeThreadTabPosition("read-B"), { kind: "bottom" })
  registerThreadVirtuaScroller(null)
})

test("快速连切时旧跳转取消不会覆盖新跳转，也不会读错线程", () => {
  registerThreadVirtuaScroller({
    sessionId: "rapid-C",
    scrollToMessageId: () => false,
    readPosition: () => ({ kind: "bottom" })
  })
  const old = beginThreadTabJump("wrong-B", "rapid-A")
  beginThreadTabJump("rapid-C", "rapid-A")
  beginThreadTabJump("rapid-A", "rapid-C")
  cancelThreadTabJump(old)
  assert.deepEqual(takeThreadTabPosition("rapid-C"), { kind: "bottom" })
  beginThreadTabJump("rapid-C", "wrong-B")
  assert.equal(takeThreadTabPosition("wrong-B"), undefined)
  registerThreadVirtuaScroller(null)
})
