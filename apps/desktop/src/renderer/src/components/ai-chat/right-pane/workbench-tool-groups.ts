/** 工作台入口按使用目的分组，不改变工具启动或权限。 */
import type { RightPaneKind } from "./right-pane.types.ts"

export const WORKBENCH_TOOL_GROUPS = [
  { label: "chat.workbenchInspect", kinds: ["review", "files", "context"] },
  { label: "chat.workbenchRun", kinds: ["terminal", "browser", "desktop"] }
] as const satisfies readonly { label: string; kinds: readonly RightPaneKind[] }[]
