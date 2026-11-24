import { useEffect, useState } from 'react'
import { Bell, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { MenuItem, Popover } from '../components'
import { relativeTime } from '../notifications/relativeTime'
import { useNotifications, type UseNotifications } from '../notifications/useNotifications'
import type { NotificationItem } from '../notifications/notificationsApi'
import { cn } from '../utils/cn'
import { useAlerts, type Alert } from './alerts'

const textButton =
  'rounded-control px-2 py-1 text-caption font-medium text-brand hover:bg-hover disabled:cursor-not-allowed disabled:text-foreground-off disabled:hover:bg-transparent'

/** An in-app path only: never follow a full address a notification might carry. */
const isAppPath = (link: string | null): link is string =>
  link !== null && link.startsWith('/') && !link.startsWith('//')

function Row({
  item,
  onOpen,
  onClear,
}: {
  item: NotificationItem
  onOpen: () => void
  onClear: () => void
}) {
  const unread = item.read_at === null
  return (
    <li
      className={cn(
        'group relative flex items-start rounded-control hover:bg-hover',
        unread && 'bg-pale',
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-start gap-2 rounded-control py-2 pr-8 pl-[10px] text-left"
      >
        <span
          aria-hidden="true"
          className={cn(
            'mt-[6px] h-2 w-2 shrink-0 rounded-full',
            unread ? 'bg-brand' : 'bg-transparent',
          )}
        />
        <span className="block min-w-0 flex-1">
          <span className={cn('block text-body text-foreground-ink', unread && 'font-semibold')}>
            {item.title}
          </span>
          {item.body && (
            <span className="block truncate text-caption text-foreground-body">{item.body}</span>
          )}
          <span className="block text-tag text-foreground-muted">
            {relativeTime(item.created_at)}
          </span>
        </span>
      </button>
      <button
        type="button"
        aria-label="Clear notification"
        title="Clear notification"
        onClick={onClear}
        className="absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded-control text-foreground-muted hover:bg-line hover:text-foreground-ink"
      >
        <X size={14} aria-hidden="true" />
      </button>
    </li>
  )
}

function Panel({
  projectId,
  n,
  alerts,
  close,
}: {
  projectId: string
  n: UseNotifications
  alerts: Alert[]
  close: () => void
}) {
  const navigate = useNavigate()
  const [confirming, setConfirming] = useState(false)
  const { refresh } = n

  // The list is fetched each time the panel opens (it only exists while open), and again if the
  // project changes while it is open.
  useEffect(() => {
    void refresh()
  }, [refresh, projectId])

  const open = (item: NotificationItem) => {
    void n.markRead(item.id)
    if (isAppPath(item.link)) {
      close()
      navigate(item.link)
    }
  }

  const caughtUp = !n.loading && !n.error && n.items.length === 0 && alerts.length === 0

  return (
    <section aria-label="Notification list">
      <div className="flex items-center justify-between gap-2 px-[10px] pt-1 pb-2">
        <h2 className="text-subheading text-foreground-ink">Notifications</h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className={textButton}
            disabled={n.unread === 0}
            onClick={() => void n.markAllRead()}
          >
            Mark all read
          </button>
          <button
            type="button"
            className={textButton}
            disabled={n.items.length === 0 || confirming}
            onClick={() => setConfirming(true)}
          >
            Clear all
          </button>
        </div>
      </div>
      {confirming && (
        <div
          role="alertdialog"
          aria-label="Confirm clear all"
          className="mb-2 flex items-center justify-between gap-2 rounded-control bg-danger-soft px-[10px] py-2"
        >
          <span className="text-body text-foreground-ink">Clear all notifications?</span>
          <span className="flex gap-1">
            <button
              type="button"
              className={cn(textButton, 'text-danger')}
              onClick={() => {
                setConfirming(false)
                void n.clearAll()
              }}
            >
              Clear
            </button>
            <button type="button" className={textButton} onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </span>
        </div>
      )}
      <div className="max-h-[min(70vh,480px)] overflow-y-auto">
        {n.loading && <p className="px-[10px] py-2 text-body text-foreground-muted">Loading…</p>}
        {n.error && (
          <div
            role="alert"
            className="mb-1 flex items-center justify-between gap-2 px-[10px] py-2 text-body text-danger"
          >
            <span>{n.error}</span>
            <button type="button" className={textButton} onClick={() => void n.refresh()}>
              Try again
            </button>
          </div>
        )}
        {n.items.length > 0 && (
          <ul className="flex flex-col gap-[2px]">
            {n.items.map((item) => (
              <Row
                key={item.id}
                item={item}
                onOpen={() => open(item)}
                onClear={() => void n.clear(item.id)}
              />
            ))}
          </ul>
        )}
        {n.hasMore && (
          <button
            type="button"
            className={cn(textButton, 'mt-1 w-full py-2 text-center')}
            onClick={() => void n.loadMore()}
          >
            Load more
          </button>
        )}
        {alerts.length > 0 && (
          <div className={cn(n.items.length > 0 && 'mt-2 border-t border-line pt-2')}>
            <h3 className="px-[10px] pb-1 text-tag font-semibold tracking-[0.08em] text-foreground-muted uppercase">
              Needs attention
            </h3>
            {alerts.map((a) => (
              <MenuItem key={a.title} onClick={() => (close(), navigate(a.to))}>
                <span className="block">
                  <span className="block text-body text-foreground-ink">{a.title}</span>
                  <span className="block text-caption text-foreground-muted">{a.hint}</span>
                </span>
              </MenuItem>
            ))}
          </div>
        )}
        {caughtUp && (
          <p className="px-[10px] py-2 text-body text-foreground-muted">You are all caught up.</p>
        )}
      </div>
    </section>
  )
}

/** The bell in the top bar: stored notifications for the selected project, then live counts. */
export default function Notifications({ projectId }: { projectId: string }) {
  const n = useNotifications(projectId)
  const alerts = useAlerts(projectId)
  const label = n.unread > 0 ? `Notifications, ${n.unread} unread` : 'Notifications'
  return (
    <Popover
      align="right"
      className="w-[360px] max-w-[calc(100vw-24px)]"
      trigger={({ toggle }) => (
        <button
          type="button"
          aria-label={label}
          title="Notifications"
          onClick={toggle}
          className="relative flex h-[38px] w-[38px] items-center justify-center rounded-control border border-line text-foreground-body hover:bg-hover"
        >
          <Bell size={17} />
          {n.unread > 0 && (
            <span
              aria-hidden="true"
              className="absolute -top-[6px] -right-[6px] flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 text-tag leading-none font-semibold text-white"
            >
              {n.unread > 99 ? '99+' : n.unread}
            </span>
          )}
        </button>
      )}
    >
      {(close) => <Panel projectId={projectId} n={n} alerts={alerts} close={close} />}
    </Popover>
  )
}
