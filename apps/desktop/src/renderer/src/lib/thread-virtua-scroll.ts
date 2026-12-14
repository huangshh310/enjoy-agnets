/**
 * P2 列表边界 soft：线程 virtua 找条 / 引用 / 刻度 / 还原共用 scrollToIndex 入口。
 * 虚拟化后 DOM 可能未挂载，禁只靠 scrollIntoView 碰巧过门。
 */
type ThreadVirtuaScroller = {
  sessionId?: string | null
  readPosition?: () => ThreadReadingPosition | null
  scrollToMessageId: (messageId: string) => boolean
}

let scroller: ThreadVirtuaScroller | null = null

export function registerThreadVirtuaScroller(next: ThreadVirtuaScroller | null): void {
  scroller = next
}

/** @returns true 已交给 virtua scrollToIndex */
export function scrollThreadVirtuaToMessage(messageId: string): boolean {
  if (!messageId || !scroller) return false
  return scroller.scrollToMessageId(messageId)
}

export function hasThreadVirtuaScroller(): boolean {
  return scroller != null
}

export type ThreadReadingPosition = { kind: "bottom" } | {
  kind: "message"
  id: string
  inset: number
}

const readingPositions = new Map<string, ThreadReadingPosition>()
const MAX_REMEMBERED_TABS = 24
type TabJump = { targetId: string; position: ThreadReadingPosition | undefined }
let pendingTabJump: TabJump | null = null

/** 离开前在原线程读视口，不能等下个会话的虚拟列表换好才读。仅会话标签调用。 */
export function beginThreadTabJump(currentId: string | null, targetId: string): TabJump | null {
  if (currentId === targetId) return null
  const reading = currentId && scroller?.sessionId === currentId ? scroller.readPosition?.() : null
  if (currentId && reading) {
    readingPositions.delete(currentId)
    readingPositions.set(currentId, reading)
    if (readingPositions.size > MAX_REMEMBERED_TABS) {
      const oldest = readingPositions.keys().next().value
      if (oldest) readingPositions.delete(oldest)
    }
  }
  return pendingTabJump = { targetId, position: readingPositions.get(targetId) }
}

export function cancelThreadTabJump(jump?: TabJump | null): void {
  if (jump === undefined || jump === pendingTabJump) pendingTabJump = null
}

/** 只消费当前落地会话；切走或出现较新的跳转时不会把旧位置带过去。 */
export function takeThreadTabPosition(sessionId: string | null): ThreadReadingPosition | undefined {
  if (pendingTabJump?.targetId !== sessionId) return
  const position = pendingTabJump.position
  pendingTabJump = null
  return position
}
