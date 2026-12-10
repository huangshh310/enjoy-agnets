/** 工作台启动面板：按审阅和运行用途分组，选择后再打开现有工具。 */
import { useId } from "react"
import { cx } from "@/utils/cx"
import { useT } from "@renderer/i18n"
import { useSettingsSnapshot } from "@renderer/hooks/use-settings-snapshot"
import { PANE_FOCUS, getRightPaneTools, type RightPaneToolDef } from "./constants"
import { WORKBENCH_TOOL_GROUPS } from "./workbench-tool-groups"
import type { RightPaneKind } from "./right-pane.types"

export function RightPanePicker({ onPick }: { onPick: (kind: RightPaneKind) => void }) {
  const t = useT()
  const id = useId()
  const { data } = useSettingsSnapshot()
  const tools = getRightPaneTools(t, data?.preferences.keybindings ?? [])
  const lookup = new Map(tools.map((tool) => [tool.kind, tool]))

  return (
    <section
      data-testid="workbench-picker"
      aria-labelledby={id}
      className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain bg-background-primary-default px-4 pb-5 pt-1"
    >
      <div className="mx-auto flex w-full max-w-md flex-col gap-4">
        <div className="border-b border-separator-border px-1 pb-3">
          <h2 id={id} className="text-title-3-semibold text-text-primary">
            {t("chat.workbenchTitle")}
          </h2>
          <p className="mt-1 text-caption-1-regular text-text-secondary">
            {t("chat.workbenchHint")}
          </p>
        </div>
        {WORKBENCH_TOOL_GROUPS.map((group, index) => (
          <section key={group.label} aria-labelledby={`${id}-${index}`}>
            <h3
              id={`${id}-${index}`}
              className="mb-1.5 px-1 text-caption-1-medium text-text-secondary"
            >
              {t(group.label)}
            </h3>
            <ul className="divide-y divide-separator-border rounded-xl border border-separator-border">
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
  return (
    <li className="first:rounded-t-xl last:rounded-b-xl">
      <button
        type="button"
        data-testid={`pane-pick-${tool.kind}`}
        onClick={() => onPick(tool.kind)}
        className={cx(
          "flex w-full min-w-0 items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-background-secondary-hover",
          PANE_FOCUS
        )}
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-background-secondary-default text-foreground-icon-secondary">
          <Icon className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1 wrap-anywhere">
          <span className="block text-body-medium text-text-primary">{tool.label}</span>
          <span className="block text-caption-2-regular text-text-secondary">{tool.hint}</span>
        </span>
        {tool.shortcut ? (
          <kbd
            className="hidden shrink-0 self-center rounded-md bg-background-secondary-default px-1.5 py-0.5 text-caption-2-medium text-text-secondary @[18rem]:inline"
            aria-hidden
          >
            {tool.shortcut}
          </kbd>
        ) : null}
      </button>
    </li>
  )
}
