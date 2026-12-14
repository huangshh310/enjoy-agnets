/**
 * 空态保留一个开始动作；项目只作轻量上下文。矮窗只留主标题。
 */
import { RiFolderLine, RiGitBranchLine } from "@remixicon/react"
import { AppMark } from "@renderer/components/brand/app-mark"
import { cx } from "@/utils/cx"
import { expandInspector } from "@renderer/components/ai-chat/right-pane/open-pane"
import { useT } from "@renderer/i18n"
import { useSessionTabsEmptyCopy } from "@renderer/components/ai-chat/session-tabs/session-tab-empty-state"

interface EmptyStateHeaderProps {
  sessionTitle?: string
  workspaceName?: string
  workspaceRootLabel?: string
  changesCount?: number
  className?: string
}

export function EmptyStateHeader({
  workspaceName,
  workspaceRootLabel,
  className
}: EmptyStateHeaderProps) {
  const t = useT()
  const tabsEmpty = useSessionTabsEmptyCopy()
  const place = workspaceName || workspaceRootLabel
  const title = tabsEmpty ?? t("chat.emptyAskFallback")

  return (
    <div data-testid="empty-session-heading" className={cx("my-auto min-w-0 max-w-full text-center select-none", className)}>
      <span className="empty-landing-mark mx-auto mb-3 hidden size-14 place-items-center rounded-xl" aria-hidden>
        <AppMark size={40} />
      </span>
      <h1 className="line-clamp-2 text-title-3-medium text-text-primary [overflow-wrap:anywhere]" title={title}>
        {title}
      </h1>
      {!tabsEmpty && place ? (
        <p
          className="empty-landing-project mx-auto mt-2 hidden max-w-full items-center justify-center gap-1.5 text-caption-1-medium text-text-secondary [@media(min-height:601px)]:flex"
          title={place}
        >
          <RiFolderLine className="size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 truncate">{place}</span>
        </p>
      ) : null}
      {!tabsEmpty ? (
        <p className="empty-landing-hint mx-auto mt-1.5 hidden max-w-xs text-caption-1-regular text-text-secondary [@media(min-height:601px)]:block">
          {t("chat.emptyStartHint")}
        </p>
      ) : null}
    </div>
  )
}

/** 改动芯片：点开 Inspector。给元数据条用。 */
export function EmptyStateChangesChip({ count }: { count: number }) {
  const t = useT()
  if (count <= 0) return null
  return (
    <button
      type="button"
      onClick={() => expandInspector()}
      className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-caption-2-medium text-text-secondary outline-none hover:bg-background-secondary-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
    >
      <RiGitBranchLine className="size-3 text-accent-500" aria-hidden />
      {t("chat.emptyChangesChip", { count })}
    </button>
  )
}
