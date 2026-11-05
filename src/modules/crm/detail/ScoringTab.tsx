import { Card, ProgressRing } from '@shared/components'
import { listLeadRows } from '../services/leadService'
import { useDb } from '../store'
import type { Lead } from '../types'

function Metric({
  title,
  count,
  unit,
  pct,
  good,
}: {
  title: string
  count: number
  unit: string
  pct: number
  good: boolean
}) {
  return (
    <Card>
      <h4 className="text-subheading">{title}</h4>
      <p className="mt-1 text-body">
        <strong className={good ? 'text-success' : 'text-danger'}>
          {count} {unit}
        </strong>{' '}
        were made in total, which is{' '}
        <strong className={good ? 'text-success' : 'text-danger'}>
          {good ? 'more' : 'less'} than {pct}%
        </strong>{' '}
        of the leads.
      </p>
    </Card>
  )
}

/** Scores are derived from mock data; replace with the real scoring API. */
export default function ScoringTab({ lead }: { lead: Lead }) {
  const db = useDb()
  const rows = listLeadRows(db)
  const me = rows.find((r) => r.id === lead.id)!
  const share = (pick: (r: (typeof rows)[number]) => number) =>
    Math.round((rows.filter((r) => pick(r) < pick(me)).length / rows.length) * 100)
  const callPct = share((r) => r.callCount)
  const svPct = share((r) => r.siteVisitCompletedCount)
  const engagement = Math.min(
    100,
    me.callCount * 25 + me.notesCount * 15 + me.siteVisitCompletedCount * 30,
  )
  const profile = Math.round(
    ([
      lead.email,
      lead.mobile,
      lead.profile.dob,
      lead.profile.address,
      lead.company,
      lead.age,
    ].filter(Boolean).length /
      6) *
      100,
  )
  const conversion = Math.min(
    100,
    Math.round((engagement + profile) / 2) +
      (lead.rating === 'Hot' ? 25 : lead.rating === 'Warm' ? 15 : 0),
  )
  const oppCalls = db.opportunities.some((o) => o.leadId === lead.id) ? me.callCount : 0

  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-heading">Lead Scoring</h3>
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ['Conversion', 'Chance of converting this lead to sale', conversion],
          ['Engagement', 'Score based on interactions with this lead', engagement],
          ['Profile', 'Score based on profile of this lead', profile],
        ].map(([t, d, v]) => (
          <Card key={t as string} className="flex flex-col items-center gap-2 text-center">
            <ProgressRing value={v as number} label={t as string} />
            <h4 className="text-subheading">{t}</h4>
            <p className="text-desc text-foreground-muted">{d}</p>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Metric
          title="Total Call Count At Opportunity Level"
          count={oppCalls}
          unit="calls"
          pct={share(() => 0) || callPct}
          good={oppCalls > 0}
        />
        <Metric
          title="Total Call Duration At Opportunity Level"
          count={0}
          unit="secs"
          pct={0}
          good={false}
        />
        <Metric
          title="Total Call Count At Lead Level"
          count={me.callCount}
          unit="calls"
          pct={callPct}
          good={callPct >= 50}
        />
        <Metric
          title="Total Call Duration At Lead Level"
          count={db.calls
            .filter((c) => c.entityId === lead.id)
            .reduce((s, c) => s + c.durationSec, 0)}
          unit="secs"
          pct={callPct}
          good={callPct >= 50}
        />
        <Metric
          title="Total Site Visits Completed"
          count={lead.siteVisitCompletedCount}
          unit="visits"
          pct={svPct}
          good={svPct >= 50}
        />
      </div>
    </div>
  )
}
