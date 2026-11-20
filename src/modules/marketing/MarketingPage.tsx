import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Calendar, Image as ImageIcon, Link2, Megaphone, Plus, Sparkles } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  Chip,
  PageHeader,
  ProgressBar,
  Segmented,
  type BadgeTone,
} from '@shared/components'
import { useDataset } from '@shared/data/store'
import {
  channelStats,
  funnel,
  rangeStart,
  type ChannelStat,
  type RangeKey,
} from '@shared/data/selectors'
import type { ChannelState, LeadStage } from '@shared/data/types'
import { cn } from '@shared/utils/cn'
import { fmtDay, fmtDayTime, inr } from '@shared/utils/format'
import { AddSpendDrawer, AssetsDrawer, CampaignModal, ConnectChannelDrawer } from './drawers'
import ValueMap from './ValueMap'

const STATE_TONE: Record<ChannelState, BadgeTone> = {
  Connected: 'success',
  'Built in': 'info',
  Manual: 'neutral',
  'Not connected': 'outline',
}
const STAGE_TONE: Record<LeadStage, BadgeTone> = {
  New: 'info',
  Contacted: 'neutral',
  'Visit booked': 'success',
  Visited: 'success',
  Booked: 'dark',
  Lost: 'danger',
}

function ChannelCard({ s, max }: { s: ChannelStat; max: number }) {
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="truncate text-subheading">{s.channel.name}</h3>
        <Badge tone={STATE_TONE[s.channel.state]}>{s.channel.state}</Badge>
      </div>
      <div>
        <span className="text-[28px] leading-[32px] font-semibold tabular-nums">{s.leads}</span>{' '}
        <span className="text-caption text-foreground-muted">leads</span>
      </div>
      <ProgressBar value={max ? (s.leads / max) * 100 : 0} label={`${s.channel.name} leads`} />
      <div className="mt-auto grid grid-cols-3 gap-2 border-t border-line pt-3 text-[11.5px]">
        <div>
          <div className="text-foreground-muted">Spend</div>
          <div className="text-subheading">{s.spend ? inr(s.spend) : '—'}</div>
        </div>
        <div>
          <div className="text-foreground-muted">Per lead</div>
          <div className="text-subheading">{s.perLead ? inr(s.perLead) : '—'}</div>
        </div>
        <div>
          <div className="text-foreground-muted">Bookings</div>
          <div className="text-subheading">{s.bookings}</div>
        </div>
      </div>
    </Card>
  )
}

