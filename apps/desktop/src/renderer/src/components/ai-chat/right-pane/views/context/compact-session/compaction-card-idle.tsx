/**
 * 未压缩态：说明 + 手动压缩。不编造预计节省。
 */
import { RiSparklingLine } from "@remixicon/react"
import { cx } from "@/utils/cx"
import { useT } from "@renderer/i18n"

export function UncompactedBody({
  messageCount,
  isCompacting,
  onCompact
}: {
  messageCount: number
  isCompacting: boolean
  onCompact: () => void
}) {
  const t = useT()
  if (messageCount <= 2 && !isCompacting) {
    return <p className="text-caption-1-regular text-text-secondary">{t("chat.compactSessionTooShort")}</p>
  }

  return (
    <div className="flex flex-col gap-2.5 text-caption-1-regular text-text-secondary">
      <p>{t("chat.inspectorCompactionSuggest")}</p>
      <button
        type="button"
        disabled={isCompacting}
        onClick={onCompact}
        className={cx(
          "focus-ring flex w-fit items-center gap-1.5 rounded-md px-2.5 py-1.5 text-caption-1-medium transition-colors",
          "bg-cta text-cta-foreground hover:bg-cta-hover cursor-pointer disabled:cursor-wait"
        )}
      >
        <RiSparklingLine className={cx("size-3.5", isCompacting && "animate-spin")} />
        <span>
          {isCompacting ? t("chat.inspectorCompactionCompacting") : t("chat.inspectorCompactionCompactNow")}
        </span>
      </button>
    </div>
  )
}
