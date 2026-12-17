/**
 * 审查作用域下拉选单组件：
 * 对齐 Codex 作用域，并加 Enjoy 写盘检查点。
 */

import { RiArrowDownSLine } from "@remixicon/react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"
import { useT } from "@renderer/i18n"
import { REVIEW_SCOPES } from "../constants/review-constants"
import type { ReviewScope } from "../types/review.types"

export function ReviewScopeDropdown(props: {
  scope: ReviewScope
  onSelectScope: (scope: ReviewScope) => void
}) {
  const { scope, onSelectScope } = props
  const t = useT()
  const currentScopeItem = REVIEW_SCOPES.find((s) => s.id === scope) ?? REVIEW_SCOPES[2]

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="group inline-flex shrink-0 items-center gap-1 h-7 rounded-sm px-1.5 text-caption-1-semibold text-text-primary outline-none hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring cursor-pointer transition-colors"
        >
          <span className="whitespace-nowrap">{t(currentScopeItem.label)}</span>
          <RiArrowDownSLine className="size-4 text-text-tertiary group-hover:text-text-primary transition-transform" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56 p-1">
        <DropdownMenuRadioGroup value={scope} onValueChange={(value) => onSelectScope(value as ReviewScope)}>
          {REVIEW_SCOPES.map((item) => (
            <DropdownMenuRadioItem key={item.id} value={item.id} aria-label={t(item.label)} className="py-1.5 pr-2">
              <div className="flex flex-col">
                <span className="text-caption-1-medium text-text-primary">{t(item.label)}</span>
                <span className="text-caption-2-regular text-text-secondary">{t(item.desc)}</span>
              </div>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
