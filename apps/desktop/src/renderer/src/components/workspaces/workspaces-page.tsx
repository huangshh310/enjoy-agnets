/** 工作区设置：区分当前项目、已登记项目和空列表，按名称或完整路径搜索。 */
import { useMemo, useRef, useState } from 'react'
import {
  RiCheckLine,
  RiFolder6Line,
  RiFolderAddLine,
  RiFolderOpenLine,
  RiSearchLine
} from '@remixicon/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  SecondaryPageShell,
  type SecondaryNavGroup
} from '@renderer/components/app-pages/secondary-page-shell'
import { useChatStore } from '@renderer/stores/chat-store'
import { loadWorkspace, openFolder } from '@renderer/hooks/use-agent-session'
import { hasIde } from '@renderer/lib/ide'
import { useT } from '@renderer/i18n'
import { deriveWorkspaceItems, searchWorkspaceItems } from './workspace-settings-items'
import type { WorkspaceItemData } from './workspaces.types'

export function WorkspacesPage({ embed = false }: { embed?: boolean }) {
  const t = useT()
  const [filter, setFilter] = useState('all')
  const navGroups: SecondaryNavGroup[] = useMemo(
    () => [
      {
        id: 'workspaces_nav',
        label: t('chat.workspaces'),
        items: [{ id: 'all', label: t('pages.workspaces.list.navAll'), icon: RiFolder6Line }]
      }
    ],
    [t]
  )
  const body = <WorkspaceSettingsBody />
  if (embed) return body

  return (
    <SecondaryPageShell
      searchPlaceholder={t('pages.workspaces.list.shellSearchPlaceholder')}
      groups={navGroups}
      selectedId={filter}
      onSelect={setFilter}
      contentWidth="stage"
      breadcrumbTitle={t('pages.workspaces.list.crumbTitle')}
    >
      {body}
    </SecondaryPageShell>
  )
}

function useWorkspaceSettingsItems() {
  const id = useChatStore((state) => state.workspaceId)
  const name = useChatStore((state) => state.workspaceName)
  const rootPath = useChatStore((state) => state.workspaceRootPath)
  const kind = useChatStore((state) => state.workspaceKind)
  const repositories = useChatStore((state) => state.repositories)
  return useMemo(
    () => deriveWorkspaceItems(repositories, id && rootPath ? { id, name, rootPath, kind } : null),
    [id, name, rootPath, kind, repositories]
  )
}

function useWorkspaceSwitch() {
  const busyRef = useRef(false)
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  async function switchTo(item: WorkspaceItemData) {
    if (item.isCurrent || !hasIde() || busyRef.current) return
    busyRef.current = true
    setPendingId(item.workspace.id)
    setFailed(false)
    try {
      // 只切换已登记的项目；不再拿显示路径重新打开为本地文件夹。
      await loadWorkspace(item.workspace)
      if (useChatStore.getState().workspaceId !== item.workspace.id) setFailed(true)
    } catch {
      setFailed(true)
    } finally {
      busyRef.current = false
      setPendingId(null)
    }
  }
  return { switchTo, pendingId, failed }
}

function WorkspaceSettingsBody() {
  const t = useT()
  const [search, setSearch] = useState('')
  const items = useWorkspaceSettingsItems()
  const visible = searchWorkspaceItems(items, search)
  const current = items.find((item) => item.isCurrent)
  const { switchTo, pendingId, failed } = useWorkspaceSwitch()
  const searchRef = useRef<HTMLInputElement>(null)

  return (
    <div className="flex min-w-0 max-w-5xl flex-col gap-4">
      <WorkspaceSettingsHeader current={current} />
      {items.length > 0 ? (
        <Input
          ref={searchRef}
          type="search"
          aria-label={t('pages.workspaces.list.searchLabel')}
          placeholder={t('pages.workspaces.list.searchPlaceholder')}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="w-full max-w-md"
        />
      ) : null}
      {failed ? (
        <p role="alert" className="text-caption-1-medium text-text-error-primary">
          {t('pages.workspaces.list.switchFailed')}
        </p>
      ) : null}
      {visible.length > 0 ? (
        <ul
          aria-label={t('pages.workspaces.list.pageTitle')}
          className="divide-y divide-separator-border rounded-xl border border-separator-border bg-background-primary-default"
        >
          {visible.map((item) => (
            <WorkspaceSettingsRow
              key={item.workspace.id}
              item={item}
              pendingId={pendingId}
              onSwitch={switchTo}
            />
          ))}
        </ul>
      ) : (
        <WorkspaceSettingsEmpty
          noMatches={items.length > 0}
          onClear={() => {
            setSearch('')
            searchRef.current?.focus()
          }}
        />
      )}
    </div>
  )
}

