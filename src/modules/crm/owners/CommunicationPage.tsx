import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  Clock,
  Eye,
  Inbox,
  MessageCircle,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  useToast,
} from '@shared/components'
import { useCan } from '@shared/auth/useCan'
import { everyPage } from '@shared/api/pagination'
import { cn } from '@shared/utils/cn'
import { downloadBlob } from '@shared/utils/download'
import { fmtDayYear, towerLabel } from '@shared/utils/format'
import {
  errorMessage,
  exportCommunications,
  listBookings,
  listCommunications,
  listSenders,
  logCommunication,
  PERM,
  recordCommunication,
  type BookingRow,
  type CommChannel,
  type CommFilters,
  type CommStatus,
  type CommTab,
  type Communication,
  type ExportFormat,
} from './api'
import { ExportMenu, LoadError, Loading, OptionSelect } from './controls'
import { useDebounced, useLoad, useTowers } from './hooks'

const ROWS = 20

const CHANNELS: { id: CommChannel; label: string; noun: string }[] = [
  { id: 'email', label: 'Email', noun: 'e-mails' },
  { id: 'whatsapp', label: 'WhatsApp', noun: 'WhatsApp messages' },
  { id: 'call', label: 'Calls', noun: 'calls' },
]

const TABS: { id: CommTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'not_replied', label: 'Not replied' },
  { id: 'not_opened', label: 'Not opened' },
  { id: 'opened', label: 'Opened' },
  { id: 'replied', label: 'Replied' },
  { id: 'bounced', label: 'Bounced' },
]

const STATUS_TONE: Record<CommStatus, 'neutral' | 'info' | 'success' | 'danger'> = {
  sent: 'neutral',
  opened: 'info',
  replied: 'success',
  bounced: 'danger',
}
const STATUS_LABEL: Record<CommStatus, string> = {
  sent: 'Sent',
  opened: 'Opened',
  replied: 'Replied',
  bounced: 'Bounced',
}

