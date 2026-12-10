import assert from "node:assert/strict"
import { test } from "node:test"
import { searchThreadMessages } from "./search-thread-messages.ts"

test("少于 2 个字符不搜", () => {
  assert.deepEqual(
    searchThreadMessages([{ id: "1", role: "user", content: "hello world" }], "h"),
    []
  )
})

test("最近的在前，截预览", () => {
  const hits = searchThreadMessages(
    [
      { id: "u1", role: "user", content: "fix the login form" },
      { id: "a1", role: "assistant", content: "I will patch login.tsx" },
      { id: "u2", role: "user", content: "also login tests" }
    ],
    "login"
  )
  assert.deepEqual(
    hits.map((hit) => hit.id),
    ["u2", "a1", "u1"]
  )
})

test("长消息命中处在预览中，且保留命中的原始字样和消息 ID", () => {
  const content = `${"无关内容".repeat(50)}部署完成在周五，保留后面的时间说明。`
  const [hit] = searchThreadMessages([{ id: "long", role: "assistant", content }], "周五")
  assert.equal(hit?.id, "long")
  assert.equal(hit?.preview.match, "周五")
  assert.ok(hit?.preview.leading.startsWith("…"))
  assert.match(hit?.preview.trailing ?? "", /^，保留后面/)
})

test("匹配按文字处理，忽略大小写并折叠输入和正文里的空白", () => {
  const [hit] = searchThreadMessages(
    [
      { id: "false", role: "assistant", content: "部署 releaseX42 tag" },
      { id: "literal", role: "user", content: "配置对照 Release.42\nTag 完成" }
    ],
    "  release.42    tag "
  )
  assert.equal(hit?.id, "literal")
  assert.equal(hit?.preview.match, "Release.42 Tag")
  assert.deepEqual(
    searchThreadMessages([{ id: "false", role: "assistant", content: "releaseX42" }], "release.42"),
    []
  )
})

test("短消息正常预览；长预览截断时不会切开 emoji", () => {
  const [short] = searchThreadMessages([{ id: "1", role: "user", content: "简短的消息" }], "简短")
  assert.deepEqual(short?.preview, { leading: "", match: "简短", trailing: "的消息" })
  const [long] = searchThreadMessages(
    [{ id: "2", role: "user", content: `查找${"a".repeat(93)}🙂还有更多` }],
    "查找"
  )
  assert.equal(long?.preview.trailing, `${"a".repeat(93)}…`)
})
