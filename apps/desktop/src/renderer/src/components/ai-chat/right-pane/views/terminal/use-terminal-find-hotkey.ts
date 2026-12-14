/**
 * 终端聚焦时 ⌘/Ctrl+F 打开查找；Esc 先关查找，并拦住 Chromium 页内查找。
 */
import { useEffect, useEffectEvent, type RefObject } from "react"
import { isTerminalFindHotkey, isTerminalKeyTarget } from "./terminal-focus"

export function useTerminalFindHotkey(
  paneRef: RefObject<HTMLElement | null>,
  findOpen: boolean,
  onOpen: () => void,
  onClose: () => void
): void {
  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.isComposing || event.defaultPrevented) return
    if (!paneRef.current?.contains(document.activeElement) || !isTerminalKeyTarget(document.activeElement)) return
    const closing = event.key === "Escape" && findOpen
    if (!closing && !isTerminalFindHotkey(event)) return
    event.preventDefault()
    event.stopPropagation()
    if (closing) onClose()
    else onOpen()
  })

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => handleKey(event)
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [])
}
