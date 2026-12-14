/** 模型可上报真实总量；分项仍是估算，不能画成真实用量的百分比。 */
import { RiPieChartLine } from "@remixicon/react"
import { formatTokens } from "../../../agent-limits/agent-limits-calculator"
import { useT } from "@renderer/i18n"
import type { SessionCompaction } from "@enjoy-agents/ipc-contract"
import type { ContextWindowStats, TokenSpectrumBucketId } from "./context-inspector.types"

const BUCKET_KEYS: Record<TokenSpectrumBucketId, string> = {
  messages: "chat.inspectorBucketMessages",
  system: "chat.inspectorBucketSystem",
  mcp: "chat.inspectorBucketMcp",
  skills: "chat.inspectorBucketSkills",
  memory: "chat.inspectorBucketMemory"
}

export function InspectorTokenSpectrum({
  stats,
  compaction,
  modelLabel
}: {
  stats: ContextWindowStats
  compaction?: SessionCompaction | null
  modelLabel?: string
}) {
  const t = useT()
  const { usedTokens, maxTokens, usagePercent, buckets } = stats
  const known = maxTokens > 0

  return (
    <section className="flex flex-col gap-2.5 px-1 py-3">
      <h3 className="flex flex-wrap items-center gap-1.5 text-caption-1-semibold text-text-primary">
        <RiPieChartLine className="size-4 text-foreground-icon-secondary" aria-hidden />
        {t("chat.inspectorTokenWindow")}
        {compaction ? (
          <span className="ml-auto text-caption-2-regular text-text-secondary">
            {t("chat.inspectorCompactionSaved")} {formatTokens(compaction.savedTokens)}
          </span>
        ) : null}
      </h3>
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-caption-1-regular text-text-secondary tabular-nums">
        <span className="font-medium text-text-primary">{usedTokens.toLocaleString()} Tokens</span>
        {known ? (
          <>
            <span>/ {formatTokens(maxTokens)}</span>
            <span className="ml-auto">{t("chat.inspectorUsed")} {usagePercent}%</span>
          </>
        ) : (
          <span className="min-w-0 truncate" title={modelLabel}>{modelLabel}</span>
        )}
      </div>
      {known ? (
        <div aria-hidden className="h-1 overflow-hidden rounded-sm bg-background-secondary-default">
          <div className="h-full bg-text-secondary" style={{ width: `${Math.min(100, usagePercent)}%` }} />
        </div>
      ) : null}
      <dl className="grid gap-x-5 gap-y-1 text-caption-1-regular text-text-secondary @[22rem]:grid-cols-2">
        {buckets.map((bucket) => (
          <div key={bucket.id} className="flex min-w-0 items-baseline justify-between gap-2">
            <dt className="wrap-anywhere">{t(BUCKET_KEYS[bucket.id])}</dt>
            <dd className="shrink-0 tabular-nums">~{formatTokens(bucket.tokens)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
