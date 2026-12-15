/**
 * 账本一行：文件名 + 类型标；命令是 $ 摘要。组头已经标明读/改，行上不再重复动词。
 */
import { useId, useState } from "react"
import { RiArrowDownSLine, RiCheckboxCircleLine, RiErrorWarningLine, RiForbidLine, RiShieldLine, RiTerminalBoxLine, RiTimeLine } from "@remixicon/react"
import { cx } from "@/utils/cx"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useT } from "@renderer/i18n"
import { isDevCopyEnabled } from "@renderer/lib/dev-copy"
import { FileTypeIcon } from "@renderer/components/ai-chat/file-type-icon"
import { formatLedgerErrorUserText } from "./ledger-error-copy"
import { ledgerOpensSources } from "./format-ledger-entry"
import type { RunLedgerEntry } from "./run-ledger.types"
import { formatEstimatedCost } from "../usage/format-estimated-cost"

export function RunLedgerRow({
  entry,
  selected,
  onOpen
}: {
  entry: RunLedgerEntry
  selected?: boolean
  onOpen: (entry: RunLedgerEntry) => void
}) {
  if (entry.kind === "usage") return <UsageRow entry={entry} />
  if (entry.kind === "command") {
    return <CommandRow entry={entry} selected={selected === true} />
  }
  return <FileRow entry={entry} selected={selected === true} onOpen={onOpen} />
}

function FileRow({
  entry,
  selected,
  onOpen
}: {
  entry: RunLedgerEntry
  selected: boolean
  onOpen: (entry: RunLedgerEntry) => void
}) {
  const name = entry.fileName || entry.title
  const opens = ledgerOpensSources(entry)
  return (
    <button
      type="button"
      data-testid="run-ledger-row"
      data-kind={entry.kind}
      title={entry.path || name}
      onClick={() => {
        if (opens) onOpen(entry)
      }}
      className={cx(
        "flex w-full items-center gap-2 px-3 py-1.5 text-left outline-none",
        "focus-visible:ring-2 focus-visible:ring-border-focus-ring",
        selected
          ? "bg-accent-50"
          : "hover:bg-background-secondary-hover"
      )}
    >
      <FileTypeIcon name={name} size={14} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-caption-1-medium text-text-primary">{name}</span>
        {entry.pathHint ? (
          <span className="mt-px block truncate font-mono text-caption-2-regular text-text-tertiary">
            {entry.pathHint}
          </span>
        ) : null}
        {entry.kind === "error" && entry.detail ? (
          <LedgerErrorDetail raw={entry.detail} />
        ) : null}
      </span>
    </button>
  )
}

function CommandRow({ entry, selected }: { entry: RunLedgerEntry; selected: boolean }) {
  const t = useT()
  const [expanded, setExpanded] = useState(false)
  const outputId = useId()
  const commandOutcome = entry.commandOutcome ?? "awaiting-result"
  const commandStatus = {
    "awaiting-approval": [RiShieldLine, "sessionOps.ledgerCommandApproval"],
    "awaiting-result": [RiTimeLine, "sessionOps.ledgerCommandPending"],
    "not-executed": [RiForbidLine, "sessionOps.ledgerCommandNotExecuted"],
    succeeded: [RiCheckboxCircleLine, "sessionOps.ledgerCommandOk"],
    failed: [RiErrorWarningLine, "sessionOps.ledgerCommandFail"]
  } as const
  const [StatusIcon, outcomeKey] = commandStatus[commandOutcome]
  const outcome = t(outcomeKey)
  const output = entry.output?.trim() ? entry.output : undefined
  const rowClass = "flex min-h-8 w-full min-w-0 items-center gap-2 px-3 py-1.5 text-left"
  const summary = (
    <>
      <RiTerminalBoxLine className="size-3.5 shrink-0 text-text-tertiary" aria-hidden />
      <span className="min-w-0 flex-1 truncate font-mono text-caption-1-regular text-text-primary" title={entry.title}>
        {entry.title}
      </span>
      <span className={cx(
        "flex shrink-0 items-center gap-1 whitespace-nowrap text-caption-2-regular",
        commandOutcome === "failed" ? "text-status-yellow-text" : "text-text-secondary"
      )}>
        <StatusIcon className="size-3.5 shrink-0" aria-hidden />
        {outcome}
      </span>
    </>
  )

  if (!output) {
    return (
      <div data-testid="run-ledger-row" data-kind="command" className={cx(rowClass, selected && "bg-background-secondary-default")}>
        {summary}
      </div>
    )
  }

  return (
    <div className={cx(selected && "bg-background-secondary-default")}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid="run-ledger-row"
            data-kind="command"
            aria-expanded={expanded}
            aria-controls={outputId}
            onClick={() => setExpanded((open) => !open)}
            className={cx(rowClass, "cursor-pointer outline-none hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring")}
          >
            {summary}
            <RiArrowDownSLine className={cx("size-4 shrink-0 text-text-tertiary", expanded && "rotate-180")} aria-hidden />
          </button>
        </TooltipTrigger>
        <TooltipContent
          side="left"
          className="max-w-72 whitespace-pre-wrap break-all border border-border-button-default bg-background-primary-default text-caption-2-regular text-text-primary shadow-card"
        >
          {entry.title}
        </TooltipContent>
      </Tooltip>
      <div id={outputId} hidden={!expanded}>
        {expanded ? (
          <pre
            data-testid="run-ledger-command-output"
            className="mx-3 mb-1.5 max-h-32 overflow-auto whitespace-pre-wrap break-all rounded-md bg-background-secondary-default px-2 py-1 font-mono text-caption-2-regular text-text-secondary"
          >
            {output}
          </pre>
        ) : null}
      </div>
    </div>
  )
}

function UsageRow({ entry }: { entry: RunLedgerEntry }) {
  const t = useT()
  const tokens = Number(entry.title)
  if (!Number.isFinite(tokens) || tokens <= 0) return null
  const chrome = formatEstimatedCost(entry.estimatedCost, t, {
    engineLabel: entry.costEngineLabel
  })
  const notReportedNote =
    entry.estimatedCost?.status === "not_reported"
      ? t("sessionOps.ledgerUsageNotReported")
      : null
  return (
    <div data-testid="run-ledger-row" data-kind="usage" className="px-3 py-2">
      <p
        className="flex items-baseline justify-between gap-2 font-mono text-caption-2-regular tabular-nums text-text-tertiary"
        title={chrome.title || undefined}
      >
        <span>{t("sessionOps.ledgerUsageTokens", { n: formatTokenCount(tokens) })}</span>
        {chrome.text ? (
          <span
            data-testid="run-ledger-usage-cost"
            className="shrink-0 font-sans text-caption-2-regular text-text-secondary"
          >
            {chrome.prefix ? (
              <span className="mr-1 text-caption-2-regular text-text-tertiary">{chrome.prefix}</span>
            ) : null}
            {chrome.text}
          </span>
        ) : null}
      </p>
      {notReportedNote ? (
        <p className="mt-1 font-sans text-caption-2-regular text-text-tertiary">{notReportedNote}</p>
      ) : null}
    </div>
  )
}

function LedgerErrorDetail({ raw }: { raw: string }) {
  const t = useT()
  return (
    <span className="mt-px block truncate text-caption-2-regular text-status-yellow-text">
      {formatLedgerErrorUserText(raw, t, isDevCopyEnabled())}
    </span>
  )
}

function formatTokenCount(n: number): string {
  if (n < 1000) return String(n)
  const k = n / 1000
  const compact = k >= 10 ? k.toFixed(0) : k.toFixed(1).replace(/\.0$/, "")
  return `${compact}k`
}
