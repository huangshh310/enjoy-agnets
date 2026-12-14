/**
 * Context 检查器：仪表盘 / 原始载荷分段。
 */
import type { ReactNode } from "react"
import { RiCodeSSlashLine, RiDashboardLine } from "@remixicon/react"
import { cx } from "@/utils/cx"
import { useT } from "@renderer/i18n"

export type InspectorTabMode = "dashboard" | "raw"

export function InspectorModeToggle({
  tabMode,
  onChange
}: {
  tabMode: InspectorTabMode
  onChange: (mode: InspectorTabMode) => void
}) {
  const t = useT()

  return (
    <div className="inline-flex flex-wrap gap-1 text-caption-1-medium">
      <ModeButton
        active={tabMode === "dashboard"}
        icon={<RiDashboardLine className="size-3.5" aria-hidden />}
        label={t("chat.inspectorDashboard")}
        onClick={() => onChange("dashboard")}
      />
      <ModeButton
        active={tabMode === "raw"}
        icon={<RiCodeSSlashLine className="size-3.5" aria-hidden />}
        label={t("chat.inspectorRaw")}
        onClick={() => onChange("raw")}
      />
    </div>
  )
}

function ModeButton({
  active,
  icon,
  label,
  onClick
}: {
  active: boolean
  icon: ReactNode
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        "focus-ring inline-flex min-h-7 cursor-pointer items-center gap-1.5 rounded-md px-2 transition-colors motion-reduce:transition-none",
        active
          ? "bg-background-secondary-hover text-text-primary"
          : "text-text-secondary hover:bg-background-secondary-default hover:text-text-primary"
      )}
    >
      {icon}
      <span>{label}</span>
    </button>
  )
}
