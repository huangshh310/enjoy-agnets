import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react"
import { RiChat3Line, RiCloseLine, RiEyeLine } from "@remixicon/react"
import { useT } from "@renderer/i18n"
import { displaySessionTitle } from "@renderer/lib/session-title"
import { useChatStore } from "@renderer/stores/chat-store"
import { useSessionTabsStore } from "@renderer/stores/session-tabs-store"
import { useSessionActivity } from "@renderer/components/ai-chat/sidebar/use-session-activity"
import { focusComposerEnd } from "@renderer/hooks/composer-focus"
import { nextSessionPreview } from "@renderer/hooks/session-tabs/session-tabs-logic"
import {
  beginCloseSessionTab,
  cancelCloseSessionTab,
  confirmCloseSessionTabDiscard,
  selectSessionTab
} from "@renderer/hooks/session-tabs/session-tabs-actions"
import { ConfirmDialog } from "@renderer/components/app-pages/confirm-dialog"
import { cx } from "@/utils/cx"
import { revealSessionChip, SessionTabOverflow } from "./session-tab-overflow"

export function SessionTabStrip({ stacked }: { stacked: boolean }) {
  const t = useT()
  const workspaceId = useChatStore((s) => s.workspaceId)
  const tabIds = useSessionTabsStore((s) => s.tabIds)
  const pendingCloseId = useSessionTabsStore((s) => s.pendingCloseId)
  if (!tabIds.length) return null
  return (
    <>
      <SessionRail key={workspaceId} tabIds={tabIds} stacked={stacked} />
      <ConfirmDialog
        open={pendingCloseId != null}
        title={t("chat.sessionTabs.draftConfirm")}
        description={t("chat.sessionTabs.draftConfirmHint")}
        confirmLabel={t("chat.sessionTabs.discard")}
        cancelLabel={t("chat.sessionTabs.keep")}
        destructive
        onOpenChange={(open) => {
          if (!open) cancelCloseSessionTab()
        }}
        onConfirm={confirmCloseSessionTabDiscard}
      />
    </>
  )
}

function SessionRail({ tabIds, stacked }: { tabIds: string[]; stacked: boolean }) {
  const t = useT()
  const active = useChatStore((s) => s.sessionId)
  const title = useChatStore((s) => s.sessionTitle)
  const repositories = useChatStore((s) => s.repositories)
  const rail = useRef<HTMLDivElement>(null)
  // 仅记住当前项目中最后一次临时访问，不修改工作集、会话选择或历史。
  const [last, setLast] = useState<{ active: string | null; preview: string | null }>({
    active: null,
    preview: null
  })
  const candidate = nextSessionPreview(tabIds, active, last)
  const preview =
    candidate === active || repositories.some((r) => r.kind === "session" && r.id === candidate)
      ? candidate
      : null
  if (last.active !== active || last.preview !== preview) setLast({ active, preview })

  useLayoutEffect(() => {
    const node = rail.current
    if (!node) return
    const pan = (event: WheelEvent) => {
      if (event.ctrlKey || event.shiftKey || event.deltaX || !event.deltaY) return
      const start = node.scrollLeft
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? node.clientWidth : 1
      node.scrollLeft += event.deltaY * unit
      if (node.scrollLeft !== start) event.preventDefault()
    }
    node.addEventListener("wheel", pan, { passive: false })
    return () => node.removeEventListener("wheel", pan)
  }, [])

  useLayoutEffect(() => {
    const node = rail.current
    const selected = node?.querySelector<HTMLElement>('[data-active="true"]')
    if (!node || !selected) return
    const reveal = () => revealSessionChip(node, selected)
    reveal()
    const observer = new ResizeObserver(reveal)
    observer.observe(node)
    for (const child of node.children) observer.observe(child)
    return () => observer.disconnect()
  }, [active, tabIds, preview, stacked])

  const entries = (preview ? [...tabIds, preview] : tabIds).map((id) => ({
    id,
    label: displaySessionTitle(
      id === active ? title : repositories.find((r) => r.kind === "session" && r.id === id)?.name,
      t("chat.newAgent")
    ),
    preview: preview === id
  }))
  return (
    <div
      className={cx(
        "flex h-9 min-w-0 items-center",
        stacked ? "absolute inset-x-0 top-12 border-b border-separator-border/60 px-2" : "flex-1"
      )}
    >
      <div
        ref={rail}
        data-testid="session-tab-strip"
        role="tablist"
        aria-label={t("chat.sessionTabs.label")}
        onKeyDown={navigateTabs}
        onPointerDownCapture={(event) => {
          // 点击已经由键盘聚焦的按钮时，Chromium 仍可能匹配 :focus-visible。
          event.currentTarget.dataset.sessionPointer = "true"
        }}
        onBlurCapture={(event) => {
          delete event.currentTarget.dataset.sessionPointer
        }}
        className="flex h-9 min-w-0 flex-1 items-center gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
      >
        {entries.map(({ id, label, preview: temporary }) => (
          <SessionTabChip
            key={id}
            sessionId={id}
            label={label}
            active={active === id}
            stacked={stacked}
            preview={temporary}
          />
        ))}
      </div>
      {entries.length > 1 ? <SessionTabOverflow rail={rail} entries={entries} /> : null}
    </div>
  )
}

