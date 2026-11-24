import { useMemo, useState, type ReactNode } from 'react'
import {
  Calendar,
  CalendarCheck,
  Image as ImageIcon,
  Link2,
  Megaphone,
  Plus,
  Users,
  Wallet,
} from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  Chip,
  PageHeader,
  PageLink,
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
import type { LeadStage } from '@shared/data/types'
import { fmtDay, fmtDayTime, inr, inrShort, pct } from '@shared/utils/format'
import { useHeaderLine } from '@shared/layout/useHeaderLine'
import { AddSpendDrawer, AssetsDrawer, CampaignModal, ConnectChannelDrawer } from './drawers'
import SpendFlow from './SpendFlow'

const STAGE_TONE: Record<LeadStage, BadgeTone> = {
  New: 'info',
  Contacted: 'neutral',
  'Visit booked': 'success',
  Visited: 'success',
  Booked: 'dark',
  Lost: 'danger',
}

/** Card header: title with a one-line description underneath, optional action on the right. */
function CardHead({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-heading">{title}</h2>
        <div className="mt-[3px] text-caption text-foreground-muted">{description}</div>
      </div>
      {action}
    </div>
  )
}

/** One row of the Channels list: name, type and cost per enquiry, a volume bar, bookings. */
function ChannelRow({ s, max }: { s: ChannelStat; max: number }) {
  return (
    <li className="flex items-center gap-3 border-b border-line py-[7px] last:border-b-0">
      <div className="min-w-0 flex-1">
        <div className="truncate text-subheading text-foreground-ink">{s.channel.name}</div>
        <div className="truncate text-caption text-foreground-muted">
          {s.channel.state} · {s.leads} enquiries
          {s.perLead ? ` · ${inr(s.perLead)} per enquiry` : ''}
        </div>
        <div
          className="mt-[5px] h-[4px] overflow-hidden rounded-full bg-neutral-soft"
          role="img"
          aria-label={`${s.channel.name}: ${s.leads} enquiries`}
        >
          <div
            className="h-full rounded-full bg-[linear-gradient(90deg,var(--color-brand),var(--color-chart-booked))]"
            style={{ width: `${max ? (s.leads / max) * 100 : 0}%` }}
          />
        </div>
      </div>
      <div className="shrink-0 text-right">
        <div className="text-subheading tabular-nums text-foreground-ink">{s.bookings}</div>
        <div className="text-tag font-normal text-foreground-muted">bookings</div>
      </div>
    </li>
  )
}

