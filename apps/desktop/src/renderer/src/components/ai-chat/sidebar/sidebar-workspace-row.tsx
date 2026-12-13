import { useSessionChangesSummary } from "@renderer/hooks/session-changes"
/**
 * 侧栏单个项目行：点击切换展开/收缩，展开其他项目时才切换当前工作区。
 */
import { RiAddLine, RiArrowRightSLine, RiFolder6Line, RiPushpin2Fill } from "@remixicon/react"
import { cx } from "@/utils/cx"
import { ProjectPopover } from "@renderer/components/ai-chat/sidebar/project-popover"
import {
  isWorkspaceRowExpanded,
  shouldSwitchWorkspaceOnFolderClick
} from "@renderer/components/ai-chat/sidebar/sidebar-expand"
import { SidebarSessionRow } from "@renderer/components/ai-chat/sidebar/sidebar-session-row"
import { SidebarSessionVirtList } from "@renderer/components/ai-chat/sidebar/sidebar-session-virt-list"
import { useMemo } from "react"
import { requestArchiveSession } from "@renderer/hooks/deny-then-archive"
import {
  createAndOpenSession,
  loadWorkspace
} from "@renderer/hooks/use-agent-session"
import { workspaceRowFromNode } from "@renderer/hooks/workspace-row"
import { type RepositoryNode } from "@renderer/stores/chat-store"
import { useT } from "@renderer/i18n"

export function SidebarWorkspaceRow({
  workspace,
  sessions,
  expandedIds,
  currentWorkspaceId,
  sessionId,
  isPinned,
  onToggleExpanded,
  onSelectSession,
  formatTime,
  isRowActive
}: {
  workspace: RepositoryNode
  sessions: RepositoryNode[]
  expandedIds: string[]
  currentWorkspaceId: string | null
  sessionId: string | null
  isPinned: boolean
  onToggleExpanded: (id: string) => void
  onSelectSession: (id: string, opts?: { openInTab?: boolean }) => void
  formatTime: (timestamp: number) => string
  isRowActive?: (id: string) => boolean
}) {
  const isExpanded = isWorkspaceRowExpanded(workspace.id, expandedIds)
  const isActive = workspace.id === currentWorkspaceId

  function handleFolderClick() {
    const wasExpanded = isExpanded
    onToggleExpanded(workspace.id)
    if (
      shouldSwitchWorkspaceOnFolderClick(workspace.id, currentWorkspaceId, wasExpanded)
    ) {
      void switchWorkspace(workspace)
    }
  }

  return (
    <div className="flex flex-col">
      <FolderHeader
        workspace={workspace}
        isActive={isActive}
        isExpanded={isExpanded}
        isPinned={isPinned}
        sessionCount={sessions.length}
        onFolderClick={handleFolderClick}
      />
      {isExpanded ? (
        <SessionList
          workspace={workspace}
          sessions={sessions}
          currentWorkspaceId={currentWorkspaceId}
          sessionId={sessionId}
          onSelectSession={onSelectSession}
          isRowActive={isRowActive}
          formatTime={formatTime}
        />
      ) : null}
    </div>
  )
}

function FolderHeader({
  workspace,
  isActive,
  isExpanded,
  isPinned,
  sessionCount,
  onFolderClick
}: {
  workspace: RepositoryNode
  isActive: boolean
  isExpanded: boolean
  isPinned: boolean
  sessionCount: number
  onFolderClick: () => void
}) {
  const t = useT()
  return (
    <div
      className={cx(
        "group/project flex min-w-0 items-center gap-0.5 rounded-lg pr-1 transition-colors",
        isActive ? "text-text-primary" : "text-text-secondary",
        "hover:bg-background-secondary-hover hover:text-text-primary"
      )}
      data-testid="sidebar-project-row"
    >
      <button
        type="button"
        aria-expanded={isExpanded}
        aria-current={isActive ? "true" : undefined}
        onClick={onFolderClick}
        className="relative flex h-8 min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-lg pl-1.5 text-left focus-ring focus-visible:z-10 focus-visible:ring-inset focus-visible:ring-offset-0"
        title={remoteTitle(workspace)}
      >
        <RiArrowRightSLine
          aria-hidden
          className={cx("size-3.5 shrink-0 text-text-secondary transition-transform", isExpanded && "rotate-90")}
        />
        <RiFolder6Line
          className={cx(
            "size-4.5 shrink-0 transition-colors",
            isActive ? "text-text-primary" : "text-text-secondary"
          )}
          aria-hidden
        />
        <span
          className={cx("min-w-0 flex-1 truncate text-body-medium", isActive && "font-semibold")}
        >
          {workspace.name}
        </span>
        {workspace.locationKind === "ssh" ? (
          <span className="shrink-0 rounded bg-background-tertiary-default px-1 font-mono text-caption-2-medium text-text-tertiary">
            {t("settings.workspace.remoteFootnote")}
          </span>
        ) : null}
        {isPinned ? (
          <span title={t("chat.workbenchPinnedProject")} className="flex shrink-0">
            <RiPushpin2Fill aria-hidden className="size-3 text-accent-500" />
            <span className="sr-only">{t("chat.workbenchPinnedProject")}</span>
          </span>
        ) : null}
      </button>
      <div className="flex shrink-0 items-center gap-0.5 transition-opacity opacity-0 pointer-coarse:opacity-100 group-hover/project:opacity-100 group-focus-within/project:opacity-100 group-has-[[data-state=open]]/project:opacity-100">
        <button
          type="button"
          title={t("chat.newChat")}
          aria-label={t("chat.newChat")}
          onClick={() => {
            void switchWorkspace(workspace).then(() =>
              createAndOpenSession(workspace.id, t("chat.newAgent"))
            )
          }}
          className="flex size-5.5 items-center justify-center rounded-md text-text-secondary hover:bg-background-tertiary-default hover:text-text-primary"
        >
          <RiAddLine className="size-3.5 text-accent-500" />
        </button>
        <ProjectPopover workspace={workspace} sessionCount={sessionCount} isActive={isActive} alwaysVisible />
      </div>
    </div>
  )
}

