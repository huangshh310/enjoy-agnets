// Deterministic browser fixture for the real tray hook. Only the renderer/store boundary is mocked.
import { useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import { useComposerTrayBudget } from "../src/renderer/src/components/ai-chat/composer/use-composer-tray-budget"

function Fixture() {
  const form = useRef<HTMLFormElement>(null)
  const tray = useRef<HTMLDivElement>(null)
  const [queueHeight, setQueueHeight] = useState<number | null>(70)
  const budget = useComposerTrayBudget({ enabled: true, formRef: form, trayRef: tray })
  return (
    <>
      <button onClick={() => setQueueHeight(28)}>Fold queue</button>
      <button onClick={() => setQueueHeight(null)}>Remove queue</button>
      <div data-testid="clip-shell" style={{ height: budget.strip ? 131 : 99, overflow: "hidden" }}>
        <div data-testid="chat-conversation" style={{ height: "100%", minHeight: 80.5 }}>
          {queueHeight != null ? <div data-testid="queued-followups-docked" style={{ height: queueHeight }} /> : null}
          <div data-thread-root="" style={{ height: 0, minHeight: 0 }} />
          <div data-testid="permission-dock" style={{ height: 59 }}>
            <article style={{ height: 59, minHeight: 59 }}><footer style={{ height: 59 }}>Approve</footer></article>
          </div>
        </div>
      </div>
      <div style={{ height: budget.strip ? 132 : 164 }}>
        <div ref={tray} data-testid="test-tray" style={{ height: budget.strip ? 53 : 73 }} />
        <form ref={form} style={{ height: 50 }} />
      </div>
      <output data-testid="clip-state">{String(budget.approvalClip)}</output>
    </>
  )
}

createRoot(document.getElementById("root")!).render(<Fixture />)
