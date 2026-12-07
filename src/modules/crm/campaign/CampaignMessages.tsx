import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '@shared/api/client'
import {
  MESSAGE_STATUSES,
  SKIP_LABEL,
  listMessages,
  outreachChannelLabel,
  type MessageStatus,
  type MessagesPage,
  type OutreachMessage,
} from '@shared/api/outreach'
import { useAsync } from '@shared/api/useAsync'
import {
  Badge,
  Button,
  DataTable,
  Segmented,
  type BadgeTone,
  type Column,
} from '@shared/components'
import { fmtDayTime, toLocalMinute } from '@shared/utils/format'
import { count } from './rules'

const STATUS_TONE: Record<MessageStatus, BadgeTone> = {
  queued: 'info',
  sent: 'success',
  delivered: 'success',
  failed: 'danger',
  skipped: 'neutral',
}
const statusLabel = (s: MessageStatus) => MESSAGE_STATUSES.find((m) => m.id === s)?.label ?? s
type Filter = MessageStatus | 'all'
const FILTERS: readonly { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  ...MESSAGE_STATUSES,
]

const when = (m: OutreachMessage) => fmtDayTime(toLocalMinute(m.sentAt ?? m.queuedAt))

const COLUMNS: readonly Column<OutreachMessage>[] = [
  {
    id: 'lead',
    header: 'Lead',
    width: 200,
    render: (m) => (
      <span className="flex flex-col">
        {m.leadName ? (
          <Link to={`/crm/sales/leads/${m.leadId}`} className="hover:text-brand hover:underline">
            {m.leadName}
          </Link>
        ) : (
          <span className="text-foreground-muted">Not your lead</span>
        )}
        <span className="text-caption font-normal text-foreground-muted">{m.leadNumber}</span>
      </span>
    ),
  },
  { id: 'channel', header: 'Channel', render: (m) => outreachChannelLabel(m.channel) },
  {
    id: 'status',
    header: 'Status',
    render: (m) => <Badge tone={STATUS_TONE[m.status]}>{statusLabel(m.status)}</Badge>,
  },
  {
    id: 'reason',
    header: 'Reason',
    width: 240,
    render: (m) => (m.skipReason ? SKIP_LABEL[m.skipReason] : (m.error ?? '—')),
  },
  { id: 'template', header: 'Template', render: (m) => m.templateName ?? '—' },
  { id: 'time', header: 'Time', width: 150, render: when },
]

type Props = { projectId: string; campaignId: string; rev: string }

/**
 * What was sent from the app for this campaign: counts by channel and status, next to the numbers
 * recorded by hand, and each message with why it was skipped or failed.
 */
