/**
 * 知识库主工作台：检索舞台 → 记忆 Bento → 页内索引面板。
 */
import { useRef, type RefObject } from "react"
import { SecondaryPageShell } from "@renderer/components/app-pages/secondary-page-shell"
import { useT } from "@renderer/i18n"
import { useChatStore } from "@renderer/stores/chat-store"
import { KnowledgeWorkspaceDiscovery } from "./components/retrieval/knowledge-workspace-discovery"
import { KnowledgeIndexDrawer } from "./components/drawer/knowledge-index-drawer"
import { KnowledgeMemoryBento } from "./components/bento/knowledge-memory-bento"
import { KnowledgeRetrievalStage } from "./components/retrieval/knowledge-retrieval-stage"
import { KnowledgeAddModal } from "./knowledge-add-modal"
import { KnowledgeEditModal } from "./knowledge-edit-modal"
import { KnowledgeFilePreviewModal } from "./knowledge-file-preview-modal"
import { KnowledgePageHeader } from "./knowledge-page-header"
import { useKnowledgePage } from "./use-knowledge-page"

export function KnowledgePage() {
  const workspaceId = useChatStore((state) => state.workspaceId)
  const appliedCite = useRef("")
  return <KnowledgeWorkspace key={workspaceId ?? "no-workspace"} appliedCite={appliedCite} />
}