/** "a fifth of", "a third of"... for a cheap/expensive cost ratio in the headline. */
function fraction(r: number): string {
  if (r <= 0.22) return 'a fifth of'
  if (r <= 0.27) return 'a quarter of'
  if (r <= 0.36) return 'a third of'
  if (r <= 0.48) return 'less than half of'
  if (r <= 0.6) return 'about half of'
  return `${Math.round(r * 100)}% of`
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
  const period = `${fmtDay(from)} – ${fmtDay(d.today)}`
  const periodWord = range === 'month' ? 'this month' : 'over the last seven weeks'
  const channelName = useMemo(() => new Map(d.channels.map((c) => [c.id, c.name])), [d.channels])

  // headline: cheapest channel per enquiry against the biggest spender
  const paid = stats.filter((s) => s.spend > 0 && s.perLead)
  const cheapest = [...paid].sort((a, b) => (a.perLead as number) - (b.perLead as number))[0]
  const biggest = [...paid].sort((a, b) => b.spend - a.spend)[0]
  const compare = cheapest && biggest && cheapest !== biggest
  const title = compare
    ? `${cheapest.channel.name} costs ${fraction((cheapest.perLead as number) / (biggest.perLead as number))} ${biggest.channel.name} per enquiry`
    : 'Channel performance'
  const subtitle = compare
    ? `${total.leads} enquiries for ${inr(total.spend)} ${periodWord}. ${cheapest.channel.name} runs ${inr(cheapest.perLead as number)} per enquiry against ${biggest.channel.name} at ${inr(biggest.perLead as number)}.`
    : `${total.leads} enquiries for ${inr(total.spend)} ${periodWord}.`
  const wasted = stats
    .filter((s) => s.spend > 0 && s.bookings === 0)
    .reduce((a, s) => a + s.spend, 0)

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
        title={title}
        subtitle={subtitle}
        kpis={[
          {
            label: 'Enquiries',
            icon: Users,
            tone: 'var(--color-brand)',
            value: String(total.leads),
            note: range === 'month' ? 'All channels, month to date' : 'All channels, 7 weeks',
          },
          {
            label: 'Spend',
            icon: Wallet,
            tone: 'var(--color-chart-booked)',
            value: inrShort(total.spend),
            note: total.leads
              ? `${inr(Math.round(total.spend / total.leads))} per enquiry`
              : 'No enquiries yet',
          },
          {
            label: 'Bookings',
            icon: CalendarCheck,
            tone: 'var(--color-chart-open)',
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
              <Calendar size={13} /> {period} {d.today.slice(0, 4)}
            </span>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(300px,1fr)]">
        <Card className="flex flex-col">
          <CardHead
            title="Where the money goes, and what comes back"
            description={`Every rupee spent ${periodWord}, traced to whether the channel produced a booking`}
            action={
              <Segmented
                label="Range"
                value={range}
                onChange={setRange}
                options={[
                  { id: 'month', label: 'This month' },
                  { id: 'quarter', label: 'Quarter' },
                ]}
              />
            }
          />
          <div className="my-4 flex flex-1 items-center">
            <SpendFlow stats={stats} />
          </div>
          {total.spend > 0 && (
            <p className="mt-3 text-caption text-foreground-muted">
              <b className="font-semibold text-danger">
                {inr(wasted)} of {inr(total.spend)}, {pct(wasted, total.spend)}% of the spend, has
                produced no booking yet.
              </b>{' '}
              Band thickness is spend; hover a channel for its enquiries and bookings. Channels
              without spend, such as walk-ins and referrals, are left out.
            </p>
          )}
        </Card>

        <Card>
          <CardHead title="Channels" description={`${period} · enquiries and bookings`} />
          <section aria-label="Channels" className="mt-2">
            <ul className="flex flex-col">
              {stats.map((s) => (
                <ChannelRow key={s.channel.id} s={s} max={max} />
              ))}
            </ul>
          </section>
        </Card>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <Card padded={false} className="overflow-hidden">
          <div className="p-card pb-3">
            <CardHead
              title="Verdict by channel"
              description="Cost per booking where a booking exists"
            />
          </div>
          <div className="thin-scroll overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-body">
              <thead>
                <tr className="border-y border-line bg-canvas text-label text-foreground-muted">
                  <th className="px-card py-2 font-medium">Channel</th>
                  <th className="px-2 py-2 text-right font-medium">Per enquiry</th>
                  <th className="px-2 py-2 text-right font-medium">Visit rate</th>
                  <th className="px-2 py-2 text-right font-medium">Per booking</th>
                  <th className="px-card py-2 font-medium">Verdict</th>
                </tr>
              </thead>
              <tbody>
                {ranked.map((s, i) => {
                  const good = i < ranked.length / 2 && s.visitRate >= 15
                  return (
                    <tr key={s.channel.id} className="border-b border-line last:border-b-0">
                      <td className="px-card py-[10px] font-semibold">{s.channel.name}</td>
                      <td className="px-2 py-[10px] text-right">{inr(s.perLead ?? 0)}</td>
                      <td className="px-2 py-[10px] text-right">{s.visitRate}%</td>
                      <td className="px-2 py-[10px] text-right">
                        {s.perBooking ? inr(Math.round(s.perBooking)) : '—'}
                      </td>
                      <td className="px-card py-[10px]">
                        <Badge tone={good ? 'success' : 'danger'}>
                          {good ? 'Scale up' : 'Fix or cut'}
                        </Badge>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHead
            title="Spend log"
            description={`Money out ${periodWord}`}
            action={
              <Button className="h-[30px] px-[10px] text-caption" onClick={() => setAddSpend(true)}>
                <Plus size={12} className="mr-1" /> Add
              </Button>
            }
          />
          <div className="mt-3 flex flex-wrap gap-1">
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
          <ul className="mt-2 flex flex-col">
            {spendRows.map((s) => (
              <li
                key={s.id}
                className="flex items-center gap-3 border-b border-line py-[10px] last:border-b-0"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-subheading">{channelName.get(s.channelId)}</div>
                  <div className="truncate text-caption text-foreground-muted">
                    {fmtDay(s.date)} · {s.campaign}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-subheading tabular-nums">{inr(s.amount)}</div>
                  <div className="text-tag font-normal text-foreground-muted">{s.source}</div>
                </div>
              </li>
            ))}
            {spendRows.length === 0 && (
              <li className="py-4 text-body text-foreground-muted">No spend in this range.</li>
            )}
          </ul>
        </Card>
      </div>

      <Card>
        <CardHead
          title="Recent enquiries"
          description="Latest enquiries with their source channel and stage"
          action={<PageLink to="/crm/leads">Open leads</PageLink>}
        />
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
              <tr className="text-label text-foreground-muted">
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
        <p className="mt-3 text-caption text-foreground-muted">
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
