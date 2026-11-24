import { useMemo, useState } from 'react'
import { CircleCheck, Download, Plus, TrendingUp, Wallet } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  ChartTooltip,
  Drawer,
  FormField,
  Input,
  Modal,
  PageHeader,
  PageLink,
  Segmented,
  useChartHover,
  useToast,
} from '@shared/components'
import { cn } from '@shared/utils/cn'
import { addExpense, addInvestment, useDataset } from '@shared/data/store'
import {
  cashSummary,
  financeTotals,
  invoiceViews,
  monthlyCash,
  outflowByHead,
  profitAndLoss,
  type MonthlyCash,
} from '@shared/data/selectors'
import type { ExpenseHead, InvestmentKind } from '@shared/data/types'
import { fmtDay, inr, inrShort, pct, toCr } from '@shared/utils/format'
import { useHeaderLine } from '@shared/layout/useHeaderLine'

const HEADS: ExpenseHead[] = [
  'Construction',
  'Land & approvals',
  'Taxes paid',
  'Finance cost',
  'Brokerage',
  'Admin',
]
type Group = { label: string; investment: number; moneyIn: number; moneyOut: number; net: number }
function quarterly(months: readonly MonthlyCash[]): Group[] {
  const q = (key: string) => {
    const m = Number(key.slice(5))
    return m <= 6 ? 'Q1' : m <= 9 ? 'Q2' : 'Q3'
  }
  const out: Group[] = []
  months.forEach((m) => {
    const label = q(m.key)
    let g = out.find((x) => x.label === label)
    if (!g) {
      g = { label, investment: 0, moneyIn: 0, moneyOut: 0, net: 0 }
      out.push(g)
    }
    g.investment += m.investment
    g.moneyIn += m.moneyIn
    g.moneyOut += m.moneyOut
    g.net += m.net
  })
  return out
}

type BarKind = 'investment' | 'moneyIn' | 'moneyOut'
const BAR_LABEL: Record<BarKind, string> = {
  investment: 'Investment',
  moneyIn: 'Money in',
  moneyOut: 'Money out',
}
const BAR_FILL: Record<BarKind, string> = {
  investment: 'var(--color-brand)',
  moneyIn: 'var(--color-mint)',
  moneyOut: 'var(--color-peach)',
}

