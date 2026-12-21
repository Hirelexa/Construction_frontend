import { useEffect, useState } from 'react'
import { resolveNotificationLink } from '@shared/notifications/links'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Bell, CheckCheck, Trash2 } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  SectionHeading,
  Text,
} from '@shared/components'
import { useNotifications } from '@shared/notifications/useNotifications'
import { relativeTime } from '@shared/notifications/relativeTime'
import { useAlerts } from '@shared/layout/alerts'
import { useProject } from '@shared/project/project'

const isAppPath = (link: string | null): link is string =>
  link !== null && link.startsWith('/') && !link.startsWith('//')

type NotificationFilter = 'all' | 'unread'

export default function NotificationsPage() {
  const navigate = useNavigate()
  const project = useProject()
  const [searchParams, setSearchParams] = useSearchParams()
  const filter: NotificationFilter = searchParams.get('filter') === 'unread' ? 'unread' : 'all'
  const setFilter = (next: NotificationFilter) => {
    const params = new URLSearchParams(searchParams)
    if (next === 'all') params.delete('filter')
    else params.set('filter', next)
    setSearchParams(params, { replace: true })
  }

  const n = useNotifications(project.id)
  const { refresh } = n
  const alerts = useAlerts(project.id)
  const [confirmClearAll, setConfirmClearAll] = useState(false)

  useEffect(() => {
    void refresh()
  }, [refresh])

  const visible = filter === 'unread' ? n.items.filter((item) => item.read_at === null) : n.items

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notification centre"
        hideTitle
        subtitle="Live unread alerts, workspace notifications, and operational follow-ups."
        actions={
          <Button onClick={() => navigate(-1)}>
            <ArrowLeft size={15} className="mr-1.5" />
            Back
          </Button>
        }
        kpis={[
          { label: 'Unread', value: String(n.unread), info: 'Unread notifications' },
          { label: 'Loaded', value: String(n.items.length), info: 'Recent feed items' },
          { label: 'Attention', value: String(alerts.length), info: 'Project action items' },
        ]}
      />

      {confirmClearAll && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-danger/30 bg-danger-soft/50">
          <Text variant="body" tone="ink">
            Clear all notifications from your inbox?
          </Text>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => setConfirmClearAll(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                setConfirmClearAll(false)
                void n.clearAll()
              }}
            >
              Confirm clear all
            </Button>
          </div>
        </Card>
      )}

      {alerts.length > 0 && (
        <section className="space-y-3" aria-label="Needs attention">
          <SectionHeading>Needs attention</SectionHeading>
          <div className="grid grid-cols-1 gap-grid md:grid-cols-3">
            {alerts.map((alert) => (
              <Card key={alert.title} className="flex items-center justify-between gap-3">
                <Text variant="cardTitle">{alert.title}</Text>
                <Button size="sm" onClick={() => navigate(alert.to)}>
                  {alert.hint}
                </Button>
              </Card>
            ))}
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Notification filter" className="flex gap-2">
          <Button
            size="sm"
            role="tab"
            aria-selected={filter === 'all'}
            variant={filter === 'all' ? 'primary' : 'outline'}
            onClick={() => setFilter('all')}
          >
            All ({n.items.length})
          </Button>
          <Button
            size="sm"
            role="tab"
            aria-selected={filter === 'unread'}
            variant={filter === 'unread' ? 'primary' : 'outline'}
            onClick={() => setFilter('unread')}
          >
            Unread ({n.unread})
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={n.unread === 0} onClick={() => void n.markAllRead()}>
            <CheckCheck size={14} className="mr-1.5" />
            Mark all read
          </Button>
          <Button
            size="sm"
            variant="danger"
            disabled={n.items.length === 0 || confirmClearAll}
            onClick={() => setConfirmClearAll(true)}
          >
            <Trash2 size={14} className="mr-1.5" />
            Clear all
          </Button>
          <Button size="sm" onClick={() => void n.refresh()}>
            Refresh
          </Button>
        </div>
      </div>

      {n.error && (
        <Card
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 border-danger/40 bg-danger-soft/40"
        >
          <Text variant="body" tone="danger">
            {n.error}
          </Text>
          <Button size="sm" onClick={() => void n.refresh()}>
            Try again
          </Button>
        </Card>
      )}

      {n.loading ? (
        <Card>
          <Text variant="body" tone="muted">
            Loading notifications…
          </Text>
        </Card>
      ) : visible.length === 0 ? (
        n.error ? null : (
          <EmptyState
            icon={<Bell size={28} />}
            title={filter === 'unread' ? 'No unread alerts' : 'No notifications'}
            description={
              filter === 'unread'
                ? 'You have zero unread notifications right now.'
                : 'Notifications about leads, approvals, and workspace events appear here.'
            }
          />
        )
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {visible.map((item) => {
              const unread = item.read_at === null
              return (
                <li
                  key={item.id}
                  className="flex flex-col justify-between gap-3 p-card sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Text variant="cardTitle">{item.title}</Text>
                      <Badge tone={unread ? 'info' : 'neutral'}>{unread ? 'Unread' : 'Read'}</Badge>
                      <Text variant="caption" tone="muted">
                        {relativeTime(item.created_at)}
                      </Text>
                    </div>
                    {item.body && (
                      <Text variant="body" tone="muted">
                        {item.body}
                      </Text>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {unread && (
                      <Button size="sm" onClick={() => void n.markRead(item.id)}>
                        Mark read
                      </Button>
                    )}
                    {isAppPath(item.link) && (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          void (async () => {
                            if (unread && !(await n.markRead(item.id))) return
                            navigate(resolveNotificationLink(item.link!))
                          })()
                        }}
                      >
                        Open
                      </Button>
                    )}
                    <Button
                      size="sm"
                      onClick={() => void n.clear(item.id)}
                      aria-label={`Clear ${item.title}`}
                    >
                      Clear
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      {n.hasMore && (
        <div className="flex justify-center">
          <Button onClick={() => void n.loadMore()}>Load more</Button>
        </div>
      )}
    </div>
  )
}
