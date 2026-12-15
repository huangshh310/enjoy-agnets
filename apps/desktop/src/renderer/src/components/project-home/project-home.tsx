import { useEffect, useRef, useState, type FormEvent } from "react"
import { useNavigate } from "@tanstack/react-router"
import { useQuery } from "@tanstack/react-query"
import { RiArrowRightLine, RiArrowUpLine, RiFolderOpenLine, RiMessage3Line, RiShieldCheckLine } from "@remixicon/react"
import type { SessionSummary } from "@enjoy-agents/ipc-contract"
import { AppMark } from "@renderer/components/brand/app-mark"
import { ProjectHomeBackdrop } from "./project-home-backdrop"
import { useChatStore } from "@renderer/stores/chat-store"
import { useT } from "@renderer/i18n"
import { getIde, hasIde } from "@renderer/lib/ide"
import { useLivePendingApprovals } from "@renderer/components/inbox/use-live-pending-approvals"
import { focusAttention } from "@renderer/components/ai-chat/attention/focus-attention"
import { openFolder } from "@renderer/hooks/use-agent-session"
import { createAndOpenSession, selectPersistedSession } from "@renderer/hooks/session-lifecycle"
import { isReusableEmptySession } from "@renderer/hooks/reuse-empty-session"
import { focusComposerEndAfterPaint } from "@renderer/hooks/composer-focus"
import { beginForegroundNavigation } from "@renderer/hooks/nav-history/nav-history-gate"

// Home drafts are separate from session drafts and stay in this window only.
const homeDrafts = new Map<string, string>()

export function ProjectHome() {
  const t = useT()
  const workspaceId = useChatStore((state) => state.workspaceId)
  if (!workspaceId) {
    return (
      <main data-testid="project-home" className={surfaceClass}>
        <ProjectHomeBackdrop />
        <div className="relative grid min-h-full place-items-center px-5 py-8">
          <div className="project-home-hero text-center">
            <AppMark size={40} className="mx-auto mb-4" />
            <h1 className={headingClass}>{t("chat.projectHomeTitle")}</h1>
            <p className="mt-1.5 text-body-medium text-text-secondary">{t("chat.projectHomeNoProject")}</p>
            <button type="button" onClick={() => void openFolder()} className="focus-ring mx-auto mt-6 flex h-9 items-center gap-2 rounded-md border border-border-button-default bg-background-primary-default px-3 text-caption-1-medium hover:bg-background-secondary-hover">
              <RiFolderOpenLine className="size-4" aria-hidden />
              {t("chat.openFolder")}
            </button>
          </div>
        </div>
      </main>
    )
  }
  return <ProjectHomeWorkspace key={workspaceId} workspaceId={workspaceId} />
}