function CashChart({ groups }: { groups: readonly Group[] }) {
  const { ref, hover, bind, clear } = useChartHover<{ i: number; kind: BarKind }>()
  const W = 860
  const H = 320
  const mid = 150
  const maxUp = Math.max(1, ...groups.map((g) => Math.max(g.investment, g.moneyIn)))
  const maxDown = Math.max(1, ...groups.map((g) => g.moneyOut))
  const up = (v: number) => (v / maxUp) * (mid - 30)
  const down = (v: number) => (v / maxDown) * (H - mid - 60)
  const slot = (W - 20) / groups.length
  const bw = Math.min(26, slot / 4)
  const isHot = (i: number, kind: BarKind) => hover?.item.i === i && hover.item.kind === kind
  const mark = (i: number, kind: BarKind, origin: string) => ({
    className: cn(
      'chart-mark cursor-default',
      isHot(i, kind) && 'is-hot',
      hover && !isHot(i, kind) && 'is-dim',
    ),
    style: {
      transformBox: 'fill-box' as const,
      transformOrigin: origin,
      transform: isHot(i, kind) ? 'scale(1.12)' : undefined,
    },
    ...bind({ i, kind }),
  })
  const tip = hover ? groups[hover.item.i] : null
  return (
    <div ref={ref} className="relative w-full" onMouseLeave={clear}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Monthly cash flow"
        className="w-full overflow-visible"
      >
        <line x1="10" x2={W - 10} y1={mid} y2={mid} stroke="var(--color-line-input)" />
        {groups.map((g, i) => {
          const cx = 10 + slot * i + slot / 2
          return (
            <g key={g.label}>
              {g.investment > 0 && (
                <>
                  <rect
                    x={cx - bw - 2}
                    y={mid - up(g.investment)}
                    width={bw}
                    height={up(g.investment)}
                    fill={BAR_FILL.investment}
                    rx="2"
                    {...mark(i, 'investment', '50% 100%')}
                  />
                  <text
                    x={cx - bw / 2 - 2}
                    y={mid - up(g.investment) - 5}
                    fontSize="10"
                    textAnchor="middle"
                    fill="var(--color-foreground-body)"
                  >
                    {toCr(g.investment, 1)}
                  </text>
                </>
              )}
              <rect
                x={cx + 2}
                y={mid - up(g.moneyIn)}
                width={bw}
                height={up(g.moneyIn)}
                fill={BAR_FILL.moneyIn}
                rx="2"
                {...mark(i, 'moneyIn', '50% 100%')}
              />
              <text
                x={cx + 2 + bw / 2}
                y={mid - up(g.moneyIn) - 5}
                fontSize="10"
                textAnchor="middle"
                fill="var(--color-foreground-body)"
              >
                {toCr(g.moneyIn, 1)}
              </text>
              <rect
                x={cx - bw / 2}
                y={mid}
                width={bw}
                height={down(g.moneyOut)}
                fill={BAR_FILL.moneyOut}
                rx="2"
                {...mark(i, 'moneyOut', '50% 0%')}
              />
              <text
                x={cx}
                y={mid + down(g.moneyOut) + 13}
                fontSize="10"
                textAnchor="middle"
                fill="var(--color-foreground-body)"
              >
                {toCr(g.moneyOut, 1)}
              </text>
              <text
                x={cx}
                y={H - 22}
                fontSize="11"
                fontWeight="600"
                textAnchor="middle"
                fill="var(--color-foreground-ink)"
              >
                {g.label}
              </text>
              <text
                x={cx}
                y={H - 6}
                fontSize="11"
                fontWeight="600"
                textAnchor="middle"
                fill={g.net >= 0 ? 'var(--color-success)' : 'var(--color-danger)'}
              >
                {g.net >= 0 ? '+' : '−'}
                {toCr(Math.abs(g.net))}
              </text>
            </g>
          )
        })}
      </svg>
      {hover && tip && (
        <ChartTooltip
          x={hover.x}
          y={hover.y}
          title={`${BAR_LABEL[hover.item.kind]} · ${tip.label}`}
          color={BAR_FILL[hover.item.kind]}
          rows={[
            ['Amount', inrShort(tip[hover.item.kind])],
            ['Net for the period', `${tip.net >= 0 ? '+' : '−'}${inrShort(Math.abs(tip.net))}`],
          ]}
        />
      )}
    </div>
  )
}

