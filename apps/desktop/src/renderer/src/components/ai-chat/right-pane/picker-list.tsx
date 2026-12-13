/** 工作台启动面板：按审阅和运行用途分组，选择后再打开现有工具。 */
import { useId } from "react"
import { cx } from "@/utils/cx"
import { useT } from "@renderer/i18n"
import { useSettingsSnapshot } from "@renderer/hooks/use-settings-snapshot"
import { PANE_FOCUS, getRightPaneTools, type RightPaneToolDef } from "./constants"
import { WORKBENCH_TOOL_GROUPS } from "./workbench-tool-groups"
import type { RightPaneKind } from "./right-pane.types"

export function RightPanePicker({
  labelledBy,
  onPick
}: {
  labelledBy: string
  onPick: (kind: RightPaneKind) => void
}) {
  const t = useT()
  const { data } = useSettingsSnapshot()
  const tools = getRightPaneTools(t, data?.preferences.keybindings ?? [])
  const lookup = new Map(tools.map((tool) => [tool.kind, tool]))

  return (
    <section
      data-testid="workbench-picker"
      aria-labelledby={labelledBy}
      className="@container min-h-0 flex-1 scroll-py-2 overflow-y-auto overscroll-contain px-2 py-3"
    >
      <div className="mx-auto flex w-full max-w-md flex-col gap-3">
        <p className="px-2 text-caption-1-regular text-text-secondary wrap-anywhere">{t("chat.workbenchHint")}</p>
        {WORKBENCH_TOOL_GROUPS.map((group, index) => (
          <section key={group.label} aria-labelledby={`${labelledBy}-${index}`}>
            <h3
              id={`${labelledBy}-${index}`}
              className="mb-1 flex items-center gap-3 px-2 text-caption-1-semibold text-text-secondary wrap-anywhere"
            >
              {t(group.label)}
              <span aria-hidden className="h-px flex-1 bg-separator-border-strong" />
            </h3>
            <ul>
              {group.kinds.map((kind) => {
                const tool = lookup.get(kind)
                return tool ? <WorkbenchToolRow key={kind} tool={tool} onPick={onPick} /> : null
              })}
            </ul>
          </section>
        ))}
      </div>
    </section>
  )
}

function WorkbenchToolRow({
  tool,
  onPick
}: {
  tool: RightPaneToolDef
  onPick: (kind: RightPaneKind) => void
}) {
  const Icon = tool.icon
  const id = useId()
  return (
    <li>
      <button
        type="button"
        data-testid={`pane-pick-${tool.kind}`}
        data-pane-pick={tool.kind}
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-hint`}
        onClick={() => onPick(tool.kind)}
        className={cx(
          "group flex w-full min-w-0 items-start gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-background-secondary-hover focus-visible:bg-background-secondary-hover motion-reduce:transition-none",
          PANE_FOCUS
        )}
      >
        <Icon
          className="mt-0.5 size-4 shrink-0 text-foreground-icon-secondary group-hover:text-text-primary group-focus-visible:text-text-primary"
          aria-hidden
        />
        <span className="min-w-0 flex-1 wrap-anywhere">
          <span className="flex flex-wrap items-start justify-between gap-x-2 gap-y-0.5">
            <span id={`${id}-label`} className="min-w-0 text-body-medium text-text-primary">
              {tool.label}
            </span>
            {tool.shortcut ? (
              <kbd
                className="ml-auto mt-0.5 hidden max-w-full shrink-0 rounded-md border border-separator-border-strong px-1.5 text-caption-2-medium text-text-secondary @[18rem]:inline"
                aria-hidden
              >
                {tool.shortcut}
              </kbd>
            ) : null}
          </span>
          <span id={`${id}-hint`} className="block text-caption-1-regular text-text-secondary">
            {tool.hint}
          </span>
        </span>
      </button>
    </li>
  )
}
