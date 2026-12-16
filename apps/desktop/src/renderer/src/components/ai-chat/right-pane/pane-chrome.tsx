/**
 * 右栏顶栏：已开标签、+ 再开一项、收起。
 */
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react"
import { RiAddLine, RiArrowDownSLine, RiCloseLine, RiContractRightLine } from "@remixicon/react"
import { QuietIconButton } from "@/components/base/buttons/quiet-icon-button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"
import { cx } from "@/utils/cx"
import { useT } from "@renderer/i18n"
import { useSettingsSnapshot } from "@renderer/hooks/use-settings-snapshot"
import { PANE_FOCUS, getRightPaneTools, toolDef } from "./constants"
import { PaneWidthToggle } from "./pane-width-toggle"
import { revealPaneTab, usePaneTabOverflow } from "./use-pane-tab-overflow"
import type { RightPaneKind, RightPaneTab } from "./right-pane.types"

export function RightPaneChrome({
  tabs,
  activeId,
  onSelect,
  onClose,
  onAdd,
  onCollapse,
  maximized,
  onToggleWidth
}: {
  tabs: RightPaneTab[]
  activeId: string | null
  onSelect: (id: string) => void
  onClose: (tab: RightPaneTab, focused: boolean) => void
  onAdd: (kind: RightPaneKind) => void
  onCollapse: () => void
  maximized: boolean
  onToggleWidth: () => void
}) {
  const t = useT()
  const { data } = useSettingsSnapshot()
  const tools = getRightPaneTools(t, data?.preferences.keybindings ?? [])
  const rail = useRef<HTMLDivElement>(null)
  const hiddenIds = usePaneTabOverflow(rail, tabs)
  const [menuIds, setMenuIds] = useState<string[] | null>(null)
  const selectedFromMenu = useRef<string | null>(null)

  function tabLabel(tab: RightPaneTab, name: string) {
    return tab.ordinal ? t("chat.paneInstanceLabel", { name, n: tab.ordinal }) : name
  }

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const strip = rail.current
    if (!strip) return
    const buttons = Array.from(strip.querySelectorAll<HTMLButtonElement>("button[data-pane-tab-id]"))
    const index = buttons.indexOf(event.currentTarget)
    const last = buttons.length - 1
    const positions: Record<string, number> = {
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last
    }
    const target = buttons[positions[event.key]]
    if (!target?.parentElement) return
    event.preventDefault()
    event.stopPropagation()
    revealPaneTab(strip, target.parentElement)
    target.focus({ preventScroll: true })
  }

  function returnFromMenu(event: Event) {
    const selected = selectedFromMenu.current
    selectedFromMenu.current = null
    setMenuIds(null)
    const strip = rail.current
    const id = selected ?? activeId
    if (!strip || !id || (!selected && hiddenIds.length)) return
    const target = Array.from(strip.querySelectorAll<HTMLButtonElement>("button[data-pane-tab-id]"))
      .find((tab) => tab.dataset.paneTabId === id)
    if (!target?.parentElement || strip.closest("[inert]")) return
    event.preventDefault()
    revealPaneTab(strip, target.parentElement)
    target.focus({ preventScroll: true })
  }
  useLayoutEffect(() => {
    const strip = rail.current
    if (!strip) return
    const pan = (event: WheelEvent) => {
      if (event.ctrlKey || event.shiftKey || event.deltaX || !event.deltaY) return
      const start = strip.scrollLeft
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? strip.clientWidth : 1
      strip.scrollLeft += event.deltaY * unit
      if (strip.scrollLeft !== start) event.preventDefault()
    }
    strip.addEventListener("wheel", pan, { passive: false })
    return () => strip.removeEventListener("wheel", pan)
  }, [])
  useLayoutEffect(() => {
    const strip = rail.current
    const selected = strip?.querySelector<HTMLElement>("[data-pane-tab-active]")
    if (!strip || !selected) return
    revealPaneTab(strip, selected)
    // Focus and selection can differ during manual keyboard navigation. Keep the
    // focused entry visible on resize; never transfer focus from the observer.
    const observer = new ResizeObserver(() => {
      const focused = strip.ownerDocument.activeElement?.closest<HTMLElement>("[data-pane-tab-entry]")
      revealPaneTab(strip, focused && strip.contains(focused) ? focused : selected)
    })
    observer.observe(strip)
    return () => observer.disconnect()
  }, [tabs, activeId])
  return (
    <div className="flex h-12 shrink-0 items-center gap-1 border-b border-separator-border bg-background-secondary-default pl-2 pr-3">
      <div
        ref={rail}
        data-testid="right-pane-tab-strip"
        className="flex h-9 min-w-0 flex-1 items-center gap-0.5 overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
      >
        {tabs.map((tab) => {
          const def = toolDef(tab.kind, t)
          const Icon = def.icon
          const selected = tab.id === activeId
          const label = tabLabel(tab, def.label)
          return (
            <div
              key={tab.id}
              data-pane-tab-entry={tab.id}
              data-pane-tab-active={selected ? "" : undefined}
              className={cx(
                "group flex h-7 max-w-32 shrink-0 items-center gap-0.5 rounded-md pl-1.5 pr-0.5 transition-colors motion-reduce:transition-none",
                selected
                  ? "bg-background-primary-default text-text-primary"
                  : "text-text-secondary hover:bg-background-secondary-hover"
              )}
            >
              <button
                type="button"
                data-pane-tab-id={tab.id}
                aria-current={selected ? "true" : undefined}
                onKeyDown={moveFocus}
                onClick={() => onSelect(tab.id)}
                className={cx("flex min-w-0 cursor-pointer items-center gap-1.5 rounded py-1", PANE_FOCUS)}
              >
                <Icon className="size-3.5 shrink-0" aria-hidden />
                <span className="truncate text-caption-1-medium">{label}</span>
              </button>
              <button
                type="button"
                aria-label={t("chat.closePane", { name: label })}
                onClick={(event) => onClose(tab, event.currentTarget === document.activeElement)}
                className={cx(
                  "grid size-5 shrink-0 cursor-pointer place-items-center rounded text-foreground-icon-secondary hover:bg-background-secondary-hover group-hover:opacity-100 group-focus-within:opacity-100",
                  !selected && "opacity-0",
                  PANE_FOCUS
                )}
              >
                <RiCloseLine className="size-3" aria-hidden />
              </button>
            </div>
          )
        })}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <QuietIconButton icon={RiAddLine} className="shrink-0 rounded-md" aria-label={t("chat.openPane")} data-testid="right-pane-add-tab" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          {tools.map((tool) => {
            const Icon = tool.icon
            return (
              <DropdownMenuItem key={tool.kind} onClick={() => onAdd(tool.kind)}>
                <Icon className="size-4" aria-hidden />
                <span className="flex-1">{tool.label}</span>
                <span className="text-caption-1-semibold text-text-tertiary">{tool.shortcut}</span>
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      <div className="grid size-8 shrink-0 place-items-center">
        {hiddenIds.length || menuIds ? (
          <DropdownMenu onOpenChange={(open) => { if (open) setMenuIds(hiddenIds) }}>
            <DropdownMenuTrigger asChild>
              <QuietIconButton
                icon={RiArrowDownSLine}
                className="shrink-0 rounded-md"
                aria-label={t("chat.hiddenPaneTabs")}
                data-testid="right-pane-hidden-tabs"
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" onCloseAutoFocus={returnFromMenu}>
              {(menuIds ?? hiddenIds).map((id) => {
                const tab = tabs.find((item) => item.id === id)
                if (!tab) return null
                const def = toolDef(tab.kind, t)
                const Icon = def.icon
                return (
                  <DropdownMenuItem key={id} data-hidden-pane-id={id} onSelect={() => {
                    selectedFromMenu.current = id
                    onSelect(id)
                  }}>
                    <Icon className="size-4" aria-hidden />
                    {tabLabel(tab, def.label)}
                  </DropdownMenuItem>
                )
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
      <PaneWidthToggle maximized={maximized} onToggle={onToggleWidth} />
      <QuietIconButton icon={RiContractRightLine} className="shrink-0 rounded-md" aria-label={t("chat.collapsePane")} onClick={onCollapse} />
    </div>
  )
}
