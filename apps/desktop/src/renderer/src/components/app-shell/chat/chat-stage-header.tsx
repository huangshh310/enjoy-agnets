/**
 * Chat 工作台顶栏：同一行放项目、会话导航和操作。
 */
import { useLayoutEffect, useRef, useState, type RefObject } from "react"
import { createPortal } from "react-dom"
import { useRouterState } from "@tanstack/react-router"
import { RiDashboard3Line, RiFileList3Line, RiFolder6Line, RiLayoutRight2Line, RiArrowRightSLine } from "@remixicon/react"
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

const WINDOW_BAR_QUERY = "(min-width: 960px) and (min-height: 601px)"

function useWorkbenchTitlebarHost(pathname: string, eligible: boolean) {
  const inline = useRef<HTMLDivElement>(null)
  const [host] = useState(() => {
    const node = document.createElement("div")
    node.style.display = "contents"
    return node
  })

  useLayoutEffect(() => {
    const media = window.matchMedia(WINDOW_BAR_QUERY)
    const update = () => {
      const titleBar = pathname === "/" && eligible && media.matches
        ? document.getElementById("window-workbench-title")
        : null
      const destination = titleBar ?? inline.current
      if (!destination || host.parentElement === destination) return
      // Keep the React subtree, scroll offsets, and open tab dialogs intact across
      // a resize. Move the one portal node and restore only focus we displaced.
      const focused = document.activeElement
      destination.append(host)
      if (focused instanceof HTMLElement && host.contains(focused) && document.activeElement === document.body) {
        focused.focus({ preventScroll: true })
      }
    }
    update()
    media.addEventListener("change", update)
    return () => media.removeEventListener("change", update)
  }, [eligible, host, pathname])
  useLayoutEffect(() => () => host.remove(), [host])
  return { inline, host }
}

export function ChatStageHeader({
  workspaceName,
  sessionTitle,
  reviewPhase,
  rightPanelCollapsed,
  onToggleRightPane,
  hasLedger,
  ledgerOpen,
  onToggleLedger,
  ledgerToggleRef,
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
  ledgerToggleRef?: RefObject<HTMLButtonElement | null>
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
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const workspaceKind = useChatStore((state) => state.workspaceKind)
  const { inline, host } = useWorkbenchTitlebarHost(pathname, workspaceKind !== "ssh")
  // 和审批及排队坞共用矮窗档。这个档位沿用已经验证的纵向空间预算，不临时按审批状态跳高。
  const stackedTabs = hasProjectTabs && shortWindow
  const tabNamesSession = hasProjectTabs && sessionId !== null
  const stopPhase = useStopPhase(sessionId)
  const title = displaySessionTitle(sessionTitle, t("chat.newAgent"))
  const heading = (
    <header
      data-testid="chat-stage-header"
      data-titlebar-interactive=""
      data-tabs-layout={stackedTabs ? "stacked" : "inline"}
      className={cx(
        "@container/header relative flex h-12 min-w-0 shrink-0 items-center gap-1.5 border-b border-separator-border/60 px-3",
        stackedTabs && "mb-9",
        "[#window-workbench-title_&]:h-9 [#window-workbench-title_&]:flex-1 [#window-workbench-title_&]:border-0 [#window-workbench-title_&]:px-2 [#window-workbench-title_&]:[app-region:no-drag]"
      )}
    >
      {tabNamesSession ? (
        <div title={workspaceName} className="flex min-w-0 max-w-32 shrink-0 items-center gap-1.5 text-text-secondary [#window-workbench-title_&]:max-w-44">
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
          <RiArrowRightSLine aria-hidden className="hidden size-3.5 shrink-0 text-text-secondary [#window-workbench-title_&]:block" />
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
            ref={ledgerToggleRef}
            data-testid="run-ledger-toggle"
            aria-label={t("sessionOps.ledgerTitle")}
            onClick={onToggleLedger}
            title={ledgerOpen ? t("chat.collapsePane") : t("sessionOps.ledgerTitle")}
            aria-pressed={ledgerOpen}
            className={cx(
              "hidden h-7 max-w-36 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-caption-2-medium transition-colors cursor-pointer min-[1100px]:flex",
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

  return (
    <>
      <div ref={inline} className="contents" />
      {createPortal(heading, host)}
    </>
  )
}
