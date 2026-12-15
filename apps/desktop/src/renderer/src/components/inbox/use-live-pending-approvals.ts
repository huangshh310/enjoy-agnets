/**
 * Inbox / 轨徽标拍板数：向 main 拉 decision IS NULL 的活会话未决。
 */
import { useCallback, useEffect, useRef, useState } from "react"
import { parseInboxPendingItems, type PendingApprovalItem } from "@enjoy-agents/ipc-contract/approvals-pending"
import { getIde, hasIde } from "@renderer/lib/ide"
import { useAttentionStore } from "@renderer/stores/attention/attention-store"
import { attentionRefreshTick, useInboxPendingEpoch } from "@renderer/stores/attention/inbox-pending-refresh"

export function useLivePendingApprovals(): PendingApprovalItem[] {
  return usePendingApprovalFeed().items
}

export function usePendingApprovalFeed() {
  const [items, setItems] = useState<PendingApprovalItem[]>([])
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading")
  const generation = useRef(0)
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const attentionTick = useAttentionStore((state) => attentionRefreshTick(state.items))
  // 被停那一轮的审批结清不进 Attention 槽：另跟未决相关事件的节拍走，否则徽标挂着点不掉。
  const pendingEpoch = useInboxPendingEpoch((state) => state.epoch)
  const refresh = useCallback(function refreshPending(attempt = 0) {
    if (settleTimer.current !== null) clearTimeout(settleTimer.current)
    const request = ++generation.current
    if (!hasIde()) {
      setStatus("error")
      return
    }
    setStatus((prev) => prev === "error" ? "loading" : prev)
    void getIde()
      .inbox.listPendingApprovals()
      .then((result: { items?: PendingApprovalItem[]; restoreSettled?: boolean }) => {
        if (request !== generation.current) return
        if (!Array.isArray(result.items)) {
          setStatus("error")
          return
        }
        setItems(parseInboxPendingItems(result.items))
        if (result.restoreSettled === false) {
          setStatus(attempt < 8 ? "loading" : "error")
          if (attempt < 8) settleTimer.current = setTimeout(() => refreshPending(attempt + 1), 250)
          return
        }
        setStatus("ready")
      })
      .catch(() => {
        if (request === generation.current) setStatus("error")
      })
  }, [])
  useEffect(() => {
    refresh()
  }, [refresh, attentionTick, pendingEpoch])
  useEffect(() => () => {
    generation.current++
    if (settleTimer.current !== null) clearTimeout(settleTimer.current)
  }, [])
  return { items, status, refresh }
}
