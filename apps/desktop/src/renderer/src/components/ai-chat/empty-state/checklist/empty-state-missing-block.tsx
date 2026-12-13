/**
 * 未安装：元数据条上的折叠；展开用下拉，有就绪时默认收起。
 */
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useState } from "react"
import { RiArrowDownSLine } from "@remixicon/react"
import type { AgentToolPublic } from "@enjoy-agents/ipc-contract"
import { useT } from "@renderer/i18n"
import { EmptyStateMissingRow } from "./empty-state-missing-row"

export function EmptyStateMissingBlock({
  missing,
  defaultOpen
}: {
  missing: AgentToolPublic[]
  defaultOpen: boolean
}) {
  const t = useT()
  const [userOpen, setUserOpen] = useState<boolean | null>(null)
  const open = userOpen ?? defaultOpen

  if (missing.length === 0) {
    return (
      <p className="sr-only">
        {t("chat.emptyMissing")} {t("chat.emptyMissingNone")}
      </p>
    )
  }

  return (
    <Popover open={open} onOpenChange={setUserOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex items-center gap-1 min-h-7 rounded-md px-1.5 py-1 outline-none hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        >
          <span className="text-caption-2-medium text-text-secondary">
            {t("chat.emptyAvailableEngines", { count: missing.length })}
          </span>
          <RiArrowDownSLine
            className={`size-3.5 shrink-0 text-text-secondary transition-transform ${open ? "rotate-180" : ""}`}
            aria-hidden
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={12}
        aria-label={t("chat.emptyMissing")}
        className="max-h-[min(18rem,var(--radix-popover-content-available-height))] w-64 overflow-y-auto rounded-xl border-border-button-default bg-background-primary-default p-1.5 shadow-card"
      >
        <ul>
          {missing.map((item) => (
            <EmptyStateMissingRow key={item.id} agent={item} />
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
