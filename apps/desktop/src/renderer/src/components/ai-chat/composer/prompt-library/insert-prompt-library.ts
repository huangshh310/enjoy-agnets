/**
 * 插入 = 追加到当前草稿，不覆盖已有正文。不 submit；不改在跑轮/审批卡；不带回也不偷清 Chip。
 * library 不切引擎 → 允许 running 时预填下一句。
 * 勿误套 apply-composer-preset 的 running||pendingApproval 早退。
 */
import { useChatStore } from "../../../../stores/chat-store.ts"
import { readComposerDomText, syncComposerDom } from "../../../../hooks/composer-dom.ts"

export function insertPromptLibraryText(text: string): { running: boolean } {
  const store = useChatStore.getState()
  // 用户刚输入的字符可能还没同步到 store，优先保留输入框当前值。
  const draft = readComposerDomText()
  const separator = draft.endsWith("\n\n") ? "" : draft.endsWith("\n") ? "\n" : "\n\n"
  const next = draft.trim() ? `${draft}${separator}${text}` : text
  store.setComposer(next)
  syncComposerDom(next, true)
  return { running: Boolean(store.running) }
}
