/**
 * 审查栏业务常量表：
 * 包含审查作用域选项、Git 状态配置、多色分支车道配色方案、Conventional Commit 前缀以及偏好配置默认值。
 */

import type { ReviewOptions, ReviewScope } from "../types/review.types"
import type { ChangedFileRow } from "@renderer/stores/chat-store"

/** 默认审查视图偏好配置 */
export const DEFAULT_REVIEW_OPTIONS: ReviewOptions = {
  wordWrap: false,
  hideWhitespace: false,
  foldLargeFiles: true,
  richPreview: true,
  wordDiff: true,
  fileTreeVisible: true,
  diffLayout: "unified",
  viewMode: "stream"
}

/** 审查作用域下拉选单配置列表 (对齐 Codex 审查作用域) */
export const REVIEW_SCOPES = [
  { id: "last-turn", label: "chat.reviewScopeLastTurn", desc: "chat.reviewScopeLastTurnDesc" },
  { id: "session", label: "chat.reviewScopeSession", desc: "chat.reviewScopeSessionDesc" },
  { id: "uncommitted", label: "chat.reviewScopeUncommitted", desc: "chat.reviewScopeUncommittedDesc" },
  { id: "unstaged", label: "chat.reviewScopeUnstaged", desc: "chat.reviewScopeUnstagedDesc" },
  { id: "staged", label: "chat.reviewScopeStaged", desc: "chat.reviewScopeStagedDesc" },
  { id: "commits", label: "chat.reviewScopeCommits", desc: "chat.reviewScopeCommitsDesc" },
  { id: "branch", label: "chat.reviewScopeBranch", desc: "chat.reviewScopeBranchDesc" },
  { id: "checkpoints", label: "chat.reviewScopeCheckpoints", desc: "chat.reviewScopeCheckpointsDesc" }
] as const satisfies readonly { id: ReviewScope; label: string; desc: string }[]

/** Git 状态标记字母、色彩与语义类名 */
export const STATUS_CONFIG: Record<
  ChangedFileRow["status"],
  {
    mark: string
    tone: string
    bgTone: string
    label: string
  }
> = {
  added: {
    mark: "A",
    tone: "text-state-success-text",
    bgTone: "bg-state-success-text/10 text-state-success-text dark:text-state-success-text border-state-success-text/20",
    label: "新增"
  },
  modified: {
    mark: "M",
    tone: "text-accent-500",
    bgTone: "bg-accent-500/10 text-accent-500 border-accent-500/20",
    label: "修改"
  },
  deleted: {
    mark: "D",
    tone: "text-text-error-primary",
    bgTone: "bg-background-tertiary-error/10 text-text-error-primary dark:text-text-error-primary border-border-error-default/20",
    label: "删除"
  },
  untracked: {
    mark: "U",
    tone: "text-status-yellow-text",
    bgTone: "bg-status-yellow-background/10 text-status-yellow-text dark:text-status-yellow-text border-status-yellow-text/20",
    label: "未跟踪"
  }
}

/** devl.dev 风格分支多色 SVG 轨道色彩序列 */
export const BRANCH_LANE_COLORS = [
  "#6366f1", // 主干 Indigo
  "#14b8a6", // 功能分支 Teal
  "#f472b6", // 修复分支 Pink
  "#f59e0b", // 发布分支 Amber
  "#38bdf8", // 探索分支 Sky
  "#a855f7"  // 特别分支 Purple
] as const

/** 根据名字字符串确定性计算作者微标背景色 */
export const AUTHOR_COLOR_PALETTES = [
  "bg-accent-500/15 text-accent-500 dark:text-accent-500 border-accent-500/25",
  "bg-chart-1/15 text-chart-1 dark:text-chart-1 border-chart-1/25",
  "bg-background-tertiary-error/15 text-text-error-primary dark:text-text-error-primary border-border-error-default/25",
  "bg-status-yellow-background/15 text-status-yellow-text dark:text-status-yellow-text border-status-yellow-text/25",
  "bg-accent-500/15 text-accent-500 dark:text-accent-500 border-accent-500/25",
  "bg-chart-5/15 text-chart-5 dark:text-chart-5 border-chart-5/25"
] as const

/** 常用 Conventional Commit 规范前缀推荐芯片 */
export const CONVENTIONAL_PREFIXES = [
  { prefix: "feat: ", label: "feat", desc: "新功能特性" },
  { prefix: "fix: ", label: "fix", desc: "缺陷修复" },
  { prefix: "refactor: ", label: "refactor", desc: "代码重构" },
  { prefix: "chore: ", label: "chore", desc: "例行维护" },
  { prefix: "docs: ", label: "docs", desc: "文档更新" }
] as const
