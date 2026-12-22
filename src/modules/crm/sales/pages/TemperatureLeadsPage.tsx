import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Flame } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  Pagination,
  SearchField,
  Segmented,
} from '@shared/components'
import ExportButton from '@shared/export/ExportButton'
import { useDb } from '../store'

type TempBand = 'Hot' | 'Warm' | 'Cold' | 'All'

const BAND_TONE: Record<string, 'danger' | 'warning' | 'info' | 'neutral'> = {
  Hot: 'danger',
  Warm: 'warning',
  Cold: 'info',
}

export default function TemperatureLeadsPage() {
  const db = useDb()
  const [band, setBand] = useState<TempBand>('Hot')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    return db.leads.filter((l) => {
      if (band !== 'All' && l.rating !== band) return false
      if (!term) return true
      const full = `${l.firstName} ${l.lastName}`.toLowerCase()
      return (
        full.includes(term) ||
        l.leadId.toLowerCase().includes(term) ||
        l.mobile.toLowerCase().includes(term)
      )
    })
  }, [db.leads, band, q])

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Sales"
        title="Hot / Warm / Cold Leads"
        subtitle="AI-scored lead temperature queues for prioritized Sales follow-up."
        actions={
          <ExportButton
            filename={`${band.toLowerCase()}-leads`}
            rows={rows}
            columns={[
              { header: 'Lead #', value: (l) => l.leadId },
              { header: 'Lead', value: (l) => `${l.firstName} ${l.lastName}`.trim() },
              { header: 'Phone', value: (l) => l.mobile },
              { header: 'Source', value: (l) => l.source },
              { header: 'Temperature', value: (l) => l.rating },
              { header: 'Status', value: (l) => l.status },
            ]}
          />
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<TempBand>
          value={band}
          onChange={(v) => {
            setBand(v)
            setPage(1)
          }}
          options={[
            { id: 'Hot', label: 'Hot' },
            { id: 'Warm', label: 'Warm' },
            { id: 'Cold', label: 'Cold' },
            { id: 'All', label: 'All' },
          ]}
        />
        <div className="w-full sm:w-[280px]">
          <SearchField
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setPage(1)
            }}
            placeholder="Search name, mobile, or lead #"
          />
        </div>
      </div>

      {rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Flame size={28} />}
            title={`No ${band === 'All' ? '' : band + ' '}leads`}
            description="Leads scored or tagged as Hot, Warm, or Cold appear here."
          />
        </Card>
      ) : (
        <>
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-body">
              <thead className="border-b border-line bg-canvas/60 text-caption font-semibold text-foreground-muted">
                <tr>
                  <th className="px-4 py-3">Lead #</th>
                  <th className="px-4 py-3">Lead</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Temperature</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.slice((page - 1) * rowsPerPage, page * rowsPerPage).map((l) => (
                  <tr key={l.id} className="hover:bg-canvas/40">
                    <td className="px-4 py-3 font-mono text-caption text-foreground-muted">
                      {l.leadId}
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground-ink">
                      <Link
                        to={`/crm/sales/leads/${l.id}?tab=scoring`}
                        className="hover:text-brand hover:underline"
                      >
                        {`${l.firstName} ${l.lastName}`.trim() || 'Unnamed'}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-caption">{l.mobile || '—'}</td>
                    <td className="px-4 py-3 text-caption">{l.source}</td>
                    <td className="px-4 py-3">
                      {l.rating ? (
                        <Badge tone={BAND_TONE[l.rating] ?? 'neutral'}>{l.rating}</Badge>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-caption">{l.status}</td>
                    <td className="px-4 py-3 text-right">
                      <Link to={`/crm/sales/leads/${l.id}?tab=scoring`}>
                        <Button size="sm">View score</Button>
                      </Link>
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
    </div>
  )
}
