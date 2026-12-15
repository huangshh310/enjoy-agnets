/**
 * 安静 Inbox：筛选只有拍板 / 待验收 / 失败。徽标=拍板数。
 */
import { useMemo } from "react"
import { useNavigate } from "@tanstack/react-router"
import { RiErrorWarningLine, RiEyeLine, RiInboxLine, RiShieldCheckLine } from "@remixicon/react"
import { SecondaryPageShell, type SecondaryNavGroup } from "@renderer/components/app-pages/secondary-page-shell"
import { useT } from "@renderer/i18n"
import { InboxLayout } from "./feed/inbox-layout"
import type { InboxCategory, InboxNavCounts, InboxNotification } from "./inbox.types"
import { openInboxAction } from "./lib/open-inbox-action"
import { useInbox } from "./use-inbox"

export function InboxPage() {
  const t = useT()
  const navigate = useNavigate()
  const inbox = useInbox()
  const navGroups = useMemo(() => buildInboxNav(t, inbox.counts), [inbox.counts, t])

  const approvalUnavailable = inbox.filter === "approval" && inbox.approvalStatus !== "ready"

  function handleOpenAction(item: InboxNotification) {
    if (item.actionKey) {
      openInboxAction(navigate, item.actionKey, item.sessionId, item.workspaceId, item.copyKey)
    }
  }

  return (
    <SecondaryPageShell
      searchPlaceholder={t("pages.inbox.searchPlaceholder")}
      groups={navGroups}
      selectedId={inbox.filter}
      onSelect={(id) => inbox.setFilter(id as InboxCategory)}
      contentWidth="fill"
      searchValue={inbox.search}
      onSearchChange={inbox.setSearch}
      filterNav={false}
      breadcrumbTitle={navLabel(inbox.filter, t)}
      hideChrome
    >
      <div className="flex h-full min-h-0 flex-col">
        {approvalUnavailable ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-separator-border px-4 py-2 text-caption-1-regular text-text-secondary">
            <p role="status">
              {t(inbox.approvalStatus === "loading" ? "pages.inbox.approvalsLoading" : "pages.inbox.approvalsUnavailable")}
            </p>
            {inbox.approvalStatus === "error" ? (
              <button type="button" onClick={() => inbox.refreshApprovals()} className="rounded-sm underline underline-offset-2">
                {t("pages.inbox.retryApprovals")}
              </button>
            ) : null}
          </div>
        ) : null}
        {inbox.groups.length > 0 ? (
          <div className="min-h-0 flex-1">
            <InboxLayout
              groups={inbox.groups}
              selected={inbox.selected}
              now={inbox.now}
              approvalCount={inbox.approvalCount}
              unreadCount={inbox.unreadCount}
              hasRead={inbox.hasRead}
              onSelect={inbox.selectItem}
              onToggleRead={inbox.toggleRead}
              onOpenAction={handleOpenAction}
              onMarkAllRead={inbox.markAllRead}
              onClearRead={inbox.clearRead}
            />
          </div>
        ) : !approvalUnavailable ? (
          <section data-testid="inbox-layout" className="grid min-h-0 flex-1 place-items-center px-6 py-8">
            <div className="max-w-sm space-y-2 text-center">
              <RiInboxLine aria-hidden className="mx-auto mb-3 size-6 text-text-secondary" />
              <h2 tabIndex={-1} data-testid="page-inbox" id="inbox-empty-heading" className="text-title-3-medium text-text-primary">
                {t(inbox.search.trim() ? "pages.inbox.emptySearch" : "pages.inbox.empty")}
              </h2>
              {inbox.search.trim() ? (
                <button
                  type="button"
                  className="rounded-sm px-2 py-1 text-caption-1-medium text-text-secondary underline underline-offset-2"
                  onClick={() => {
                    inbox.setSearch("")
                    const field = document.getElementById("module-nav-search")
                    const target = field?.getClientRects().length ? field : document.getElementById("inbox-empty-heading")
                    target?.focus()
                  }}
                >
                  {t("common.clearSearch")}
                </button>
              ) : (
                <p className="text-balance text-caption-1-regular text-text-secondary">{t("pages.inbox.emptyHint")}</p>
              )}
            </div>
          </section>
        ) : null}
      </div>
    </SecondaryPageShell>
  )
}

function navLabel(filter: InboxCategory, t: (path: string) => string): string {
  if (filter === "needs_review") return t("pages.inbox.navNeedsReview")
  if (filter === "failed") return t("pages.inbox.navFailed")
  return t("pages.inbox.navApproval")
}

function badge(count: number): string | undefined {
  return count > 0 ? String(count) : undefined
}

function buildInboxNav(
  t: (path: string) => string,
  counts: InboxNavCounts
): SecondaryNavGroup[] {
  return [
    {
      id: "inbox_nav",
      label: t("pages.inbox.navGroup"),
      items: [
        {
          id: "approval",
          label: t("pages.inbox.navApproval"),
          icon: RiShieldCheckLine,
          meta: badge(counts.approval)
        },
        {
          id: "needs_review",
          label: t("pages.inbox.navNeedsReview"),
          icon: RiEyeLine,
          meta: badge(counts.needs_review)
        },
        {
          id: "failed",
          label: t("pages.inbox.navFailed"),
          icon: RiErrorWarningLine,
          meta: badge(counts.failed)
        }
      ]
    }
  ]
}
