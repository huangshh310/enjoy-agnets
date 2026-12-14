import { useCallback, useLayoutEffect, useRef, useSyncExternalStore } from "react"
import { useThemeSkin } from "./use-theme-skin"

const WIDE_TOOLS_QUERY = "(min-width: 900px) and (min-height: 601px)"
const viewport = () => typeof window !== "undefined" && typeof window.matchMedia === "function"
  ? window.matchMedia(WIDE_TOOLS_QUERY)
  : null
const isWide = () => viewport()?.matches ?? false
const serverIsWide = () => false

/** 断点换位会卸载弹层，只在旧选择器确实持有焦点时交还到新入口。 */
export function useWideWorkspaceTools(canMove: boolean): boolean {
  const classic = useThemeSkin() === "classic"
  const pending = useRef<{ kind: "branch" | "project"; wide: boolean; previous: Element } | null>(null)
  const subscribe = useCallback((listener: () => void) => {
    const media = viewport()
    const onChange = (event: MediaQueryListEvent) => {
      const previous = document.activeElement
      const kind = previous?.closest("[data-workspace-picker]")?.getAttribute("data-workspace-picker")
      pending.current = previous && (kind === "branch" || kind === "project")
        ? { kind, wide: event.matches, previous }
        : null
      listener()
    }
    media?.addEventListener?.("change", onChange)
    return () => media?.removeEventListener?.("change", onChange)
  }, [])
  const wide = useSyncExternalStore(subscribe, isWide, serverIsWide)
  const above = classic && canMove && wide
  useLayoutEffect(() => {
    const restore = pending.current
    pending.current = null
    if (!restore || !classic || !canMove || restore.wide !== wide || restore.previous.isConnected) return
    if (document.activeElement !== document.body) return
    document.querySelector<HTMLButtonElement>(`button[data-workspace-picker="${restore.kind}"]`)
      ?.focus({ preventScroll: true })
  }, [above, canMove, classic, wide])
  return above
}
