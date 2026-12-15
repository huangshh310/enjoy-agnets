/**
 * 知识页 CompactHeader：诚实指标、添加来源（outline）、管理索引。
 */
import { RiAddLine, RiDatabase2Line } from "@remixicon/react"
import { Button } from "@/components/ui/button"
import { useT } from "@renderer/i18n"
import type { KnowledgeStats } from "./types/knowledge-ui.types"

export function KnowledgePageHeader({
  stats,
  hasSources,
  onOpenIndexDrawer,
  onAdd,
  onUnavailableClick
}: {
  stats: KnowledgeStats
  hasSources: boolean
  onOpenIndexDrawer: () => void
  onAdd: () => void
  onUnavailableClick?: () => void
}) {
  const t = useT()
  const hasFaulty = stats.unavailable.length > 0

  return (
    <header className="flex flex-col gap-4 border-b border-separator-border/50 pb-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1 data-testid="page-knowledge" className="text-title-3-semibold text-text-primary">
          {t("pages.knowledge.title")}
        </h1>
        {hasSources ? (
          <p className="mt-1 text-caption-2-regular text-text-secondary">
            {t("pages.knowledge.statsAskable", { n: stats.askableChunks })}
            {hasFaulty ? (
              <button type="button" onClick={onUnavailableClick} className="ml-2 underline underline-offset-2">
                {t("pages.knowledge.statsUnavailable", { n: stats.unavailable.length })}
              </button>
            ) : null}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-2.5">
        <Button
          size="sm"
          variant="outline"
          data-testid="knowledge-open-index"
          onClick={onOpenIndexDrawer}
          className="h-8 gap-1.5 px-3 text-caption-2-medium"
        >
          <RiDatabase2Line className="size-3.5 text-text-tertiary" />
          <span>{t("pages.knowledge.manageIndex")}</span>
        </Button>
        <Button
          size="sm"
          data-testid="knowledge-add-index"
          onClick={onAdd}
          className="h-8 gap-1.5 px-3.5 text-caption-2-medium shadow-xs"
        >
          <RiAddLine className="size-3.5" />
          <span>{t("pages.knowledge.addSource")}</span>
        </Button>
      </div>
    </header>
  )
}
