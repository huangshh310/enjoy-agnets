/**
 * Runs in the synthetic Electron page only. Subscribe before either follow-up:
 * the stub can finish before Playwright's real click has returned. Never capture
 * prompt text / tool arguments / raw results in failure artifacts.
 */
type AgentEvent = {
  type: string
  runId: string
  sessionId?: string
  kind?: string
  name?: string
  toolCallId?: string
  allowedBySession?: boolean
  result?: { ok?: boolean; path?: string }
  error?: string
}

type WriteRun = {
  id: string
  starts: string[]
  results: { id: string; ok: boolean }[]
  approval: boolean
  failed: boolean
  ended: boolean
}

export function observeSessionWrites(sessionId: string) {
  const page = window as unknown as {
    __enjoySendDebugOn?: boolean
    __enjoySendDebug?: { step: string; intent?: string; running?: boolean }[]
    ide: {
      agent: {
        onEvent: (listener: (event: AgentEvent) => void) => () => void
        sessionActive: (input: { sessionId: string }) => Promise<{ running: boolean }>
      }
      session: { messages: (input: { sessionId: string }) => Promise<{ role: string }[]> }
    }
  }
  const wasDebug = page.__enjoySendDebugOn
  page.__enjoySendDebugOn = true
  const runs: WriteRun[] = []
  const off = page.ide.agent.onEvent((event) => {
    if (event.sessionId !== sessionId) return
    if (event.type === "run.start" && event.kind === "agent") {
      runs.push({ id: event.runId, starts: [], results: [], approval: false, failed: false, ended: false })
    }
    const run = runs.find((item) => item.id === event.runId)
    if (!run) return // Ignore the tail of the manually approved run and unrelated title generation.
    if (event.type === "approval.required") run.approval = true
    if (event.type === "run.error") run.failed = true
    if (event.type === "run.end") run.ended = true
    if (event.name !== "write_file") return
    if (event.type === "tool.start") run.starts.push(event.toolCallId ?? "")
    if (event.type === "tool.result") {
      run.results.push({
        id: event.toolCallId ?? "",
        ok: event.allowedBySession === true &&
          event.error == null &&
          event.result?.ok === true &&
          event.result.path === "e2e-stub.txt"
      })
    }
  })

  const state = () => {
    const draft = document.querySelector<HTMLTextAreaElement>('[data-testid="composer-input"]')
    return {
      draftLength: (draft?.value ?? draft?.textContent ?? "").length,
      stoppingOrRunning: !!document.querySelector('[data-testid="composer-stop"]'),
      queued: document.querySelectorAll('[data-testid="queued-user-turn"]').length,
      approval: !!document.querySelector('[data-testid="approval-session"], [data-testid="approval-allow"]')
    }
  }
  const gestures: Record<string, unknown>[] = []
  const capture = (event: Event) => {
    const target = event instanceof SubmitEvent ? event.submitter : event.target
    const button = target instanceof Element ? target.closest("button") : null
    gestures.push({
      event: event.type,
      trusted: event.isTrusted,
      button: button?.dataset.testid,
      mode: button?.type,
      started: runs.length,
      ...state()
    })
  }
  document.addEventListener("click", capture, true)
  document.addEventListener("submit", capture, true)
  return {
    runs,
    gestures,
    async diagnostics() {
      // A stalled main process must not erase the browser-side evidence.
      const [messages, active] = await Promise.race([
        Promise.all([
          page.ide.session.messages({ sessionId }).catch(() => null),
          page.ide.agent.sessionActive({ sessionId }).catch(() => null)
        ]),
        new Promise<readonly [null, null]>((resolve) => setTimeout(() => resolve([null, null]), 1000))
      ])
      return {
        sessionId, runs, gestures, ...state(), running: active?.running,
        rendered: document.body.innerText.match(/stub-ok allowed write/g)?.length ?? 0,
        userRows: messages?.filter((row) => row.role === "user").length,
        sends: page.__enjoySendDebug?.map(({ step, intent, running }) => ({ step, intent, running }))
      }
    },
    close() {
      off()
      document.removeEventListener("click", capture, true)
      document.removeEventListener("submit", capture, true)
      page.__enjoySendDebugOn = wasDebug
    }
  }
}