export default function MarketingPage() {
  const d = useDataset()
  const [range, setRange] = useState<RangeKey>('month')
  const [channelFilter, setChannelFilter] = useState<string>('all')
  const [spendFilter, setSpendFilter] = useState<string>('all')
  const [connect, setConnect] = useState(false)
  const [addSpend, setAddSpend] = useState(false)
  const [assets, setAssets] = useState(false)
  const [campaign, setCampaign] = useState(false)

  const stats = useMemo(() => channelStats(d, range), [d, range])
  const total = useMemo(() => funnel(stats), [stats])
  const max = Math.max(1, ...stats.map((s) => s.leads))
  const from = rangeStart(d.today, range)
  const channelName = useMemo(() => new Map(d.channels.map((c) => [c.id, c.name])), [d.channels])

  const best = useMemo(() => {
    const paid = stats.filter((s) => s.perLead && s.bookings > 0)
    if (paid.length === 0) return undefined
    return [...paid].sort(
      (a, b) => (a.perLead as number) / a.bookings - (b.perLead as number) / b.bookings,
    )[0]
  }, [stats])
  const worst = useMemo(() => {
    const paid = stats.filter((s) => s.spend > 0)
    if (paid.length === 0) return undefined
    return [...paid].sort(
      (a, b) => b.spend / Math.max(a.bookings, 0.5) - a.spend / Math.max(b.bookings, 0.5),
    )[0]
  }, [stats])

  const spendRows = useMemo(
    () =>
      d.spend
        .filter((s) => spendFilter === 'all' || s.channelId === spendFilter)
        .filter((s) => s.date >= from)
        .slice(0, 8),
    [d.spend, spendFilter, from],
  )
  const leadRows = useMemo(
    () =>
      d.leads.filter((l) => channelFilter === 'all' || l.channelId === channelFilter).slice(0, 8),
    [d.leads, channelFilter],
  )
  const duplicates = d.leads.filter((l) => l.duplicateOf)

  const ranked = useMemo(
    () =>
      stats
        .filter((s) => s.spend > 0 && s.leads > 0)
        .map((s) => ({ ...s, perBooking: s.bookings ? s.spend / s.bookings : null }))
        .sort((a, b) => (a.perLead ?? 0) - (b.perLead ?? 0)),
    [stats],
  )

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Marketing"
        title="Where leads come from"
        subtitle="Every channel for Cedar in one place: what it costs, what it brings in, and whether it is worth paying for."
        actions={
          <>
            <span className="inline-flex items-center gap-2 rounded-full border border-brand bg-pale px-3 py-[7px] text-caption font-medium text-brand">
              <Calendar size={13} /> {fmtDay(from)} – {fmtDay(d.today)} {d.today.slice(0, 4)}
            </span>
            <Button onClick={() => setAssets(true)}>
              <ImageIcon size={14} className="mr-2" /> Assets
            </Button>
            <Button onClick={() => setCampaign(true)}>
              <Megaphone size={14} className="mr-2" /> Bulk send
            </Button>
            <Button onClick={() => setConnect(true)}>
              <Link2 size={14} className="mr-2" /> Connect channel
            </Button>
            <Button variant="primary" onClick={() => setAddSpend(true)}>
              <Plus size={14} className="mr-2" /> Add spend
            </Button>
          </>
        }
      />

      <div className="flex items-center gap-3 rounded-card border border-line bg-pale px-4 py-3 text-body">
        <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-control bg-brand text-white">
          <Sparkles size={15} />
        </span>
        {best && worst ? (
          <p>
            <strong>
              {best.channel.name} is the best paid channel{' '}
              {range === 'month' ? 'this month' : 'this quarter'}:
            </strong>{' '}
            {inr(best.perLead as number)} a lead and {best.bookings} bookings.{' '}
            {worst.bookings > 0
              ? `${worst.channel.name} costs ${inr(Math.round(worst.spend / worst.bookings))} for each booking it brings.`
              : `${worst.channel.name} has spent ${inr(worst.spend)} with no bookings yet.`}
          </p>
        ) : (
          <p>Add spend to see which channels are worth paying for.</p>
        )}
      </div>

      <section
        aria-label="All channels"
        className="grid gap-5 rounded-card bg-navy p-5 text-navy-ink sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))] lg:items-center lg:px-7"
      >
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-subheading">All channels</h3>
            <span className="rounded-full bg-white px-2 py-[2px] text-tag">
              {range === 'month' ? 'This month' : 'Quarter'}
            </span>
          </div>
          <div className="mt-1">
            <span className="text-[30px] leading-[36px] font-semibold tabular-nums">
              {total.leads}
            </span>{' '}
            <span className="text-caption text-navy-ink/70">leads</span>
          </div>
        </div>
        {(
          [
            ['Spend', inr(total.spend)],
            ['Per lead', total.leads ? inr(Math.round(total.spend / total.leads)) : '—'],
            ['Bookings', String(total.bookings)],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="lg:border-l lg:border-navy-ink/15 lg:pl-6">
            <div className="text-caption text-navy-ink/60">{label}</div>
            <div className="mt-1 text-[20px] leading-[26px] font-semibold tabular-nums">
              {value}
            </div>
          </div>
        ))}
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5" aria-label="Channels">
        {stats.map((s) => (
          <ChannelCard key={s.channel.id} s={s} max={max} />
        ))}
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-eyebrow uppercase text-foreground-muted">Value map</div>
              <h2 className="text-heading">Which channels are worth paying for</h2>
            </div>
            <Segmented
              label="Range"
              value={range}
              onChange={setRange}
              options={[
                { id: 'month', label: 'This month' },
                { id: 'quarter', label: 'Quarter' },
              ]}
            />
          </div>
          <ValueMap stats={stats} />
          <div className="mt-2 thin-scroll overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-body">
              <thead>
                <tr className="text-label uppercase text-foreground-muted">
                  {['Channel', 'Cost per lead', 'Visit rate', 'Cost per booking', 'Verdict'].map(
                    (h) => (
                      <th key={h} className="border-b border-line px-2 py-2 font-medium">
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {ranked.map((s, i) => (
                  <tr key={s.channel.id} className="border-b border-line">
                    <td className="px-2 py-2 font-semibold">{s.channel.name}</td>
                    <td className="px-2 py-2">{inr(s.perLead ?? 0)}</td>
                    <td className="px-2 py-2">{s.visitRate}%</td>
                    <td className="px-2 py-2">
                      {s.perBooking ? inr(Math.round(s.perBooking)) : '—'}
                    </td>
                    <td className="px-2 py-2">
                      <Badge
                        tone={i < ranked.length / 2 && s.visitRate >= 15 ? 'success' : 'warning'}
                      >
                        {i < ranked.length / 2 && s.visitRate >= 15 ? 'Scale up' : 'Fix or cut'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <div className="flex items-start justify-between">
            <div>
              <div className="text-eyebrow uppercase text-foreground-muted">Money out</div>
              <h2 className="text-heading">Spend log</h2>
            </div>
            <Button className="h-[30px] px-[10px] text-caption" onClick={() => setAddSpend(true)}>
              <Plus size={12} className="mr-1" /> Add
            </Button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            <Chip active={spendFilter === 'all'} onClick={() => setSpendFilter('all')}>
              All
            </Chip>
            {d.channels
              .filter((c) => d.spend.some((s) => s.channelId === c.id))
              .map((c) => (
                <Chip key={c.id} active={spendFilter === c.id} onClick={() => setSpendFilter(c.id)}>
                  {c.name}
                </Chip>
              ))}
          </div>
          <ul className="mt-3 flex flex-col gap-3">
            {spendRows.map((s) => (
              <li key={s.id} className="flex items-start gap-3">
                <span className="mt-[6px] h-[8px] w-[8px] shrink-0 rounded-full bg-peach" />
                <div className="min-w-0 flex-1">
                  <div className="text-subheading">{channelName.get(s.channelId)}</div>
                  <div className="truncate text-caption text-foreground-muted">
                    {fmtDay(s.date)} · {s.campaign}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-subheading">{inr(s.amount)}</div>
                  <div className="text-caption text-foreground-muted">{s.source}</div>
                </div>
              </li>
            ))}
            {spendRows.length === 0 && (
              <li className="text-body text-foreground-muted">No spend in this range.</li>
            )}
          </ul>
        </Card>
      </div>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-eyebrow uppercase text-foreground-muted">Lead source</div>
            <h2 className="text-heading">Newest leads and where they came from</h2>
          </div>
          <Link to="/crm/leads">
            <Button>Open in Sales</Button>
          </Link>
        </div>
        <div className="mt-3 flex flex-wrap gap-1">
          <Chip active={channelFilter === 'all'} onClick={() => setChannelFilter('all')}>
            All channels
          </Chip>
          {stats.map((s) => (
            <Chip
              key={s.channel.id}
              active={channelFilter === s.channel.id}
              onClick={() => setChannelFilter(s.channel.id)}
            >
              {s.channel.name}
            </Chip>
          ))}
        </div>
        <div className="thin-scroll mt-3 overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-body">
            <thead>
              <tr className="text-label uppercase text-foreground-muted">
                {['Lead', 'Source', 'Campaign', 'Arrived', 'Stage'].map((h) => (
                  <th key={h} className="border-b border-line px-2 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {leadRows.map((l) => (
                <tr key={l.id} className="border-b border-line">
                  <td className="px-2 py-[10px] font-semibold">
                    {l.name}
                    {l.duplicateOf && (
                      <Badge tone="warning" className="ml-2" title={`Merged with ${l.duplicateOf}`}>
                        Duplicate merged
                      </Badge>
                    )}
                  </td>
                  <td className="px-2 py-[10px]">
                    <Badge tone="outline">{channelName.get(l.channelId)}</Badge>
                  </td>
                  <td className="px-2 py-[10px] text-foreground-muted">{l.campaign}</td>
                  <td className="px-2 py-[10px] text-foreground-muted">
                    {fmtDayTime(l.arrivedAt)}
                  </td>
                  <td className="px-2 py-[10px]">
                    <Badge tone={STAGE_TONE[l.stage]}>{l.stage}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={cn('mt-3 text-caption text-foreground-muted')}>
          {duplicates.length} leads arrived from a second channel and were merged into the original
          instead of being stored twice.
        </p>
      </Card>

      <ConnectChannelDrawer open={connect} onClose={() => setConnect(false)} />
      <AddSpendDrawer open={addSpend} onClose={() => setAddSpend(false)} />
      <AssetsDrawer open={assets} onClose={() => setAssets(false)} />
      <CampaignModal open={campaign} onClose={() => setCampaign(false)} />
    </div>
  )
}
