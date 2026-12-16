import { useLayoutEffect, useRef, type ReactNode } from "react"
import { Dialog, DialogOverlay, DialogPortal, DialogSurface } from "@/components/ui/dialog"
import { cx } from "@/utils/cx"
import { APP_REGION_NO_DRAG_STYLE } from "@renderer/lib/app-region"
import { SETTINGS_DRAWER_Z_CLASS } from "./settings-overlay"

export { DialogTitle as SettingsDrawerTitle } from "@/components/ui/dialog"

/** A modal edge surface with the same focus and layer handling as app dialogs. */
export function SettingsSideDrawer({
  open,
  onClose,
  layer = "base",
  widthClass = "w-[min(32rem,100%)]",
  motion = true,
  children
}: {
  open: boolean
  onClose: () => void
  layer?: "base" | "nested"
  widthClass?: string
  motion?: boolean
  children: ReactNode
}) {
  const opener = useRef<HTMLElement | null>(null)

  useLayoutEffect(() => {
    if (!open) return
    const active = document.activeElement
    opener.current = active instanceof HTMLElement && active !== document.body ? active : null
  }, [open])

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogPortal>
        <div
          className={cx("fixed inset-x-0 bottom-0 top-9 [app-region:no-drag]", SETTINGS_DRAWER_Z_CLASS[layer])}
          data-app-region="no-drag"
          data-settings-drawer="open"
          style={APP_REGION_NO_DRAG_STYLE}
        >
          <DialogOverlay className="absolute z-0 bg-black/35" />
          <DialogSurface
            asChild
            aria-modal="true"
            aria-describedby={undefined}
            onCloseAutoFocus={(event) => {
              event.preventDefault()
              const target = opener.current
              const active = target?.ownerDocument.activeElement
              // A route change or the next drawer can own focus now.
              if (target?.isConnected && !target.closest("[inert], [aria-hidden=true]") &&
                (active === target.ownerDocument.body || active === target)) target.focus({ preventScroll: true })
            }}
          >
            <aside
              data-settings-drawer-surface=""
              className={cx(
                "absolute inset-y-2 right-2 z-10 flex max-w-[calc(100%-1rem)] min-w-0 flex-col overflow-hidden rounded-xl border border-separator-border bg-background-primary-default shadow-card outline-none",
                "[[data-skin=classic]_&]:max-w-full [[data-skin=classic]_&]:inset-y-0 [[data-skin=classic]_&]:right-0 [[data-skin=classic]_&]:rounded-none [[data-skin=classic]_&]:border-y-0 [[data-skin=classic]_&]:border-r-0 [[data-skin=classic]_&]:shadow-none",
                motion && "motion-safe:animate-in motion-safe:slide-in-from-right-4 motion-safe:duration-200",
                widthClass
              )}
            >
              {children}
            </aside>
          </DialogSurface>
        </div>
      </DialogPortal>
    </Dialog>
  )
}
