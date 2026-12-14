import { StatusBranchPicker } from "./status-branch-picker"
import { StatusProjectPicker } from "./status-project-picker"

/** 同一套真实操作，按显示位置换顺序和留白，不额外挂一组可聚焦控件。 */
export function WorkspaceStatusPickers({ workspaceRootLabel, above = false }: {
  workspaceRootLabel: string
  above?: boolean
}) {
  const project = <StatusProjectPicker workspaceRootLabel={workspaceRootLabel} />
  const branch = <StatusBranchPicker />
  if (!above) return <>{branch}{project}</>
  return (
    <div data-testid="composer-workspace-tools" className="flex min-w-0 shrink-0 items-center gap-2 px-1 pb-1.5 text-caption-1-medium text-text-secondary">
      {project}{branch}
    </div>
  )
}
