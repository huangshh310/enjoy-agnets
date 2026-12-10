/** 提示收藏：固定标题与搜索区，列表独立滚动。 */
import type { Ref } from "react"
import {
  RiArrowDownLine,
  RiBookmarkLine,
  RiCloseLine,
  RiHistoryLine,
  RiSearchLine,
  RiStarFill,
  RiStarLine
} from "@remixicon/react"
import { useT } from "@renderer/i18n"
import { cx } from "@/utils/cx"
import type { PromptLibraryRow } from "./prompt-library-types.ts"

const iconButton =
  "flex size-7 shrink-0 items-center justify-center rounded-md text-foreground-icon-secondary outline-none transition-colors hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring"

type PromptPanelProps = {
  titleId: string
  searchRef: Ref<HTMLInputElement>
  query: string
  onQueryChange: (value: string) => void
  onClearSearch: () => void
  starred: PromptLibraryRow[]
  recent: PromptLibraryRow[]
  read: "idle" | "loading" | "ready" | "error"
  saving: boolean
  saveFailed: boolean
  onRetry: () => void
  onInsert: (row: PromptLibraryRow) => void
  onToggleStar: (row: PromptLibraryRow) => void
  onClose: () => void
  running: boolean
}

export function ComposerPromptLibraryPopover(props: PromptPanelProps) {
  const t = useT()
  const { titleId, searchRef, query, onQueryChange, onClose, running } = props
  return (
    <div data-testid="prompt-library-popover" className="flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 items-start justify-between gap-3 px-4 pb-2 pt-3">
        <div className="min-w-0">
          <h2 id={titleId} className="flex items-center gap-2 text-body-medium text-text-primary">
            <RiBookmarkLine className="size-4 shrink-0 text-accent-500" aria-hidden />
            {t("chat.promptLibraryTitle")}
          </h2>
          <p className="mt-1 text-caption-2-regular text-text-secondary">
            {t("chat.promptLibraryHint")}
          </p>
        </div>
        <button
          type="button"
          data-testid="prompt-library-close"
          aria-label={t("chat.promptLibraryClose")}
          onClick={onClose}
          className={iconButton}
        >
          <RiCloseLine className="size-4" aria-hidden />
        </button>
      </header>

      <div className="shrink-0 border-b border-separator-border px-4 pb-3">
        <label className="flex h-9 items-center gap-2 rounded-lg border border-separator-border bg-background-secondary-default px-2.5 focus-within:ring-2 focus-within:ring-border-focus-ring">
          <RiSearchLine className="size-4 shrink-0 text-foreground-icon-secondary" aria-hidden />
          <input
            ref={searchRef}
            data-testid="prompt-library-search"
            type="search"
            aria-label={t("chat.promptLibrarySearchLabel")}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder={t("chat.promptLibrarySearch")}
            className="min-w-0 flex-1 bg-transparent text-caption-1-regular text-text-primary outline-none placeholder:text-text-placeholder"
          />
        </label>
      </div>

      <PromptResults {...props} />
      {running ? (
        <p
          data-testid="prompt-library-running-note"
          className="shrink-0 border-t border-separator-border px-4 py-2 text-caption-2-regular text-text-secondary"
        >
          {t("chat.promptLibraryPrefillRunning")}
        </p>
      ) : null}
    </div>
  )
}