// 导航只移动焦点，Enter / Space 才切会话，避免浏览标题时抢走输入焦点。
function navigateTabs(event: KeyboardEvent<HTMLDivElement>) {
  delete event.currentTarget.dataset.sessionPointer
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'))
  const index = tabs.indexOf(event.target as HTMLButtonElement)
  if (index < 0) return
  const targets: Record<string, number> = {
    ArrowLeft: (index + tabs.length - 1) % tabs.length,
    ArrowRight: (index + 1) % tabs.length,
    Home: 0,
    End: tabs.length - 1
  }
  const target = tabs[targets[event.key]]
  if (!target) return
  event.preventDefault()
  target.focus()
}

function SessionTabChip({
  sessionId,
  label,
  active,
  stacked,
  preview
}: {
  sessionId: string
  label: string
  active: boolean
  stacked: boolean
  preview: boolean
}) {
  const t = useT()
  const { waitingReview, running } = useSessionActivity(sessionId)
  const status = waitingReview
    ? t("chat.sessionTabs.waiting")
    : running ? t("chat.sessionTabs.busy") : null
  const name = preview ? t("chat.sessionTabs.preview", { name: label }) : label
  const description = status ? name + " · " + status : name
  const close = t("chat.sessionTabs.close", { name: label })
  const Icon = preview ? RiEyeLine : RiChat3Line
  return (
    <div
      data-testid="session-tab"
      data-session-id={sessionId}
      data-active={active}
      data-preview={preview}
      className={cx(
        "group relative flex h-7 min-w-0 shrink-0 items-center rounded-lg pr-1",
        // 窄栏优先保留当前标题；477px 聊天列的 357px 轨道仍可并排放下三项。
        "max-w-[min(13rem,100%)]",
        !stacked && (active
          ? "@max-[36rem]/header:max-w-[min(9.5rem,100%)]"
          : "@max-[36rem]/header:max-w-[min(6.125rem,100%)]"),
        active
          ? "bg-background-secondary-default text-text-primary ring-1 ring-separator-border/70 ring-inset"
          : "text-text-secondary hover:bg-background-secondary-hover hover:text-text-primary",
        !active && "after:absolute after:top-2 after:-right-0.5 after:h-3 after:w-px after:bg-separator-border last:after:hidden hover:after:hidden has-[+_[data-active=true]]:after:hidden"
      )}
    >
      <button
        type="button"
        role="tab"
        aria-selected={active}
        className={cx(
          "flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md px-2 text-left text-body-2-medium focus-ring focus-visible:ring-inset focus-visible:ring-offset-0",
          !stacked && "@max-[36rem]/header:gap-1 @max-[36rem]/header:px-1.5"
        )}
        onClick={(event) => {
          if (!active) void selectSessionTab(sessionId)
          else if (event.detail > 0) focusComposerEnd()
        }}
        title={description}
        aria-label={description}
      >
        {status ? (
          <span className="grid size-3.5 shrink-0 place-items-center" aria-hidden="true">
            <span className={cx("size-2 rounded-full", waitingReview ? "bg-chart-warning" : "bg-accent-500")} />
          </span>
        ) : (
          <Icon
            aria-hidden="true"
            className={cx("size-3.5 shrink-0", !stacked && !active && !preview && "@max-[36rem]/header:hidden")}
          />
        )}
        <span data-testid={active ? "chat-breadcrumb-title" : undefined} className={cx("block truncate", active && "font-semibold")}>
          {label}
        </span>
      </button>
      {!preview && (
        <button
          type="button"
          data-testid="session-tab-close"
          title={close}
          aria-label={close}
          className={cx(
            "grid size-5 shrink-0 cursor-pointer place-items-center rounded-md text-text-secondary hover:bg-background-tertiary-default hover:text-text-primary focus-ring",
            !active && "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100"
          )}
          onClick={(event) => {
            const keyboard = event.detail === 0 && document.activeElement === event.currentTarget
            void beginCloseSessionTab(sessionId)
            // 未确认的关闭不会移除标签。最后一个后台快捷入口消失时没有会话切换来接力焦点。
            if (keyboard && !active && !useSessionTabsStore.getState().tabIds.length) {
              focusComposerEnd()
            }
          }}
        >
          <RiCloseLine className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
