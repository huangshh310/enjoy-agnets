/**
 * 右栏外壳：空态选工具，打开后用标签切换审查 / 终端 / 浏览器 / 文件。
 */
import { useEffect, useId, useLayoutEffect, useRef } from "react"
import { QuietIconButton } from "@/components/base/buttons/quiet-icon-button"
import { RiContractRightLine } from "@remixicon/react"
import { PaneWidthToggle } from "./pane-width-toggle"
import { useRightPaneStore } from "@renderer/stores/right-pane-store"
import type { ChangedFileRow } from "@renderer/stores/chat-store"
import { RightPaneChrome } from "./pane-chrome"
import { RightPanePicker } from "./picker-list"
import { RightPaneTabBody } from "./right-pane-body"
import type { RightPaneKind, RightPaneTab } from "./right-pane.types"
import { useT } from "@renderer/i18n"

export function RightPane({
  workspaceId,
  changes,
  additions,
  deletions,
  selectedFilePath,
  selectedFileContent,
  onSelectFile,
  onCollapse,
  maximized,
  onToggleWidth
}: {
  workspaceId: string | null
  changes: ChangedFileRow[]
  additions: number
  deletions: number
  selectedFilePath: string | null
  selectedFileContent: string
  onSelectFile: (path: string) => void
  onCollapse: () => void
  maximized: boolean
  onToggleWidth: () => void
}) {
  const t = useT()
  const tabs = useRightPaneStore((state) => state.tabs)
  const activeId = useRightPaneStore((state) => state.activeId)
  const openTool = useRightPaneStore((state) => state.openTool)
  const closeTab = useRightPaneStore((state) => state.closeTab)
  const setActiveId = useRightPaneStore((state) => state.setActiveId)
  const reset = useRightPaneStore((state) => state.reset)

  const lastWorkspaceId = useRef<string | null | undefined>(undefined)
  useEffect(() => {
    if (lastWorkspaceId.current === undefined) {
      lastWorkspaceId.current = workspaceId
      return
    }
    if (lastWorkspaceId.current !== workspaceId) {
      lastWorkspaceId.current = workspaceId
      reset()
    }
  }, [workspaceId, reset])

  // 只接力会卸载焦点的本栏操作。外部打开、工作区重置、审批收起都不申请焦点。
  const shell = useRef<HTMLElement>(null)
  const focusIntent = useRef<{
    workspaceId: string | null
    tabs: RightPaneTab[]
    activeId: string | null
    kind: RightPaneKind
  } | null>(null)

  function rememberFocus(kind: RightPaneKind) {
    const next = useRightPaneStore.getState()
    focusIntent.current = { workspaceId, tabs: next.tabs, activeId: next.activeId, kind }
  }

  useLayoutEffect(() => {
    const intent = focusIntent.current
    focusIntent.current = null
    if (!intent || intent.workspaceId !== workspaceId || intent.tabs !== tabs || intent.activeId !== activeId) return
    const root = shell.current
    if (!root || root.closest('[hidden], [inert], [aria-hidden="true"]')) return
    if (root.ownerDocument.activeElement !== root.ownerDocument.body) return
    // 同一种工具可打开多份；只认 store 选中的唯一标签。最后一个关闭时回对应入口。
    const selector = activeId
      ? `button[data-pane-tab-id="${CSS.escape(activeId)}"]`
      : `button[data-pane-pick="${intent.kind}"]`
    const target = root.querySelector<HTMLButtonElement>(selector)
    if (target?.getClientRects().length) target.focus()
  }, [workspaceId, tabs, activeId])

  const pickerTitleId = useId()
  const empty = tabs.length === 0

  return (
    <section
      ref={shell}
      data-pane-shell-deco="off"
      data-testid="right-pane-shell"
      className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-3xl shadow-card"
    >
      {empty ? (
        <div className="flex h-12 shrink-0 items-center gap-0.5 border-b border-separator-border bg-background-secondary-default px-3">
          <h2 id={pickerTitleId} className="min-w-0 flex-1 truncate pl-1 text-body-semibold text-text-primary">
            {t("chat.workbenchTitle")}
          </h2>
          <PaneWidthToggle maximized={maximized} onToggle={onToggleWidth} />
          <QuietIconButton icon={RiContractRightLine} className="shrink-0 rounded-md" aria-label={t("chat.collapsePane")} onClick={onCollapse} />
        </div>
      ) : (
        <RightPaneChrome
          tabs={tabs}
          activeId={activeId}
          onSelect={setActiveId}
          onClose={(tab, focused) => {
            closeTab(tab.id)
            if (focused) rememberFocus(tab.kind)
          }}
          onAdd={(kind) => openTool(kind, { forceNew: true })}
          onCollapse={onCollapse}
          maximized={maximized}
          onToggleWidth={onToggleWidth}
        />
      )}

      {empty ? (
        <RightPanePicker
          labelledBy={pickerTitleId}
          onPick={(kind) => {
            openTool(kind)
            rememberFocus(kind)
          }}
        />
      ) : (
        tabs.map((tab) => (
          <div
            key={tab.id}
            data-inspector-tab-body=""
            hidden={tab.id !== activeId}
            className={
              tab.id === activeId ? "flex min-h-0 flex-1 flex-col" : "hidden min-h-0 flex-1 flex-col"
            }
          >
            <RightPaneTabBody
              tab={tab}
              active={tab.id === activeId}
              workspaceId={workspaceId}
              changes={changes}
              additions={additions}
              deletions={deletions}
              selectedFilePath={selectedFilePath}
              selectedFileContent={selectedFileContent}
              onSelectFile={onSelectFile}
            />
          </div>
        ))
      )}
    </section>
  )
}
