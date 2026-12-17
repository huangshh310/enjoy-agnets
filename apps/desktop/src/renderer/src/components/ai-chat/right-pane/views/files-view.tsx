/**
 * 文件视图：左侧可拖拽改宽的目录树 + 右侧预览。
 * 知识库 / 只读来源带 reveal.view=preview 时走只读「查看文件」，不进审查栏。
 */
import { useEffect, useRef, useState } from "react"
import { RiFolder3Line } from "@remixicon/react"
import { remapAfterMove } from "@enjoy-agents/ipc-contract"
import { QuietIconButton } from "@/components/base/buttons/quiet-icon-button"
import { getIde } from "@renderer/lib/ide"
import {
  createChangeInvalidator,
  isIgnoredWorkspaceEventPath,
  WORKSPACE_CHANGE_DEBOUNCE_MS
} from "@renderer/hooks/workspace-change-invalidation"
import { readWorkspaceFile } from "@renderer/lib/read-workspace-file"
import { useChatStore } from "@renderer/stores/chat-store"
import { SourceFilePreview } from "../../source-file-preview"
import { useSourceFileReveal } from "../../thread/sources/source-file-reveal"
import { sameReviewPath } from "./review/same-review-path"
import { FilesPreviewEditor } from "./files-preview-editor"
import { useFilesDocument } from "./use-files-document"
import { FilesSplit } from "./files-split"
import { FilesTree } from "./files-tree"
import { moveFailureCopy } from "./files-move-error"
import { useT } from "@renderer/i18n"

export function FilesView({ workspaceId, active = true }: { workspaceId: string | null; active?: boolean }) {
  const t = useT()
  if (!workspaceId) {
    return <p className="px-4 py-5 text-caption-1-medium text-text-secondary">{t("chat.openFolderFirst")}</p>
  }
  return <WorkspaceFiles key={workspaceId} workspaceId={workspaceId} active={active} />
}

