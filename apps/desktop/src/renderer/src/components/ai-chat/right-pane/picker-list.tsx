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
      className="@container flex min-h-0 flex-1 flex-col scroll-py-2 overflow-y-auto overscroll-contain px-3 py-3"
    >
      <div className="m-auto flex w-full max-w-sm shrink-0 flex-col gap-4">
        <p className="sr-only">{t("chat.workbenchHint")}</p>
        {WORKBENCH_TOOL_GROUPS.map((group, index) => (
          <section key={group.label} aria-labelledby={`${labelledBy}-${index}`}>
            <h3
              id={`${labelledBy}-${index}`}
              className="mb-1 px-2 text-caption-1-medium text-text-secondary wrap-anywhere"
            >
              {t(group.label)}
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
        title={tool.hint}
        onClick={() => onPick(tool.kind)}
        className={cx(
          "group flex min-h-10 w-full min-w-0 cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-background-secondary-hover focus-visible:bg-background-secondary-hover motion-reduce:transition-none",
          PANE_FOCUS
        )}
      >
        <Icon
          className="size-4 shrink-0 text-foreground-icon-secondary group-hover:text-text-primary group-focus-visible:text-text-primary"
          aria-hidden
        />
        <span id={`${id}-label`} className="min-w-0 flex-1 text-body-medium text-text-primary wrap-anywhere">
          {tool.label}
        </span>
        <span id={`${id}-hint`} className="sr-only">{tool.hint}</span>
        {tool.shortcut ? (
          <kbd aria-hidden className="hidden max-w-1/2 truncate font-sans text-caption-1-regular text-text-secondary @[18rem]:inline">
            {tool.shortcut}
          </kbd>
        ) : null}
      </button>
    </li>
  )
}