// This route can stay mounted when the sidebar opens a different workspace.
function KnowledgeWorkspace({ appliedCite }: { appliedCite: RefObject<string> }) {
  const t = useT()
  const page = useKnowledgePage(appliedCite)
  const hitSourceIds = page.hasSearched ? [...new Set(page.hits.map((hit) => hit.sourceId))] : []

  function openIndex() {
    page.setIsIndexDrawerOpen(true)
  }

  return (
    <SecondaryPageShell
      searchPlaceholder={t("pages.knowledge.searchPlaceholder")}
      groups={page.groups}
      selectedId={page.selectedFolder ?? "all"}
      onSelect={(id) => page.setSelectedFolder(id === "all" ? null : id)}
      contentWidth="stage"
      hideChrome
    >
      {page.sourcesUnavailable ? (
        <div className="flex flex-wrap items-center gap-3 px-4 py-6 text-caption-1-regular text-text-secondary">
          <p role="status">{t(page.sourcesError ? "pages.knowledge.sourcesUnavailable" :
            page.sourcesLoading ? "pages.knowledge.sourcesLoading" : "pages.knowledge.workspaceRequired")}</p>
          {page.sourcesError ? (
            <button type="button" onClick={() => void page.retrySources()} className="rounded-sm underline underline-offset-2">
              {t("pages.knowledge.retrySources")}
            </button>
          ) : null}
        </div>
      ) : (
      <div className="flex min-h-0 flex-1 flex-col gap-6">
        <KnowledgePageHeader
          stats={page.stats}
          hasSources={page.sources.length > 0}
          onOpenIndexDrawer={openIndex}
          onAdd={() => page.setIsAddModalOpen(true)}
          onUnavailableClick={() => {
            document.getElementById("knowledge-health")?.scrollIntoView({ behavior: "smooth" })
          }}
        />

        {page.actionError ? (
          <div className="rounded-xl border border-border-error-default/30 bg-background-tertiary-error/10 px-4 py-2.5 text-caption-2-medium text-text-error-primary dark:text-text-error-primary">
            {page.actionError}
          </div>
        ) : null}

        {page.searchError ? (
          <p role="status" className="px-1 text-caption-1-regular text-text-secondary">
            {t("pages.knowledge.searchUnavailable")}
          </p>
        ) : null}
        {page.sources.length === 0 ? (
          <KnowledgeWorkspaceDiscovery
            workspaceDirs={page.workspaceDirPaths}
            indexing={Boolean(page.indexingSourceId)}
            onIndexFolder={(path) => void page.handleIndexFolder(path)}
            onOpenAddModal={() => page.setIsAddModalOpen(true)}
          />
        ) : page.totalChunks === 0 ? (
          <p role="status" className="px-1 text-caption-1-regular text-text-secondary">
            {t("pages.knowledge.pendingIndex")}
          </p>
        ) : (
        <KnowledgeRetrievalStage
          query={page.query}
          setQuery={page.setQuery}
          rerank={page.rerank}
          setRerank={page.setRerank}
          hits={page.hits}
          recent={page.recentCitations}
          focusChunkId={page.focusChunkId}
          isSearching={page.isSearching}
          hasSearched={page.hasSearched}
          totalChunks={page.totalChunks}
          activeLensName={page.selectedFolder}
          workspaceDirs={page.workspaceDirPaths}
          indexing={Boolean(page.indexingSourceId)}
          onSearch={page.handleSearch}
          onOpenDrawer={openIndex}
          onOpenAddModal={() => page.setIsAddModalOpen(true)}
          onIndexFolder={(path) => void page.handleIndexFolder(path)}
          onPreviewDoc={(path) => {
            const found = page.documents.find((doc) => doc.path === path)
            if (found) page.openPreview(found)
          }}
          onClearLensFilter={() => page.setSelectedFolder(null)}
          onPin={page.handlePinToChat}
          onFilterSource={(sourceId) => {
            const lens = page.lenses.find((item) => item.id === sourceId)
            if (lens) page.setSelectedFolder(lens.path)
          }}
        />

        )}
        {page.sources.length > 0 ? (
        <KnowledgeMemoryBento
          stats={page.stats}
          lenses={page.lenses}
          sources={page.sources}
          selectedFolder={page.selectedFolder}
          hitSourceIds={hitSourceIds}
          hasSearched={page.hasSearched}
          onSelectFolder={page.setSelectedFolder}
          onToggleLens={page.toggleLens}
          onSetDefault={page.setDefaultLens}
          onOpenDrawer={openIndex}
          onEditSource={(source) => {
            page.setEditingSource(source)
            page.setIsEditModalOpen(true)
          }}
          onRemoveSource={page.handleRemoveSource}
        />

        ) : null}
        <KnowledgeIndexDrawer
          open={page.isIndexDrawerOpen}
          onClose={() => page.setIsIndexDrawerOpen(false)}
          onOpenAddModal={() => page.setIsAddModalOpen(true)}
          sources={page.sources}
          documents={page.documents}
          indexingSourceId={page.indexingSourceId}
          selectedPath={page.selectedFolder}
          documentsLoading={page.documentsQuery.isLoading}
          documentsError={page.documentsError}
          citedPaths={page.citedPaths}
          onRebuildIndex={page.handleRebuildIndex}
          onRemoveSource={page.handleRemoveSource}
          onEditSource={(source) => {
            page.setEditingSource(source)
            page.setIsEditModalOpen(true)
          }}
          onPreviewDocument={page.openPreview}
          onQuickSearchSource={page.handleQuickSearchSource}
          onViewSource={page.setSelectedFolder}
        />
        <KnowledgeAddModal
          isOpen={page.isAddModalOpen}
          onClose={() => page.setIsAddModalOpen(false)}
          isAdding={page.isAdding}
          onAddAndIndex={page.handleIndexFolder}
        />
        <KnowledgeEditModal
          isOpen={page.isEditModalOpen}
          onClose={() => {
            page.setIsEditModalOpen(false)
            page.setEditingSource(null)
          }}
          source={page.editingSource}
          isSaving={page.isSavingEdit}
          onSaveAndReindex={page.handleSaveAndReindexSource}
        />
        <KnowledgeFilePreviewModal
          isOpen={page.isPreviewOpen}
          onClose={() => {
            page.setIsPreviewOpen(false)
            page.setPreviewingDoc(null)
          }}
          document={page.previewingDoc}
          onSearchInFile={page.handleQuickSearchSource}
        />
      </div>
      )}
    </SecondaryPageShell>
  )
}
