/**
 * 上下文检查器：会话压缩卡片。
 */
import { useState } from "react"
import { RiSparklingLine } from "@remixicon/react"
import { DEFAULT_KEEP_RECENT } from "@enjoy-agents/agent-core/compaction"
import { useT } from "@renderer/i18n"
import { useSessionCompaction } from "./use-session-compaction"
import { CompactedBody } from "./compaction-card-compacted"
import { UncompactedBody } from "./compaction-card-idle"
import type { CompactionCardProps } from "./compaction.types"

export function InspectorCompactionCard({ sessionId, messageCount }: CompactionCardProps) {
  const { compaction, isCompacting, compact, clearCompaction } = useSessionCompaction(sessionId)
  const [showSummary, setShowSummary] = useState(false)
  const [copied, setCopied] = useState(false)

  const handleCopySummary = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // 剪贴板失败静默
    }
  }

  return (
    <section className="flex flex-col gap-3 px-1 py-3">
      <CompactionCardHeader isCompacted={Boolean(compaction)} />
      {compaction ? (
        <CompactedBody
          compaction={compaction}
          isCompacting={isCompacting}
          showSummary={showSummary}
          copied={copied}
          onToggleSummary={() => setShowSummary((prev) => !prev)}
          onCopySummary={handleCopySummary}
          onRecompact={() => void compact(DEFAULT_KEEP_RECENT)}
          onClear={() => void clearCompaction()}
        />
      ) : (
        <UncompactedBody
          messageCount={messageCount}
          isCompacting={isCompacting}
          onCompact={() => void compact(DEFAULT_KEEP_RECENT)}
        />
      )}
    </section>
  )
}

function CompactionCardHeader({ isCompacted }: { isCompacted: boolean }) {
  const t = useT()
  return (
    <div className="flex flex-wrap items-center justify-between gap-1.5">
      <h3 className="flex items-center gap-1.5 text-caption-1-semibold text-text-primary">
        <RiSparklingLine className="size-4 text-foreground-icon-secondary" aria-hidden />
        {t("chat.inspectorCompactionTitle")}
      </h3>
      <span className="text-caption-1-regular text-text-secondary">
        {isCompacted ? t("chat.inspectorCompactionActive") : t("chat.inspectorCompactionInactive")}
      </span>
    </div>
  )
}
