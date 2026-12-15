/**
 * 账本行分类与人话字段。命令只留一行摘要，stdout 另字段。
 */
import type { ThreadToolCall } from "@enjoy-agents/ipc-contract"
import { isToolNotExecuted } from "@enjoy-agents/ipc-contract/approval-not-executed"
import { asRecord } from "../../../lib/record.ts"
import { displayBaseName } from "../thread/sources/source-path.ts"
import {
  isBashTool,
  isEditTool,
  isReadTool,
  isSearchTool,
  isTodoWriteName
} from "../thread/thinking/agent-step-kind.ts"
import { extractCommandString, extractShellCommand, extractToolPath } from "../thread/thinking/extract-step-fields.ts"
import { LEDGER_ERROR_NO_RESULT_KEY, ledgerErrorCopyKey } from "./ledger-error-copy.ts"
import { desktopActFailureKind } from "../thread/desktop-act-failed-copy.ts"
import type { CommandOutcome, LedgerGroupKind, RunLedgerEntry, RunLedgerKind } from "./run-ledger.types"

const FILE_SOURCE_NAMES =
  /^(read_file|read|open_file|glob|grep|repo_outline|list_dir|write_file|write|edit_file|edit|apply_patch|str_replace)$/

export function isLedgerFileSourceName(name: string): boolean {
  return FILE_SOURCE_NAMES.test(name.trim().toLowerCase().replace(/[\s-]/g, "_"))
}

/** 只有带 path 的读/改/错行才开「本轮来源」。命令只原地展开输出，不弹空 sheet。 */
export function ledgerOpensSources(entry: RunLedgerEntry): boolean {
  if (entry.kind === "usage" || entry.kind === "command") return false
  return Boolean(entry.path?.trim())
}

export function ledgerGroupDefaultOpen(kind: LedgerGroupKind): boolean {
  return kind === "edit" || kind === "error"
}

export function entryFromTool(tool: ThreadToolCall): RunLedgerEntry | null {
  const kind = kindFromTool(tool)
  if (!kind) return null
  const failed = toolFailed(tool)
  const path = toolPath(tool)
  const fileName = path ? displayBaseName(path) : undefined
  if (kind === "command") {
    // 命令不吃 result 里的 path，避免测试输出把 cwd / 失败文件误当成来源。
    const commandPath = extractToolPath(asRecord(tool.args), tool.name)
    return commandEntry(tool, failed, commandPath, commandPath ? displayBaseName(commandPath) : undefined)
  }
  return {
    id: `ledger:${tool.id}`,
    kind,
    title: fileName || tool.name,
    fileName,
    path: path || undefined,
    pathHint: path ? pathHint(path) : undefined,
    detail: kind === "error" ? ledgerErrorDetail(tool) : undefined,
    sourceChipId: path ? `file:${path}` : undefined,
    failed
  }
}

function kindFromTool(tool: ThreadToolCall): RunLedgerKind | null {
  const name = normalizeToolName(tool.name)
  if (isTodoWriteName(name)) return null
  const args = asRecord(tool.args)
  const result = asRecord(tool.result)
  const shell = extractShellCommand(tool)
  const path = toolPath(tool)
  const editing = Boolean(path) && isEditTool(name, args, result)
  // 真 shell 才进命令组。带 path 的写入即使叫 bash/command 也算改文件。
  if (isCommandLike(name, shell) && !editing) return "command"
  if (toolFailed(tool)) return "error"
  if (editing) return "edit"
  if (isSearchTool(tool, name) && path) return "read"
  if (isReadTool(name, args, tool.name) && path) return "read"
  return null
}

function commandEntry(
  tool: ThreadToolCall,
  failed: boolean,
  path: string,
  fileName?: string
): RunLedgerEntry {
  const outcome = commandOutcome(tool, failed)
  return {
    id: `ledger:${tool.id}`,
    kind: "command",
    title: commandSummary(tool),
    toolLabel: commandToolLabel(tool.name),
    fileName,
    path: path || undefined,
    pathHint: path ? pathHint(path) : undefined,
    commandOutcome: outcome,
    output: outcome === "succeeded" || outcome === "failed" ? readCommandOutput(tool.result) : undefined,
    sourceChipId: path ? `file:${path}` : undefined,
    failed: outcome === "failed"
  }
}

function commandOutcome(tool: ThreadToolCall, failed: boolean): CommandOutcome {
  if (isToolNotExecuted(tool)) return "not-executed"
  // Historical hydration closes an unfinished command with a sentinel, not an exit result.
  if (
    tool.state === "output-error" && tool.result == null &&
    ledgerErrorCopyKey(tool.errorText ?? "") === LEDGER_ERROR_NO_RESULT_KEY
  ) return "awaiting-result"
  if (failed) return "failed"
  if (tool.state === "output-available") return "succeeded"
  if (tool.state === "approval-requested") return "awaiting-approval"
  return "awaiting-result"
}

function isCommandLike(name: string, shell?: string): boolean {
  if (name.startsWith("git_")) return true
  return isBashTool(name, shell)
}

function toolFailed(tool: ThreadToolCall): boolean {
  if (isToolNotExecuted(tool) || tool.state === "output-denied") return false
  if (tool.state === "output-error") return true
  if (tool.errorText?.trim()) return true
  const exit = asRecord(tool.result).exitCode
  return typeof exit === "number" && exit !== 0
}

function toolPath(tool: ThreadToolCall): string {
  return extractToolPath(asRecord(tool.args), tool.name, asRecord(tool.result))
}

function commandToolLabel(name: string): string {
  const n = normalizeToolName(name)
  if (n.startsWith("git")) return "git"
  if (/^(bash|sh|shell|terminal|code_mode|command|cmd)$/.test(n)) return "bash"
  return n.replaceAll("_", " ")
}

function commandSummary(tool: ThreadToolCall): string {
  const name = normalizeToolName(tool.name)
  if (name.startsWith("git_")) return name.replace(/^git_/, "").replaceAll("_", " ")
  const raw = extractShellCommand(tool) ?? extractCommandString(tool)
  if (!raw?.trim()) return name.replaceAll("_", " ")
  const first = raw.replace(/^\$\s*/, "").split("\n")[0]?.trim() ?? ""
  return first.length > 42 ? `${first.slice(0, 40)}…` : first
}

function readCommandOutput(result: unknown): string | undefined {
  const rec = asRecord(result)
  for (const key of ["displayStdout", "stdout", "output", "text", "displayStderr", "stderr"] as const) {
    const value = rec[key]
    if (typeof value === "string" && value.trim()) return value.trim()
  }
  return undefined
}

function pathHint(path: string): string | undefined {
  const parts = path.replaceAll("\\", "/").split("/").filter(Boolean)
  if (parts.length <= 1) return undefined
  return `${parts.slice(0, -1).join("/")}/…`
}

function ledgerErrorDetail(tool: ThreadToolCall): string | undefined {
  if (desktopActFailureKind(tool) || desktopActFailureKind(tool.errorText)) return undefined
  return firstLine(tool.errorText)
}

function firstLine(text?: string): string | undefined {
  const line = text?.trim().split("\n")[0]?.trim()
  if (!line) return undefined
  return line.length > 42 ? `${line.slice(0, 40)}…` : line
}

function normalizeToolName(name: string): string {
  return name.trim().toLowerCase().replace(/[\s-]/g, "_")
}
