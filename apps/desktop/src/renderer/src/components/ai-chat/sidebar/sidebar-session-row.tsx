/**
 * 侧栏会话行：活动状态与引擎共用左侧槽，标题与右侧操作互不挤压。
 */
import { RiBookmarkFill, RiErrorWarningLine, RiLoader4Line, RiTimeLine } from "@remixicon/react"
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
  nameClassName = "text-caption-2-medium",
  surface = "tree"
}: SidebarSessionRowProps) {
  const t = useT()
  const activity = useSessionActivity(sessionId)
  const statusMeta = getWorkflowStatusMeta(workflowStatus)
  const label = displaySessionTitle(name, t("chat.newAgent"))
  const time = Number.isFinite(updatedAt) && updatedAt > 0 ? formatTime(updatedAt) : ""
  const tabHint = t("chat.workbenchOpenTabHint", { mod: isApplePlatform() ? "⌘" : "Ctrl" })
  const state = activity.waitingReview ? "waiting" : activity.failed ? "failed" : activity.running ? "running" : null
  const stateLabel = state === "waiting" ? t("chat.workbenchWaiting") : state === "failed"
    ? t("attention.kind.error") : state === "running" ? t("chat.workbenchRunning") : null
  const rowTitle = [label, stateLabel, time, tabHint].filter(Boolean).join(" · ")

  return (
    <div
      data-testid="sidebar-session-row"
      data-session-id={sessionId}
      data-session-name={name}
      data-session-surface={surface}
      data-active={active ? "true" : "false"}
      className={cx(
        "group/session relative flex h-7 w-full min-w-0 items-center rounded-md pr-1",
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
        className="relative flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md px-1.5 text-left focus-ring focus-visible:z-10 focus-visible:ring-inset focus-visible:ring-offset-0"
      >
        <span className="relative grid size-4 shrink-0 place-items-center">
          <span className={cx(state ? "sr-only" : !active && "grayscale")}>
            <SessionAgentMark sessionId={sessionId} size={13} />
          </span>
          {state && stateLabel ? <SessionActivityMark state={state} label={stateLabel} /> : null}
        </span>
        <SessionRowIdentity label={label} nameClassName={cx(nameClassName, active && "font-semibold")} />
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
        {surface === "active" && time && !state ? (
          <span className={cx(SESSION_TIME_COL_CLASS, "shrink-0 text-caption-2-regular text-text-secondary tabular-nums")}>{time}</span>
        ) : null}
      </button>
      <SessionRowMenu
        sessionId={sessionId}
        flagged={flagged}
        workflowStatus={workflowStatus}
        onArchive={onArchive}
        className="shrink-0"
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

const ACTIVITY_MARKS = {
  waiting: { icon: RiTimeLine, color: "text-amber-700 dark:text-amber-400" },
  failed: { icon: RiErrorWarningLine, color: "text-text-error-primary" },
  running: { icon: RiLoader4Line, color: "text-text-secondary motion-safe:animate-[spin_1.8s_linear_infinite]" }
} as const

function SessionActivityMark({ state, label }: { state: keyof typeof ACTIVITY_MARKS; label: string }) {
  const { icon: Icon, color } = ACTIVITY_MARKS[state]
  return (
    <span data-testid={`session-row-${state}`} title={label} role="img" aria-label={label}>
      <Icon className={cx("size-3.5", color)} aria-hidden />
    </span>
  )
}
