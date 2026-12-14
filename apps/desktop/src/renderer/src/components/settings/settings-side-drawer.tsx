/**
 * 设置侧边抽屉：portal 到 body，避免被上级 overflow / transform 裁切。
 * nested 叠在另一只抽屉上（供应商 CRUD 已回到 `#/settings/providers`，不再从智能体抽屉叠新建）。
 */
import { useEffect, useRef, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { cx } from "@/utils/cx"
import { APP_REGION_NO_DRAG_STYLE } from "@renderer/lib/app-region"
import { isAppDialogOpen, markDrawerEscapeHandled, shouldCloseDrawerOnEscape } from "./settings-drawer-close"
import { SETTINGS_DRAWER_Z_CLASS } from "./settings-overlay"

export function SettingsSideDrawer({
  open,
  onClose,
  labelledBy,
  closeLabel,
  layer = "base",
  widthClass = "w-[min(32rem,calc(100vw-1.5rem))]",
  motion = true,
  children
}: {
  open: boolean
  onClose: () => void
  labelledBy: string
  closeLabel: string
  layer?: "base" | "nested"
  widthClass?: string
  /** 向导添加表单关掉滑入，避免首帧裁切右侧、底栏按钮跳位。 */
  motion?: boolean
  children: ReactNode
}) {
  const nested = layer === "nested"
  const panelRef = useRef<HTMLElement>(null)

  // #173：键盘打开后焦点进入抽屉（否则停在触发按钮 / 遮罩外）。
  useEffect(() => {
    if (!open) return
    const panel = panelRef.current
    if (!panel) return
    const frame = requestAnimationFrame(() => {
      const alreadyInside = panel.contains(document.activeElement)
      if (alreadyInside) return
      const target =
        panel.querySelector<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) ?? panel
      target.focus()
    })
    return () => cancelAnimationFrame(frame)
  }, [open])

  useEffect(() => {
    if (!open) return
    function onKeyDown(event: KeyboardEvent) {
      if (!shouldCloseDrawerOnEscape(event)) return
      if (isAppDialogOpen()) return
      markDrawerEscapeHandled(event)
      onClose()
    }
    window.addEventListener("keydown", onKeyDown, true)
    return () => window.removeEventListener("keydown", onKeyDown, true)
  }, [open, onClose, nested])

  if (!open || typeof document === "undefined") return null

  return createPortal(
    <div
      className={cx(
        "fixed inset-x-0 bottom-0 top-9 [app-region:no-drag]",
        nested ? SETTINGS_DRAWER_Z_CLASS.nested : SETTINGS_DRAWER_Z_CLASS.base
      )}
      data-app-region="no-drag"
      data-settings-drawer="open"
      style={APP_REGION_NO_DRAG_STYLE}
    >
      <button
        type="button"
        onClick={onClose}
        className={cx(
          "absolute inset-0 cursor-pointer bg-black/40 backdrop-blur-xs",
          motion && "animate-in fade-in duration-200"
        )}
        aria-label={closeLabel}
      />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={cx(
          "absolute inset-y-3 right-3 z-10 flex min-w-0 flex-col overflow-hidden rounded-3xl border border-separator-border/80 bg-background-primary-default shadow-card [[data-skin=classic]_&]:inset-y-0 [[data-skin=classic]_&]:right-0 [[data-skin=classic]_&]:rounded-none [[data-skin=classic]_&]:shadow-none",
          motion && "animate-in slide-in-from-right duration-250",
          widthClass
        )}
      >
        {children}
      </aside>
    </div>,
    document.body
  )
}
