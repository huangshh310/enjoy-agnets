/** Per-tool history, never a filter over the live workspace diff. */
import { recordedWrite, type RecordedWrite } from "../../../../../lib/recorded-write.ts"
import type { ThreadMessage } from "../../../../../stores/chat-store.types"

export type RecordedPatch = RecordedWrite & { id: string }

export function sessionRecordedPatches(messages: readonly ThreadMessage[]): RecordedPatch[] {
  const patches: RecordedPatch[] = []
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i]
    if (message?.role !== "assistant") continue
    const tools = message.tools ?? []
    for (let k = tools.length - 1; k >= 0; k--) {
      const tool = tools[k]
      if (!tool) continue
      const write = recordedWrite(tool)
      if (write) patches.push({ id: JSON.stringify([message.id, tool.id, k]), ...write })
    }
  }
  return patches
}
