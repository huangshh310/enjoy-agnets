/** 收藏读写共用一条通道：拒绝重复操作，失败不覆盖最后一次成功快照。 */
import type { PromptLibraryEntry, SavePromptLibraryEntryInput } from "@enjoy-agents/ipc-contract"
import type { PromptLibraryRow } from "./prompt-library-types.ts"

type LibrarySnapshot = {
  entries: PromptLibraryEntry[]
  read: "idle" | "loading" | "ready" | "error"
  saving: boolean
  saveFailed: boolean
}

type LibraryBridge = {
  read(): Promise<unknown>
  save(input: SavePromptLibraryEntryInput): Promise<unknown>
}

function requireEntries(value: unknown): PromptLibraryEntry[] {
  if (!Array.isArray(value)) throw new Error("Invalid prompt library response")
  return value as PromptLibraryEntry[]
}

export function createPromptLibraryRequests(bridge: LibraryBridge) {
  let snapshot: LibrarySnapshot = { entries: [], read: "idle", saving: false, saveFailed: false }
  const subscribers = new Set<() => void>()
  const update = (change: Partial<LibrarySnapshot>) => {
    snapshot = { ...snapshot, ...change }
    for (const listener of subscribers) listener()
  }
  const busy = () => snapshot.read === "loading" || snapshot.saving

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      subscribers.add(listener)
      return () => subscribers.delete(listener)
    },
    async refresh() {
      if (busy()) return
      update({ read: "loading" })
      try {
        update({ entries: requireEntries(await bridge.read()), read: "ready" })
      } catch {
        update({ read: "error" })
      }
    },
    async toggleStar(row: PromptLibraryRow) {
      if (busy()) return
      update({ saving: true, saveFailed: false })
      try {
        const entries = requireEntries(
          await bridge.save({
            id: row.source === "library" ? row.id : undefined,
            text: row.text,
            starred: !row.starred
          })
        )
        update({ entries, read: "ready", saving: false })
      } catch {
        update({ saving: false, saveFailed: true })
      }
    }
  }
}
