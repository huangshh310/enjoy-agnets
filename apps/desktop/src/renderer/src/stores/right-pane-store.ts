/**
 * 右栏打开态：空 = 选项列表；有标签则显示对应工具。
 */
import { create } from "zustand"
import type { RightPaneKind, RightPaneTab } from "@renderer/components/ai-chat/right-pane/right-pane.types"
import type { ReviewScope } from "@renderer/components/ai-chat/right-pane/views/review/types/review.types"
import { openToolState } from "@renderer/components/ai-chat/right-pane/open-tool-state"

type RightPaneStore = {
  tabs: RightPaneTab[]
  activeId: string | null
  instanceCounts: Partial<Record<RightPaneKind, number>>
  /** 审查作用域：改动条打开时写入，避免锁死空的「上一轮」。 */
  reviewScope: ReviewScope
  openTool: (kind: RightPaneKind, options?: { forceNew?: boolean; url?: string }) => void
  closeTab: (id: string) => void
  setActiveId: (id: string) => void
  setReviewScope: (reviewScope: ReviewScope) => void
  reset: () => void
}

function nextTabId(kind: RightPaneKind): string {
  return `${kind}-${crypto.randomUUID()}`
}

export const useRightPaneStore = create<RightPaneStore>((set, get) => ({
  tabs: [],
  activeId: null,
  instanceCounts: {},
  reviewScope: "uncommitted",
  openTool: (kind, options) => {
    const { tabs, instanceCounts } = get()
    const ordinal = tabs.some((tab) => tab.kind === kind) ? (instanceCounts[kind] ?? 0) + 1 : 1
    const next = openToolState(tabs, kind, options, nextTabId(kind), ordinal)
    set(next.tabs.length !== tabs.length
      ? { ...next, instanceCounts: { ...instanceCounts, [kind]: ordinal } }
      : next)
  },
  closeTab: (id) => {
    const tabs = get().tabs.filter((tab) => tab.id !== id)
    const activeId = get().activeId
    const nextActive = activeId === id ? (tabs.at(-1)?.id ?? null) : activeId
    set({ tabs, activeId: nextActive })
  },
  setActiveId: (activeId) => set({ activeId }),
  setReviewScope: (reviewScope) => set({ reviewScope }),
  reset: () => set({ tabs: [], activeId: null, instanceCounts: {}, reviewScope: "uncommitted" })
}))
