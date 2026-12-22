import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Plus } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { authedFetch } from '@shared/auth/authedFetch'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  Textarea,
  useToast,
  type Column,
} from '@shared/components'
import ExportButton from '@shared/export/ExportButton'
import { fmtDayTime } from '@shared/utils/format'
import { listBookings } from './api'

type SnagRow = {
  id: string
  project_id: string
  booking_id: string
  customer_id: string | null
  unit_id: string | null
  category: 'snag' | 'modification' | 'complaint' | 'query'
  title: string
  description: string | null
  priority: 'low' | 'medium' | 'high' | 'urgent'
  status: 'open' | 'in_progress' | 'resolved' | 'closed'
  sla_due_at: string | null
  resolved_at: string | null
  resolution_notes: string | null
  created_at: string
  sla_breached: boolean
}

type BookingPick = { id: string; number: string; unit: string; customer: string }

const PRIORITY_TONE = {
  low: 'neutral',
  medium: 'info',
  high: 'warning',
  urgent: 'danger',
} as const

const STATUS_TONE = {
  open: 'warning',
  in_progress: 'info',
  resolved: 'success',
  closed: 'neutral',
} as const

export default function SnagsPage({ projectId }: { projectId: string }) {
  const canEdit = useCan('owners:edit')
  const toast = useToast()

  const [snags, setSnags] = useState<SnagRow[]>([])
  const [bookings, setBookings] = useState<BookingPick[]>([])
  const [statusFilter, setStatusFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)

  const [bookingId, setBookingId] = useState('')
  const [category, setCategory] = useState<SnagRow['category']>('snag')
  const [priority, setPriority] = useState<SnagRow['priority']>('medium')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')

  const reloadSnags = useCallback(async () => {
    const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : ''
    const snagList = await authedFetch<SnagRow[]>(`/projects/${projectId}/snags${qs}`)
    setSnags(snagList)
  }, [projectId, statusFilter])

  useEffect(() => {
    let active = true
    const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : ''
    Promise.all([
      authedFetch<SnagRow[]>(`/projects/${projectId}/snags${qs}`),
      listBookings(projectId, {}, null, 50),
    ])
      .then(([snagList, bookingPage]) => {
        if (!active) return
        setSnags(snagList)
        const picks = bookingPage.items.map((b) => ({
          id: b.id,
          number: String(b.booking_number),
          unit: b.unit.number,
          customer: b.buyer_name,
        }))
        setBookings(picks)
        if (picks[0]) setBookingId((prev) => prev || picks[0].id)
      })
      .catch((e) => {
        if (active) setError(errorMessage(e))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [projectId, statusFilter])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!bookingId || !title.trim()) return
    setBusy(true)
    try {
      await authedFetch(`/projects/${projectId}/snags`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          booking_id: bookingId,
          category,
          priority,
          title: title.trim(),
          description: description.trim() || null,
        }),
      })
      toast('Snag / request logged with SLA timer.')
      setTitle('')
      setDescription('')
      setCreating(false)
      await reloadSnags()
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const updateStatus = async (row: SnagRow, nextStatus: SnagRow['status']) => {
    try {
      await authedFetch(`/projects/${projectId}/snags/${row.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      })
      toast(`Marked ${nextStatus.replace('_', ' ')}.`)
      await reloadSnags()
    } catch (err) {
      toast(errorMessage(err))
    }
  }

  const columns: Column<SnagRow>[] = [
    {
      id: 'title',
      header: 'Request / Snag',
      width: 260,
      render: (r) => (
        <div className="flex flex-col">
          <span className="font-semibold text-foreground-ink">{r.title}</span>
          {r.description && (
            <span className="line-clamp-1 text-caption text-foreground-muted">{r.description}</span>
          )}
        </div>
      ),
    },
    {
      id: 'category',
      header: 'Category',
      width: 120,
      render: (r) => <Badge tone="neutral">{r.category}</Badge>,
    },
    {
      id: 'priority',
      header: 'Priority',
      width: 110,
      render: (r) => <Badge tone={PRIORITY_TONE[r.priority]}>{r.priority}</Badge>,
    },
    {
      id: 'status',
      header: 'Status',
      width: 130,
      render: (r) => <Badge tone={STATUS_TONE[r.status]}>{r.status.replace('_', ' ')}</Badge>,
    },
    {
      id: 'sla',
      header: 'SLA Due',
      width: 170,
      render: (r) => (
        <div className="flex items-center gap-1.5 text-caption">
          {r.sla_breached && <AlertTriangle size={14} className="text-danger" />}
          <span className={r.sla_breached ? 'font-semibold text-danger' : 'text-foreground-body'}>
            {r.sla_due_at ? fmtDayTime(r.sla_due_at) : '—'}
          </span>
        </div>
      ),
    },
    {
      id: 'actions',
      header: 'Action',
      width: 170,
      render: (r) =>
        canEdit && r.status !== 'closed' ? (
          <div className="flex gap-1.5">
            {r.status === 'open' && (
              <Button size="sm" onClick={() => void updateStatus(r, 'in_progress')}>
                Start
              </Button>
            )}
            {r.status !== 'resolved' && (
              <Button size="sm" variant="primary" onClick={() => void updateStatus(r, 'resolved')}>
                Resolve
              </Button>
            )}
          </div>
        ) : (
          '—'
        ),
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Post-Sales CRM"
        title="Snags, Modifications & Complaints"
        subtitle="Track customer unit snags, modification requests, and SLA resolution timelines."
        actions={
          <div className="flex items-center gap-2">
            <ExportButton
              filename="snags-and-requests"
              rows={snags}
              columns={[
                { header: 'Request / snag', value: (r) => r.title },
                { header: 'Description', value: (r) => r.description },
                { header: 'Category', value: (r) => r.category },
                { header: 'Priority', value: (r) => r.priority },
                { header: 'Status', value: (r) => r.status.replace('_', ' ') },
                { header: 'SLA due', value: (r) => (r.sla_due_at ? fmtDayTime(r.sla_due_at) : '') },
                { header: 'SLA breached', value: (r) => (r.sla_breached ? 'Yes' : 'No') },
                {
                  header: 'Resolved at',
                  value: (r) => (r.resolved_at ? fmtDayTime(r.resolved_at) : ''),
                },
                { header: 'Resolution notes', value: (r) => r.resolution_notes },
                { header: 'Logged on', value: (r) => fmtDayTime(r.created_at) },
              ]}
            />
            <select
              aria-label="Filter by status"
              className="h-[38px] rounded-control border border-line-input bg-surface px-3 text-input outline-none focus:border-brand"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All statuses</option>
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
            {canEdit && (
              <Button variant="primary" onClick={() => setCreating(true)}>
                <Plus size={14} className="mr-1.5" /> Log snag / request
              </Button>
            )}
          </div>
        }
      />

      {error ? (
        <EmptyState title="Could not load snags" description={error} />
      ) : loading ? (
        <Card>
          <p className="text-body text-foreground-muted">Loading snags &amp; requests…</p>
        </Card>
      ) : snags.length === 0 ? (
        <EmptyState
          title="No snags or complaints logged"
          description="Log post-sales unit snags, modification requests, or customer complaints to track SLA."
        />
      ) : (
        <Card padded={false}>
          <DataTable rows={snags} columns={columns} rowKey={(r) => r.id} />
        </Card>
      )}

      <Modal open={creating} onClose={() => setCreating(false)} title="Log Snag / Customer Request">
        <form className="flex flex-col gap-3" onSubmit={(e) => void handleCreate(e)}>
          <FormField label="Booking">
            <select
              className="h-[38px] w-full rounded-control border border-line-input bg-surface px-3 text-input outline-none focus:border-brand"
              value={bookingId}
              onChange={(e) => setBookingId(e.target.value)}
              required
            >
              {bookings.map((b) => (
                <option key={b.id} value={b.id}>
                  #{b.number} · {b.unit} ({b.customer})
                </option>
              ))}
            </select>
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Category">
              <select
                className="h-[38px] w-full rounded-control border border-line-input bg-surface px-3 text-input outline-none focus:border-brand"
                value={category}
                onChange={(e) => setCategory(e.target.value as SnagRow['category'])}
              >
                <option value="snag">Snag</option>
                <option value="modification">Modification</option>
                <option value="complaint">Complaint</option>
                <option value="query">Query</option>
              </select>
            </FormField>
            <FormField label="Priority">
              <select
                className="h-[38px] w-full rounded-control border border-line-input bg-surface px-3 text-input outline-none focus:border-brand"
                value={priority}
                onChange={(e) => setPriority(e.target.value as SnagRow['priority'])}
              >
                <option value="low">Low (120h SLA)</option>
                <option value="medium">Medium (72h SLA)</option>
                <option value="high">High (24h SLA)</option>
                <option value="urgent">Urgent (12h SLA)</option>
              </select>
            </FormField>
          </div>
          <FormField label="Title">
            <Input
              placeholder="e.g. Master bathroom tile grout crack"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </FormField>
          <FormField label="Description">
            <Textarea
              rows={3}
              placeholder="Detailed location and inspection notes"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" onClick={() => setCreating(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? 'Saving…' : 'Create request'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
