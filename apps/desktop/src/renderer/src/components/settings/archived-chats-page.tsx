/** 设置「已归档的聊天」：查询状态、筛选和操作确认。 */
import { useMemo, useRef, useState } from "react"
import { useNavigate } from "@tanstack/react-router"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Button } from "@/components/ui/button"
import { useT } from "@renderer/i18n"
import { ConfirmDialog } from "@renderer/components/app-pages/confirm-dialog"
import {
  deleteAllArchivedSessions,
  deleteArchivedSession,
  unarchiveSession
} from "@renderer/hooks/workspace-lifecycle"
import { getIde, hasIde } from "@renderer/lib/ide"
import {
  archiveListStatus,
  filterArchivedChats,
  groupArchivedByWorkspace,
  type ArchivedChatRow
} from "./archived-chats"
import {
  ArchiveDangerZone,
  ArchiveFilters,
  ArchiveListState,
  ArchivedGroup
} from "./archived-chats-view"

const ARCHIVED_QUERY = ["archived-sessions"]
const EMPTY_ROWS: ArchivedChatRow[] = []

async function readArchiveRows(): Promise<ArchivedChatRow[]> {
  const rows = await getIde().session.listArchived()
  if (!Array.isArray(rows)) throw new Error("Invalid archived sessions response")
  return rows as ArchivedChatRow[]
}

function useArchiveList() {
  const available = hasIde()
  const result = useQuery({
    queryKey: ARCHIVED_QUERY,
    enabled: available,
    queryFn: readArchiveRows,
    retry: false
  })
  const rows = result.data ?? EMPTY_ROWS
  const projects = useMemo(() => {
    const map = new Map(rows.map((row) => [row.workspaceId, row.workspaceName]))
    return Array.from(map, ([id, name]) => ({ id, name }))
  }, [rows])
  const [query, setQuery] = useState("")
  const [project, setProject] = useState("all")
  // 刷新后已没有该项目的归档会话，不留下无法识别的隐藏筛选。
  const workspace = projects.some((item) => item.id === project) ? project : "all"
  const matches = useMemo(
    () => filterArchivedChats(rows, query, workspace),
    [rows, query, workspace]
  )
  const groups = useMemo(() => groupArchivedByWorkspace(matches), [matches])
  const status = archiveListStatus({
    available,
    hasData: result.data !== undefined,
    failed: result.isError,
    total: rows.length,
    matches: matches.length
  })
  return {
    result,
    projects,
    query,
    setQuery,
    workspace,
    setProject,
    groups,
    status,
    total: rows.length,
    matches: matches.length
  }
}

function useArchiveActions() {
  const queryClient = useQueryClient()
  const busyRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function run(action: () => Promise<void>) {
    if (busyRef.current) return false
    busyRef.current = true
    setBusy(true)
    setFailed(false)
    try {
      await action()
      await queryClient.invalidateQueries({ queryKey: ARCHIVED_QUERY })
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] })
      return true
    } catch {
      setFailed(true)
      return false
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }
  return { run, busy, failed, clearFailure: () => setFailed(false), isBusy: () => busyRef.current }
}

