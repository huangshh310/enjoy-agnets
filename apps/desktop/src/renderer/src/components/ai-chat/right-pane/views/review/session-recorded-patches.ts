/** Per-tool history, never a filter over the live workspace diff. */
import { isToolNotExecuted } from "@enjoy-agents/ipc-contract/approval-not-executed"
import type { ThreadMessage } from "../../../../../stores/chat-store.types"

export type RecordedPatch = {
  id: string
  path: string
  patch: string
  additions: number
  deletions: number
}

export function sessionRecordedPatches(messages: readonly ThreadMessage[]): RecordedPatch[] {
  const patches: RecordedPatch[] = []
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i]
    if (message?.role !== "assistant") continue
    const tools = message.tools ?? []
    for (let k = tools.length - 1; k >= 0; k--) {
      const tool = tools[k]
      if (!tool || (tool.name !== "write_file" && tool.name !== "edit_file")) continue
      if (tool.state !== "output-available" || isToolNotExecuted(tool) || tool.errorText) continue
      const r = tool.result
      if (r === null || typeof r !== "object" || Array.isArray(r)) continue
      const { path, diff, additions, deletions, ok, success } = r as Record<string, unknown>
      if (
        ok === false || success === false ||
        typeof path !== "string" || !path.trim() ||
        typeof diff !== "string" || !/^--- [^\r\n]+\r?\n\+\+\+ [^\r\n]+\r?\n@@ /u.test(diff) ||
        !isCount(additions) || !isCount(deletions) || additions + deletions === 0
      ) continue
      patches.push({ id: JSON.stringify([message.id, tool.id, k]), path, patch: diff, additions, deletions })
    }
  }
  return patches
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
}
