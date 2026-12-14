/**
 * Composer 旁 mute 书签入口「提示收藏」。
 * 不进引擎 flyout「启动预设」；上浮 popover 贴 Composer 上方。
 */
import { useId, useRef, useState } from "react"
import { RiBookmarkLine } from "@remixicon/react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useT } from "@renderer/i18n"
import { showAppToast } from "@renderer/lib/app-toast"
import { useChatStore } from "@renderer/stores/chat-store"
import { cx } from "@/utils/cx"
import { ComposerPromptLibraryPopover } from "./composer-prompt-library-popover.tsx"
import { insertPromptLibraryText } from "./insert-prompt-library.ts"
import { usePromptLibrary } from "./use-prompt-library.ts"
import type { PromptLibraryRow } from "./prompt-library-types.ts"

export function ComposerPromptLibraryButton({ onInserted }: { onInserted?: () => void } = {}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const titleId = useId()
  const searchRef = useRef<HTMLInputElement>(null)
  const running = useChatStore((s) => s.running)
  const library = usePromptLibrary(open)

  const handleInsert = (row: PromptLibraryRow) => {
    const result = insertPromptLibraryText(row.text)
    showAppToast(t("chat.promptLibraryInserted"), {
      duration: 1500,
      testId: "prompt-library-inserted-toast"
    })
    if (result.running) {
      // 旁注已在面板底；toast 仍用「已插入」诚实口径，不说已发送
    }
    setOpen(false)
    onInserted?.()
  }

  const handleToggleStar = async (row: PromptLibraryRow) => {
    await library.toggleStar(row)
    // 星标改变后条目可能移到另一组；仅在原按钮卸载且焦点丢失时接回面板。
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) searchRef.current?.focus()
    })
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-testid="prompt-library-button"
          aria-label={t("chat.promptLibraryTitle")}
          title={t("chat.promptLibraryTitle")}
          aria-expanded={open}
          className={cx(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors",
            "text-text-tertiary hover:bg-background-secondary-hover hover:text-text-secondary",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring",
            open && "bg-background-secondary-hover text-text-secondary ring-1 ring-accent-500/25"
          )}
        >
          <RiBookmarkLine className="size-4" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        sideOffset={8}
        collisionPadding={12}
        aria-labelledby={titleId}
        className="flex flex-col overflow-hidden rounded-xl border-separator-border bg-background-primary-default p-0 shadow-card"
        style={{
          width:
            "min(24rem, calc(100vw - 24px), var(--radix-popover-content-available-width, 100vw))",
          maxHeight: "min(28rem, 70vh, var(--radix-popover-content-available-height, 70vh))"
        }}
        onOpenAutoFocus={(event) => {
          if (!searchRef.current) return
          event.preventDefault()
          searchRef.current.focus()
        }}
      >
        <ComposerPromptLibraryPopover
          titleId={titleId}
          searchRef={searchRef}
          query={library.query}
          onQueryChange={library.setQuery}
          onClearSearch={() => {
            library.setQuery("")
            searchRef.current?.focus()
          }}
          starred={library.starred}
          recent={library.recent}
          read={library.read}
          saving={library.saving}
          saveFailed={library.saveFailed}
          onRetry={() => {
            searchRef.current?.focus()
            void library.refresh()
          }}
          onInsert={handleInsert}
          onToggleStar={(row) => void handleToggleStar(row)}
          onClose={() => setOpen(false)}
          running={running}
        />
      </PopoverContent>
    </Popover>
  )
}
