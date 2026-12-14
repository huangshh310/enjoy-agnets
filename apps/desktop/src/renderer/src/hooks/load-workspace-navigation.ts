import { beginForegroundNavigation } from "./nav-history/nav-history-gate.ts"
import { pickForegroundSession } from "./pick-foreground-session.ts"
import type { WorkspaceRow } from "./workspace-row.ts"

type IsStale = () => boolean
type Session = { id: string; title: string }

type Dependencies = {
  remember: (workspace: WorkspaceRow, stale: IsStale) => Promise<boolean>
  disconnect: (workspace: WorkspaceRow) => Promise<void>
  reopen: (workspace: WorkspaceRow) => void
  connect: (workspace: WorkspaceRow, stale: IsStale) => Promise<void>
  refresh: () => Promise<void>
  list: (workspaceId: string) => Promise<Session[]>
  activeSession: () => string | null
  setPicking: (value: boolean) => void
  create: (workspaceId: string, title: string, stale: IsStale) => Promise<unknown>
  open: (sessionId: string, title: string, stale: IsStale) => Promise<unknown>
  hydrateTabs: (workspaceId: string, sessionId: string | null) => void
}

/** A workspace selection and its foreground session are one navigation. */
export function createWorkspaceLoader(deps: Dependencies) {
  let generation = 0

  return async function loadWorkspace(workspace: WorkspaceRow): Promise<void> {
    const request = ++generation
    const stale = beginForegroundNavigation()
    try {
      if (!(await deps.remember(workspace, stale)) || stale()) return
      await deps.disconnect(workspace)
      if (stale()) return
      // 回灌前不用显示一帧空态问候。
      deps.setPicking(true)
      deps.reopen(workspace)
      deps.hydrateTabs(workspace.id, deps.activeSession())

      await deps.connect(workspace, stale)
      if (stale()) return
      await deps.refresh()
      if (stale()) return
      const sessions = await deps.list(workspace.id)
      if (stale()) return

      const picked = pickForegroundSession(sessions, deps.activeSession())
      if (picked === "keep") return
      if (picked === "create") {
        deps.setPicking(false)
        await deps.create(workspace.id, "新对话", stale)
        return
      }
      await deps.open(picked.id, picked.title, stale)
      if (!stale() && deps.activeSession() === picked.id) deps.hydrateTabs(workspace.id, picked.id)
    } finally {
      // 较早的请求结束时，不抢走较新请求的加载标记。
      if (generation === request) deps.setPicking(false)
    }
  }
}
