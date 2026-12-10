import { useMemo, useSyncExternalStore } from "react"
import { RiArrowGoBackLine, RiArrowRightSLine, RiFileCodeLine } from "@remixicon/react"
import { useT } from "@renderer/i18n"
import {
  isSessionHistoryHydrated,
  subscribeSessionHistory,
  useSessionHistoryPending
} from "@renderer/hooks/session-history-pending"
import { useChatStore } from "@renderer/stores/chat-store"
import { sessionRecordedPatches } from "./session-recorded-patches"

export function SessionRecordedPatchesPane({ onWorkspace }: { onWorkspace: () => void }) {
  const t = useT()
  const sessionId = useChatStore((state) => state.sessionId)
  const messages = useChatStore((state) => state.messages)
  // A recently switched session may not have received its transcript yet.
  const hydrated = useSyncExternalStore(
    subscribeSessionHistory,
    () => sessionId !== null && isSessionHistoryHydrated(sessionId)
  )
  const pending = useSessionHistoryPending(sessionId, 0, false)
  const patches = useMemo(() => hydrated ? sessionRecordedPatches(messages) : [], [hydrated, messages])
  const stateLabel = !sessionId
    ? t("chat.reviewSessionNoSelection")
    : pending
      ? t("chat.reviewSessionLoading")
      : !hydrated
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
      <div key={sessionId} className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        <p className="py-3 text-caption-1-regular text-text-secondary">{t("chat.reviewSessionPatchHint")}</p>
        {patches.length === 0 ? (
          <p role="status" className="rounded-lg bg-background-secondary-default p-3 text-caption-1-medium text-text-primary">
            {stateLabel}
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