function WorkspaceSettingsHeader({ current }: { current?: WorkspaceItemData }) {
  const t = useT()
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-5 gap-y-3 rounded-xl border border-separator-border bg-background-secondary-default px-4 py-4">
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-separator-border bg-background-primary-default text-foreground-icon-secondary">
          <RiFolderOpenLine aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-title-3-semibold text-text-primary">
            {t('pages.workspaces.list.pageTitle')}
          </h2>
          <p className="mt-0.5 break-words text-caption-1-regular text-text-secondary">
            {current
              ? t('pages.workspaces.list.currentWorkspace', { name: current.workspace.name })
              : t('pages.workspaces.list.noActiveWorkspace')}
          </p>
        </div>
      </div>
      <Button type="button" size="sm" onClick={() => void openFolder()}>
        <RiFolderAddLine aria-hidden="true" />
        {t('pages.workspaces.list.openFolder')}
      </Button>
    </header>
  )
}

function WorkspaceSettingsRow({
  item,
  pendingId,
  onSwitch
}: {
  item: WorkspaceItemData
  pendingId: string | null
  onSwitch: (item: WorkspaceItemData) => Promise<void>
}) {
  const t = useT()
  const pending = pendingId === item.workspace.id
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-5 gap-y-2.5 px-4 py-3">
      <div className="flex min-w-0 flex-1 basis-60 items-start gap-2.5">
        <RiFolder6Line
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-foreground-icon-secondary"
        />
        <div className="min-w-0">
          <p className="break-words text-body-medium text-text-primary">{item.workspace.name}</p>
          <p
            dir="ltr"
            className="mt-0.5 break-all font-mono text-caption-2-regular text-text-secondary"
          >
            {item.path || t('pages.workspaces.list.pathUnavailable')}
          </p>
          <p className="mt-1.5 text-caption-2-regular text-text-tertiary">
            {item.workspace.kind === 'ssh' ? 'SSH' : t('pages.workspaces.list.localLocation')}
            {' · '}
            {t('pages.workspaces.list.sessionCount', { n: item.sessionCount })}
          </p>
        </div>
      </div>
      {item.isCurrent ? (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-background-secondary-default px-2 py-1 text-caption-2-medium text-state-success-text">
          <RiCheckLine aria-hidden="true" className="size-3.5" />
          {t('pages.workspaces.list.currentActive')}
        </span>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pendingId !== null}
          onClick={() => void onSwitch(item)}
          aria-label={t('pages.workspaces.list.switchToNamed', { name: item.workspace.name })}
        >
          {pending ? t('pages.workspaces.list.switching') : t('pages.workspaces.list.switchTo')}
        </Button>
      )}
    </li>
  )
}

function WorkspaceSettingsEmpty({
  noMatches,
  onClear
}: {
  noMatches: boolean
  onClear: () => void
}) {
  const t = useT()
  const Icon = noMatches ? RiSearchLine : RiFolder6Line
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-separator-border bg-background-primary-default px-4 py-8 text-center">
      <Icon aria-hidden="true" className="size-5 text-foreground-icon-tertiary" />
      <div role="status">
        <p className="text-body-medium text-text-primary">
          {t(noMatches ? 'pages.workspaces.list.noMatches' : 'pages.workspaces.list.emptyTitle')}
        </p>
        <p className="mt-1 text-caption-1-regular text-text-secondary">
          {t(noMatches ? 'pages.workspaces.list.noMatchesHint' : 'pages.workspaces.list.emptyHint')}
        </p>
      </div>
      {noMatches ? (
        <Button type="button" variant="outline" size="sm" onClick={onClear}>
          {t('pages.workspaces.list.clearSearch')}
        </Button>
      ) : null}
    </div>
  )
}