export function ArchivedChatsPage() {
  const t = useT()
  const navigate = useNavigate()
  const archive = useArchiveList()
  const actions = useArchiveActions()
  const searchRef = useRef<HTMLInputElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const confirmTriggerRef = useRef<HTMLButtonElement>(null)
  const [confirmAll, setConfirmAll] = useState(false)
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)
  const showRows = archive.status === "ready" || archive.status === "no-match"
  const disableActions = actions.busy || archive.result.isFetching || archive.result.isError
  const dialogOpen = confirmAll || pendingDeleteId !== null
  const actionError = actions.failed ? (
    <p role="alert" className="text-caption-1-medium text-text-error-primary">
      {t("settings.archived.actionFailed")}
    </p>
  ) : null

  function focusList() {
    const target = searchRef.current ?? headingRef.current
    target?.focus({ preventScroll: true })
  }

  function dismissConfirmation() {
    if (actions.isBusy()) return
    setConfirmAll(false)
    setPendingDeleteId(null)
    actions.clearFailure()
    requestAnimationFrame(() => {
      const trigger = confirmTriggerRef.current
      if (trigger?.isConnected) trigger.focus({ preventScroll: true })
      else focusList()
    })
  }

  async function onConfirm(action: () => Promise<void>) {
    if (disableActions || !(await actions.run(action)))
      throw new Error("Archive action not completed")
  }

  async function retryArchive() {
    if (archive.result.isFetching) return
    const next = await archive.result.refetch()
    if (next.isSuccess) requestAnimationFrame(focusList)
  }

  async function restore(id: string, trigger: HTMLButtonElement) {
    if (await actions.run(() => unarchiveSession(id))) {
      requestAnimationFrame(() => {
        if (document.activeElement === trigger || document.activeElement === document.body)
          focusList()
      })
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h1 ref={headingRef} tabIndex={-1} className="text-title-3-semibold text-text-primary">
            {t("nav.archived")}
          </h1>
          <p className="mt-1 text-caption-1-regular text-text-secondary">
            {t("settings.archived.subtitle")}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-text-secondary"
          data-testid="archived-back-to-chat"
          onClick={() => void navigate({ to: "/" })}
        >
          {t("settings.archived.backToChat")}
        </Button>
      </header>

      {!dialogOpen ? actionError : null}
      {showRows ? (
        <>
          <ArchiveFilters
            query={archive.query}
            workspace={archive.workspace}
            projects={archive.projects}
            searchRef={searchRef}
            onQuery={archive.setQuery}
            onWorkspace={archive.setProject}
          />
          {archive.result.isError ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-separator-border px-3 py-2">
              <p role="alert" className="text-caption-1-medium text-text-secondary">
                {t("settings.archived.refreshError")}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-disabled={archive.result.isFetching}
                onClick={() => void retryArchive()}
              >
                {t(
                  archive.result.isFetching
                    ? "settings.archived.loading"
                    : "settings.archived.retry"
                )}
              </Button>
            </div>
          ) : null}
        </>
      ) : null}

      {archive.status === "ready" ? (
        <div className="flex min-w-0 flex-col gap-4">
          <p role="status" className="text-caption-2-medium text-text-secondary">
            {t("settings.archived.resultsCount", { count: archive.matches, total: archive.total })}
          </p>
          {archive.groups.map((group) => (
            <ArchivedGroup
              key={group.workspaceId}
              group={group}
              actions={{
                disableActions,
                onRestore: (id, trigger) => void restore(id, trigger),
                onAskDelete: (id, trigger) => {
                  actions.clearFailure()
                  confirmTriggerRef.current = trigger
                  setPendingDeleteId(id)
                }
              }}
            />
          ))}
        </div>
      ) : (
        <ArchiveListState
          state={archive.status}
          retrying={archive.result.isFetching}
          onRetry={() => void retryArchive()}
          onClear={() => {
            archive.setQuery("")
            archive.setProject("all")
            focusList()
          }}
        />
      )}

      {showRows ? (
        <ArchiveDangerZone
          count={archive.total}
          disabled={disableActions}
          onAskDelete={(trigger) => {
            actions.clearFailure()
            confirmTriggerRef.current = trigger
            setConfirmAll(true)
          }}
        />
      ) : null}

      <ConfirmDialog
        open={confirmAll}
        title={t("settings.archived.deleteAll")}
        description={t("settings.archived.deleteAllConfirm", { count: archive.total })}
        confirmLabel={t("settings.archived.deleteAll")}
        destructive
        onOpenChange={(open) => {
          if (!open) dismissConfirmation()
        }}
        onConfirm={() => onConfirm(deleteAllArchivedSessions)}
      >
        {confirmAll ? actionError : null}
      </ConfirmDialog>
      <ConfirmDialog
        open={pendingDeleteId !== null}
        title={t("settings.archived.deleteSession")}
        description={t("settings.archived.deleteConfirm")}
        confirmLabel={t("common.delete")}
        destructive
        onOpenChange={(open) => {
          if (!open) dismissConfirmation()
        }}
        onConfirm={() => {
          if (!pendingDeleteId) throw new Error("No archived session selected")
          return onConfirm(() => deleteArchivedSession(pendingDeleteId))
        }}
      >
        {pendingDeleteId ? actionError : null}
      </ConfirmDialog>
    </div>
  )
}
