import { useEffect, useRef, useState, type FormEvent } from "react"
import { useNavigate } from "@tanstack/react-router"
import { useQuery } from "@tanstack/react-query"
import { RiArrowRightLine, RiFolderOpenLine, RiMessage3Line, RiShieldCheckLine, RiSparklingLine } from "@remixicon/react"
import type { SessionSummary } from "@enjoy-agents/ipc-contract"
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
      <div data-testid="project-home" className="grid min-h-0 flex-1 place-items-center px-6 text-center">
        <div>
          <h1 className="text-title-3-semibold">{t("chat.projectHome")}</h1>
          <p className="mt-2 text-caption-1-regular text-text-secondary">{t("chat.projectHomeNoProject")}</p>
          <button type="button" onClick={() => void openFolder()} className="focus-ring mx-auto mt-4 flex items-center gap-2 rounded-md bg-background-secondary-default px-3 py-2">
            <RiFolderOpenLine className="size-4" aria-hidden />
            {t("chat.openFolder")}
          </button>
        </div>
      </div>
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
    <main data-testid="project-home" className="relative min-h-0 flex-1 overflow-y-auto bg-background-primary-default text-text-primary">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(ellipse_at_top,var(--color-accent-500),transparent_72%)] opacity-[0.085]" />
      <div className="relative mx-auto flex max-w-3xl flex-col gap-6 px-5 py-8 sm:px-8 sm:py-12">
        <div className="text-center">
          <RiSparklingLine className="mx-auto mb-3 size-6 text-accent-500" aria-hidden />
          {name ? <p className="mb-1 truncate text-caption-1-medium text-text-secondary">{name}</p> : null}
          <h1 className="text-title-2-semibold">{t("chat.projectHomeTitle")}</h1>
        </div>
        <form onSubmit={(event) => void start(event)} className="rounded-lg border border-separator-border bg-background-primary-default p-3 focus-within:border-border-focus-ring">
          <textarea
            aria-label={t("chat.projectHomePrompt")}
            placeholder={t("chat.projectHomePrompt")}
            value={draft}
            onChange={(event) => updateDraft(event.target.value)}
            rows={2}
            className="w-full resize-none bg-transparent p-1 text-body-regular outline-none"
          />
          <div className="flex justify-end">
            <button type="submit" disabled={pending} className="focus-ring inline-flex items-center gap-2 rounded-md bg-background-secondary-default px-3 py-1.5 text-caption-1-medium disabled:opacity-60">
              {t("chat.projectHomeCompose")}
              <RiArrowRightLine className="size-4" aria-hidden />
            </button>
          </div>
        </form>
        {error ? <p role="status" className="text-caption-1-regular text-text-secondary">{t("chat.projectHomeComposeFailed")}</p> : null}
        {sessions.isError ? <p role="status" className="text-caption-1-regular text-text-secondary">{t("chat.projectHomeUnavailable")}</p> : null}
        <div className="grid gap-5 xl:grid-cols-2">
          {recent.length ? (
            <section aria-labelledby="project-home-recent">
              <h2 id="project-home-recent" className="mb-2 text-caption-1-semibold">{t("chat.projectHomeRecent")}</h2>
              <ul className="divide-y divide-separator-border rounded-md border border-separator-border">
                {recent.map((item) => (
                  <li key={item.id}>
                    <button type="button" className={rowClass} onClick={() => void (async () => {
                      if (await selectPersistedSession(item.id, workspaceId)) await navigate({ to: "/" })
                    })()}>
                      <RiMessage3Line className="size-4 shrink-0 text-text-secondary" aria-hidden />
                      <span className="min-w-0 truncate">{item.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {pendingBySession.length ? (
            <section aria-labelledby="project-home-attention">
              <h2 id="project-home-attention" className="mb-2 text-caption-1-semibold">{t("chat.projectHomeAttention")}</h2>
              <ul className="divide-y divide-separator-border rounded-md border border-separator-border">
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
      </div>
    </main>
  )
}

const rowClass = "focus-ring flex w-full items-center gap-2 px-3 py-2 text-left text-caption-1-medium hover:bg-background-secondary-hover"
