/**
 * 本机 Automations：列表 + 380px 抽屉。Chat `#/automations` 与设置段共用。
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import type { Automation } from "@enjoy-agents/ipc-contract"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@renderer/components/app-pages/confirm-dialog"
import { useSettingsSnapshot } from "@renderer/hooks/use-settings-snapshot"
import { refreshAllWorkspaces } from "@renderer/hooks/session-lifecycle"
import { useI18n, useT } from "@renderer/i18n"
import { showAppToast } from "@renderer/lib/app-toast"
import { getIde, hasIde } from "@renderer/lib/ide"
import { DEFAULT_RUNTIME_ID } from "@renderer/lib/session-runtime"
import { requestInboxFilter } from "@renderer/components/inbox/lib/pending-inbox-filter"
import { drawerLastRunText } from "./lib/last-run-line"
import { AutomationDrawer } from "./components/automation-drawer"
import { AutomationFooter } from "./components/automation-footer"
import { AutomationList } from "./components/automation-list"
import { useAutomationMissed } from "./hooks/use-automation-missed"
import {
  draftFromAutomation,
  draftToUpsert,
  emptyAutomationDraft,
  isDraftDirty,
  type AutomationDraft
} from "./lib/draft"
import { applyAutomationDrawerCloseFocus } from "./lib/automation-row-focus"
import { toggleAutomationEnabled } from "./lib/toggle-enabled"

export function AutomationsPage() {
  const t = useT()
  const { locale } = useI18n()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const snapshot = useSettingsSnapshot()
  const tools = snapshot.data?.agentTools ?? []
  const defaults = {
    runtimeId: snapshot.data?.preferences.runtimeId ?? DEFAULT_RUNTIME_ID,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
  }
  const [draft, setDraft] = useState<AutomationDraft | null>(null)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const baselineRef = useRef<AutomationDraft | null>(null)
  const confirmOpener = useRef<HTMLElement | null>(null)
  const draftOpener = useRef<HTMLElement | null>(null)
  const discardReturn = useRef<HTMLElement | null>(null)
  const [saving, setSaving] = useState(false)
  const [runningId, setRunningId] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [now] = useState(() => Date.now())

  // The dialog is visible before Radix registers its passive Escape listener.
  // Give the top discard prompt ownership as soon as it commits to the DOM.
  useLayoutEffect(() => {
    if (!confirmDiscard) return
    function onDiscardEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return
      const top = [...document.querySelectorAll('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')].at(-1)
      if (!top?.querySelector('[data-testid="automation-discard-form"]')) return
      event.preventDefault()
      if (!event.repeat) setConfirmDiscard(false)
    }
    window.addEventListener("keydown", onDiscardEscape, true)
    return () => window.removeEventListener("keydown", onDiscardEscape, true)
  }, [confirmDiscard])

  function openDraft(next: AutomationDraft) {
    const active = document.activeElement
    draftOpener.current = active instanceof HTMLElement && active !== document.body ? active : null
    discardReturn.current = null
    baselineRef.current = next
    setConfirmDiscard(false)
    setDraft(next)
  }

  function closeDraft(deferFocus = false) {
    baselineRef.current = null
    confirmOpener.current = null
    setConfirmDiscard(false)
    setDraft(null)
    if (!deferFocus) applyAutomationDrawerCloseFocus()
  }

  function discardDraft() {
    discardReturn.current = draftOpener.current
    closeDraft(true)
  }

  function requestClose() {
    if (draft && baselineRef.current && isDraftDirty(draft, baselineRef.current)) {
      rememberConfirmOpener()
      setConfirmDiscard(true)
      return
    }
    closeDraft()
  }

  function rememberConfirmOpener() {
    const active = document.activeElement
    confirmOpener.current = active instanceof HTMLElement && active.closest("[data-settings-drawer-surface]")
      ? active
      : null
  }

  function restoreConfirmOpener(event: Event) {
    const target = confirmOpener.current
    confirmOpener.current = null
    if (!target?.isConnected) return
    event.preventDefault()
    target.focus({ preventScroll: true })
  }

  function restoreAfterDiscard(event: Event) {
    const target = discardReturn.current
    discardReturn.current = null
    if (!target) {
      restoreConfirmOpener(event)
      return
    }
    event.preventDefault()
    // The confirmation still owns focus while its exit animation plays.
    // Restore only after its scope has unmounted, without stealing new focus.
    queueMicrotask(() => {
      if (target.isConnected && !target.closest("[inert], [aria-hidden=true]") &&
        target.ownerDocument.activeElement === target.ownerDocument.body) {
        target.focus({ preventScroll: true })
      }
    })
  }

  const automationsQuery = useQuery({
    queryKey: ["automations"],
    enabled: hasIde(),
    queryFn: () => getIde().automations.list() as Promise<Automation[]>
  })
  const automations = automationsQuery.data ?? []
  const missedQuery = useAutomationMissed(automations.map((item) => item.id))
  const missedById = missedQuery.data ?? {}

  useEffect(() => {
    if (!hasIde()) return
    const stop = getIde().automations.onChanged(() => {
      void queryClient.invalidateQueries({ queryKey: ["automations"] })
      void refreshAllWorkspaces()
    })
    return () => {
      stop()
    }
  }, [queryClient])

  async function persist(next: AutomationDraft) {
    if (!hasIde() || !next.name.trim()) return
    setSaving(true)
    try {
      await getIde().automations.upsert(draftToUpsert(next))
      closeDraft()
      showAppToast(t("common.saved"))
      await automationsQuery.refetch()
    } catch (error) {
      // 主进程拒了（如说明为空）：说原因，不静默（luna #151）。
      showAppToast(
        next.prompt.trim()
          ? error instanceof Error
            ? error.message
            : String(error)
          : t("studio.automations.promptRequired")
      )
    } finally {
      setSaving(false)
    }
  }

  async function toggleEnabled(item: Automation, enabled: boolean) {
    if (!hasIde()) return
    // 只改开关，不发整条 upsert：旧的空说明记录也能暂停；失败出 toast（leo #151）。
    await toggleAutomationEnabled(getIde().automations, item.id, enabled, (message) =>
      showAppToast(t("studio.automations.toggleFailed", { message }))
    )
    await automationsQuery.refetch()
  }

  async function runDraft() {
    if (!hasIde() || !draft?.id) return
    setRunningId(draft.id)
    try {
      await getIde().automations.run({ id: draft.id })
      await automationsQuery.refetch()
      void refreshAllWorkspaces()
    } finally {
      setRunningId(null)
    }
  }

  async function removeDraft() {
    if (!hasIde() || !draft?.id) return
    await getIde().automations.remove({ id: draft.id })
    closeDraft()
    await automationsQuery.refetch()
  }

  function openFailedInbox() {
    requestInboxFilter("failed")
    void navigate({ to: "/inbox" })
  }

  const body = (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="page-automations">
      <header className="flex items-center justify-between gap-2 border-b border-separator-border px-4 py-3">
        <div>
          <h1 className="text-title-3-semibold text-text-primary">{t("studio.automations.title")}</h1>
          <p className="mt-0.5 text-caption-1-medium text-text-secondary">{t("studio.automations.desc")}</p>
        </div>
        <Button size="sm" onClick={() => openDraft(emptyAutomationDraft(defaults))}>
          {t("studio.automations.newAutomation")}
        </Button>
      </header>
      <AutomationList
        automations={automations}
        missedById={missedById}
        tools={tools}
        locale={locale}
        now={now}
        onOpen={(item) => openDraft(draftFromAutomation(item, defaults))}
        onToggle={(item, enabled) => void toggleEnabled(item, enabled)}
        onOpenFailed={openFailedInbox}
      />
      <AutomationFooter />
      <AutomationDrawer
        open={Boolean(draft)}
        draft={draft}
        tools={tools}
        saving={saving}
        running={Boolean(draft?.id && runningId === draft.id)}
        records={draft?.id ? (missedById[draft.id] ?? []) : []}
        lastRunText={
          draft?.id
            ? drawerLastRunText({
                automation: automations.find((item) => item.id === draft.id) ?? {
                  id: draft.id,
                  name: draft.name,
                  prompt: draft.prompt,
                  trigger: draft.trigger,
                  enabled: draft.enabled,
                  updatedAt: now
                },
                records: missedById[draft.id] ?? [],
                now,
                locale,
                t
              })
            : undefined
        }
        locale={locale}
        now={now}
        onClose={requestClose}
        onChange={(patch) => setDraft((current) => (current ? { ...current, ...patch } : current))}
        onSave={() => draft && void persist(draft)}
        onRun={() => void runDraft()}
        onRemove={() => {
          rememberConfirmOpener()
          setConfirmDelete(true)
        }}
      />
      <ConfirmDialog
        open={confirmDelete}
        title={t("studio.automations.deleteTitle")}
        description={t("studio.automations.deleteDesc", { name: draft?.name ?? "" })}
        confirmLabel={t("common.delete")}
        destructive
        onCloseAutoFocus={restoreConfirmOpener}
        onOpenChange={setConfirmDelete}
        onConfirm={() => void removeDraft()}
      />
      <ConfirmDialog
        open={confirmDiscard}
        title={t("studio.automations.discardTitle")}
        description=""
        confirmLabel={t("studio.automations.discardConfirm")}
        cancelLabel={t("studio.automations.keepEditing")}
        destructive
        testId="automation-discard-form"
        onCloseAutoFocus={restoreAfterDiscard}
        onOpenChange={setConfirmDiscard}
        onConfirm={discardDraft}
      />
    </div>
  )

  return body
}
