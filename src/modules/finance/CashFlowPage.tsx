import { useMemo, useState } from 'react'
import { Download, Plus } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  Drawer,
  FormField,
  Input,
  Modal,
  PageHeader,
  Segmented,
  StackedBar,
  useToast,
} from '@shared/components'
import { addExpense, addInvestment, useDataset } from '@shared/data/store'
import {
  cashSummary,
  monthlyCash,
  outflowByHead,
  profitAndLoss,
  type MonthlyCash,
} from '@shared/data/selectors'
import type { ExpenseHead, InvestmentKind } from '@shared/data/types'
import { inr, inrShort, pct, toCr } from '@shared/utils/format'
import { useHeaderLine } from '@shared/layout/useHeaderLine'

const HEADS: ExpenseHead[] = [
  'Construction',
  'Land & approvals',
  'Taxes paid',
  'Finance cost',
  'Brokerage',
  'Admin',
]
const HEAD_COLOR = [
  'bg-peach',
  'bg-[#f9cfa8]',
  'bg-[#fbe0c4]',
  'bg-lavender',
  'bg-teal',
  'bg-grid-off',
]

const Strip = ({
  label,
  value,
  note,
  dark,
}: {
  label: string
  value: string
  note: string
  dark?: boolean
}) => (
  <div
    className={`rounded-card border p-4 ${dark ? 'panel-dark border-transparent' : 'border-line bg-surface'}`}
  >
    <div
      className={`text-eyebrow uppercase ${dark ? 'text-navy-ink/60' : 'text-foreground-muted'}`}
    >
      {label}
    </div>
    <div className="mt-1 text-[26px] leading-[32px] font-semibold">{value}</div>
    <div className={`text-caption ${dark ? 'text-navy-ink/70' : 'text-foreground-muted'}`}>
      {note}
    </div>
  </div>
)
const Op = ({ children }: { children: string }) => (
  <span className="hidden items-center justify-center text-[20px] text-foreground-muted lg:flex">
    {children}
  </span>
)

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

function CashChart({ groups }: { groups: readonly Group[] }) {
  const W = 860
  const H = 320
  const mid = 150
  const maxUp = Math.max(1, ...groups.map((g) => Math.max(g.investment, g.moneyIn)))
  const maxDown = Math.max(1, ...groups.map((g) => g.moneyOut))
  const up = (v: number) => (v / maxUp) * (mid - 30)
  const down = (v: number) => (v / maxDown) * (H - mid - 60)
  const slot = (W - 20) / groups.length
  const bw = Math.min(26, slot / 4)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Monthly cash flow" className="w-full">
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
                  fill="var(--color-brand)"
                  rx="2"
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
              fill="var(--color-mint)"
              rx="2"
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
              fill="var(--color-peach)"
              rx="2"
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
        title="Cash flow & P&L"
        subtitle="Capital invested, collections received and project expenditure, with the profit and loss position for the financial year to date."
        kpis={[
          {
            label: 'Revenue recognised',
            value: inrShort(pnl.revenue, 1),
            note: 'Invoiced to buyers',
          },
          {
            label: 'Net profit',
            value: inrShort(pnl.netProfit, 1),
            note: 'After all project costs',
          },
          {
            label: 'Net margin',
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

      <div className="grid gap-3 lg:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]">
        <Strip
          label="Invested"
          value={inrShort(cash.invested)}
          note={`Equity ${inrShort(cash.equity)} · loan ${inrShort(cash.loan)}`}
        />
        <Op>+</Op>
        <Strip label="Collections" value={inrShort(cash.inflow)} note="Received from buyers" />
        <Op>−</Op>
        <Strip
          label="Expenditure"
          value={inrShort(cash.outflow)}
          note="Construction, land and overheads"
        />
        <Op>=</Op>
        <Strip
          dark
          label="Cash position"
          value={inrShort(cash.cashInHand)}
          note="As of 19 Nov 2026"
        />
      </div>
      <p className="text-body text-foreground-muted">
        Receivable against open invoices:{' '}
        <strong className="text-foreground-ink">{inrShort(cash.expected)}</strong>, which would
        bring the cash position to{' '}
        <strong className="text-foreground-ink">{inrShort(cash.cashInHand + cash.expected)}</strong>
        .
      </p>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-eyebrow uppercase text-foreground-muted">
                Monthly cash flow · FY 2026-27
              </div>
              <h2 className="text-heading">Inflows and outflows by month</h2>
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
            <span>₹ Cr · net under each period</span>
          </div>
          <CashChart groups={groups} />
        </Card>

        <Card>
          <div className="text-eyebrow uppercase text-foreground-muted">Project to date</div>
          <h2 className="text-heading">Expenditure by cost head</h2>
          <StackedBar
            className="mt-4"
            segments={outflow.map((r, i) => ({
              value: r.amount,
              className: HEAD_COLOR[i % HEAD_COLOR.length],
              label: r.head,
            }))}
          />
          <ul className="mt-4 flex flex-col gap-2">
            {outflow.map((r, i) => (
              <li
                key={r.head}
                className="grid grid-cols-[12px_1fr_44px_80px] items-center gap-2 text-body"
              >
                <span
                  className={`h-[9px] w-[9px] rounded-full ${HEAD_COLOR[i % HEAD_COLOR.length]}`}
                />
                <span>{r.head}</span>
                <span className="text-right text-foreground-muted">{pct(r.amount, outTotal)}%</span>
                <span className="text-right font-semibold">{inrShort(r.amount)}</span>
              </li>
            ))}
          </ul>
          <hr className="my-3 border-line" />
          <div className="flex justify-between text-subheading">
            <span>Total out, FY to date</span>
            <span>{inrShort(outTotal)}</span>
          </div>
        </Card>
      </div>

      <Card>
        <div className="flex items-start justify-between">
          <div>
            <div className="text-eyebrow uppercase text-foreground-muted">
              Profit & loss · FY 2026-27 to date
            </div>
            <h2 className="text-heading">Profit & loss statement</h2>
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
