"use client"

/**
 * 聊天侧栏壳：品牌、导航、仓库树、折叠态。
 */
import { RiAddLine, RiFlashlightLine, RiKanbanView2, RiSearchLine } from "@remixicon/react"
import { useNavigate, useRouterState } from "@tanstack/react-router"
import { WorkspaceDropdownMenu } from "@renderer/components/workspace/workspace-dropdown-menu"
import { Kbd } from "@/components/ui/kbd"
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
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-2.5 py-2">
      <div className="flex w-full shrink-0 flex-col gap-2.5 border-b border-separator-border/60 pb-2">
        <SidebarHeader collapsed={collapsed} userName={userName} initials={initials} />
        <QuickSearch collapsed={collapsed} onExpand={onToggleCollapsed} />
        <nav className={cx("flex w-full flex-col gap-1", collapsed && "items-center")}>
          <SidebarAction
            collapsed={collapsed}
            icon={RiAddLine}
            label={t("chat.newAgent")}
            testId="sidebar-new-session"
            onClick={(event) => {
              event.currentTarget.blur()
              onNewSession()
              if (pathname !== "/") void navigate({ to: "/" })
            }}
          />
          <SidebarAction
            collapsed={collapsed}
            icon={RiKanbanView2}
            label={t("chat.kanbanTitle")}
            active={pathname === "/kanban"}
            onClick={() => void navigate({ to: "/kanban" })}
          />
          <SidebarAction
            collapsed={collapsed}
            icon={RiFlashlightLine}
            label={t("nav.automations")}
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
          className="mt-1 flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto [scrollbar-width:none]"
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
    <div className="flex w-full items-center">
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
      title={collapsed ? t("common.quickSearchKbd", { key: searchKeys }) : undefined}
      onClick={() => {
        if (collapsed) onExpand?.()
        openQuickSearch()
      }}
      className={cx(
        "flex cursor-pointer items-center bg-background-tertiary-default transition-[width,border-radius] duration-300 ease-in-out hover:bg-background-secondary-hover",
        collapsed ? "size-9 justify-center rounded-lg" : "h-8 w-full gap-2 rounded-lg px-2"
      )}
    >
      <RiSearchLine className="size-4 shrink-0 text-foreground-icon-secondary" aria-hidden />
      <Collapsible collapsed={collapsed} className="flex-1">
        <span className="flex-1 text-left text-body-medium whitespace-nowrap text-text-secondary">{t("common.quickSearch")}</span>
      </Collapsible>
      <Collapsible collapsed={collapsed}>
        <Kbd>{searchKeys}</Kbd>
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
    <div className={cx("flex w-full shrink-0 flex-col pt-2 border-t border-separator-border/40", collapsed && "items-center")}>
      <SidebarUserCard
        collapsed={collapsed}
        userName={userName}
        sessionCount={sessionCount}
        onOpenWorkspace={onOpenWorkspace}
      />
    </div>
  )
}
