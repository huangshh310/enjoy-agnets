/**
 * xterm 接到本机 PTY：WebGL / 查找 / 外链 / Unicode 11。
 */
import { useEffect, useEffectEvent, useRef, useState } from "react"
import "@xterm/xterm/css/xterm.css"
import { RiFolderLine, RiSearchLine } from "@remixicon/react"
import { useChatStore } from "@renderer/stores/chat-store"
import { useT } from "@renderer/i18n"
import type { TerminalSearchApi } from "./terminal/attach-xterm-addons"
import { TerminalSearchBar } from "./terminal/terminal-search-bar"
import { mountWorkspaceTerminal } from "./terminal/mount-workspace-terminal"
import { useTerminalFindHotkey } from "./terminal/use-terminal-find-hotkey"

export function WorkspaceTerminal({ sessionId }: { sessionId: string }) {
  const t = useT()
  const workspace = useChatStore((state) => state.workspaceName)
  const exitedLabel = useEffectEvent(() => t("chat.terminalExited"))
  const hostRef = useRef<HTMLDivElement | null>(null)
  const paneRef = useRef<HTMLDivElement | null>(null)
  const searchRef = useRef<TerminalSearchApi | null>(null)
  const [findOpen, setFindOpen] = useState(false)
  const [query, setQuery] = useState("")

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    return mountWorkspaceTerminal({
      host,
      sessionId,
      exitedLabel,
      onSearch: (api) => {
        searchRef.current = api
      }
    })
  }, [sessionId])

  function closeFind() {
    setFindOpen(false)
    setQuery("")
    searchRef.current?.focusTerminal()
  }

  useTerminalFindHotkey(paneRef, findOpen, () => setFindOpen(true), closeFind)

  return (
    <div
      ref={paneRef}
      data-terminal-pane
      className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background-primary-default"
    >
      <div className="flex h-8 shrink-0 items-center gap-2 border-b border-separator-border px-3 text-text-secondary">
        {!findOpen ? (
          <>
            <RiFolderLine aria-hidden className="size-3.5 shrink-0" />
            <span className="min-w-0 flex-1 truncate text-caption-1-regular" title={workspace || undefined}>
              {workspace}
            </span>
            <button
              type="button"
              aria-label={t("chat.terminalFindPlaceholder")}
              title={t("chat.terminalFindPlaceholder")}
              onClick={() => setFindOpen(true)}
              className="focus-ring grid size-6 shrink-0 cursor-pointer place-items-center rounded-md hover:bg-background-secondary-hover hover:text-text-primary"
            >
              <RiSearchLine className="size-3.5" aria-hidden />
            </button>
          </>
        ) : null}
        <TerminalSearchBar
          open={findOpen}
          query={query}
          onQuery={setQuery}
          onClose={closeFind}
          searchApi={searchRef.current}
        />
      </div>
      <div
        ref={hostRef}
        title={t("chat.terminalLinkHint")}
        className="min-h-0 flex-1 overflow-hidden bg-background-primary-default px-3 py-1.5 text-text-primary [&_.xterm-underline]:cursor-pointer [&_.xterm-underline]:underline"
        aria-label={t("chat.terminalInput")}
      />
    </div>
  )
}
