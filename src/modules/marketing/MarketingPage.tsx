import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Calendar, Image as ImageIcon, Link2, Megaphone, Plus, TrendingUp } from 'lucide-react'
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
import { fmtDay, fmtDayTime, inr, inrShort, pct } from '@shared/utils/format'
import { useHeaderLine } from '@shared/layout/useHeaderLine'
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
        <span className="text-caption text-foreground-muted">enquiries</span>
      </div>
      <ProgressBar value={max ? (s.leads / max) * 100 : 0} label={`${s.channel.name} enquiries`} />
      <div className="mt-auto grid grid-cols-3 gap-2 border-t border-line pt-3 text-[11.5px]">
        <div>
          <div className="text-foreground-muted">Spend</div>
          <div className="text-subheading">{s.spend ? inr(s.spend) : '—'}</div>
        </div>
        <div>
          <div className="text-foreground-muted">Per enquiry</div>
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
  const headerLine = useHeaderLine('Marketing')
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
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={headerLine}
        title="Channel performance"
        subtitle="Enquiry volume, acquisition cost and booking conversion for every marketing channel, paid and organic."
        kpis={[
          {
            label: 'Enquiries',
            value: String(total.leads),
            note: range === 'month' ? 'Month to date' : 'Last seven weeks',
          },
          {
            label: 'Cost per enquiry',
            value: total.leads ? inrShort(Math.round(total.spend / total.leads)) : '0',
            note: `${inrShort(total.spend)} total spend`,
          },
          {
            label: 'Bookings',
            value: String(total.bookings),
            note: `${pct(total.bookings, total.leads, 1)}% conversion`,
          },
        ]}
        actions={
          <>
            <Button variant="primary" onClick={() => setAddSpend(true)}>
              <Plus size={14} className="mr-2" /> Add spend
            </Button>
            <Button onClick={() => setConnect(true)}>
              <Link2 size={14} className="mr-2" /> Connect channel
            </Button>
            <Button onClick={() => setCampaign(true)}>
              <Megaphone size={14} className="mr-2" /> Bulk send
            </Button>
            <Button onClick={() => setAssets(true)}>
              <ImageIcon size={14} className="mr-2" /> Creative assets
            </Button>
            <span className="inline-flex items-center gap-2 px-2 text-caption text-foreground-muted">
              <Calendar size={13} /> {fmtDay(from)} – {fmtDay(d.today)} {d.today.slice(0, 4)}
            </span>
          </>
        }
      />

      <div className="flex items-start gap-3 rounded-[16px] border border-line bg-surface/80 px-4 py-3 text-body">
        <span className="mt-[1px] flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-full bg-pale text-brand">
          <TrendingUp size={14} />
        </span>
        {best && worst ? (
          <p className="pt-[4px]">
            <strong className="font-semibold">
              {best.channel.name} is the most cost-effective paid channel{' '}
              {range === 'month' ? 'this month' : 'this quarter'}
            </strong>{' '}
            at {inr(best.perLead as number)} per enquiry, with {best.bookings} bookings.{' '}
            {worst.bookings > 0
              ? `${worst.channel.name} costs ${inr(Math.round(worst.spend / worst.bookings))} per booking.`
              : `${worst.channel.name} has spent ${inr(worst.spend)} without a booking yet.`}
          </p>
        ) : (
          <p className="pt-[4px]">
            Record channel spend to compare cost per enquiry and per booking.
          </p>
        )}
      </div>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5" aria-label="Channels">
        {stats.map((s) => (
          <ChannelCard key={s.channel.id} s={s} max={max} />
        ))}
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-heading">Return on spend</h2>
              <div className="text-caption text-foreground-muted">
                Cost per enquiry against site-visit rate, by paid channel
              </div>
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
                  {[
                    'Channel',
                    'Cost per enquiry',
                    'Visit rate',
                    'Cost per booking',
                    'Recommendation',
                  ].map((h) => (
                    <th key={h} className="border-b border-line px-2 py-2 font-medium">
                      {h}
                    </th>
                  ))}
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
                        {i < ranked.length / 2 && s.visitRate >= 15 ? 'Increase budget' : 'Review'}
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
              <h2 className="text-heading">Spend register</h2>
              <div className="text-caption text-foreground-muted">Recent marketing expenditure</div>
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
            <h2 className="text-heading">Recent enquiries</h2>
            <div className="text-caption text-foreground-muted">
              Latest enquiries with their source channel and stage
            </div>
          </div>
          <Link to="/crm/leads">
            <Button>View in Sales</Button>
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
                {['Enquiry', 'Source', 'Campaign', 'Received', 'Stage'].map((h) => (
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
          {duplicates.length} duplicate enquiries from a second channel were merged into the
          original record.
        </p>
      </Card>

      <ConnectChannelDrawer open={connect} onClose={() => setConnect(false)} />
      <AddSpendDrawer open={addSpend} onClose={() => setAddSpend(false)} />
      <AssetsDrawer open={assets} onClose={() => setAssets(false)} />
      <CampaignModal open={campaign} onClose={() => setCampaign(false)} />
    </div>
  )
}
