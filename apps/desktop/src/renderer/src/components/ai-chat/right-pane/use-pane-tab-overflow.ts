import { useLayoutEffect, useState, type RefObject } from "react"
import type { RightPaneTab } from "./right-pane.types"

/** 仅列出滚动区真正裁掉的标签；相同工具的不同实例按 ID 区分。 */
export function usePaneTabOverflow(
  rail: RefObject<HTMLDivElement | null>,
  tabs: RightPaneTab[]
): string[] {
  const [hiddenIds, setHiddenIds] = useState<string[]>([])
  useLayoutEffect(() => {
    const strip = rail.current
    if (!strip) return
    const items = Array.from(strip.querySelectorAll<HTMLElement>("[data-pane-tab-entry]"))
    let frame = 0
    const measure = () => {
      frame = 0
      const bounds = strip.getBoundingClientRect()
      const next = bounds.width
        ? items.flatMap((item) => {
            const box = item.getBoundingClientRect()
            const id = item.dataset.paneTabEntry
            return id && (box.left < bounds.left - 1 || box.right > bounds.right + 1) ? [id] : []
          })
        : []
      setHiddenIds((old) => old.length === next.length && old.every((id, i) => id === next[i]) ? old : next)
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure) }
    const observer = new ResizeObserver(schedule)
    observer.observe(strip)
    items.forEach((item) => observer.observe(item))
    strip.addEventListener("scroll", schedule, { passive: true })
    schedule()
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      strip.removeEventListener("scroll", schedule)
    }
  }, [rail, tabs])
  return hiddenIds
}

export function revealPaneTab(strip: HTMLDivElement, item: HTMLElement) {
  const bounds = strip.getBoundingClientRect()
  if (!bounds.width) return
  const box = item.getBoundingClientRect()
  if (box.left < bounds.left) strip.scrollLeft += box.left - bounds.left
  else if (box.right > bounds.right) strip.scrollLeft += box.right - bounds.right
}
