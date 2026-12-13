/**
 * 轨道图标按钮。Inbox 可行动计数用数字徽标，不用脉冲假活。
 */
import { cx } from "@/utils/cx"
import type { ActivityIcon } from "./module-registry"

export function RailButton({
  id,
  active,
  label,
  icon: Icon,
  pulse,
  count,
  onClick
}: {
  id?: string
  active: boolean
  label: string
  icon: ActivityIcon
  pulse?: boolean
  count?: number
  onClick: () => void
}) {
  const badge = count && count > 0 ? (count > 99 ? "99+" : String(count)) : null
  return (
    <button
      type="button"
      data-testid={id ? `rail-${id}` : undefined}
      title={label}
      aria-label={badge ? `${label} ${badge}` : label}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={cx(
        "group relative flex size-8 cursor-pointer items-center justify-center rounded-lg transition-colors focus-ring",
        active
          ? "bg-background-tertiary-default text-text-primary"
          : "text-text-secondary hover:bg-background-secondary-hover hover:text-text-primary"
      )}
    >
      <Icon
        className={cx(
          "size-4.5 transition-colors",
          active ? "text-text-primary" : "text-text-secondary"
        )}
        aria-hidden
      />
      {badge ? (
        <span className="absolute -right-0.5 -top-0.5 min-w-3.5 rounded-full bg-background-tertiary-error px-1 text-center font-mono text-caption-2-regular leading-4 text-text-error-primary">
          {badge}
        </span>
      ) : null}
      {!badge && pulse ? (
        <span className="absolute right-1.5 top-1.5 flex size-2" aria-hidden>
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent-400 opacity-75" />
          <span className="relative inline-flex size-2 rounded-full bg-accent-500" />
        </span>
      ) : null}
    </button>
  )
}
