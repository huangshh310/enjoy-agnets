import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { RepositoryNode } from '../../stores/chat-store.types'
import { deriveWorkspaceItems, searchWorkspaceItems } from './workspace-settings-items'

const local: RepositoryNode = {
  id: 'local',
  name: 'Studio',
  kind: 'workspace',
  rootPath: 'C:\\Users\\Niko\\Projects\\Studio',
  updatedAt: 0
}
const remote: RepositoryNode = {
  id: 'remote',
  name: 'Backend',
  kind: 'workspace',
  rootPath: 'dev@example:/srv/projects/backend',
  locationKind: 'ssh',
  sshHost: 'example',
  remotePath: '/srv/projects/backend',
  updatedAt: 0
}
const session: RepositoryNode = {
  id: 'chat',
  name: 'chat',
  kind: 'session',
  workspaceId: 'remote',
  updatedAt: 0
}

test('没有当前工作区时不合成占位项目，也不会误标已登记项目为当前', () => {
  assert.deepEqual(deriveWorkspaceItems([session], null), [])
  const [item] = deriveWorkspaceItems([local], null)
  assert.equal(item.workspace.id, local.id)
  assert.equal(item.isCurrent, false)
})

test('当前项目置顶且去重，保留 SSH 位置和关联会话数', () => {
  const active = {
    id: remote.id,
    name: remote.name,
    kind: 'ssh' as const,
    rootPath: remote.rootPath!
  }
  const items = deriveWorkspaceItems([local, remote, remote, session], active)
  assert.deepEqual(
    items.map(({ workspace, isCurrent }) => [workspace.id, isCurrent]),
    [
      ['remote', true],
      ['local', false]
    ]
  )
  assert.equal(items[0].path, remote.rootPath)
  assert.equal(items[0].workspace.remotePath, remote.remotePath)
  assert.equal(items[0].workspace.kind, 'ssh')
  assert.equal(items[0].sessionCount, 1)
})

test('名单尚未刷新时显示已有完整路径的真实当前项目', () => {
  const items = deriveWorkspaceItems([], { id: 'new', name: 'Fresh', rootPath: '/tmp/Fresh' })
  assert.equal(items.length, 1)
  assert.equal(items[0].workspace.id, 'new')
  assert.equal(items[0].path, '/tmp/Fresh')
  assert.equal(items[0].isCurrent, true)
})

test('搜索匹配完整 Windows 和 SSH 路径，也能清除条件和返回无匹配', () => {
  const items = deriveWorkspaceItems([local, remote], null)
  const ids = (query: string) => searchWorkspaceItems(items, query).map((item) => item.workspace.id)
  assert.deepEqual(ids('  USERS/NIKO/PROJECTS  '), ['local'])
  assert.deepEqual(ids(' C:\\USERS\\NIKO '), ['local'])
  assert.deepEqual(ids('example:/srv/PROJECTS'), ['remote'])
  assert.deepEqual(ids('backEND'), ['remote'])
  assert.deepEqual(ids(' '), ['local', 'remote'])
  assert.deepEqual(ids('missing'), [])
})
