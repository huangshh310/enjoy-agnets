/** 当前文件的读取身份、草稿与写入快照；切树布局不重置。 */
import { useRef, useState } from "react"
import { getIde } from "@renderer/lib/ide"
import { readWorkspaceFile } from "@renderer/lib/read-workspace-file"

const MAX_PREVIEW_CHARS = 200_000

type OpenDocument = {
  id: number
  path: string
  status: "loading" | "complete" | "truncated" | "error"
  content: string
  draft: string
  error?: string
}

export function useFilesDocument(workspaceId: string, couldNotRead: string, couldNotWrite: string) {
  const [doc, setDoc] = useState<OpenDocument | null>(null)
  const [savingId, setSavingId] = useState<number | null>(null)
  const [saveError, setSaveError] = useState<{ id: number; message: string } | null>(null)
  const request = useRef(0)
  const pendingSave = useRef<number | null>(null)

  async function open(path: string) {
    const id = ++request.current
    const next: OpenDocument = { id, path, status: "loading", content: "", draft: "" }
    setDoc(next)
    try {
      const text = await readWorkspaceFile(workspaceId, path)
      if (request.current !== id) return
      const truncated = text.length > MAX_PREVIEW_CHARS
      const content = truncated ? text.slice(0, MAX_PREVIEW_CHARS) : text
      setDoc({ ...next, status: truncated ? "truncated" : "complete", content, draft: content })
    } catch (error) {
      if (request.current !== id) return
      setDoc({ ...next, status: "error", error: error instanceof Error ? error.message : couldNotRead })
    }
  }

  function edit(draft: string) {
    if (doc?.status !== "complete") return
    setDoc((current) => current?.id === doc.id ? { ...current, draft } : current)
  }

  async function save(sessionId: string | null) {
    if (!doc || doc.status !== "complete" || doc.draft === doc.content ||
        request.current !== doc.id || pendingSave.current !== null) return
    const { id, path, draft } = doc
    pendingSave.current = id
    setSavingId(id)
    setSaveError(null)
    try {
      await getIde().workspace.writeFile({ workspaceId, path, content: draft, sessionId: sessionId ?? undefined })
      setDoc((current) => current?.id === id ? { ...current, content: draft } : current)
    } catch (error) {
      setSaveError({ id, message: error instanceof Error ? error.message : couldNotWrite })
    } finally {
      pendingSave.current = null
      setSavingId(null)
    }
  }

  function movePath(remap: (path: string) => string) {
    setDoc((current) => current ? { ...current, path: remap(current.path) } : current)
  }

  return { doc, open, edit, save, movePath, saving: savingId !== null, error: saveError?.id === doc?.id ? saveError?.message : undefined }
}
