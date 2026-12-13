/**
 * 侧栏动作按钮与折叠文字。
 */
import { type ComponentType, type MouseEvent, type ReactNode } from "react"
import { cx } from "@/utils/cx"

export type SidebarIcon = ComponentType<{
  className?: string
  "aria-hidden"?: boolean | "true" | "false"
}>

export function SidebarAction({
  icon: Icon,
  label,
  onClick,
  collapsed = false,
  active = false,
  compact = false,
  testId
}: {
  icon: SidebarIcon
  label: string
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void
  collapsed?: boolean
  active?: boolean
  compact?: boolean
  testId?: string
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        event.currentTarget.dataset.pointerReturn = ""
      }}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return
        delete event.currentTarget.dataset.pointerReturn
      }}
      onBlur={(event) => {
        delete event.currentTarget.dataset.pointerReturn
      }}
      aria-label={label}
      title={collapsed || compact ? label : undefined}
      aria-current={active ? "page" : undefined}
      className={cx(
        "flex cursor-pointer items-center overflow-hidden rounded-md text-left transition-colors focus-ring",
        "data-[pointer-return]:ring-0 data-[pointer-return]:focus-visible:ring-0",
        active
          ? "bg-background-tertiary-default text-text-primary"
          : "text-text-secondary hover:bg-background-secondary-hover hover:text-text-primary",
        compact
          ? (collapsed ? "size-8 shrink-0 justify-center" : "h-8 shrink-0 gap-1 border border-border-button-default/55 px-1.5")
          : (collapsed ? "w-9 justify-center p-2" : "w-full gap-2 p-2")
      )}
    >
      <Icon
        className={cx(
          "shrink-0 transition-colors",
          compact ? "size-4" : "size-5",
          active ? "text-text-primary" : "text-text-secondary"
        )}
        aria-hidden
      />
      <Collapsible collapsed={collapsed}>
        <span
          className={cx(
            "whitespace-nowrap",
            compact ? "text-caption-1-medium" : "text-body-medium",
            active ? "text-text-primary font-semibold" : "text-text-secondary"
          )}
        >
          {label}
        </span>
      </Collapsible>
    </button>
  )
}

export function Collapsible({
  collapsed,
  children,
  className
}: {
  collapsed: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={cx(
        "flex min-w-0 items-center overflow-hidden transition-[max-width,opacity,filter] duration-300 ease-in-out",
        collapsed ? "max-w-0 opacity-0 blur-[3px]" : "max-w-40 opacity-100 blur-0",
        className
      )}
    >
      {children}
    </span>
  )
}
