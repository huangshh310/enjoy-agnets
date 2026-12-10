/**
 * 右栏工具目录：与 Codex 桌面端「先选再开」一致。
 */
import {
  RiCodeBlock,
  RiDashboardLine,
  RiFileList2Line,
  RiGlobalLine,
  RiComputerLine,
  RiTerminalBoxLine
} from "@remixicon/react"
import { resolveKeybindings, type KeybindingCommand, type KeybindingRule } from "@enjoy-agents/ipc-contract"
import { chordGlyphs } from "@renderer/components/settings/keybindings/keybinding-format"
import { RIGHT_PANE_KINDS, type RightPaneKind } from "./right-pane.types"
import type { TranslateFn } from "@renderer/i18n"


export type RightPaneToolDef = {
  kind: RightPaneKind
  label: string
  hint: string
  shortcut: string
  icon: typeof RiCodeBlock
}

const PANE_COMMAND: Record<RightPaneKind, KeybindingCommand> = {
  context: "pane.context",
  review: "pane.review",
  terminal: "pane.terminal",
  browser: "pane.browser",
  desktop: "pane.desktop",
  files: "pane.files"
}

const PANE_TOOL_DEFS = {
  context: { icon: RiDashboardLine, label: "chat.paneContext", hint: "chat.paneContextHint" },
  review: { icon: RiCodeBlock, label: "chat.paneReview", hint: "chat.paneReviewHint" },
  terminal: { icon: RiTerminalBoxLine, label: "chat.paneTerminal", hint: "chat.paneTerminalHint" },
  browser: { icon: RiGlobalLine, label: "chat.paneBrowser", hint: "chat.paneBrowserHint" },
  desktop: { icon: RiComputerLine, label: "chat.paneDesktop", hint: "chat.paneDesktopHint" },
  files: { icon: RiFileList2Line, label: "chat.paneFiles", hint: "chat.paneFilesHint" }
} satisfies Record<RightPaneKind, { icon: RightPaneToolDef["icon"]; label: Parameters<TranslateFn>[0]; hint: Parameters<TranslateFn>[0] }>

/** 右栏上的按键提示跟解析结果走，改了设置页这里一起变。 */
export function getRightPaneTools(t: TranslateFn, userRules: readonly KeybindingRule[] = []): RightPaneToolDef[] {
  const resolved = resolveKeybindings(userRules)
  return RIGHT_PANE_KINDS.map((kind) => {
    const { icon, label, hint } = PANE_TOOL_DEFS[kind]
    return {
      kind,
      shortcut: paneChordLabel(resolved, PANE_COMMAND[kind]),
      icon,
      label: t(label),
      hint: t(hint)
    }
  })
}

function paneChordLabel(
  resolved: ReturnType<typeof resolveKeybindings>,
  command: KeybindingCommand
): string {
  const hit = resolved.find((rule) => rule.command === command && rule.key !== "unassigned")
  return hit ? chordGlyphs(hit.key).join("+") : ""
}

export function toolDef(kind: RightPaneKind, t: TranslateFn): RightPaneToolDef {
  const tools = getRightPaneTools(t)
  return tools.find((item) => item.kind === kind) ?? tools[0]!
}

export const PANE_FOCUS = "focus-ring"
