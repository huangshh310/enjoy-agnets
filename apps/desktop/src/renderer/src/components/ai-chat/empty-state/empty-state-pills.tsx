/**
 * 空态示例任务：输入框下方的轻量命令，点击填入 Composer。
 * CU 就绪且名单有真实应用时才多一枚 @{应用}，绝不虚构。
 */
import { RiWindowLine } from "@remixicon/react"
import { cx } from "@/utils/cx"
import { useT } from "@renderer/i18n"
import { useDesktopMentionApps } from "../composer/mentions/desktop/use-desktop-mention-apps.ts"
import { desktopEmptyStateExample } from "./desktop-empty-example.ts"
import { getIntentCards } from "./empty-state-constants"
import type { EmptyStateIntentItem } from "./empty-state.types"

interface EmptyStatePillsProps {
  onSelectPrompt: (prompt: string) => void
  className?: string
}

export function EmptyStatePills({ onSelectPrompt, className }: EmptyStatePillsProps) {
  const t = useT()
  const intentCards = getIntentCards(t)
  const desktopExample = desktopEmptyStateExample(useDesktopMentionApps())

  return (
    <div data-testid="empty-start-suggestions" className={cx("flex w-full max-w-3xl flex-col px-6 py-0.5", className)}>
      <p className="sr-only">{t("chat.emptySamples")}</p>
      <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5">
        {intentCards.map((item: EmptyStateIntentItem) => (
          <SamplePill
            key={item.id}
            label={item.shortTitle || item.title}
            title={item.description}
            onSelect={() => onSelectPrompt(item.prompt)}
            icon={item.icon}
          />
        ))}
        {desktopExample ? (
          <SamplePill
            testId="empty-state-desktop-pill"
            label={t("chat.intentDesktopShort", { app: desktopExample.displayName })}
            title={t("chat.intentDesktopDesc")}
            onSelect={() => onSelectPrompt(t("chat.intentDesktopPrompt", { app: desktopExample.displayName }))}
            icon={RiWindowLine}
            accent
          />
        ) : null}
      </div>
    </div>
  )
}

function SamplePill({
  label,
  title,
  onSelect,
  icon: Icon,
  accent,
  testId
}: {
  label: string
  title: string
  onSelect: () => void
  icon: EmptyStateIntentItem["icon"]
  accent?: boolean
  testId?: string
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onSelect}
      title={title}
      className={cx(
        "inline-flex min-h-7 min-w-0 max-w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-caption-1-medium",
        "transition-colors duration-200 active:scale-[0.98]",
        "outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring",
        accent
          ? "text-text-primary hover:bg-background-secondary-hover"
          : "text-text-secondary hover:bg-background-secondary-hover hover:text-text-primary"
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate">{label}</span>
    </button>
  )
}