function ProjectHomeWorkspace({ workspaceId }: { workspaceId: string }) {
  const t = useT()
  const navigate = useNavigate()
  const name = useChatStore((state) => state.repositories.find((item) => item.id === workspaceId)?.name)
  const approvals = useLivePendingApprovals()
  const requestPending = useRef(false)
  const active = useRef(true)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)
  const [draft, setDraft] = useState(() => homeDrafts.get(workspaceId) ?? "")

  function updateDraft(text: string) {
    if (text) homeDrafts.set(workspaceId, text)
    else homeDrafts.delete(workspaceId)
    setDraft(text)
  }
  const sessions = useQuery({
    queryKey: ["project-home-sessions", workspaceId],
    gcTime: 0,
    enabled: hasIde(),
    queryFn: async () => await getIde().session.list({ workspaceId }) as SessionSummary[]
  })
  const recent = (sessions.data ?? []).filter((item) => item.workspaceId === workspaceId && item.hasUserMessages).slice(0, 4)
  const pendingBySession = [...new Map(
    approvals.filter((item) => item.workspaceId === workspaceId).map((item) => [item.sessionId, item])
  ).values()].slice(0, 4)

  useEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])
  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (requestPending.current || useChatStore.getState().workspaceId !== workspaceId) return
    requestPending.current = true
    setPending(true)
    setError(false)
    const stale = beginForegroundNavigation()
    try {
      await createAndOpenSession(workspaceId, undefined, () => stale() || !active.current)
      const state = useChatStore.getState()
      if (!active.current || stale()) return
      if (state.running || !isReusableEmptySession(state, workspaceId)) {
        setError(true)
        return
      }
      // Transfer text only. Sending is always a distinct action in the canonical Chat composer.
      const latestDraft = homeDrafts.get(workspaceId) ?? ""
      if (latestDraft.trim()) state.setComposer(latestDraft)
      await navigate({ to: "/" })
      if (homeDrafts.get(workspaceId) === latestDraft) homeDrafts.delete(workspaceId)
      focusComposerEndAfterPaint()
    } catch {
      if (active.current) setError(true)
    } finally {
      requestPending.current = false
      if (active.current) setPending(false)
    }
  }

  return (
    <main data-testid="project-home" className={surfaceClass}>
      <ProjectHomeBackdrop />
      <div className={layoutClass}>
        <div className="project-home-top mx-auto w-full max-w-[46rem]">
          {sessions.isError ? <p role="status" className="text-caption-1-regular text-text-secondary">{t("chat.projectHomeUnavailable")}</p> : null}
          {recent.length || pendingBySession.length ? (
          <div data-testid="project-home-followups" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] gap-x-6 gap-y-2 [&>section]:max-w-80">
            {recent.length ? (
              <section aria-labelledby="project-home-recent">
                <h2 id="project-home-recent" className="px-2 pb-1 pt-0.5 text-caption-2-medium text-text-secondary">{t("chat.projectHomeRecent")}</h2>
                <ul className="max-h-[4.125rem] space-y-0.5 overflow-y-auto">
                  {recent.map((item) => (
                    <li key={item.id}>
                      <button type="button" className={rowClass} onClick={() => void (async () => {
                        if (await selectPersistedSession(item.id, workspaceId)) await navigate({ to: "/" })
                      })()}>
                        <RiMessage3Line className="size-4 shrink-0 text-text-secondary" aria-hidden />
                        <span className="min-w-0 flex-1 truncate">{item.title}</span>
                        <RiArrowRightLine className="size-3.5 shrink-0 text-text-secondary" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {pendingBySession.length ? (
              <section aria-labelledby="project-home-attention">
                <h2 id="project-home-attention" className="px-2 pb-1 pt-0.5 text-caption-2-medium text-text-secondary">{t("chat.projectHomeAttention")}</h2>
                <ul className="max-h-[4.125rem] space-y-0.5 overflow-y-auto">
                  {pendingBySession.map((item) => (
                    <li key={item.sessionId}>
                      <button type="button" className={rowClass} onClick={() => void focusAttention({ sessionId: item.sessionId, workspaceId, kind: "pending_approval", navigate })}>
                        <RiShieldCheckLine className="size-4 shrink-0 text-text-secondary" aria-hidden />
                        <span className="min-w-0 flex-1 truncate">{item.sessionTitle || t("chat.projectHomeApproval")}</span>
                        {item.sessionTitle ? <span className="shrink-0 text-caption-2-regular text-text-secondary">{t("chat.projectHomeApproval")}</span> : null}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
          ) : null}
        </div>
        <header data-testid="project-home-hero" className="project-home-hero flex min-w-0 flex-1 flex-col items-center justify-center gap-4 px-2 py-5 text-center">
          <AppMark size={40} />
          <h1 className={headingClass}>
            {name ? t("chat.projectHomeProjectHeading", { name }) : t("chat.projectHomeTitle")}
          </h1>
        </header>
        <div className="mx-auto w-full max-w-[46rem]">
          {error ? <p role="status" className="mb-2 text-caption-1-regular text-text-secondary">{t("chat.projectHomeComposeFailed")}</p> : null}
          <form data-testid="project-home-composer" onSubmit={(event) => void start(event)} className="project-home-tray rounded-xl border p-1">
            <div className="project-home-composer rounded-lg border border-separator-border bg-background-primary-default p-2.5">
              <textarea
                aria-label={t("chat.projectHomePrompt")}
                placeholder={t("chat.projectHomePrompt")}
                value={draft}
                onChange={(event) => updateDraft(event.target.value)}
                rows={1}
                className="block min-h-14 max-h-32 w-full resize-none [field-sizing:content] bg-transparent px-2 py-1.5 text-body-regular outline-none placeholder:text-text-secondary"
              />
              <div className="flex items-center justify-end">
                <button type="submit" disabled={pending} aria-label={t("chat.projectHomeCompose")} title={t("chat.projectHomeCompose")} className="focus-ring grid size-8 place-items-center rounded-full bg-background-tertiary-default text-text-primary hover:bg-background-secondary-hover disabled:opacity-60">
                  <RiArrowUpLine className="size-[18px]" aria-hidden />
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </main>
  )
}

const surfaceClass = "project-home-surface relative min-h-0 flex-1 overflow-y-auto text-text-primary"
const layoutClass = "project-home-layout relative flex min-h-full flex-col px-3 sm:px-5"
const headingClass = "text-title-1-regular tracking-tight"
const rowClass = "focus-ring flex h-8 w-full min-w-0 items-center gap-2 rounded-md px-2 text-left text-caption-1-medium hover:bg-background-secondary-hover"
