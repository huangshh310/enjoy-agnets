/**
 * 侧栏会话行：左侧 Agent 标、旗标与工作流状态徽章。等你（审批）优先于运行灯；右侧操作菜单。
 */
import { RiBookmarkFill } from "@remixicon/react"
import { LoadingStateGlyph } from "@/components/ai-elements/loading-state"
import { cx } from "@/utils/cx"
import { SessionAgentMark } from "@renderer/components/ai-chat/sidebar/session-agent-mark"
import { AttachedPrChip } from "@renderer/components/ai-chat/pr-flow"
import { SessionRowMenu } from "./session-row-menu"
import { getWorkflowStatusMeta } from "./session-workflow"
import { WorkflowStatusGlyph } from "./workflow-status-glyph"
import { useT } from "@renderer/i18n"
import { isApplePlatform } from "@renderer/components/settings/keybindings/keybinding-format"
import { displaySessionTitle } from "@renderer/lib/session-title"
import type { SidebarSessionRowProps } from "./sidebar-session-row.types"
import { useSessionActivity } from "./use-session-activity"
import { SESSION_TIME_COL_CLASS } from "@renderer/components/app-shell/constants"

export function SidebarSessionRow({
  sessionId,
  name,
  active,
  updatedAt,
  formatTime,
  onSelect,
  onArchive,
  flagged = false,
  workflowStatus = null,
  changesSummary = null,
  className,
  showTimestamp = true,
  nameClassName = "text-caption-2-medium",
  surface = "tree"
}: SidebarSessionRowProps) {
  const t = useT()
  const activity = useSessionActivity(sessionId)
  const statusMeta = getWorkflowStatusMeta(workflowStatus)
  const label = displaySessionTitle(name, t("chat.newAgent"))
  const time = Number.isFinite(updatedAt) && updatedAt > 0 ? formatTime(updatedAt) : ""
  const tabHint = t("chat.workbenchOpenTabHint", { mod: isApplePlatform() ? "⌘" : "Ctrl" })
  const rowTitle = [label, time, tabHint].filter(Boolean).join(" · ")

  return (
    <div
      data-testid="sidebar-session-row"
      data-session-id={sessionId}
      data-session-name={name}
      data-session-surface={surface}
      data-active={active ? "true" : "false"}
      className={cx(
        "group/session relative flex h-7 w-full min-w-0 items-center rounded-md",
        active
          ? "bg-background-tertiary-default text-text-primary"
          : "text-text-secondary hover:bg-background-secondary-hover hover:text-text-primary",
        className
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        title={rowTitle}
        aria-current={active ? "true" : undefined}
        className={cx(
          "relative flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 overflow-hidden rounded-md px-1.5 py-0.5 text-left focus-ring focus-visible:z-10 focus-visible:ring-inset focus-visible:ring-offset-0",
          // 菜单钮叠在时间位置上，不占位；悬停/聚焦时右侧让出菜单钮的宽度（luna z151-2）。
          "group-hover/session:pr-7 group-focus-within/session:pr-7 group-has-[[data-state=open]]/session:pr-7"
        )}
      >
        <span className={cx("shrink-0", !active && "grayscale group-hover/session:grayscale-0 group-focus-within/session:grayscale-0")}>
          <SessionAgentMark sessionId={sessionId} size={13} />
        </span>
        <SessionRowIdentity label={label} nameClassName={nameClassName} />
        {flagged ? (
          <span title={t("chat.workbenchFlagged")} className="flex shrink-0 items-center">
            <RiBookmarkFill aria-hidden className="size-3 text-accent-600 dark:text-accent-400" />
            <span className="sr-only">{t("chat.workbenchFlagged")}</span>
          </span>
        ) : null}
        {statusMeta ? <WorkflowStatusGlyph status={statusMeta.status} className={statusMeta.colorClass} /> : null}
        <AttachedPrChip sessionId={sessionId} compact className="max-w-16" />
        {changesSummary && (changesSummary.additions > 0 || changesSummary.deletions > 0) ? (
          <span
            title={t("chat.workbenchSessionChanges")}
            className="flex shrink-0 items-center gap-0.5 font-mono text-caption-2-regular tabular-nums"
          >
            {changesSummary.additions > 0 ? (
              <span className="text-state-success-text">+{changesSummary.additions}</span>
            ) : null}
            {changesSummary.deletions > 0 ? (
              <span className="text-text-error-primary">-{changesSummary.deletions}</span>
            ) : null}
          </span>
        ) : null}
        <SessionRowMeta
          running={activity.running}
          waitingLabel={activity.waitingReview ? t("chat.workbenchWaiting") : null}
          runningLabel={t("chat.workbenchRunning")}
          failedLabel={activity.failed ? t("attention.kind.error") : null}
          time={showTimestamp ? time : ""}
        />
      </button>
      <SessionRowMenu
        sessionId={sessionId}
        flagged={flagged}
        workflowStatus={workflowStatus}
        onArchive={onArchive}
        className="absolute right-1 top-1/2 -translate-y-1/2"
      />
    </div>
  )
}

/** 主行只写会话题。引擎身份走左侧 SessionAgentMark，不要把品牌/供应商名当会话名。 */
function SessionRowIdentity({
  label,
  nameClassName
}: {
  label: string
  nameClassName?: string
}) {
  return (
    <span className={cx("min-w-0 flex-1 truncate", nameClassName)} title={label}>
      {label}
    </span>
  )
}

function SessionRowMeta({
  running,
  waitingLabel,
  runningLabel,
  failedLabel,
  time
}: {
  running: boolean
  waitingLabel: string | null
  runningLabel: string
  failedLabel: string | null
  time: string
}) {
  const hideTime = "group-hover/session:hidden group-focus-within/session:hidden group-has-[[data-state=open]]/session:hidden"
  if (waitingLabel) {
    return (
      // 等你验收 / 拍板：中性强调色；红点只留给失败（luna #151）。
      <span
        data-testid="session-row-waiting"
        className="size-2 shrink-0 rounded-full bg-accent-500"
        title={waitingLabel}
        role="img"
        aria-label={waitingLabel}
      />
    )
  }
  if (failedLabel) {
    return (
      <span
        data-testid="session-row-failed"
        title={failedLabel}
        aria-label={failedLabel}
        role="img"
        className="size-2 shrink-0 rounded-full bg-text-error-primary"
      />
    )
  }
  if (running) return (
    <span className="shrink-0" title={runningLabel}>
      <LoadingStateGlyph variant="drive" />
      <span className="sr-only">{runningLabel}</span>
    </span>
  )
  if (!time) return null
  return (
    <span
      className={cx(
        SESSION_TIME_COL_CLASS,
        "shrink-0 text-right text-caption-2-regular text-text-secondary tabular-nums",
        hideTime
      )}
    >
      {time}
    </span>
  )
}