function WorkspaceFiles({ workspaceId, active }: { workspaceId: string; active: boolean }) {
  const t = useT()
  const reveal = useSourceFileReveal((state) => state.reveal)
  const sessionId = useChatStore((state) => state.sessionId)
  const selectedFilePath = useChatStore((state) => state.selectedFilePath)
  const selectedFileContent = useChatStore((state) => state.selectedFileContent)
  const [moveError, setMoveError] = useState<string | null>(null)
  const [treeOpen, setTreeOpen] = useState(true)
  const [treeEpoch, setTreeEpoch] = useState(0)
  const [compact, setCompact] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const document = useFilesDocument(workspaceId, t("chat.couldNotRead"), t("chat.couldNotWrite"))
  const { doc, open } = document
  const [source, setSource] = useState<{ path: string; content: string } | null>(null)
  const sourcePath = reveal?.view === "preview" ? reveal.path : null
  const displayPath = sourcePath ?? doc?.path
  const sourceSeed = sourcePath && sameReviewPath(selectedFilePath ?? "", sourcePath) ? selectedFileContent : ""
  const dirty = doc?.status === "complete" && doc.draft !== doc.content
  const showSave = !sourcePath && doc?.status === "complete" && !(compact && treeOpen)

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const resize = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setCompact(entry.contentRect.width < 390)
    })
    resize.observe(root)
    return () => resize.disconnect()
  }, [])

  useEffect(() => {
    // 工作区级已在 useWorkspaceChangeInvalidation watch；这里幂等重订，只刷新树。
    // 噪声目录丢掉，连续保存合并成一次，避免整棵树按文件数拆掉重建。
    void getIde().workspace.watch({ workspaceId })
    const invalidator = createChangeInvalidator({
      debounceMs: WORKSPACE_CHANGE_DEBOUNCE_MS,
      invalidate: () => setTreeEpoch((value) => value + 1)
    })
    const unsubscribe = getIde().workspace.onChanged((event) => {
      if (event.workspaceId !== workspaceId || isIgnoredWorkspaceEventPath(event.path)) return
      invalidator.schedule()
    })
    return () => {
      invalidator.cancel()
      unsubscribe()
    }
  }, [workspaceId])

  async function moveEntry(from: string, toDir: string) {
    if (document.saving || doc?.status === "loading") return
    setMoveError(null)
    try {
      const result = (await getIde().workspace.move({ workspaceId, from, toDir })) as {
        to: string
      }
      document.movePath((path) => remapAfterMove(path, from, result.to))
      setTreeEpoch((value) => value + 1)
    } catch (caught) {
      setMoveError(moveFailureCopy(caught, t))
    }
  }

  useEffect(() => {
    if (!sourcePath || !active) return
    setTreeOpen(false)
    let current = true
    void readWorkspaceFile(workspaceId, sourcePath).then((content) => {
      if (current) setSource({ path: sourcePath, content: content.slice(0, 200_000) })
    }, () => {
      if (current) setSource(null)
    })
    return () => { current = false }
  }, [sourcePath, active, workspaceId])

  function openFile(path: string) {
    useSourceFileReveal.getState().setReveal(null)
    setMoveError(null)
    if (compact) {
      rootRef.current?.querySelector<HTMLButtonElement>("[data-files-tree-toggle]")?.focus()
      setTreeOpen(false)
    }
    if (doc?.path !== path || doc.status === "error") void open(path)
  }

  const sourceContent = source?.path === sourcePath ? source.content : sourceSeed
  const preview = sourcePath ? (
    <SourceFilePreview path={sourcePath} content={sourceContent} />
  ) : (
    <FilesPreviewEditor
      key={doc?.id}
      path={doc?.path} status={doc?.status} draft={doc?.draft} error={doc?.error}
      onEdit={document.edit} onSave={() => { if (active) void document.save(sessionId) }}
    />
  )
  const tree = (
    <FilesTree
      key={treeEpoch}
      workspaceId={workspaceId}
      selectedPath={displayPath ?? null}
      onSelectFile={openFile}
      onMove={(from, toDir) => void moveEntry(from, toDir)}
    />
  )

  return (
    <div ref={rootRef} className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div data-testid="files-toolbar" className="flex h-9 shrink-0 items-center gap-1.5 border-b border-separator-border px-2">
        <QuietIconButton
          icon={RiFolder3Line}
          data-files-tree-toggle=""
          aria-label={treeOpen ? t("chat.hideTree") : t("chat.showTree")}
          title={treeOpen ? t("chat.hideTree") : t("chat.showTree")}
          aria-pressed={treeOpen}
          onClick={() => setTreeOpen((value) => !value)}
          className={treeOpen ? "rounded-sm bg-background-secondary-default text-text-primary" : "rounded-sm"}
        />
        <span title={displayPath} className="min-w-0 flex-1 truncate text-caption-1-medium text-text-primary">
          {displayPath?.split(/[\\/]/).pop() ?? t("chat.paneFiles")}
        </span>
        {showSave && dirty ? (
          <>
            <span aria-hidden="true" title={t("chat.unsavedFile")} className="size-1.5 shrink-0 rounded-full bg-text-secondary" />
            <span className="sr-only">{t("chat.unsavedFile")}</span>
          </>
        ) : null}
        {showSave ? (
          <button
            type="button"
            disabled={!dirty || document.saving}
            onClick={() => void document.save(sessionId)}
            className="h-7 shrink-0 rounded-sm px-2 text-caption-1-medium text-text-primary outline-none hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring disabled:opacity-50"
          >{document.saving ? t("chat.savingFile") : t("chat.saveFile")}</button>
        ) : null}
      </div>
      {moveError || document.error ? <p role="alert" className="break-words px-3 py-2 text-caption-1-medium text-text-error-primary">{moveError ?? document.error}</p> : null}
      {treeOpen ? (compact ? tree : <FilesSplit tree={tree}>{preview}</FilesSplit>) : preview}
    </div>
  )
}
