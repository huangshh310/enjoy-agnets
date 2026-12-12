/** Shared by Review and transcript paint reuse: compare only the write evidence that Review can display. */
import { isToolNotExecuted, type NotExecutedTool } from "@enjoy-agents/ipc-contract/approval-not-executed"

export type RecordedWrite = {
  path: string
  patch: string
  additions: number
  deletions: number
}

export function recordedWrite(tool: NotExecutedTool & { name?: string }): RecordedWrite | undefined {
  if (tool.name !== "write_file" && tool.name !== "edit_file") return undefined
  if (tool.state !== "output-available" || isToolNotExecuted(tool) || tool.errorText) return undefined
  const r = tool.result
  if (r === null || typeof r !== "object" || Array.isArray(r)) return undefined
  const { path, diff, additions, deletions, ok, success } = r as Record<string, unknown>
  if (
    ok === false || success === false ||
    typeof path !== "string" || !path.trim() ||
    typeof diff !== "string" || !/^--- [^\r\n]+\r?\n\+\+\+ [^\r\n]+\r?\n@@ /u.test(diff) ||
    !isCount(additions) || !isCount(deletions) || additions + deletions === 0
  ) return undefined
  return { path, patch: diff, additions, deletions }
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
}
