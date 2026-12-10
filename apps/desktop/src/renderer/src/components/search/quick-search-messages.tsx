/**
 * 命令面板里搜本会话消息，点选滚到对应气泡。
 */
import { RiChat1Line, RiUserLine } from "@remixicon/react"
import { CommandGroup, CommandItem } from "@/components/ui/command"
import { useChatStore } from "@renderer/stores/chat-store"
import { useT } from "@renderer/i18n"
import { revealThreadMessage, searchThreadMessages } from "@renderer/lib/search-thread-messages"

export function QuickSearchMessages({
  query,
  onPick
}: {
  query: string
  onPick: () => void
}) {
  const t = useT()
  const messages = useChatStore((state) => state.messages)
  const hits = searchThreadMessages(messages, query)
  if (hits.length === 0) return null

  return (
    <CommandGroup heading={t("command.groupMessages")}>
      {hits.map((hit) => (
        <CommandItem
          key={hit.id}
          value={`thread-message:${hit.id}`}
          // 正文已完整匹配；用当前词让 cmdk 保留该行，不拿短预览再过滤。
          keywords={[query]}
          onSelect={() => {
            onPick()
            requestAnimationFrame(() => revealThreadMessage(hit.id))
          }}
        >
          {hit.role === "user" ? (
            <RiUserLine className="size-4 text-accent-500" aria-hidden />
          ) : (
            <RiChat1Line className="size-4 text-text-secondary" aria-hidden />
          )}
          <span className="line-clamp-2 min-w-0 flex-1 break-all text-body-regular">
            {hit.preview.leading}
            <mark className="rounded-sm bg-accent-500/15 font-medium text-text-primary">
              {hit.preview.match}
            </mark>
            {hit.preview.trailing}
          </span>
        </CommandItem>
      ))}
    </CommandGroup>
  )
}
