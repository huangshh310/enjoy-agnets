/** 审查栏：范围和真实增减在左，低干扰操作在右。 */
import {
  RiArrowDownSLine,
  RiArrowRightLine,
  RiCheckDoubleLine,
  RiCollapseDiagonalLine,
  RiExpandDiagonalLine,
  RiGitBranchLine,
  RiGitCommitLine,
  RiSearchLine,
  RiUploadCloudLine
} from "@remixicon/react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"
import { useT } from "@renderer/i18n"
import type { DiffPalette } from "../../../../diff/diff-palette"
import type { ReviewOptions, ReviewScope } from "../types/review.types"
import { ReviewScopeDropdown } from "./review-scope-dropdown"
import { ReviewMoreMenu } from "./review-more-menu"

export function ReviewHeader(props: {
  scope: ReviewScope
  onSelectScope: (scope: ReviewScope) => void
  currentBranch: string
  baseBranch?: string
  additions: number
  deletions: number
  options: ReviewOptions
  palette: DiffPalette
  onPalette: (palette: DiffPalette) => void
  onToggleOption: (key: keyof ReviewOptions) => void
  allExpanded: boolean
  onToggleAllExpanded: () => void
  onOpenJumpPalette: () => void
  onRefresh?: () => void
  isRefreshing?: boolean
  onCopyApplyCmd?: () => void
  onCopyUnifiedDiff?: () => void
  onPrimaryCommit?: () => void
  onPrimaryPush?: () => void
  showChangeTools?: boolean
}) {
  const {
    scope,
    onSelectScope,
    currentBranch,
    baseBranch = "",
    additions,
    deletions,
    options,
    palette,
    onPalette,
    onToggleOption,
    allExpanded,
    onToggleAllExpanded,
    onOpenJumpPalette,
    onRefresh,
    isRefreshing,
    onCopyApplyCmd,
    onCopyUnifiedDiff,
    onPrimaryCommit,
    onPrimaryPush,
    showChangeTools = true
  } = props
  const t = useT()

  const branchLabel = currentBranch || t("chat.reviewDetached")

  return (
    <header data-testid="review-toolbar" className="@container flex shrink-0 flex-col border-b border-separator-border bg-background-primary-default select-none">
      {/* 第一行主工具条 */}
      <div className="flex min-h-9 min-w-0 items-center justify-between gap-1 px-2">
        {/* 左侧：作用域下拉 + 全局增减行统计徽标 */}
        <div className="flex min-w-0 shrink-0 items-center gap-2">
          <ReviewScopeDropdown scope={scope} onSelectScope={onSelectScope} />

          {showChangeTools ? <div className="hidden items-center gap-1 font-mono text-caption-1-medium tabular-nums @[270px]:inline-flex">
            <span className="text-state-success-text">+{additions.toLocaleString()}</span>
            <span className="text-text-error-primary">-{deletions.toLocaleString()}</span>
          </div> : null}
        </div>

        {/* 右侧：操作按钮群 */}
        <div className="flex min-w-0 shrink items-center justify-end gap-1 text-text-secondary">
          <ReviewMoreMenu
            options={options}
            palette={palette}
            onPalette={onPalette}
            onToggleOption={onToggleOption}
            onRefresh={onRefresh}
            isRefreshing={isRefreshing}
            showFileTreeToggle={showChangeTools}
            onCopyApplyCmd={showChangeTools ? onCopyApplyCmd : undefined}
            onCopyUnifiedDiff={showChangeTools ? onCopyUnifiedDiff : undefined}
          />
          {showChangeTools ? (
            <>
            <button
              type="button" onClick={onOpenJumpPalette}
              title={t("chat.reviewJumpToFile")} aria-label={t("chat.reviewJumpToFile")}
              className="h-7 shrink-0 cursor-pointer rounded-sm px-1.5 outline-none hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              <RiSearchLine className="size-4" />
            </button>
            <button
              type="button"
              onClick={onToggleAllExpanded}
              title={allExpanded ? t("chat.reviewCollapseAllDiffs") : t("chat.reviewExpandAllDiffs")}
              className="h-7 shrink-0 cursor-pointer rounded-sm px-1.5 outline-none transition-colors hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              {allExpanded ? (
                <RiCollapseDiagonalLine className="size-4" />
              ) : (
                <RiExpandDiagonalLine className="size-4" />
              )}
            </button>
            </>
          ) : null}

          {showChangeTools ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={t("chat.reviewCommitOrPush")}
                  className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-sm px-1.5 text-caption-1-medium text-text-primary outline-none transition-colors hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                >
                  <RiGitCommitLine className="size-3.5 shrink-0" />
                  <span className="hidden whitespace-nowrap @[380px]:inline">{t("chat.reviewCommitOrPush")}</span>
                  <RiArrowDownSLine className="size-3.5 opacity-80" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44 p-1">
                <DropdownMenuItem
                  onClick={onPrimaryCommit}
                  className="flex items-center gap-2 py-1.5 px-2 text-caption-1-medium cursor-pointer"
                >
                  <RiCheckDoubleLine className="size-4 text-accent-500" />
                  <span>{t("chat.reviewCommitChanges")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={onPrimaryPush}
                  className="flex items-center gap-2 py-1.5 px-2 text-caption-1-medium cursor-pointer"
                >
                  <RiUploadCloudLine className="size-4 text-text-tertiary" />
                  <span>{t("chat.reviewPushAction")}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      </div>

      {/* 仅在分支比较模式显示基线，不把静态元数据画成下拉。 */}
      {scope === "branch" ? (
        <div className="flex h-6 min-w-0 items-center gap-1.5 border-t border-separator-border px-3 font-mono text-caption-2-regular text-text-secondary">
          <RiGitBranchLine className="size-3 shrink-0" />
          <span className="truncate" title={baseBranch || t("chat.reviewNoUpstream")}>
            {baseBranch || t("chat.reviewNoUpstream")}
          </span>
          <RiArrowRightLine className="size-3 text-text-tertiary/70 shrink-0" />
          <span className="truncate font-medium text-text-primary" title={branchLabel}>{branchLabel}</span>
        </div>
      ) : null}
    </header>
  )
}
