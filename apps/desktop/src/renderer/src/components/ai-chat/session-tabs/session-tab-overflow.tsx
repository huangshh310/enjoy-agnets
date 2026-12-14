import { useLayoutEffect, useRef, useState, type RefObject } from "react"
import { RiArrowDownSLine, RiChat3Line, RiEyeLine } from "@remixicon/react"
import { QuietIconButton } from "@/components/base/buttons/quiet-icon-button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useT } from "@renderer/i18n"
import { selectSessionTab } from "@renderer/hooks/session-tabs/session-tabs-actions"

export type SessionOverflowEntry = { id: string; label: string; preview: boolean }

export function SessionTabOverflow({ rail, entries }: {
  rail: RefObject<HTMLDivElement | null>
  entries: SessionOverflowEntry[]
}) {
  const t = useT()
  const hiddenIds = useClippedSessionIds(rail, entries)
  const hidden = entries.filter(({ id }) => hiddenIds.includes(id))
  const [menuEntries, setMenuEntries] = useState<SessionOverflowEntry[] | null>(null)
  const pickedId = useRef<string | null>(null)
  const label = `${t("chat.sessionTabs.label")} · ${t("chat.moreActions")}`

  function closeMenu(event: Event) {
    const id = pickedId.current
    pickedId.current = null
    setMenuEntries(null)
    const strip = rail.current
    if (!strip || strip.closest("[inert]")) return
    const chips = Array.from(strip.querySelectorAll<HTMLElement>("[data-session-id]"))
    const bounds = strip.getBoundingClientRect()
    const chip = id
      ? chips.find((el) => el.dataset.sessionId === id)
      : !chips.some((el) => sessionChipClipped(el, bounds))
        ? chips.find((el) => el.dataset.active === "true") : null
    const button = chip?.querySelector<HTMLButtonElement>('[role="tab"]')
    if (!chip || !button) return
    event.preventDefault()
    revealSessionChip(strip, chip)
    button.focus({ preventScroll: true })
    // 先交还键盘焦点，再走现有会话选择。临时项仍临时，草稿仍由原流程保存。
    if (id && chip.dataset.active !== "true") void selectSessionTab(id)
  }

  return (
    // 菜单显隐不改变被测轨道宽度，否则临界宽度会依赖上一次的布局。
    <div className="grid h-7 w-7 shrink-0 place-items-center">
      {hidden.length || menuEntries ? (
        <DropdownMenu onOpenChange={(open) => { if (open) setMenuEntries(hidden) }}>
          <DropdownMenuTrigger asChild>
            <QuietIconButton
              icon={RiArrowDownSLine}
              aria-label={label}
              title={label}
              data-testid="session-tab-overflow"
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-w-[min(20rem,90vw)]" onCloseAutoFocus={closeMenu}>
            {(menuEntries ?? hidden).map(({ id, label: name, preview }) => {
              const Icon = preview ? RiEyeLine : RiChat3Line
              return (
                <DropdownMenuItem
                  key={id}
                  data-hidden-session-id={id}
                  aria-label={preview ? t("chat.sessionTabs.preview", { name }) : name}
                  onSelect={() => { pickedId.current = id }}
                >
                  <Icon className="size-3.5 shrink-0" aria-hidden />
                  <span className="min-w-0 truncate">{name}</span>
                </DropdownMenuItem>
              )
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  )
}

function useClippedSessionIds(rail: RefObject<HTMLDivElement | null>, entries: SessionOverflowEntry[]) {
  const [hidden, setHidden] = useState<string[]>([])
  useLayoutEffect(() => {
    const strip = rail.current
    if (!strip) return
    const chips = Array.from(strip.querySelectorAll<HTMLElement>("[data-session-id]"))
    let frame = 0
    const measure = () => {
      frame = 0
      const bounds = strip.getBoundingClientRect()
      const next = chips.flatMap((chip) =>
        chip.dataset.sessionId && sessionChipClipped(chip, bounds) ? [chip.dataset.sessionId] : []
      )
      setHidden((old) => old.length === next.length && old.every((id, i) => id === next[i]) ? old : next)
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure) }
    const observer = new ResizeObserver(schedule)
    observer.observe(strip)
    for (const chip of chips) observer.observe(chip)
    strip.addEventListener("scroll", schedule, { passive: true })
    schedule()
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      strip.removeEventListener("scroll", schedule)
    }
  }, [rail, entries])
  return hidden
}

function sessionChipClipped(chip: HTMLElement, bounds: DOMRect) {
  if (!bounds.width) return false
  const { left, right } = chip.getBoundingClientRect()
  return left < bounds.left - 1 || right > bounds.right + 1
}

export function revealSessionChip(strip: HTMLDivElement, chip: HTMLElement) {
  const bounds = strip.getBoundingClientRect()
  if (!bounds.width) return
  const { left, right } = chip.getBoundingClientRect()
  if (left < bounds.left) strip.scrollLeft += left - bounds.left
  else if (right > bounds.right) strip.scrollLeft += right - bounds.right
}
