import { useLayoutEffect, useRef, useState } from "react"
import { useThemeSkin } from "./use-theme-skin"

const WIDE_TOOLS_QUERY = "(min-width: 900px) and (min-height: 601px)"
const viewport = () => typeof window !== "undefined" && typeof window.matchMedia === "function"
  ? window.matchMedia(WIDE_TOOLS_QUERY)
  : null

/** 先记焦点再提交断点：其他 resize 订阅触发重渲染时不能提前卸载弹层。 */
export function useWideWorkspaceTools(canMove: boolean): boolean {
  const classic = useThemeSkin() === "classic"
  const [wide, setWide] = useState(() => viewport()?.matches ?? false)
  const pending = useRef<{ kind: "branch" | "project"; wide: boolean; previous: Element } | null>(null)
  useLayoutEffect(() => {
    const media = viewport()
    if (!media) return
    const onChange = (event: MediaQueryListEvent) => {
      const previous = document.activeElement
      const kind = previous?.closest("[data-workspace-picker]")?.getAttribute("data-workspace-picker")
      pending.current = previous && (kind === "branch" || kind === "project")
        ? { kind, wide: event.matches, previous }
        : null
      setWide(event.matches)
    }
    media.addEventListener?.("change", onChange)
    setWide(media.matches)
    return () => media.removeEventListener?.("change", onChange)
  }, [])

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
