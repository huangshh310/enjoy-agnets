import assert from "node:assert/strict"
import test from "node:test"
import { createWorkspaceLoader } from "./load-workspace-navigation.ts"
import { beginForegroundNavigation } from "./nav-history/nav-history-gate.ts"

type Session = { id: string; title: string }

function holdList() {
  const started = Promise.withResolvers<void>()
  const reply = Promise.withResolvers<Session[]>()
  return {
    started: started.promise,
    take() { started.resolve(); return reply.promise },
    release(id: string) { reply.resolve([{ id, title: id }]) }
  }
}

function setup() {
  const b = holdList()
  const c = holdList()
  const workspace = (id: string) => ({ id, name: id, rootPath: id })
  const drafts: Record<string, string> = { sessionA: "draft A", sessionB: "draft B", sessionC: "draft C" }
  const state = { workspace: "A", tabs: "A", session: "sessionA" as string | null, draft: "draft A", focus: "sessionA", picking: false }
  const foregroundChanges: string[] = []
  const loader = createWorkspaceLoader({
    remember: async () => true,
    disconnect: async () => {},
    reopen: (next) => {
      if (state.workspace !== next.id) {
        if (state.session) drafts[state.session] = state.draft
        Object.assign(state, { session: null, draft: "", focus: "" })
      }
      state.workspace = next.id
    },
    connect: async () => {},
    refresh: async () => {},
    list: (id) => id === "A"
      ? Promise.resolve([{ id: "sessionA", title: "Session A" }])
      : (id === "B" ? b : c).take(),
    activeSession: () => state.session,
    setPicking: (picking) => { state.picking = picking },
    create: async () => { throw new Error("Existing workspace fixture should not create a session") },
    open: async (id, _title, stale) => {
      assert.equal(stale(), false)
      foregroundChanges.push(id)
      Object.assign(state, { session: id, draft: drafts[id], focus: id })
    },
    hydrateTabs: (id) => { state.tabs = id }
  })
  return { b, c, load: (id: string) => loader(workspace(id)), state, foregroundChanges }
}

for (const completion of ["B before C", "B after C"]) {
  test(`A → B → C: ${completion}, only C may restore its tab, draft and focus`, async () => {
    const { b, c, load, state, foregroundChanges } = setup()
    const second = load("B")
    await b.started
    const third = load("C")
    await c.started
    if (completion === "B before C") {
      b.release("sessionB")
      await second
      assert.equal(state.workspace, "C")
      assert.equal(state.tabs, "C")
      assert.equal(state.session, null)
      assert.equal(state.draft, "")
      assert.equal(state.picking, true)
    }
    c.release("sessionC")
    await third
    if (completion === "B after C") {
      b.release("sessionB")
      await second
    }
    assert.deepEqual(foregroundChanges, ["sessionC"])
    assert.deepEqual(state, {
      workspace: "C", tabs: "C", session: "sessionC", draft: "draft C", focus: "sessionC", picking: false
    })
    await load("A")
    assert.equal(state.draft, "draft A")
  })
}

test("a later explicit session navigation invalidates a pending workspace result", async () => {
  const { b, load, state, foregroundChanges } = setup()
  const pending = load("B")
  await b.started
  beginForegroundNavigation()
  b.release("sessionB")
  await pending
  assert.deepEqual(foregroundChanges, [])
  assert.equal(state.picking, false)
})
