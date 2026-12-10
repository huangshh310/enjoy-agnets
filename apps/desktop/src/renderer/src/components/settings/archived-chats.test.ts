import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { interpolate } from "../../i18n/lookup.ts"
import { zhSettings } from "../../i18n/catalogs/zh/settings.ts"
import {
  archiveListStatus,
  filterArchivedChats,
  groupArchivedByWorkspace
} from "./archived-chats.ts"

const rows = [
  {
    id: "s1",
    workspaceId: "ws-a",
    workspaceName: "enjoy-agents",
    title: "设计计划",
    updatedAt: 1,
    archivedAt: 2
  },
  {
    id: "s2",
    workspaceId: "ws-b",
    workspaceName: "img",
    title: "新对话",
    updatedAt: 3,
    archivedAt: 4
  }
]

test("按关键词与项目筛选已归档会话", () => {
  assert.equal(filterArchivedChats(rows, "设计", "all").length, 1)
  assert.equal(filterArchivedChats(rows, "", "ws-b")[0]?.id, "s2")
})

test("按工作区分组", () => {
  const groups = groupArchivedByWorkspace(rows)
  assert.equal(groups.length, 2)
  assert.equal(groups[0]?.chats.length, 1)
})

test("归档状态不会把未加载、读取失败或无匹配当作空库", () => {
  const base = { available: true, hasData: false, failed: false, total: 0, matches: 0 }
  assert.equal(archiveListStatus(base), "loading")
  assert.equal(archiveListStatus({ ...base, available: false }), "error")
  assert.equal(archiveListStatus({ ...base, failed: true }), "error")
  assert.equal(archiveListStatus({ ...base, hasData: true }), "empty")
  assert.equal(archiveListStatus({ ...base, hasData: true, failed: true }), "error")
  assert.equal(archiveListStatus({ ...base, hasData: true, total: 3 }), "no-match")
  assert.equal(archiveListStatus({ ...base, hasData: true, total: 3, matches: 1 }), "ready")
  assert.equal(
    archiveListStatus({ ...base, hasData: true, failed: true, total: 3, matches: 1 }),
    "ready"
  )
})

test("全部删除与筛选分开，使用全库条数且明确不可恢复；行删除已有确认", () => {
  assert.equal(
    interpolate(zhSettings.archived.deleteAllConfirm, { count: 3 }),
    "将永久删除所有项目的 3 条已归档会话，包括筛选未显示的会话。此操作不可恢复。"
  )
  assert.equal(zhSettings.archived.unarchive, "恢复")
  const page = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "archived-chats-page.tsx"),
    "utf8"
  )
  const view = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "archived-chats-view.tsx"),
    "utf8"
  )
  const danger = view.slice(view.indexOf("export function ArchiveDangerZone"))
  assert.doesNotMatch(
    view.slice(0, view.indexOf("export function ArchiveDangerZone")),
    /delete-all-archived/
  )
  assert.match(danger, /data-testid="delete-all-archived"/)
  assert.match(danger, /variant="outline"/)
  assert.match(page, /<ArchiveDangerZone\s+count=\{archive.total\}/)
  assert.match(page, /deleteAllConfirm", \{ count: archive.total \}/)
  assert.match(page, /ConfirmDialog/)
  assert.match(page, /pendingDeleteId/)
  assert.match(page, /settings\.archived\.deleteConfirm/)
  assert.match(view, /data-testid="archived-row-delete"/)
  assert.match(page, /settings\.archived\.backToChat/)
  assert.match(page, /data-testid="archived-back-to-chat"/)
})