function PromptResults({
  query,
  starred,
  recent,
  read,
  saving,
  saveFailed,
  onRetry,
  onInsert,
  onToggleStar,
  onClearSearch
}: PromptPanelProps) {
  const t = useT()
  const loading = read === "idle" || read === "loading"
  const empty = starred.length === 0 && recent.length === 0
  const rowActions = { onInsert, onToggleStar, disabled: loading || saving }
  return (
    <div
      data-testid="prompt-library-results"
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-2"
    >
      <div aria-live="polite" className="text-caption-1-regular text-text-secondary">
        {loading ? <p className="px-1 py-2">{t("chat.promptLibraryLoading")}</p> : null}
        {read === "error" ? (
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-separator-border bg-background-secondary-default px-2.5 py-2">
            <p className="text-text-error-primary">{t("chat.promptLibraryReadError")}</p>
            <button type="button" onClick={onRetry} className={smallAction}>
              {t("chat.promptLibraryRetry")}
            </button>
          </div>
        ) : null}
        {saveFailed ? (
          <p className="px-1 py-2 text-text-error-primary">{t("chat.promptLibrarySaveError")}</p>
        ) : null}
      </div>
      {empty && read === "ready" ? (
        <div
          data-testid="prompt-library-empty"
          className="flex flex-col items-center gap-2 px-2 py-6 text-center text-caption-1-regular text-text-secondary"
        >
          <RiSearchLine aria-hidden className="size-5 text-foreground-icon-secondary" />
          <p>{query.trim() ? t("chat.promptLibraryNoMatch") : t("chat.promptLibraryEmpty")}</p>
          {query.trim() ? (
            <button type="button" onClick={onClearSearch} className={smallAction}>
              {t("chat.promptLibraryClearSearch")}
            </button>
          ) : null}
        </div>
      ) : null}
      <PromptSection rows={starred} kind="starred" {...rowActions} />
      <PromptSection rows={recent} kind="recent" {...rowActions} />
    </div>
  )
}

const smallAction =
  "rounded-md px-2 py-1 text-caption-1-medium text-text-primary outline-none hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"

type RowActions = {
  onInsert: (row: PromptLibraryRow) => void
  onToggleStar: (row: PromptLibraryRow) => void
  disabled: boolean
}

function PromptSection({
  rows,
  kind,
  ...actions
}: RowActions & {
  rows: PromptLibraryRow[]
  kind: "starred" | "recent"
}) {
  const t = useT()
  if (!rows.length) return null
  const starred = kind === "starred"
  const Icon = starred ? RiStarLine : RiHistoryLine
  return (
    <section
      data-testid={starred ? "prompt-library-starred" : "prompt-library-recent"}
      className="mb-2 last:mb-0"
    >
      <h3 className="flex items-center gap-2 px-1.5 py-1.5 text-caption-1-medium text-text-secondary">
        <Icon className="size-3.5 shrink-0" aria-hidden />
        {t(starred ? "chat.promptLibraryStarred" : "chat.promptLibraryRecent")}
        <span className="ml-auto text-caption-2-regular text-text-tertiary" aria-hidden>
          {rows.length}
        </span>
      </h3>
      <ul className="flex flex-col gap-1">
        {rows.map((row) => (
          <PromptRow key={row.id} row={row} {...actions} />
        ))}
      </ul>
    </section>
  )
}

function PromptRow({
  row,
  onInsert,
  onToggleStar,
  disabled
}: RowActions & { row: PromptLibraryRow }) {
  const t = useT()
  return (
    <li
      data-testid="prompt-library-row"
      className="flex items-center gap-1 rounded-lg border border-separator-border bg-background-secondary-default px-1.5 py-1"
    >
      <button
        type="button"
        data-testid="prompt-library-insert"
        onClick={() => onInsert(row)}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left outline-none hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring"
      >
        <span className="line-clamp-2 min-w-0 flex-1 wrap-anywhere text-caption-1-regular text-text-primary">
          {row.text}
        </span>
        <RiArrowDownLine aria-hidden className="size-3.5 shrink-0 text-foreground-icon-secondary" />
      </button>
      <button
        type="button"
        data-testid="prompt-library-star"
        aria-label={t("chat.promptLibraryStar")}
        title={t(row.starred ? "chat.promptLibraryUnstar" : "chat.promptLibraryStar")}
        aria-pressed={row.starred}
        aria-disabled={disabled}
        onClick={() => {
          if (!disabled) onToggleStar(row)
        }}
        className={cx(iconButton, row.starred && "text-accent-500", disabled && "opacity-50")}
      >
        {row.starred ? (
          <RiStarFill className="size-4" aria-hidden />
        ) : (
          <RiStarLine className="size-4" aria-hidden />
        )}
      </button>
    </li>
  )
}
