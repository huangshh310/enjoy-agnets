import { useEffect, useMemo, useState } from "react"
import { RiArrowGoBackLine, RiArrowRightSLine, RiFileCodeLine } from "@remixicon/react"
import { useT } from "@renderer/i18n"
import {
  HISTORY_PENDING_MAX_MS,
  sessionHistoryReadState,
  useSessionHistoryPending
} from "@renderer/hooks/session-history-pending"
import { threadFromRows, type SessionMessageRow } from "@renderer/hooks/hydrate-thread"
import { getIde } from "@renderer/lib/ide"
import { useChatStore } from "@renderer/stores/chat-store"
import { sessionRecordedPatches, type RecordedPatch } from "./session-recorded-patches"

export function SessionRecordedPatchesPane({ onWorkspace }: { onWorkspace: () => void }) {
  const sessionId = useChatStore((state) => state.sessionId)
  const pending = useSessionHistoryPending(sessionId, 0, false, "read")
  const ready = sessionHistoryReadState(sessionId) === "ready"
  // Switching sessions or receiving an authoritative hydrate discards any local retry.
  return (
    <RecordedHistory
      key={JSON.stringify([sessionId, ready])}
      sessionId={sessionId}
      ready={ready}
      pending={pending}
      onWorkspace={onWorkspace}
    />
  )
}

function RecordedHistory({ sessionId, ready, pending, onWorkspace }: {
  sessionId: string | null
  ready: boolean
  pending: boolean
  onWorkspace: () => void
}) {
  const t = useT()
  const messages = useChatStore((state) => state.messages)
  const [retry, setRetry] = useState<"loading" | RecordedPatch[] | null>(null)
  // Review may retry a rejected/timed-out read, but must never reopen a chat or modify its paint state.
  useEffect(() => {
    if (retry !== "loading" || !sessionId) return
    let active = true
    const timer = window.setTimeout(() => {
      active = false
      setRetry(null)
    }, HISTORY_PENDING_MAX_MS)
    async function read(id: string) {
      try {
        const rows = await getIde().session.messages({ sessionId: id }) as SessionMessageRow[]
        if (active) setRetry(sessionRecordedPatches(threadFromRows(rows)))
      } catch {
        if (active) setRetry(null)
      }
    }
    void read(sessionId)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [retry, sessionId])
  const patches = useMemo(
    () => ready ? sessionRecordedPatches(messages) : Array.isArray(retry) ? retry : [],
    [ready, messages, retry]
  )
  const unavailable = sessionId && !pending && !ready && retry === null
  const stateLabel = !sessionId
    ? t("chat.reviewSessionNoSelection")
    : pending || retry === "loading"
      ? t("chat.reviewSessionLoading")
      : unavailable
        ? t("chat.reviewSessionUnavailable")
        : t("chat.reviewSessionNoPatches")

  return (
    <section data-testid="review-session-patches" className="flex h-full min-h-0 min-w-0 flex-col">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-separator-border px-3 py-2">
        <h2 className="text-body-medium text-text-primary">{t("chat.reviewScopeSession")}</h2>
        <button
          type="button"
          data-testid="review-session-to-workspace"
          onClick={onWorkspace}
          className="focus-ring inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-caption-2-medium text-text-secondary hover:bg-background-secondary-hover hover:text-text-primary"
        >
          <RiArrowGoBackLine aria-hidden className="size-3.5" />
          {t("chat.reviewScopeUncommitted")}
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        <p className="py-3 text-caption-1-regular text-text-secondary">{t("chat.reviewSessionPatchHint")}</p>
        {patches.length === 0 ? (
          <p role="status" className="rounded-lg bg-background-secondary-default p-3 text-caption-1-medium text-text-primary">
            {stateLabel}
            {unavailable && (
              <button
                type="button"
                className="focus-ring mt-2 block cursor-pointer rounded-md text-caption-1-medium underline underline-offset-2"
                onClick={() => setRetry("loading")}
              >
                {t("chat.reviewSessionRetry")}
              </button>
            )}
          </p>
        ) : (
          <ol className="flex flex-col gap-2">
            {patches.map((entry) => (
              <li key={entry.id} className="min-w-0 rounded-lg border border-separator-border">
                <details className="group/patch">
                  <summary className="focus-ring flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-2 hover:bg-background-secondary-hover">
                    <RiArrowRightSLine aria-hidden className="size-4 shrink-0 text-text-secondary group-open/patch:rotate-90" />
                    <RiFileCodeLine aria-hidden className="size-4 shrink-0 text-text-secondary" />
                    <span className="min-w-0 flex-1 truncate text-caption-1-medium text-text-primary" title={entry.path}>
                      {entry.path}
                    </span>
                    <span className="shrink-0 font-mono text-caption-2-medium text-state-success-text">+{entry.additions}</span>
                    <span className="shrink-0 font-mono text-caption-2-medium text-text-error-primary">−{entry.deletions}</span>
                  </summary>
                  <pre
                    tabIndex={0}
                    aria-label={t("chat.reviewRecordedPatchLabel", { path: entry.path })}
                    className="focus-ring max-h-72 overflow-auto border-t border-separator-border px-2.5 py-2 font-mono text-caption-2-regular text-text-primary"
                  >
                    {entry.patch}
                  </pre>
                </details>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  )
}
