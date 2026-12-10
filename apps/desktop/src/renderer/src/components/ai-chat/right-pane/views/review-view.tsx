/**
 * 审查栏：按作用域切检查点 / 提交 / 未提交 diff。
 * 非 git 直接出空态，不要再挂 diff / 自动选文件，避免 setState 环。
 */
import { SessionRecordedPatchesPane } from "./review/session-recorded-patches-pane"
import { useChatStore } from "@renderer/stores/chat-store"
import {
  ReviewChangesPane,
  ReviewCheckpointsPane,
  ReviewCommitsPane
} from "./review/review-scope-panes"
import { ReviewNotGitEmpty } from "./review/review-not-git-empty"
import type { ReviewViewProps } from "./review/review-view-props"
import { useReviewViewModel } from "./review/use-review-view-model"

export function ReviewView(props: ReviewViewProps) {
  const vm = useReviewViewModel(props)
  const gitRepo = useChatStore((state) => state.gitRepo)
  if (vm.scope === "session") {
    return props.active === false ? null : <SessionRecordedPatchesPane onWorkspace={() => vm.setScope("uncommitted")} />
  }
  // null（未探测）也不要先画 git 空态 / treeClean；探测到 true 再进 Git 面板。
  if (gitRepo !== true) return <ReviewNotGitEmpty onReviewSession={() => vm.setScope("session")} />
  if (vm.scope === "checkpoints") return <ReviewCheckpointsPane vm={vm} />
  if (vm.scope === "commits") return <ReviewCommitsPane vm={vm} />
  return <ReviewChangesPane vm={vm} />
}
