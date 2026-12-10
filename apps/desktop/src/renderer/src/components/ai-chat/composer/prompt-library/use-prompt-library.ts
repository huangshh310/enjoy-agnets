/** 提示收藏：读写快照 + 合本会话召回 + 搜滤。 */
import { useEffect, useMemo, useState, useSyncExternalStore } from "react"
import { getIde } from "@renderer/lib/ide"
import { listRecallPrompts } from "@renderer/lib/user-message-text"
import { useChatStore } from "@renderer/stores/chat-store"
import { mergePromptLibraryRows } from "./merge-prompt-library-rows.ts"
import { createPromptLibraryRequests } from "./prompt-library-requests.ts"

export function usePromptLibrary(open: boolean) {
  const messages = useChatStore((s) => s.messages)
  const [query, setQuery] = useState("")
  const [requests] = useState(() =>
    createPromptLibraryRequests({
      read: () => getIde().settings.promptLibrary(),
      save: (input) => getIde().settings.savePromptLibraryEntry(input)
    })
  )
  const snapshot = useSyncExternalStore(requests.subscribe, requests.getSnapshot)

  useEffect(() => {
    if (open) void requests.refresh()
    else setQuery("")
  }, [open, requests])

  const sessionPrompts = useMemo(() => listRecallPrompts(messages), [messages])
  const { starred, recent } = useMemo(
    () => mergePromptLibraryRows({ sessionPrompts, library: snapshot.entries, query }),
    [sessionPrompts, snapshot.entries, query]
  )

  return {
    query,
    setQuery,
    starred,
    recent,
    read: snapshot.read,
    saving: snapshot.saving,
    saveFailed: snapshot.saveFailed,
    toggleStar: requests.toggleStar,
    refresh: requests.refresh
  }
}