export default function CampaignMessages({ projectId, campaignId, rev }: Props) {
  const [status, setStatus] = useState<Filter>('all')
  const key = `messages:${projectId}:${campaignId}:${status}:${rev}`
  const first = useAsync(key, () =>
    listMessages(projectId, campaignId, { status: status === 'all' ? null : status }),
  )
  const [more, setMore] = useState<{ key: string; page: MessagesPage } | null>(null)
  const [busy, setBusy] = useState(false)
  const [moreError, setMoreError] = useState('')
  const extra = more?.key === key ? more.page : null
  const rows = [...(first.data?.items ?? []), ...(extra?.items ?? [])]
  const next = extra ? extra.nextCursor : (first.data?.nextCursor ?? null)
  const data = first.data

  const loadMore = async () => {
    if (!next) return
    setBusy(true)
    setMoreError('')
    try {
      const page = await listMessages(projectId, campaignId, {
        status: status === 'all' ? null : status,
        cursor: next,
      })
      setMore({ key, page: { ...page, items: [...(extra?.items ?? []), ...page.items] } })
    } catch (error) {
      setMoreError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const sent = data?.sentFromApp
  return (
    <section aria-label="Messages" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="flex items-center gap-2 text-subheading text-foreground-ink">
          Sent from the app <Badge tone="outline">Automatic</Badge>
        </h2>
        <p className="text-caption text-foreground-muted">
          Messages and calls sent from this page, counted by the app. The recorded results above are
          entered by hand.
        </p>
      </div>
      {first.error && !data ? (
        <p className="text-caption text-foreground-muted">
          Could not load the messages. {errorMessage(first.error)}
        </p>
      ) : !data ? (
        <p role="status" className="text-caption text-foreground-muted">
          Loading messages…
        </p>
      ) : (
        <>
          <dl aria-label="Sent from the app" className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {(
              [
                ['Sent', sent?.sent ?? 0],
                ['Delivered', sent?.delivered ?? 0],
                ['Failed', sum(data, 'failed')],
                ['Skipped', sum(data, 'skipped')],
              ] as const
            ).map(([label, n]) => (
              <div key={label} className="flex flex-col">
                <dt className="text-caption text-foreground-muted">{label}</dt>
                <dd className="text-heading tabular-nums text-foreground-ink">{count(n)}</dd>
              </div>
            ))}
          </dl>
          {data.summary.length > 0 && <SummaryTable page={data} />}
          {data.calls.length > 0 && <CallsTable page={data} />}
          {data.clicks.length > 0 && <ClicksTable page={data} />}
          <Segmented label="Message status" options={FILTERS} value={status} onChange={setStatus} />
          <DataTable
            columns={COLUMNS}
            rows={rows}
            rowKey={(m) => m.id}
            emptyMessage={
              status === 'all' ? 'Nothing sent from the app yet.' : 'No message with this status.'
            }
          />
          {moreError && <p className="text-caption text-danger">{moreError}</p>}
          {next && (
            <Button className="self-center" disabled={busy} onClick={() => void loadMore()}>
              {busy ? 'Loading…' : 'Load more'}
            </Button>
          )}
        </>
      )}
    </section>
  )
}

const sum = (page: MessagesPage, status: MessageStatus) =>
  page.summary.reduce((n, s) => n + s[status], 0)

function SummaryTable({ page }: { page: MessagesPage }) {
  return (
    <div className="thin-scroll overflow-x-auto rounded-card border border-line bg-surface">
      <table aria-label="Messages by channel" className="w-full text-body">
        <thead className="bg-canvas text-left text-label text-foreground-muted">
          <tr>
            <th className="px-4 py-2 font-medium">Channel</th>
            {MESSAGE_STATUSES.map((s) => (
              <th key={s.id} className="px-4 py-2 text-right font-medium">
                {s.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {page.summary.map((row) => (
            <tr key={row.channel} className="border-t border-line">
              <td className="px-4 py-2">{outreachChannelLabel(row.channel)}</td>
              {MESSAGE_STATUSES.map((s) => (
                <td key={s.id} className="px-4 py-2 text-right tabular-nums">
                  {count(row[s.id])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** "callback_requested" -> "Callback requested"; null -> "Not known yet". */
const words = (value: string | null): string =>
  value ? value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, ' ') : 'Not known yet'

/** The AI calls placed for this campaign, by outcome and disposition. */
function CallsTable({ page }: { page: MessagesPage }) {
  const total = page.calls.reduce((n, r) => n + r.calls, 0)
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-label font-medium text-foreground-body">
        AI call results · {count(total)} {total === 1 ? 'call' : 'calls'}
      </h3>
      <div className="thin-scroll overflow-x-auto rounded-card border border-line bg-surface">
        <table aria-label="AI call results" className="w-full text-body">
          <thead className="bg-canvas text-left text-label text-foreground-muted">
            <tr>
              <th className="px-4 py-2 font-medium">Outcome</th>
              <th className="px-4 py-2 font-medium">Disposition</th>
              <th className="px-4 py-2 text-right font-medium">Calls</th>
            </tr>
          </thead>
          <tbody>
            {page.calls.map((row) => (
              <tr
                key={`${row.outcome ?? ''}:${row.disposition ?? ''}`}
                className="border-t border-line"
              >
                <td className="px-4 py-2">{words(row.outcome)}</td>
                <td className="px-4 py-2">{words(row.disposition)}</td>
                <td className="px-4 py-2 text-right tabular-nums">{count(row.calls)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** People who opened each content link sent in this campaign's messages. */
function ClicksTable({ page }: { page: MessagesPage }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-label font-medium text-foreground-body">Link opens</h3>
      <div className="thin-scroll overflow-x-auto rounded-card border border-line bg-surface">
        <table aria-label="Link opens" className="w-full text-body">
          <thead className="bg-canvas text-left text-label text-foreground-muted">
            <tr>
              <th className="px-4 py-2 font-medium">Content</th>
              <th className="px-4 py-2 text-right font-medium">People who opened it</th>
            </tr>
          </thead>
          <tbody>
            {page.clicks.map((row) => (
              <tr key={row.assetId} className="border-t border-line">
                <td className="px-4 py-2">{row.name}</td>
                <td className="px-4 py-2 text-right tabular-nums">{count(row.people)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
