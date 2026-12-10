/** 已归档：筛选与永久删除分区，窄窗下工具栏和会话行自然换行。 */
import type { Ref } from "react"
import {
  RiDeleteBinLine,
  RiFolder6Line,
  RiInboxArchiveLine,
  RiInboxUnarchiveLine,
  RiSearchLine
} from "@remixicon/react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select"
import { dateLocale, useI18n, useT } from "@renderer/i18n"
import { formatArchivedAt, type ArchivedChatGroup, type ArchivedChatRow } from "./archived-chats"

export function ArchiveFilters({
  query,
  workspace,
  projects,
  searchRef,
  onQuery,
  onWorkspace
}: {
  query: string
  workspace: string
  projects: { id: string; name: string }[]
  searchRef: Ref<HTMLInputElement>
  onQuery: (value: string) => void
  onWorkspace: (value: string) => void
}) {
  const t = useT()
  const selectedName =
    projects.find((item) => item.id === workspace)?.name ?? t("settings.archived.allProjects")
  return (
    <div className="flex flex-wrap gap-2" data-testid="archive-filters">
      <div className="relative min-w-0 flex-1 basis-56">
        <RiSearchLine
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-foreground-icon-tertiary"
        />
        <Input
          ref={searchRef}
          type="search"
          aria-label={t("settings.archived.search")}
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder={t("settings.archived.search")}
          className="pl-8"
        />
      </div>
      <Select value={workspace} onValueChange={onWorkspace}>
        <SelectTrigger
          aria-label={t("settings.archived.projectFilter")}
          className="w-full min-w-0 flex-1 basis-40 text-text-primary [&>[data-slot=select-value]]:min-w-0"
        >
          <SelectValue>
            <span className="truncate text-text-primary">{selectedName}</span>
          </SelectValue>
        </SelectTrigger>
        <SelectContent align="end" className="max-w-(--radix-select-content-available-width)">
          <SelectItem value="all">{t("settings.archived.allProjects")}</SelectItem>
          {projects.map((project) => (
            <SelectItem key={project.id} value={project.id} className="break-all">
              {project.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

export function ArchiveListState({
  state,
  retrying,
  onRetry,
  onClear
}: {
  state: "empty" | "no-match" | "loading" | "error"
  retrying: boolean
  onRetry: () => void
  onClear: () => void
}) {
  const t = useT()
  const title = {
    empty: "settings.archived.empty",
    "no-match": "settings.archived.noMatches",
    loading: "settings.archived.loading",
    error: "settings.archived.loadError"
  } as const
  return (
    <div className="flex min-h-36 flex-col items-center justify-center gap-3 rounded-xl border border-separator-border bg-background-secondary-default px-5 py-6 text-center">
      <RiInboxArchiveLine aria-hidden="true" className="size-6 text-foreground-icon-secondary" />
      <div role={state === "error" ? "alert" : "status"}>
        <p className="text-body-medium text-text-primary">{t(title[state])}</p>
        {state === "no-match" || state === "empty" ? (
          <p className="mt-1 text-caption-1-regular text-text-secondary">
            {t(
              state === "no-match"
                ? "settings.archived.noMatchesHint"
                : "settings.archived.emptyHint"
            )}
          </p>
        ) : null}
      </div>
      {state === "error" ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-disabled={retrying}
          onClick={() => !retrying && onRetry()}
        >
          {t(retrying ? "settings.archived.loading" : "settings.archived.retry")}
        </Button>
      ) : null}
      {state === "no-match" ? (
        <Button type="button" variant="outline" size="sm" onClick={onClear}>
          {t("settings.archived.clearFilters")}
        </Button>
      ) : null}
    </div>
  )
}

type ArchiveRowActions = {
  disableActions: boolean
  onRestore: (id: string, trigger: HTMLButtonElement) => void
  onAskDelete: (id: string, trigger: HTMLButtonElement) => void
}

export function ArchivedGroup({
  group,
  actions
}: {
  group: ArchivedChatGroup
  actions: ArchiveRowActions
}) {
  const t = useT()
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1">
        <h2 className="flex min-w-0 items-start gap-2 text-body-medium text-text-primary">
          <RiFolder6Line
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-foreground-icon-secondary"
          />
          <span className="line-clamp-2 min-w-0 wrap-anywhere" title={group.workspaceName}>
            {group.workspaceName}
          </span>
        </h2>
        <span className="text-caption-2-medium text-text-secondary">
          {t("settings.archived.chatCount", { count: group.chats.length })}
        </span>
      </div>
      <ul className="divide-y divide-separator-border rounded-xl border border-separator-border bg-background-primary-default">
        {group.chats.map((chat) => (
          <ArchivedChatItem key={chat.id} chat={chat} actions={actions} />
        ))}
      </ul>
    </section>
  )
}

function ArchivedChatItem({
  chat,
  actions
}: {
  chat: ArchivedChatRow
  actions: ArchiveRowActions
}) {
  const t = useT()
  const { locale } = useI18n()
  return (
    <li className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-2.5">
      <div className="min-w-0 flex-1 basis-40">
        <p
          className="line-clamp-2 wrap-anywhere text-body-medium text-text-primary"
          title={chat.title}
        >
          {chat.title}
        </p>
        <p className="mt-0.5 text-caption-2-regular text-text-secondary">
          {formatArchivedAt(chat.archivedAt, dateLocale(locale))}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={t("settings.archived.restoreNamed", { title: chat.title })}
          aria-disabled={actions.disableActions}
          className="aria-disabled:opacity-60"
          data-testid="archived-row-restore"
          onClick={(event) =>
            !actions.disableActions && actions.onRestore(chat.id, event.currentTarget)
          }
        >
          <RiInboxUnarchiveLine aria-hidden="true" className="size-3.5" />
          {t("settings.archived.unarchive")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t("settings.archived.deleteNamed", { title: chat.title })}
          aria-disabled={actions.disableActions}
          title={t("common.delete")}
          data-testid="archived-row-delete"
          className="text-text-tertiary hover:text-text-error-primary aria-disabled:opacity-60"
          onClick={(event) =>
            !actions.disableActions && actions.onAskDelete(chat.id, event.currentTarget)
          }
        >
          <RiDeleteBinLine aria-hidden="true" className="size-3.5" />
        </Button>
      </div>
    </li>
  )
}

export function ArchiveDangerZone({
  count,
  disabled,
  onAskDelete
}: {
  count: number
  disabled: boolean
  onAskDelete: (trigger: HTMLButtonElement) => void
}) {
  const t = useT()
  return (
    <section
      aria-label={t("settings.archived.manageArchive")}
      className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-separator-border px-1 pt-4"
    >
      <div className="min-w-0 flex-1 basis-52">
        <h2 className="text-body-medium text-text-primary">
          {t("settings.archived.manageArchive")}
        </h2>
        <p className="mt-0.5 text-caption-1-regular text-text-secondary">
          {t("settings.archived.deleteAllScope", { count })}
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        data-testid="delete-all-archived"
        aria-disabled={disabled}
        className="aria-disabled:opacity-60"
        onClick={(event) => !disabled && onAskDelete(event.currentTarget)}
      >
        <RiDeleteBinLine aria-hidden="true" className="size-3.5 text-text-error-primary" />
        {t("settings.archived.deleteAll")}
      </Button>
    </section>
  )
}
