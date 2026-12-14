/**
 * Composer 顶部分段：探索 | 执行。全引擎常驻。
 * C1 能拦截：两钮都可点，探索 = 宿主只读拦截。
 * C2 不能拦截：整组禁用 + 可见原因，禁止只灰探索、禁止整颗藏掉。
 */
import { canHostInterceptExplore } from "@enjoy-agents/ipc-contract/runtime-capabilities"
import { cx } from "@/utils/cx"
import { useChatStore } from "@renderer/stores/chat-store"
import { useT } from "@renderer/i18n"
import {
  applyComposerSurface,
  surfaceForMode,
  type ComposerSurface
} from "../composer-mode"

export function ExploreExecuteToggle({ className, quiet = false }: { className?: string; quiet?: boolean } = {}) {
  const t = useT()
  const mode = useChatStore((state) => state.mode)
  const runtimeId = useChatStore((state) => state.runtimeId)
  const surface = surfaceForMode(mode)
  const locked = !canHostInterceptExplore(runtimeId)

  function pick(next: ComposerSurface) {
    if (locked) return
    useChatStore.getState().setMode(applyComposerSurface(mode, next))
  }

  return (
    <div className={cx("inline-flex min-w-0 flex-wrap items-center gap-1.5", className)}>
      <SurfaceGroup surface={surface} locked={locked} quiet={quiet} onPick={pick} />
      {locked ? (
        <span
          data-testid="composer-surface-disabled-reason"
          className="max-w-[14rem] text-caption-2-regular text-status-yellow-text"
        >
          {t("chat.surfaceExploreDisabled")}
        </span>
      ) : null}
    </div>
  )
}

function SurfaceGroup({
  surface,
  locked,
  quiet,
  onPick
}: {
  surface: ComposerSurface
  locked: boolean
  quiet: boolean
  onPick: (next: ComposerSurface) => void
}) {
  const t = useT()
  return (
    <div
      role="radiogroup"
      aria-label={t("chat.surfaceSelect")}
      aria-disabled={locked || undefined}
      data-testid="composer-surface-toggle"
      onKeyDown={quiet && !locked ? (event) => {
        const { key } = event
        const next = key === "Home" ? "explore" : key === "End" ? "execute"
          : ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"].includes(key)
            ? surface === "explore" ? "execute" : "explore"
            : null
        if (!next) return
        event.preventDefault()
        onPick(next)
        event.currentTarget.querySelector<HTMLButtonElement>(`[data-testid="composer-surface-${next}"]`)?.focus()
      } : undefined}
      className={cx(
        "inline-flex shrink-0 items-center p-0.5",
        quiet ? "rounded-md bg-background-tertiary-default" : "rounded-full bg-background-tertiary-default/90 ring-1 ring-border-button-default/80",
        locked && "cursor-not-allowed opacity-50"
      )}
    >
      <SurfaceButton
        active={surface === "explore"}
        disabled={locked}
        quiet={quiet}
        variant="explore"
        label={t("chat.surfaceExplore")}
        onClick={() => onPick("explore")}
      />
      <SurfaceButton
        active={surface === "execute"}
        disabled={locked}
        quiet={quiet}
        variant="execute"
        label={t("chat.surfaceExecute")}
        onClick={() => onPick("execute")}
      />
    </div>
  )
}

function SurfaceButton({
  active,
  disabled,
  quiet,
  variant,
  label,
  onClick
}: {
  active: boolean
  disabled?: boolean
  quiet: boolean
  variant: ComposerSurface
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      aria-disabled={disabled || undefined}
      disabled={disabled}
      tabIndex={quiet ? active ? 0 : -1 : undefined}
      data-testid={`composer-surface-${variant}`}
      onClick={onClick}
      className={cx(
        "h-6 px-2.5 text-caption-2-medium transition-colors duration-150 select-none focus-visible:ring-2 focus-visible:ring-border-focus-ring",
        quiet ? "rounded-sm" : "rounded-full",
        quiet && active && "bg-background-primary-default text-text-primary shadow-2xs",
        disabled ? "cursor-not-allowed" : "cursor-pointer",
        !quiet && active && variant === "explore" && "bg-accent-500/15 font-medium text-accent-800 dark:text-accent-300 shadow-2xs",
        !quiet && active && variant === "execute" && "bg-cta font-medium text-cta-foreground shadow-2xs",
        !active && "text-text-unselected",
        !active && !disabled && "hover:text-text-primary"
      )}
    >
      {label}
    </button>
  )
}
