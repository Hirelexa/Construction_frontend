import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Percent, Plus } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { authedFetch } from '@shared/auth/authedFetch'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  Pagination,
  Textarea,
  useToast,
} from '@shared/components'
import ExportButton from '@shared/export/ExportButton'
import { fmtDayTime, inr } from '@shared/utils/format'
import { liveProjectId } from '../liveLeads'
import { useDb } from '../store'

type NegotiationRow = {
  id: string
  opportunity_id: string
  opportunity_number: string
  lead_name: string
  unit_id: string | null
  requested_discount: string
  approved_discount: string | null
  status: string
  notes: string | null
  created_at: string
}

const STATUS_TONE = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
} as const

export default function NegotiationsPage() {
  const projectId = liveProjectId()
  const db = useDb()
  const canEdit = useCan('sales:edit')
  // The permission the server asks for; without it the buttons would only be refused.
  const canApprove = useCan('sales:manage_bookings')
  const toast = useToast()

  const [rows, setRows] = useState<NegotiationRow[]>([])
  const [loading, setLoading] = useState(Boolean(projectId))
  const [page, setPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)
  const [creating, setCreating] = useState(false)
  const [oppId, setOppId] = useState('')
  const [discount, setDiscount] = useState('')
  const [notes, setNotes] = useState('')

  const reload = async () => {
    if (!projectId) return
    setLoading(true)
    try {
      const res = await authedFetch<NegotiationRow[]>(`/projects/${projectId}/negotiations`)
      setRows(res)
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!projectId) return
    let active = true
    authedFetch<NegotiationRow[]>(`/projects/${projectId}/negotiations`)
      .then((res) => {
        if (active) setRows(res)
      })
      .catch((e) => {
        if (active) toast(errorMessage(e))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [projectId, toast])

  const submitRequest = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!projectId || !oppId || !discount) return
    try {
      await authedFetch(`/projects/${projectId}/opportunities/${oppId}/negotiations`, {
        method: 'POST',
        body: {
          requested_discount: Number(discount),
          notes: notes.trim() || null,
        },
      })
      toast('Discount negotiation submitted.')
      setCreating(false)
      setDiscount('')
      setNotes('')
      await reload()
    } catch (err) {
      toast(errorMessage(err))
    }
  }

  const decide = async (row: NegotiationRow, status: 'approved' | 'rejected') => {
    if (!projectId) return
    try {
      await authedFetch(`/projects/${projectId}/negotiations/${row.id}`, {
        method: 'PATCH',
        body: {
          status,
          approved_discount: status === 'approved' ? Number(row.requested_discount) : 0,
        },
      })
      toast(`Negotiation ${status}.`)
      await reload()
    } catch (err) {
      toast(errorMessage(err))
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Sales"
        title="Negotiations & Discount Approvals"
        subtitle="Track customer discount requests and manager approvals across active opportunities."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ExportButton
              filename="negotiations"
              rows={rows}
              columns={[
                { header: 'Opportunity', value: (r) => r.opportunity_number },
                { header: 'Lead', value: (r) => r.lead_name },
                { header: 'Requested discount', value: (r) => Number(r.requested_discount) },
                {
                  header: 'Approved discount',
                  value: (r) => (r.approved_discount === null ? '' : Number(r.approved_discount)),
                },
                { header: 'Notes', value: (r) => r.notes },
                { header: 'Status', value: (r) => r.status },
                { header: 'Created', value: (r) => fmtDayTime(r.created_at) },
              ]}
            />
            {canEdit && projectId && db.opportunities.length > 0 ? (
              <Button
                variant="primary"
                onClick={() => {
                  setOppId(db.opportunities[0]?.id ?? '')
                  setCreating(true)
                }}
              >
                <Plus size={14} className="mr-1.5" /> Request discount
              </Button>
            ) : null}
          </div>
        }
      />

      {!projectId ? (
        <Card>
          <EmptyState
            icon={<Percent size={28} />}
            title="Live backend project required"
            description="Negotiations load from the backend for the active project."
          />
        </Card>
      ) : loading ? (
        <Card className="p-6 text-body text-foreground-muted">Loading negotiations…</Card>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Percent size={28} />}
            title="No discount negotiations yet"
            description="Submit a discount request on an opportunity to track approval rounds."
          />
        </Card>
      ) : (
        <>
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-body">
              <thead className="border-b border-line bg-canvas/60 text-caption font-semibold text-foreground-muted">
                <tr>
                  <th className="px-4 py-3">Opportunity</th>
                  <th className="px-4 py-3">Requested Discount</th>
                  <th className="px-4 py-3">Approved</th>
                  <th className="px-4 py-3">Notes</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.slice((page - 1) * rowsPerPage, page * rowsPerPage).map((r) => (
                  <tr key={r.id} className="hover:bg-canvas/40">
                    <td className="px-4 py-3 font-medium text-foreground-ink">
                      <Link
                        to={`/crm/sales/opportunities/${r.opportunity_id}`}
                        className="hover:text-brand hover:underline"
                      >
                        {r.opportunity_number} · {r.lead_name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 tabular-nums">{inr(Number(r.requested_discount))}</td>
                    <td className="px-4 py-3 tabular-nums">
                      {r.approved_discount !== null ? inr(Number(r.approved_discount)) : '—'}
                    </td>
                    <td className="px-4 py-3 text-caption">{r.notes ?? '—'}</td>
                    <td className="px-4 py-3">
                      <Badge tone={STATUS_TONE[r.status as keyof typeof STATUS_TONE] ?? 'neutral'}>
                        {r.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-caption">{fmtDayTime(r.created_at)}</td>
                    <td className="px-4 py-3 text-right">
                      {canApprove && r.status === 'pending' ? (
                        <div className="inline-flex gap-1.5">
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => void decide(r, 'approved')}
                          >
                            Approve
                          </Button>
                          <Button size="sm" onClick={() => void decide(r, 'rejected')}>
                            Reject
                          </Button>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Pagination
            page={page}
            rows={rowsPerPage}
            total={rows.length}
            rowOptions={[20, 50, 100]}
            onPage={setPage}
            onRows={(r) => {
              setRowsPerPage(r)
              setPage(1)
            }}
          />
        </>
      )}

      <Modal open={creating} onClose={() => setCreating(false)} title="Request Discount Approval">
        <form className="flex flex-col gap-3" onSubmit={(e) => void submitRequest(e)}>
          <FormField label="Opportunity">
            <select
              className="h-[38px] w-full rounded-control border border-line-input bg-surface px-3 text-input outline-none focus:border-brand"
              value={oppId}
              onChange={(e) => setOppId(e.target.value)}
              required
            >
              {db.opportunities.map((o) => {
                const lead = db.leads.find((l) => l.id === o.leadId)
                const label = lead ? `${lead.firstName} ${lead.lastName}`.trim() : o.opportunityId
                return (
                  <option key={o.id} value={o.id}>
                    {o.opportunityId} · {label}
                  </option>
                )
              })}
            </select>
          </FormField>
          <FormField label="Requested Discount (₹)">
            <Input
              type="number"
              min="1"
              placeholder="e.g. 150000"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
              required
            />
          </FormField>
          <FormField label="Justification Notes">
            <Textarea
              rows={3}
              placeholder="Reason for discount request"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" onClick={() => setCreating(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Submit request
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
