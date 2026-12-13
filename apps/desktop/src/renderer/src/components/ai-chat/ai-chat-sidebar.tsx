"use client"

/**
 * 聊天侧栏壳：品牌、导航、仓库树、折叠态。
 */
import { RiAddLine, RiFlashlightLine, RiKanbanView2, RiSearchLine } from "@remixicon/react"
import { useNavigate, useRouterState } from "@tanstack/react-router"
import { WorkspaceDropdownMenu } from "@renderer/components/workspace/workspace-dropdown-menu"
import { cx } from "@/utils/cx"
import { Collapsible, SidebarAction } from "@renderer/components/ai-chat/sidebar/sidebar-action"
import { SidebarRepos } from "@renderer/components/ai-chat/sidebar/sidebar-repos"
import { SidebarUserCard } from "@renderer/components/ai-chat/sidebar/sidebar-user-card"
import { openQuickSearch } from "@renderer/components/search/quick-search-dialog"
import { chordGlyphs } from "@renderer/components/settings/keybindings/keybinding-format"
import { resolveKeybindings } from "@enjoy-agents/ipc-contract"
import { useSettingsSnapshot } from "@renderer/hooks/use-settings-snapshot"
import type { RepositoryNode } from "@renderer/stores/chat-store"
import { useT } from "@renderer/i18n"
import { useMemo, useRef } from "react"
import { SidebarScrollProvider } from "@renderer/components/ai-chat/sidebar/sidebar-scroll-context"
import { revealSidebarSession } from "@renderer/lib/session-list-virtua-scroll"


export function AiChatSidebar({
  userName,
  collapsed = false,
  onToggleCollapsed,
  repositories,
  expandedIds,
  sessionId,
  onToggleExpanded,
  onSelectSession,
  onNewSession,
  onOpenWorkspace,
  formatTime
}: {
  userName: string
  collapsed?: boolean
  onToggleCollapsed?: () => void
  repositories: RepositoryNode[]
  expandedIds: string[]
  sessionId: string | null
  onToggleExpanded: (id: string) => void
  onSelectSession: (id: string, opts?: { openInTab?: boolean }) => void
  onNewSession: () => void
  onOpenWorkspace: () => void
  formatTime: (timestamp: number) => string
}) {
  const t = useT()
  const navigate = useNavigate()
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const initials = userName.slice(0, 1).toUpperCase()
  const sidebarScrollRef = useRef<HTMLDivElement>(null)
  const scrollContext = useMemo(() => ({ scrollRef: sidebarScrollRef }), [])

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-2 py-2">
      <div data-testid="sidebar-command-bar" className="flex w-full shrink-0 flex-col gap-1 border-b border-separator-border/55 pb-1.5">
        <div className="flex min-w-0 items-center justify-between gap-1">
          <SidebarHeader collapsed={collapsed} userName={userName} initials={initials} />
          <SidebarAction
            compact
            icon={RiAddLine}
            label={t("chat.newAgent")}
            testId="sidebar-new-session"
            onClick={(event) => {
              event.currentTarget.blur()
              onNewSession()
              if (pathname !== "/") void navigate({ to: "/" })
            }}
          />
        </div>
        <nav aria-label={t("nav.chat")} className="flex min-w-0 items-center gap-0.5">
          <QuickSearch collapsed={collapsed} onExpand={onToggleCollapsed} />
          <SidebarAction
            compact
            collapsed
            icon={RiKanbanView2}
            label={t("chat.kanbanTitle")}
            testId="sidebar-kanban"
            active={pathname === "/kanban"}
            onClick={() => void navigate({ to: "/kanban" })}
          />
          <SidebarAction
            compact
            collapsed
            icon={RiFlashlightLine}
            label={t("nav.automations")}
            testId="sidebar-automations"
            active={pathname === "/automations" || pathname.startsWith("/settings/automations")}
            onClick={() => void navigate({ to: "/automations" })}
          />
        </nav>
      </div>
      {collapsed ? (
        <div className="min-h-0 flex-1" />
      ) : (
        <div
          ref={sidebarScrollRef}
          data-testid="sidebar-session-scroll"
          className="mt-0.5 flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto [scrollbar-width:none]"
        >
          <SidebarScrollProvider value={scrollContext}>
            <SidebarRepos
              repositories={repositories}
              expandedIds={expandedIds}
              sessionId={sessionId}
              onToggleExpanded={onToggleExpanded}
              onSelectSession={(id, opts) => {
                onSelectSession(id, opts)
                revealSidebarSession(id)
                if (pathname !== "/") void navigate({ to: "/" })
              }}
              formatTime={formatTime}
            />
          </SidebarScrollProvider>
        </div>
      )}
      <SidebarFooter
        collapsed={collapsed}
        userName={userName}
        sessionCount={repositories.filter((node) => node.kind === "session").length}
        onOpenWorkspace={onOpenWorkspace}
      />
    </div>
  )
}

function SidebarHeader({
  collapsed,
  userName,
  initials
}: {
  collapsed: boolean
  userName: string
  initials: string
}) {
  return (
    <div className="flex min-w-0 flex-1 items-center px-1">
      <div className="-m-2 min-w-0 overflow-hidden p-2">
        <WorkspaceDropdownMenu collapsed={collapsed} name={userName} initials={initials} />
      </div>
    </div>
  )
}

function QuickSearch({ collapsed, onExpand }: { collapsed: boolean; onExpand?: () => void }) {
  const t = useT()
  const { data } = useSettingsSnapshot()
  const searchKeys = useMemo(() => {
    const resolved = resolveKeybindings(data?.preferences.keybindings ?? [])
    const hit = resolved.find((rule) => rule.command === "search.quick" && rule.key !== "unassigned")
    return hit ? chordGlyphs(hit.key).join(" ") : ""
  }, [data?.preferences.keybindings])
  return (
    <button
      type="button"
      aria-label={t("common.quickSearch")}
      data-testid="sidebar-quick-search"
      title={searchKeys ? t("common.quickSearchKbd", { key: searchKeys }) : t("common.quickSearch")}
      onClick={() => {
        if (collapsed) onExpand?.()
        openQuickSearch()
      }}
      className={cx(
        "flex min-w-0 cursor-pointer items-center rounded-md text-text-secondary transition-colors hover:bg-background-secondary-hover hover:text-text-primary focus-ring",
        collapsed ? "size-8 justify-center" : "h-8 flex-1 gap-1.5 px-1.5"
      )}
    >
      <RiSearchLine className="size-4 shrink-0 text-text-secondary" aria-hidden />
      <Collapsible collapsed={collapsed} className="flex-1">
        <span className="flex-1 truncate text-left text-caption-1-medium text-text-secondary">{t("common.quickSearch")}</span>
      </Collapsible>
    </button>
  )
}

function SidebarFooter({
  collapsed,
  userName,
  sessionCount,
  onOpenWorkspace
}: {
  collapsed: boolean
  userName: string
  sessionCount: number
  onOpenWorkspace: () => void
}) {
  return (
    <div className={cx("flex w-full shrink-0 flex-col pt-1 border-t border-separator-border/40", collapsed && "items-center")}>
      <SidebarUserCard
        collapsed={collapsed}
        userName={userName}
        sessionCount={sessionCount}
        onOpenWorkspace={onOpenWorkspace}
      />
    </div>
  )
}
