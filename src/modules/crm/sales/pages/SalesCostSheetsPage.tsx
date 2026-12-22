import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Calculator, FileSpreadsheet } from 'lucide-react'
import { useCan } from '@shared/auth/useCan'
import { errorMessage } from '@shared/api/client'
import { Button, Card, EmptyState, PageHeader, Pagination, useToast } from '@shared/components'
import ExportButton from '@shared/export/ExportButton'
import { fmtDay, inr } from '@shared/utils/format'
import { liveProjectId } from '../liveLeads'
import { loadCostSheetsApi, type ApiCostSheetRow } from '../salesApi'

export default function SalesCostSheetsPage() {
  const projectId = liveProjectId()
  const canEdit = useCan('sales:edit')
  const toast = useToast()
  const [rows, setRows] = useState<ApiCostSheetRow[]>([])
  const [loading, setLoading] = useState(Boolean(projectId))
  const [page, setPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)

  useEffect(() => {
    if (!projectId) return
    let active = true
    loadCostSheetsApi(projectId)
      .then((sheets) => {
        if (active) setRows(sheets)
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

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Sales"
        title="Cost Sheets"
        subtitle="Saved unit quotations and interactive price configurations for active prospects."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ExportButton
              filename="cost-sheets"
              rows={rows}
              columns={[
                { header: 'Sheet #', value: (r) => r.sheet_number },
                { header: 'Unit', value: (r) => r.unit_number },
                { header: 'Buyer / prospect', value: (r) => r.lead_name },
                { header: 'Agreement value', value: (r) => Number(r.total_amount) },
                { header: 'Valid until', value: (r) => r.valid_until },
                { header: 'Created', value: (r) => r.created_at },
              ]}
            />
            {canEdit ? (
              <Link to="/crm/inventory/pricing">
                <Button variant="primary">
                  <Calculator size={14} className="mr-1.5" /> Open Cost Sheet Calculator
                </Button>
              </Link>
            ) : null}
          </div>
        }
      />

      {!projectId ? (
        <Card>
          <EmptyState
            icon={<FileSpreadsheet size={28} />}
            title="Live backend project required"
            description="Cost sheets load from the backend for the selected project."
          />
        </Card>
      ) : loading ? (
        <Card className="p-6 text-body text-foreground-muted">Loading cost sheets…</Card>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FileSpreadsheet size={28} />}
            title="No cost sheets generated yet"
            description="Generate a unit cost sheet from Inventory Pricing or from an Opportunity detail view."
          />
        </Card>
      ) : (
        <>
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-body">
              <thead className="border-b border-line bg-canvas/60 text-caption font-semibold text-foreground-muted">
                <tr>
                  <th className="px-4 py-3">Sheet #</th>
                  <th className="px-4 py-3">Unit</th>
                  <th className="px-4 py-3">Buyer / Prospect</th>
                  <th className="px-4 py-3">Agreement Value</th>
                  <th className="px-4 py-3">Valid Until</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.slice((page - 1) * rowsPerPage, page * rowsPerPage).map((r) => (
                  <tr key={r.id} className="hover:bg-canvas/40">
                    <td className="px-4 py-3 font-mono text-caption">{r.sheet_number}</td>
                    <td className="px-4 py-3 font-medium">{r.unit_number}</td>
                    <td className="px-4 py-3">{r.lead_name || '—'}</td>
                    <td className="px-4 py-3 font-semibold tabular-nums">
                      {inr(Number(r.total_amount))}
                    </td>
                    <td className="px-4 py-3 text-caption">
                      {r.valid_until ? fmtDay(r.valid_until) : '—'}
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