/** "2 h 5 min", "3 min", or a dash when nothing has been replied to yet. */
function duration(seconds: number | null): string {
  if (seconds === null) return '—'
  if (seconds < 60) return `${seconds} s`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} h ${minutes % 60} min`
  return `${Math.floor(hours / 24)} d ${hours % 24} h`
}

const percent = (v: string | null) => (v === null ? '0%' : `${Number(v)}%`)

function Metric({
  icon,
  value,
  label,
  note,
}: {
  icon: React.ReactNode
  value: string
  label: string
  note?: string
}) {
  return (
    <Card className="flex items-center gap-3">
      <span className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-pale text-brand">
        {icon}
      </span>
      <div>
        <div className="text-[20px] leading-[24px] font-semibold">{value}</div>
        <div className="text-caption text-foreground-muted">{label}</div>
        {note && <div className="text-caption text-foreground-muted">{note}</div>}
      </div>
    </Card>
  )
}

/**
 * Communication with owners: the emails, WhatsApp messages and calls to the owner of each booking,
 * with the reports on them. People with the edit permission record a message or call, and what
 * came of it.
 */
export default function CommunicationPage({ projectId }: { projectId: string }) {
  const toast = useToast()
  const canEdit = useCan(PERM.edit)
  const towers = useTowers(projectId)
  const [channel, setChannel] = useState<CommChannel>('email')
  const [tab, setTab] = useState<CommTab>('all')
  const [search, setSearch] = useState('')
  const q = useDebounced(search)
  const [tower, setTower] = useState('')
  const [sentBy, setSentBy] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [logging, setLogging] = useState(false)
  const [exporting, setExporting] = useState(false)

  const filters: CommFilters = { channel, tab, q, towerId: tower, sentBy, from, to }
  const filterKey = JSON.stringify(filters)
  // Any new filter starts again at the first page.
  const [paged, setPaged] = useState({ key: filterKey, page: 1 })
  const page = paged.key === filterKey ? paged.page : 1
  const setPage = (next: number) => setPaged({ key: filterKey, page: next })

  const report = useLoad(
    useCallback(
      () => listCommunications(projectId, JSON.parse(filterKey) as CommFilters, page, ROWS),
      [projectId, filterKey, page],
    ),
  )
  const senders = useLoad(useCallback(() => listSenders(projectId), [projectId]))
  const data = report.state.status === 'ready' ? report.state.data : null
  const pages = data ? Math.max(1, Math.ceil(data.total / ROWS)) : 1
  const noun = CHANNELS.find((c) => c.id === channel)?.noun ?? ''

  const exportFile = async (format: ExportFormat) => {
    setExporting(true)
    try {
      downloadBlob(
        `owner-communications.${format}`,
        await exportCommunications(projectId, filters, format),
      )
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setExporting(false)
    }
  }

  const record = async (c: Communication, status: 'opened' | 'replied' | 'bounced') => {
    try {
      await recordCommunication(projectId, c.id, status)
      toast(`Marked as ${status}.`)
      report.reload()
    } catch (error) {
      toast(errorMessage(error))
    }
  }

  const s = data?.stats

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Owners"
        title="Communication"
        subtitle={`${CHANNELS.find((c) => c.id === channel)?.label}: view all ${noun} in one place.`}
        actions={
          <>
            <Button onClick={report.reload}>
              <RefreshCw size={14} className="mr-2" /> Refresh reports
            </Button>
            {canEdit && (
              <Button variant="primary" onClick={() => setLogging(true)}>
                Log communication
              </Button>
            )}
            <div
              role="group"
              aria-label="Channel"
              className="flex overflow-hidden rounded-control border border-line"
            >
              {CHANNELS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={channel === c.id}
                  onClick={() => {
                    setChannel(c.id)
                    setTab('all')
                  }}
                  className={cn(
                    'px-3 py-[8px] text-body font-medium',
                    channel === c.id ? 'bg-brand text-white' : 'bg-surface text-foreground-body',
                  )}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </>
        }
      />

      <section aria-label="Reports" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <Metric icon={<Inbox size={18} />} value={String(s?.sent ?? 0)} label="Sent" />
        <Metric
          icon={<MessageCircle size={18} />}
          value={String(s?.not_replied ?? 0)}
          label="Not replied"
          note={percent(s && s.sent ? String((s.not_replied * 100) / s.sent) : null)}
        />
        <Metric
          icon={<ShieldCheck size={18} />}
          value={String(s?.replied ?? 0)}
          label="Reply rate"
          note={percent(s?.reply_rate ?? null)}
        />
        <Metric
          icon={<Clock size={18} />}
          value={duration(s?.avg_response_seconds ?? null)}
          label="Avg response time"
        />
        <Metric
          icon={<Eye size={18} />}
          value={String(s?.opened ?? 0)}
          label="Open rate"
          note={percent(s?.open_rate ?? null)}
        />
        <Metric
          icon={<AlertTriangle size={18} />}
          value={String(s?.bounced ?? 0)}
          label="Bounced"
          note={percent(s?.bounce_rate ?? null)}
        />
      </section>

      <div role="tablist" aria-label="Communication tabs" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'flex items-center gap-2 rounded-full border px-3 py-[6px] text-caption font-medium',
              tab === t.id
                ? 'border-brand bg-brand text-white'
                : 'border-line bg-surface text-foreground-body',
            )}
          >
            {t.label}
            <span className="rounded-full bg-white/25 px-2 text-[11px]">
              {data?.counts[t.id] ?? 0}
            </span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="relative">
          <Search size={14} className="absolute top-[12px] left-3 text-foreground-muted" />
          <input
            aria-label="Search communications"
            placeholder="Search by unit no, owner name or subject"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-[38px] w-[280px] rounded-control border border-line-input bg-surface pr-3 pl-8 text-input outline-none focus:border-brand"
          />
        </label>
        {towers.length > 0 && (
          <div className="w-[150px]">
            <OptionSelect
              label="Tower"
              className="rounded-full"
              value={tower}
              onChange={setTower}
              options={[
                { id: '', label: 'All towers' },
                ...towers.map((t) => ({ id: t.id, label: `Tower ${t.name}` })),
              ]}
            />
          </div>
        )}
        <div className="w-[150px]">
          <OptionSelect
            label="Sent by"
            className="rounded-full"
            value={sentBy}
            onChange={setSentBy}
            options={[
              { id: '', label: 'Sent by' },
              ...(senders.state.status === 'ready'
                ? senders.state.data.map((p) => ({ id: p.id, label: p.name }))
                : []),
            ]}
          />
        </div>
        <label className="flex items-center gap-2 text-caption text-foreground-muted">
          From
          <input
            type="date"
            aria-label="From date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="h-[38px] rounded-control border border-line-input bg-surface px-2 text-input"
          />
        </label>
        <label className="flex items-center gap-2 text-caption text-foreground-muted">
          To
          <input
            type="date"
            aria-label="To date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="h-[38px] rounded-control border border-line-input bg-surface px-2 text-input"
          />
        </label>
        <div className="ml-auto">
          <ExportMenu disabled={exporting} onExport={(format) => void exportFile(format)} />
        </div>
      </div>

      {report.state.status === 'loading' && <Loading>Loading {noun}…</Loading>}
      {report.state.status === 'error' && (
        <LoadError title="Could not load the reports" message={report.state.message} />
      )}
      {data && data.items.length === 0 && (
        <EmptyState
          title={`You haven't sent any ${noun} yet.`}
          description={
            canEdit ? 'Use Log communication to record one.' : 'Nothing has been recorded yet.'
          }
        />
      )}
      {data && data.items.length > 0 && (
        <Card padded={false}>
          <div className="thin-scroll overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-body">
              <thead>
                <tr className="text-label uppercase text-foreground-muted">
                  {[
                    'Unit',
                    'Owner',
                    'Subject',
                    'Status',
                    'Sent by',
                    'Sent on',
                    ...(canEdit ? ['Actions'] : []),
                  ].map((h) => (
                    <th key={h} className="border-b border-line px-3 py-3 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.items.map((c) => (
                  <tr key={c.id} className="border-b border-line">
                    <td className="px-3 py-3 font-semibold">
                      {c.unit_number}
                      <span className="ml-2 text-caption font-normal text-foreground-muted">
                        {towerLabel(c.tower)}
                      </span>
                    </td>
                    <td className="px-3 py-3">{c.owner_name}</td>
                    <td className="px-3 py-3">{c.subject}</td>
                    <td className="px-3 py-3">
                      <Badge tone={STATUS_TONE[c.status]}>{STATUS_LABEL[c.status]}</Badge>
                    </td>
                    <td className="px-3 py-3">{c.sent_by_name ?? '—'}</td>
                    <td className="px-3 py-3">{fmtDayYear(c.sent_at)}</td>
                    {canEdit && (
                      <td className="px-3 py-3">
                        <span className="flex flex-wrap gap-2">
                          {c.status === 'sent' && (
                            <Button onClick={() => void record(c, 'opened')}>Opened</Button>
                          )}
                          {(c.status === 'sent' || c.status === 'opened') && (
                            <Button onClick={() => void record(c, 'replied')}>Replied</Button>
                          )}
                          {c.status === 'sent' && (
                            <Button onClick={() => void record(c, 'bounced')}>Bounced</Button>
                          )}
                        </span>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between gap-3 px-3 py-3 text-caption text-foreground-muted">
            <span>
              Showing {(page - 1) * ROWS + 1} to {(page - 1) * ROWS + data.items.length} of{' '}
              {data.total} results
            </span>
            <span className="flex items-center gap-2">
              <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <span>
                Page {page} of {pages}
              </span>
              <Button disabled={page >= pages} onClick={() => setPage(page + 1)}>
                Next
              </Button>
            </span>
          </div>
        </Card>
      )}

      <LogModal
        open={logging}
        projectId={projectId}
        channel={channel}
        onClose={() => setLogging(false)}
        onLogged={() => {
          setLogging(false)
          report.reload()
        }}
      />
    </div>
  )
}

function LogModal({
  open,
  projectId,
  channel,
  onClose,
  onLogged,
}: {
  open: boolean
  projectId: string
  channel: CommChannel
  onClose: () => void
  onLogged: () => void
}) {
  const toast = useToast()
  const [bookings, setBookings] = useState<BookingRow[]>([])
  const [booking, setBooking] = useState('')
  const [subject, setSubject] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    let live = true
    everyPage((cursor, limit) =>
      listBookings(projectId, { status: ['booked', 'registered'] }, cursor, limit),
    ).then(
      (page) => live && setBookings(page.items),
      () => live && setBookings([]),
    )
    return () => {
      live = false
    }
  }, [open, projectId])

  const save = async () => {
    setBusy(true)
    try {
      await logCommunication(projectId, booking, { channel, subject: subject.trim() })
      toast('Communication recorded.')
      setSubject('')
      setBooking('')
      onLogged()
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title="Log communication"
      subtitle="Record a message or call to the owner of a booking."
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={busy || !booking || !subject.trim()}
            onClick={() => void save()}
          >
            {busy ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField label="Unit and owner">
          <OptionSelect
            label="Unit and owner"
            value={booking}
            onChange={setBooking}
            options={[
              { id: '', label: 'Choose a unit' },
              ...bookings.map((b) => ({
                id: b.id,
                label: `${b.unit.number} · Tower ${b.unit.tower} · ${b.buyer_name}`,
              })),
            ]}
          />
        </FormField>
        <FormField label="Subject">
          <Input
            aria-label="Subject"
            maxLength={200}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
        </FormField>
      </div>
    </Modal>
  )
}
