/** 工作区设置只展示已登记的项目或正在使用的真实工作区。 */
import { workspaceRowFromNode, type WorkspaceRow } from '../../hooks/workspace-row'
import type { RepositoryNode } from '../../stores/chat-store.types'
import type { WorkspaceItemData } from './workspaces.types'

/** 正文和搜索共享完整路径；SSH 优先用带主机名的登记位置。 */
export function workspaceDisplayPath(workspace: WorkspaceRow): string {
  return workspace.rootPath || workspace.remotePath || ''
}

export function deriveWorkspaceItems(
  repositories: readonly RepositoryNode[],
  active: WorkspaceRow | null
): WorkspaceItemData[] {
  const registered = new Map<string, WorkspaceRow>()
  const sessionCounts = new Map<string, number>()

  for (const node of repositories) {
    if (node.kind === 'workspace' && !registered.has(node.id)) {
      registered.set(node.id, workspaceRowFromNode(node))
    } else if (node.kind === 'session' && node.workspaceId) {
      sessionCounts.set(node.workspaceId, (sessionCounts.get(node.workspaceId) ?? 0) + 1)
    }
  }

  // 当前项目置顶； store 先切换、名单后刷新时也不会闪成空列表。
  const knownActive = active && registered.get(active.id)
  const current = active && {
    ...knownActive,
    ...active,
    remotePath: active.remotePath ?? knownActive?.remotePath
  }
  const rows = current
    ? [current, ...[...registered.values()].filter((row) => row.id !== current.id)]
    : [...registered.values()]

  return rows.map((workspace) => ({
    workspace,
    path: workspaceDisplayPath(workspace),
    sessionCount: sessionCounts.get(workspace.id) ?? 0,
    isCurrent: workspace.id === current?.id
  }))
}

/** 搜索不依赖操作系统，比对时同时接受两种路径分隔符。 */
export function searchWorkspaceItems(
  items: WorkspaceItemData[],
  search: string
): WorkspaceItemData[] {
  const query = normalizeSearch(search.trim())
  if (!query) return items
  return items.filter(({ workspace, path }) =>
    [workspace.name, path].some((value) => normalizeSearch(value).includes(query))
  )
}

function normalizeSearch(value: string): string {
  return value.replaceAll('\\', '/').toLowerCase()
}
