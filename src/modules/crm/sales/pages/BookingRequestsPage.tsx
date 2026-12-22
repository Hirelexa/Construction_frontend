import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ClipboardCheck } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { authedFetch } from '@shared/auth/authedFetch'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  Pagination,
  useToast,
} from '@shared/components'
import ExportButton from '@shared/export/ExportButton'
import { liveProjectId } from '../liveLeads'
import { useDb } from '../store'

export default function BookingRequestsPage() {
  const db = useDb()
  const projectId = liveProjectId()
  const canEdit = useCan('sales:edit')
  const toast = useToast()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)

  const requested = db.opportunities.filter((o) => o.status === 'Open')

  const initiate = async (oppId: string) => {
    if (!projectId) return
    setBusyId(oppId)
    try {
      await authedFetch(`/projects/${projectId}/opportunities/${oppId}/booking-request`, {
        method: 'POST',
        body: {},
      })
      toast('Booking request handed off to Post-Sales CRM.')
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Sales"
        title="Booking Requests"
        subtitle="Submit qualified opportunities for Post-Sales KYC, token payment, and unit allotment."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ExportButton
              filename="booking-requests"
              rows={requested}
              columns={[
                { header: 'Opportunity', value: (o) => o.opportunityId },
                {
                  header: 'Prospect',
                  value: (o) => {
                    const lead = db.leads.find((l) => l.id === o.leadId)
                    return lead ? `${lead.firstName} ${lead.lastName}`.trim() : 'Prospect'
                  },
                },
                { header: 'Stage', value: (o) => o.stage },
                { header: 'Configuration', value: (o) => o.configuration },
                { header: 'Budget', value: (o) => o.preferredBudget },
              ]}
            />
            <Link to="/crm/owners/workflow">
              <Button>
                Open Post-Sales Workflow <ArrowRight size={14} className="ml-1.5" />
              </Button>
            </Link>
          </div>
        }
      />

      {requested.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ClipboardCheck size={28} />}
            title="No open opportunities ready for booking"
            description="Convert qualified leads into opportunities to initiate booking requests."
          />
        </Card>
      ) : (
        <>
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-body">
              <thead className="border-b border-line bg-canvas/60 text-caption font-semibold text-foreground-muted">
                <tr>
                  <th className="px-4 py-3">Opportunity</th>
                  <th className="px-4 py-3">Prospect</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3">Configuration</th>
                  <th className="px-4 py-3">Budget</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {requested.slice((page - 1) * rowsPerPage, page * rowsPerPage).map((o) => {
                  const lead = db.leads.find((l) => l.id === o.leadId)
                  const name = lead ? `${lead.firstName} ${lead.lastName}`.trim() : 'Prospect'
                  return (
                    <tr key={o.id} className="hover:bg-canvas/40">
                      <td className="px-4 py-3 font-mono text-caption">
                        <Link
                          to={`/crm/sales/opportunities/${o.id}`}
                          className="text-brand hover:underline"
                        >
                          {o.opportunityId}
                        </Link>
                      </td>
                      <td className="px-4 py-3 font-medium text-foreground-ink">{name}</td>
                      <td className="px-4 py-3">
                        <Badge tone={o.status === 'Booked' ? 'success' : 'neutral'}>
                          {o.stage}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-caption">{o.configuration || '—'}</td>
                      <td className="px-4 py-3 text-caption">{o.preferredBudget || '—'}</td>
                      <td className="px-4 py-3 text-right">
                        {canEdit && projectId ? (
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={busyId === o.id}
                            onClick={() => void initiate(o.id)}
                          >
                            {busyId === o.id ? 'Submitting…' : 'Initiate Booking Request'}
                          </Button>
                        ) : (
                          <Link to={`/crm/sales/opportunities/${o.id}`}>
                            <Button size="sm">Open</Button>
                          </Link>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </Card>
          <Pagination
            page={page}
            rows={rowsPerPage}
            total={requested.length}
            rowOptions={[20, 50, 100]}
            onPage={setPage}
            onRows={(r) => {
              setRowsPerPage(r)
              setPage(1)
            }}
          />
        </>
      )}
    </div>
  )
}
