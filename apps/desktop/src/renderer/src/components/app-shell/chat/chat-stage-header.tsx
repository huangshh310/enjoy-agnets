/**
 * Chat 工作台顶栏：同一行放项目、会话导航和操作。
 */
import { RiDashboard3Line, RiFileList3Line, RiFolder6Line, RiLayoutRight2Line } from "@remixicon/react"
import { cx } from "@/utils/cx"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from "@/components/ui/breadcrumb"
import { QuietIconButton } from "@/components/base/buttons/quiet-icon-button"
import { AttentionCompleteStatus } from "@renderer/components/ai-chat/attention/attention-strip"
import { ReviewGateHeader } from "@renderer/components/ai-chat/review-gate/review-gate-header"
import type { ReviewGatePhase } from "@renderer/components/ai-chat/review-gate/review-gate.types"
import { useT } from "@renderer/i18n"
import { displaySessionTitle } from "@renderer/lib/session-title"
import { AttachedPrChip } from "@renderer/components/ai-chat/pr-flow"
import { useChatStore } from "@renderer/stores/chat-store"
import { useStopPhase } from "@renderer/stores/stop-settle"
import { SessionTabStrip } from "@renderer/components/ai-chat/session-tabs/session-tab-strip"
import { useSessionTabsStore } from "@renderer/stores/session-tabs-store"
import { useShortWindow } from "@renderer/hooks/use-short-window"

export function ChatStageHeader({
  workspaceName,
  sessionTitle,
  reviewPhase,
  rightPanelCollapsed,
  onToggleRightPane,
  hasLedger,
  ledgerOpen,
  onToggleLedger,
  environmentOpen,
  onToggleEnvironment
}: {
  workspaceName: string
  sessionTitle: string
  reviewPhase?: ReviewGatePhase | null
  rightPanelCollapsed: boolean
  onToggleRightPane: () => void
  hasLedger?: boolean
  ledgerOpen?: boolean
  onToggleLedger?: () => void
  environmentOpen?: boolean
  onToggleEnvironment?: () => void
}) {
  const t = useT()
  const sessionId = useChatStore((state) => state.sessionId)
  const workspaceId = useChatStore((state) => state.workspaceId)
  const hasProjectTabs = useSessionTabsStore((state) =>
    workspaceId !== null && state.workspaceId === workspaceId && state.tabIds.length > 0
  )
  const shortWindow = useShortWindow()
  // 和审批及排队坞共用矮窗档。这个档位沿用已经验证的纵向空间预算，不临时按审批状态跳高。
  const stackedTabs = hasProjectTabs && shortWindow
  const tabNamesSession = hasProjectTabs && sessionId !== null
  const stopPhase = useStopPhase(sessionId)
  const title = displaySessionTitle(sessionTitle, t("chat.newAgent"))
  return (
    <header
      data-testid="chat-stage-header"
      data-tabs-layout={stackedTabs ? "stacked" : "inline"}
      className={cx(
        "@container/header relative flex h-12 min-w-0 shrink-0 items-center gap-1.5 border-b border-separator-border/60 px-3",
        stackedTabs && "mb-9"
      )}
    >
      {tabNamesSession ? (
        <div title={workspaceName} className="flex min-w-0 max-w-32 shrink-0 items-center gap-1.5 text-text-secondary">
          <RiFolder6Line className="size-4 shrink-0" aria-hidden />
          <span
            data-testid="chat-breadcrumb-project"
            className={stackedTabs
              ? "block truncate text-body-medium"
              : "sr-only @[32rem]/header:not-sr-only @[32rem]/header:block @[32rem]/header:truncate"
            }
          >
            {workspaceName}
          </span>
        </div>
      ) : (
        <>
          <RiFolder6Line className="size-4 shrink-0 text-text-secondary" aria-hidden />
          <Breadcrumb
            data-testid="chat-breadcrumb"
            className="min-w-28 flex-1 overflow-hidden"
          >
            <BreadcrumbList className="min-w-0 flex-nowrap gap-1.5 overflow-hidden">
              <BreadcrumbItem className="min-w-[4.5rem] max-w-[60%] shrink-0">
                <span
                  data-testid="chat-breadcrumb-project"
                  title={workspaceName}
                  className="block truncate text-body-medium text-text-secondary"
                >
                  {workspaceName}
                </span>
              </BreadcrumbItem>
              <BreadcrumbSeparator className="shrink-0" />
              <BreadcrumbItem className="min-w-12 flex-1">
                <BreadcrumbPage
                  data-testid="chat-breadcrumb-title"
                  title={title}
                  className="block truncate text-body-medium text-text-primary"
                >
                  {title}
                </BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </>
      )}
      {hasProjectTabs && <SessionTabStrip stacked={stackedTabs} />}
      <AttachedPrChip sessionId={sessionId} className="hidden @[28rem]/header:inline-flex" />
      {/* 窄头部（768 宽、侧栏停靠时只剩 ~450）：「已完成」小签先藏，不然状态区把改动面板开关挤到 x≈781（窗外）。 */}
      <div className="ml-auto flex shrink-0 items-center gap-1">
        <div className="hidden @[36rem]/header:contents">
          <AttentionCompleteStatus />
        </div>
        {onToggleEnvironment ? (
          <QuietIconButton
            icon={RiDashboard3Line}
            data-testid="environment-toggle"
            aria-label={t("chat.environmentToggle")}
            aria-pressed={Boolean(environmentOpen)}
            onClick={onToggleEnvironment}
            className={
              environmentOpen
                ? "bg-background-secondary-default text-text-primary"
                : "text-text-secondary"
            }
          />
        ) : null}
        {hasLedger && onToggleLedger ? (
          <button
            type="button"
            data-testid="run-ledger-toggle"
            onClick={onToggleLedger}
            title={ledgerOpen ? t("chat.collapsePane") : t("sessionOps.ledgerTitle")}
            aria-pressed={ledgerOpen}
            className={cx(
              "flex h-7 max-w-36 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-caption-2-medium transition-colors cursor-pointer",
              ledgerOpen
                ? "border-border-button-default bg-background-secondary-default text-text-primary shadow-2xs"
                : "border-transparent text-text-secondary hover:bg-background-secondary-hover hover:text-text-primary"
            )}
          >
            <RiFileList3Line className="size-3.5 shrink-0 text-text-secondary" aria-hidden />
            <span className="hidden truncate @[44rem]/header:inline">{t("sessionOps.ledgerTitle")}</span>
          </button>
        ) : null}
        {reviewPhase || stopPhase ? <ReviewGateHeader phase={reviewPhase ?? "running"} stopPhase={stopPhase} /> : null}
        <QuietIconButton
          icon={RiLayoutRight2Line}
          data-testid="right-pane-toggle"
          aria-label={rightPanelCollapsed ? t("chat.expandPane") : t("chat.collapsePane")}
          aria-pressed={!rightPanelCollapsed}
          onClick={onToggleRightPane}
          className={
            !rightPanelCollapsed
              ? "bg-background-secondary-default text-text-primary"
              : "text-text-secondary"
          }
        />
      </div>
    </header>
  )
}