function Waterfall({
  rows,
}: {
  rows: { label: string; value: number; kind: 'total' | 'cost' | 'subtotal' | 'profit' }[]
}) {
  const W = 1200
  const H = 240
  const base = 30
  const max = Math.max(...rows.map((r) => Math.abs(r.value)), 1)
  const slot = (W - 20) / rows.length
  const color = {
    total: 'var(--color-brand)',
    cost: 'var(--color-peach)',
    subtotal: 'var(--color-navy)',
    profit: 'var(--color-mint)',
  }
  return (
    <svg
      viewBox={`0 0 ${W} ${H + base}`}
      role="img"
      aria-label="Profit and loss waterfall"
      className="w-full max-h-[340px]"
    >
      <line x1="10" x2={W - 10} y1={H} y2={H} stroke="var(--color-line-input)" />
      {rows.map((r, i) => {
        const h = Math.max(3, (Math.abs(r.value) / max) * (H - 50))
        const w = Math.min(slot * 0.5, 72)
        const x = 10 + slot * i + (slot - w) / 2
        const y = r.kind === 'cost' ? H - h : H - h
        return (
          <g key={r.label}>
            <rect x={x} y={y} width={w} height={h} rx="2" fill={color[r.kind]} />
            <text
              x={x + w / 2}
              y={y - 6}
              fontSize="10"
              fontWeight="600"
              textAnchor="middle"
              fill="var(--color-foreground-ink)"
            >
              {r.value < 0 ? '−' : ''}₹{toCr(Math.abs(r.value))} Cr
            </text>
            <text
              x={x + w / 2}
              y={H + 18}
              fontSize="11"
              textAnchor="middle"
              fill="var(--color-foreground-body)"
            >
              {r.label}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

export default function CashFlowPage() {
  const d = useDataset()
  const headerLine = useHeaderLine('Finance')
  const toast = useToast()
  const cash = useMemo(() => cashSummary(d), [d])
  const months = useMemo(() => monthlyCash(d), [d])
  const outflow = useMemo(() => outflowByHead(d), [d])
  const pnl = useMemo(() => profitAndLoss(d), [d])
  const views = useMemo(() => invoiceViews(d), [d])
  const fin = useMemo(() => financeTotals(views), [views])
  const openDemands = useMemo(
    () =>
      views
        .filter((v) => v.balance > 0)
        .sort((a, b) => a.dueOn.localeCompare(b.dueOn))
        .slice(0, 8),
    [views],
  )
  const [mode, setMode] = useState<'monthly' | 'quarterly'>('monthly')
  const [expOpen, setExpOpen] = useState(false)
  const [invOpen, setInvOpen] = useState(false)
  const [stmt, setStmt] = useState(false)

  const groups: Group[] = mode === 'monthly' ? months : quarterly(months)
  const outTotal = outflow.reduce((s, r) => s + r.amount, 0)

  const [head, setHead] = useState<ExpenseHead>('Construction')
  const [expAmount, setExpAmount] = useState('')
  const [expDate, setExpDate] = useState(d.today)
  const [expNote, setExpNote] = useState('')
  const [kind, setKind] = useState<InvestmentKind>('Equity')
  const [invAmount, setInvAmount] = useState('')
  const [invDate, setInvDate] = useState(d.today)
  const [invNote, setInvNote] = useState('')

  const rows = [
    { label: 'Revenue', value: pnl.revenue, kind: 'total' as const },
    { label: 'Construction', value: -pnl.construction, kind: 'cost' as const },
    { label: 'Gross profit', value: pnl.grossProfit, kind: 'subtotal' as const },
    { label: 'Marketing', value: -pnl.marketing, kind: 'cost' as const },
    { label: 'Brokerage', value: -pnl.brokerage, kind: 'cost' as const },
    { label: 'Admin', value: -pnl.admin, kind: 'cost' as const },
    { label: 'Finance cost', value: -pnl.financeCost, kind: 'cost' as const },
    { label: 'Net profit', value: pnl.netProfit, kind: 'profit' as const },
  ]

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={headerLine}
        title={`${inrShort(pnl.netProfit)} of net profit on ${inrShort(pnl.revenue)} of revenue`}
        subtitle={`${inrShort(fin.received)} collected of ${inrShort(fin.invoiced)} invoiced. ${inrShort(cash.cashInHand)} sits in hand across equity, loan and collections.`}
        kpis={[
          {
            label: 'Collected',
            icon: CircleCheck,
            tone: 'var(--color-chart-open)',
            value: `${pct(fin.received, fin.invoiced)}%`,
            note: `${inrShort(fin.received, 1)} of ${inrShort(fin.invoiced, 1)}`,
          },
          {
            label: 'Cash in hand',
            icon: Wallet,
            tone: 'var(--color-brand)',
            value: inrShort(cash.cashInHand, 1),
            note: 'As of 19 Nov 2026',
          },
          {
            label: 'Net margin',
            icon: TrendingUp,
            tone: 'var(--color-chart-booked)',
            value: `${pct(pnl.netProfit, pnl.revenue)}%`,
            note: 'FY 2026-27 to date',
          },
        ]}
        actions={
          <>
            <Button variant="primary" onClick={() => setInvOpen(true)}>
              <Plus size={13} className="mr-2" /> Record investment
            </Button>
            <Button onClick={() => setExpOpen(true)}>
              <Plus size={13} className="mr-2" /> Record expense
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(300px,1fr)]">
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-heading">Monthly cash flow</h2>
              <div className="mt-[3px] text-caption text-foreground-muted">₹ Cr · FY 2026-27</div>
            </div>
            <Segmented
              label="Period"
              value={mode}
              onChange={setMode}
              options={[
                { id: 'monthly', label: 'Monthly' },
                { id: 'quarterly', label: 'Quarterly' },
              ]}
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-4 text-caption text-foreground-muted">
            <span className="flex items-center gap-2">
              <span className="h-[9px] w-[9px] rounded-full bg-brand" />
              Investment
            </span>
            <span className="flex items-center gap-2">
              <span className="h-[9px] w-[9px] rounded-full bg-mint" />
              Money in
            </span>
            <span className="flex items-center gap-2">
              <span className="h-[9px] w-[9px] rounded-full bg-peach" />
              Money out
            </span>
            <span>net under each period</span>
          </div>
          <CashChart groups={groups} />
          <p className="mt-2 text-caption text-foreground-muted">
            Collections {inrShort(cash.inflow)} against {inrShort(cash.outflow)} out, project to
            date.
          </p>
        </Card>

        <Card className="flex flex-col bg-[linear-gradient(150deg,color-mix(in_srgb,var(--color-brand)_12%,transparent),transparent_60%)]">
          <h2 className="text-heading">Profit & loss</h2>
          <div className="mt-[3px] text-caption text-foreground-muted">FY 2026-27 to date</div>
          <div className="mt-5 flex flex-col gap-4">
            {(
              [
                ['Revenue', pnl.revenue, 'var(--color-chart-booked)'],
                ['Gross profit', pnl.grossProfit, 'var(--color-brand)'],
                ['Net profit', pnl.netProfit, 'var(--color-chart-open)'],
              ] as const
            ).map(([label, value, color]) => (
              <div key={label}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-body text-foreground-body">{label}</span>
                  <span className="text-figure tabular-nums text-foreground-ink">
                    {inrShort(value)}
                  </span>
                </div>
                <div className="mt-[6px] h-[8px] overflow-hidden rounded-full bg-neutral-soft">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(0, (value / Math.max(1, pnl.revenue)) * 100)}%`,
                      background: color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-auto border-t border-line pt-3 text-caption text-foreground-muted">
            Cash in hand{' '}
            <b className="font-semibold text-foreground-ink">{inrShort(cash.cashInHand)}</b>:{' '}
            {inrShort(cash.invested)} invested plus {inrShort(cash.inflow)} in, less{' '}
            {inrShort(cash.outflow)} out. A further{' '}
            <b className="font-semibold text-foreground-ink">{inrShort(cash.expected)}</b> is
            receivable on open invoices.
          </p>
        </Card>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="text-heading">Where the money went</h2>
          <div className="mt-[3px] text-caption text-foreground-muted">
            {inrShort(outTotal)} out, FY to date
          </div>
          <ul className="mt-2 flex flex-col">
            {outflow.map((r) => (
              <li
                key={r.head}
                className="flex items-center gap-3 border-b border-line py-[10px] last:border-b-0"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-subheading">{r.head}</div>
                  <div className="mt-[6px] h-[6px] overflow-hidden rounded-full bg-neutral-soft">
                    <div
                      className="h-full rounded-full bg-[linear-gradient(90deg,var(--color-brand),var(--color-chart-booked))]"
                      style={{
                        width: `${(r.amount / Math.max(1, outflow[0]?.amount ?? 1)) * 100}%`,
                      }}
                    />
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-subheading tabular-nums">{inrShort(r.amount)}</div>
                  <div className="text-tag font-normal text-foreground-muted">
                    {pct(r.amount, outTotal)}%
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card padded={false} className="overflow-hidden">
          <div className="flex items-start justify-between gap-3 p-card pb-3">
            <div>
              <h2 className="text-heading">Open demands</h2>
              <div className="mt-[3px] text-caption text-foreground-muted">
                {fin.openCount} open · {inrShort(fin.pending)} outstanding
              </div>
            </div>
            <PageLink to="/finance/invoices">Open invoices</PageLink>
          </div>
          <div className="thin-scroll overflow-x-auto">
            <table className="w-full min-w-[460px] text-left text-body">
              <thead>
                <tr className="border-y border-line bg-canvas text-label text-foreground-muted">
                  <th className="px-card py-2 font-medium">Buyer</th>
                  <th className="px-2 py-2 font-medium">Unit</th>
                  <th className="px-2 py-2 text-right font-medium">Balance</th>
                  <th className="px-2 py-2 font-medium">Due</th>
                  <th className="px-card py-2 font-medium">State</th>
                </tr>
              </thead>
              <tbody>
                {openDemands.map((v) => (
                  <tr key={v.id} className="border-b border-line last:border-b-0">
                    <td className="px-card py-[10px] font-semibold">{v.buyer}</td>
                    <td className="px-2 py-[10px] text-foreground-muted">{v.unit}</td>
                    <td className="px-2 py-[10px] text-right tabular-nums">{inr(v.balance)}</td>
                    <td className="px-2 py-[10px] text-foreground-muted">{fmtDay(v.dueOn)}</td>
                    <td className="px-card py-[10px]">
                      <Badge
                        tone={
                          v.status === 'Overdue'
                            ? 'danger'
                            : v.status === 'Partly paid'
                              ? 'warning'
                              : 'neutral'
                        }
                      >
                        {v.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card>
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-heading">Profit & loss statement</h2>
            <div className="mt-[3px] text-caption text-foreground-muted">FY 2026-27 to date</div>
          </div>
          <Button onClick={() => setStmt(true)}>
            <Download size={13} className="mr-2" /> Statement
          </Button>
        </div>
        <Waterfall rows={rows} />
        <p className="mt-2 text-caption text-foreground-muted">
          Built from invoices, payments and expense entries. Revenue is recognised from milestone
          invoices. Marketing comes from the Marketing spend log. No GST filing here.
        </p>
      </Card>

      <Drawer
        open={expOpen}
        onClose={() => setExpOpen(false)}
        title="Add expense"
        subtitle="An outflow entry (not a vendor invoice)."
        footer={
          <>
            <Button onClick={() => setExpOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={Number(expAmount) <= 0}
              onClick={() => {
                addExpense({ date: expDate, head, amount: Number(expAmount), note: expNote })
                toast(`${inr(Number(expAmount))} expense added`)
                setExpAmount('')
                setExpNote('')
                setExpOpen(false)
              }}
            >
              Add expense
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <FormField label="Head">
            <select
              aria-label="Head"
              value={head}
              onChange={(e) => setHead(e.target.value as ExpenseHead)}
              className="h-[38px] w-full rounded-control border border-line-input bg-surface px-3 text-input"
            >
              {HEADS.map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Amount (₹)" required>
            <Input
              type="number"
              min={0}
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
            />
          </FormField>
          <FormField label="Date">
            <Input type="date" value={expDate} onChange={(e) => setExpDate(e.target.value)} />
          </FormField>
          <FormField label="Note">
            <Input value={expNote} onChange={(e) => setExpNote(e.target.value)} />
          </FormField>
        </div>
      </Drawer>

      <Drawer
        open={invOpen}
        onClose={() => setInvOpen(false)}
        title="Add investment"
        subtitle="Equity put in or loan drawn for the project."
        footer={
          <>
            <Button onClick={() => setInvOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={Number(invAmount) <= 0}
              onClick={() => {
                addInvestment({ date: invDate, kind, amount: Number(invAmount), note: invNote })
                toast(`${inr(Number(invAmount))} ${kind.toLowerCase()} added`)
                setInvAmount('')
                setInvNote('')
                setInvOpen(false)
              }}
            >
              Add investment
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <FormField label="Type">
            <select
              aria-label="Type"
              value={kind}
              onChange={(e) => setKind(e.target.value as InvestmentKind)}
              className="h-[38px] w-full rounded-control border border-line-input bg-surface px-3 text-input"
            >
              <option>Equity</option>
              <option>Loan</option>
            </select>
          </FormField>
          <FormField label="Amount (₹)" required>
            <Input
              type="number"
              min={0}
              value={invAmount}
              onChange={(e) => setInvAmount(e.target.value)}
            />
          </FormField>
          <FormField label="Date">
            <Input type="date" value={invDate} onChange={(e) => setInvDate(e.target.value)} />
          </FormField>
          <FormField label="Note">
            <Input value={invNote} onChange={(e) => setInvNote(e.target.value)} />
          </FormField>
        </div>
      </Drawer>

      <Modal
        open={stmt}
        onClose={() => setStmt(false)}
        title="Profit & loss statement"
        subtitle="FY 2026-27 to date"
        footer={<Button onClick={() => window.print()}>Print</Button>}
      >
        <table className="w-full text-body">
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-b border-line">
                <td className="py-2">{r.label}</td>
                <td className="py-2 text-right font-semibold">{inr(r.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-3">
          <Badge tone="info">Net margin {pct(pnl.netProfit, pnl.revenue, 1)}%</Badge>
        </div>
      </Modal>
    </div>
  )
}
