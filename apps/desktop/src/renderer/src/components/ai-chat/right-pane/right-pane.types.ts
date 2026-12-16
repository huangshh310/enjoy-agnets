/**
 * 右栏工具种类与标签。默认空态只列选项，点开后再挂内容。
 */
export const RIGHT_PANE_KINDS = ["context", "review", "terminal", "browser", "desktop", "files"] as const
export type RightPaneKind = (typeof RIGHT_PANE_KINDS)[number]

export type RightPaneTab = {
  id: string
  kind: RightPaneKind
  /** Monotonic within the current workbench; used only for UI labels. */
  ordinal?: number
  /** 浏览器标签当前预览的 http(s) 地址。 */
  url?: string
}
