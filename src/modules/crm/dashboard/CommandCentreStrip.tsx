import { useEffect, useState } from 'react'
import { Layers } from 'lucide-react'
import { authedFetch } from '@shared/auth/authedFetch'
import { useCan } from '@shared/auth/useCan'
import { Card, StatTile } from '@shared/components'
import { inr } from '@shared/utils/format'

type CommandCentreData = {
  project_id: string
  total_leads: number
  hot_leads: number
  open_opportunities: number
  total_bookings: number
  booked_revenue: string
  collected_revenue: string
  available_units: number
  sold_or_booked_units: number
  pending_milestone_approvals: number
  pending_demand_letters: number
  open_snags: number
  sla_breached_snags: number
  scheduled_site_visits: number
  pending_booking_approvals: number
  overdue_invoices_count: number
}

type Level = 'management' | 'manager' | 'executive'

export default function CommandCentreStrip({ projectId }: { projectId: string }) {
  const canView = useCan('marketing:view')
  const [level, setLevel] = useState<Level>('management')
  const [data, setData] = useState<CommandCentreData | null>(null)

  useEffect(() => {
    if (!canView) return
    let active = true
    authedFetch<CommandCentreData>(`/projects/${projectId}/analytics/command-centre`)
      .then((res) => {
        if (active) setData(res)
      })
      .catch(() => {
        // Non-blocking on dashboards where endpoint is not mocked.
      })
    return () => {
      active = false
    }
  }, [canView, projectId])

  if (!canView || !data) return null

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-subheading text-foreground-ink">
          <Layers size={18} />
          <span>3-Level CRM Command Centre</span>
        </div>
        <div className="inline-flex gap-1 rounded-full border border-line bg-canvas p-[3px]">
          {(
            [
              ['management', 'Management'],
              ['manager', 'Manager'],
              ['executive', 'Executive Workday'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setLevel(id)}
              className={`cursor-pointer rounded-full px-3 py-1 text-caption font-medium transition-colors ${
                level === id ? 'bg-surface text-brand shadow-xs' : 'text-foreground-body'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {level === 'management' && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="Total Leads (Hot)" value={`${data.total_leads} (${data.hot_leads})`} />
          <StatTile label="Booked Revenue" value={inr(Number(data.booked_revenue))} />
          <StatTile label="Collected Revenue" value={inr(Number(data.collected_revenue))} />
          <StatTile
            label="Inventory (Avail / Booked)"
            value={`${data.available_units} / ${data.sold_or_booked_units}`}
          />
        </div>
      )}

      {level === 'manager' && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="Milestone Approvals" value={String(data.pending_milestone_approvals)} />
          <StatTile
            label="Pending Demand Letters"
            value={String(data.pending_demand_letters)}
          />
          <StatTile
            label="Open Snags (SLA Breached)"
            value={`${data.open_snags} (${data.sla_breached_snags})`}
          />
          <StatTile
            label="Pending Booking Approvals"
            value={String(data.pending_booking_approvals)}
          />
        </div>
      )}

      {level === 'executive' && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="Open Opportunities" value={String(data.open_opportunities)} />
          <StatTile label="Scheduled Site Visits" value={String(data.scheduled_site_visits)} />
          <StatTile label="Overdue Invoices" value={String(data.overdue_invoices_count)} />
          <StatTile label="Active Bookings" value={String(data.total_bookings)} />
        </div>
      )}
    </Card>
  )
}
