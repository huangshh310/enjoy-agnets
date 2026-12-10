/** 已登记的工作区和设置页所需的展示信息。 */
import type { WorkspaceRow } from '../../hooks/workspace-row'

export interface WorkspaceItemData {
  workspace: WorkspaceRow
  path: string
  sessionCount: number
  isCurrent: boolean
}
