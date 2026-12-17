/** 文件正文：只有完整文本才使用编辑器，长文件只展示预览。 */
import type { KeyboardEvent } from "react"
import { RiFileTextLine } from "@remixicon/react"
import { WorkspaceEditor } from "@enjoy-agents/editor"
import { useThemeMode } from "@/components/application/theme/theme-toggle"
import { useT } from "@renderer/i18n"

export function FilesPreviewEditor({
  path, status, draft, error, onEdit, onSave
}: {
  path?: string
  status?: "loading" | "complete" | "truncated" | "error"
  draft?: string
  error?: string
  onEdit: (text: string) => void
  onSave: () => void
}) {
  const t = useT()
  const mode = useThemeMode()
  const dark = mode === "dark"

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.repeat || event.shiftKey || event.altKey ||
        !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "s") return
    if ((event.target as HTMLElement).closest('[hidden], [inert], [aria-hidden="true"]')) return
    event.preventDefault()
    event.stopPropagation()
    onSave()
  }

  if (!path) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-start gap-2 px-4 py-5 text-text-secondary">
        <RiFileTextLine className="size-4" />
        <p className="text-caption-1-medium">{t("chat.openAFile")}</p>
      </div>
    )
  }
  if (status === "error") return <p role="alert" className="break-words px-3 py-2 text-caption-1-medium text-text-error-primary">{error}</p>
  if (status === "loading") return <p role="status" className="px-3 py-2 text-caption-1-medium text-text-secondary">{t("chat.loadingFilePreview")}</p>
  if (status === "truncated") {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <p role="status" className="shrink-0 border-b border-separator-border px-3 py-2 text-caption-1-medium text-text-secondary">
          {t("chat.truncatedFilePreview")}
        </p>
        <pre className="min-h-0 flex-1 overflow-auto px-3 py-2 font-mono text-caption-1-regular text-text-primary">{draft}</pre>
      </div>
    )
  }
  return (
    <div data-testid="files-document-editor" className="min-h-0 flex-1" onKeyDownCapture={onKeyDown}>
      <WorkspaceEditor path={path} value={draft ?? ""} onChange={(value) => onEdit(value ?? "")} theme={dark ? "vs-dark" : "vs"} />
    </div>
  )
}