function SessionList({
  workspace,
  sessions,
  currentWorkspaceId,
  sessionId,
  onSelectSession,
  isRowActive,
  formatTime
}: {
  workspace: RepositoryNode
  sessions: RepositoryNode[]
  currentWorkspaceId: string | null
  sessionId: string | null
  onSelectSession: (id: string, opts?: { openInTab?: boolean }) => void
  isRowActive?: (id: string) => boolean
  formatTime: (timestamp: number) => string
}) {
  const t = useT()
  // luna P2：当前会话行 +/- 走会话口径（只读会话不挂整仓改动）。
  const { additions, deletions } = useSessionChangesSummary()

  return (
    <div className="relative mb-1 mt-0.5 ml-2 flex flex-col gap-0.5 border-l border-separator-border/55 pl-1.5">
      {sessions.length === 0 ? (
        <div className="flex items-center justify-between px-2 py-1 text-caption-2-medium text-text-tertiary">
          <span>{t("chat.noChats")}</span>
          <button
            type="button"
            onClick={() => {
              void switchWorkspace(workspace).then(() =>
                createAndOpenSession(workspace.id, t("chat.newAgent"))
              )
            }}
            className="cursor-pointer text-accent-600 hover:underline"
          >
            {t("chat.newChatPlus")}
          </button>
        </div>
      ) : (
        <WorkspaceSessionVirt
          workspace={workspace}
          sessions={sessions}
          currentWorkspaceId={currentWorkspaceId}
          sessionId={sessionId}
          onSelectSession={onSelectSession}
          isRowActive={isRowActive}
          formatTime={formatTime}
          additions={additions}
          deletions={deletions}
        />
      )}
    </div>
  )
}

function WorkspaceSessionVirt({
  workspace,
  sessions,
  currentWorkspaceId,
  sessionId,
  onSelectSession,
  isRowActive,
  formatTime,
  additions,
  deletions
}: {
  workspace: RepositoryNode
  sessions: RepositoryNode[]
  currentWorkspaceId: string | null
  sessionId: string | null
  onSelectSession: (id: string, opts?: { openInTab?: boolean }) => void
  isRowActive?: (id: string) => boolean
  formatTime: (timestamp: number) => string
  additions: number
  deletions: number
}) {
  const sorted = useMemo(
    () =>
      [...sessions].sort((a, b) => {
        const aFlag = a.flagged ? 1 : 0
        const bFlag = b.flagged ? 1 : 0
        if (aFlag !== bFlag) return bFlag - aFlag
        return b.updatedAt - a.updatedAt
      }),
    [sessions]
  )
  return (
    <SidebarSessionVirtList
      listTestId="sidebar-session-virt-workspace"
      sessions={sorted}
      renderRow={(session) => (
        <SidebarSessionRow
          sessionId={session.id}
          name={session.name}
          active={isRowActive ? isRowActive(session.id) : session.id === sessionId}
          surface="tree"
          showTimestamp={session.id === sessionId}
          updatedAt={session.updatedAt}
          formatTime={formatTime}
          flagged={session.flagged}
          workflowStatus={session.workflowStatus}
          changesSummary={
            session.id === sessionId && (additions > 0 || deletions > 0)
              ? { additions, deletions }
              : null
          }
          className="rounded-lg"
          onSelect={(event) => {
            const opts = { openInTab: event.metaKey || event.ctrlKey }
            if (workspace.id !== currentWorkspaceId) {
              void switchWorkspace(workspace).then(() => onSelectSession(session.id, opts))
              return
            }
            onSelectSession(session.id, opts)
          }}
          onArchive={() => requestArchiveSession(session.id)}
        />
      )}
    />
  )
}

function remoteTitle(workspace: RepositoryNode): string | undefined {
  if (workspace.locationKind !== "ssh") return workspace.rootPath
  const user = workspace.sshUser
  const host = workspace.sshHost
  const path = workspace.remotePath
  if (user && host && path) return `${user}@${host}:${path}`
  return workspace.rootPath
}

function switchWorkspace(workspace: RepositoryNode) {
  return loadWorkspace(workspaceRowFromNode(workspace))
}
