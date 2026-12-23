import { useState } from 'react'
import { Download, Plus } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  ChartTooltip,
  Drawer,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  Segmented,
  StackedBar,
  useChartHover,
  useToast,
} from '@shared/components'
import ExportButton from '@shared/export/ExportButton'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { barLabel, chartMax } from './cashChartScale'
import { fmtDayYear, inr, inrShort, pct, toCr, todayIso } from '@shared/utils/format'
import {
  createCompletion,
  createExpense,
  createInvestment,
  loadBankAccounts,
  loadCashFlow,
  loadHeads,
  loadProfitLoss,
  type Granularity,
  type ProfitLoss,
} from './api'
import { useFinance } from './useFinance'
import { useAttemptKey } from './useAttemptKey'

const HEAD_COLOR = [
  'bg-peach',
  'bg-[#f9cfa8]',
  'bg-[#fbe0c4]',
  'bg-lavender',
  'bg-teal',
  'bg-grid-off',
]
const SELECT = 'h-[38px] w-full rounded-control border border-line-input bg-surface px-3 text-input'
const today = todayIso
const isAmount = (text: string) => /^\d+(\.\d{1,2})?$/.test(text.trim()) && Number(text) > 0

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
    className={`rounded-card border p-4 ${dark ? 'border-navy bg-navy text-white' : 'border-line bg-surface'}`}
  >
    <div className={`text-eyebrow uppercase ${dark ? 'text-white/60' : 'text-foreground-muted'}`}>
      {label}
    </div>
    <div className="mt-1 text-[26px] leading-[32px] font-semibold">{value}</div>
    <div className={`text-caption ${dark ? 'text-white/70' : 'text-foreground-muted'}`}>{note}</div>
  </div>
)
const Op = ({ children }: { children: string }) => (
  <span className="hidden items-center justify-center text-[20px] text-foreground-muted lg:flex">
    {children}
  </span>
)

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** `2026-11` becomes Nov; `2026-Q3` stays Q3. */
const periodLabel = (period: string): string =>
  period.includes('Q')
    ? period.slice(period.indexOf('Q'))
    : (MONTHS[Number(period.slice(5, 7)) - 1] ?? period)

const cr = (n: number): string => `₹${toCr(n)} Cr`

type Group = { label: string; investment: number; moneyIn: number; moneyOut: number; net: number }

function CashChart({ groups }: { groups: readonly Group[] }) {
  const W = 640
  const H = 320
  const mid = 150
  // One scale for both sides, so money in and money out can be compared by eye.
  const perRupee = Math.min(mid - 30, H - mid - 60) / chartMax(groups)
  const up = (v: number) => v * perRupee
  const down = (v: number) => v * perRupee
  const slot = (W - 20) / Math.max(1, groups.length)
  const bw = Math.min(26, slot / 4)
  const { ref, hover, bind, clear } = useChartHover<number>(96)
  const tip = hover ? groups[hover.item] : undefined
  return (
    <div ref={ref} className="relative" onMouseLeave={clear}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Monthly cash flow" className="w-full">
        <line x1="10" x2={W - 10} y1={mid} y2={mid} stroke="var(--color-line-input)" />
        {groups.map((g, i) => {
          const cx = 10 + slot * i + slot / 2
          return (
            <g key={g.label + i} {...bind(i)}>
              {/* the whole column answers to the pointer, not just the bars */}
              <rect x={10 + slot * i} y={0} width={slot} height={H} fill="transparent" />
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
                    {barLabel(g.investment)}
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
                {barLabel(g.moneyIn)}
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
                {barLabel(g.moneyOut)}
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
          title={tip.label}
          rows={[
            ...(tip.investment > 0 ? ([['Investment', cr(tip.investment)]] as const) : []),
            ['Money in', cr(tip.moneyIn)],
            ['Money out', cr(tip.moneyOut)],
            ['Net', `${tip.net < 0 ? '−' : ''}${cr(Math.abs(tip.net))}`],
          ]}
        />
      )}
    </div>
  )
}

type Step = { label: string; value: number; kind: 'total' | 'cost' | 'subtotal' | 'profit' }

function Waterfall({ rows }: { rows: Step[] }) {
  const W = 640
  const H = 260
  const base = 30
  const max = Math.max(...rows.map((r) => Math.abs(r.value)), 1)
  const slot = (W - 20) / Math.max(1, rows.length)
  const color = {
    total: 'var(--color-brand)',
    cost: 'var(--color-peach)',
    subtotal: 'var(--color-navy)',
    profit: 'var(--color-mint)',
  }
  const { ref, hover, bind, clear } = useChartHover<number>(96)
  const tip = hover ? rows[hover.item] : undefined
  return (
    <div ref={ref} className="relative" onMouseLeave={clear}>
      <svg
        viewBox={`0 0 ${W} ${H + base}`}
        role="img"
        aria-label="Profit and loss waterfall"
        className="w-full"
      >
        <line x1="10" x2={W - 10} y1={H} y2={H} stroke="var(--color-line-input)" />
        {rows.map((r, i) => {
          const h = Math.max(3, (Math.abs(r.value) / max) * (H - 50))
          const x = 10 + slot * i + slot * 0.18
          const w = slot * 0.64
          const y = H - h
          return (
            <g key={r.label + i} {...bind(i)}>
              <rect x={10 + slot * i} y={0} width={slot} height={H} fill="transparent" />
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
      {hover && tip && (
        <ChartTooltip
          x={hover.x}
          y={hover.y}
          title={tip.label}
          color={color[tip.kind]}
          rows={[
            [
              tip.value < 0 ? 'Money out' : 'Amount',
              `${tip.value < 0 ? '−' : ''}${cr(Math.abs(tip.value))}`,
            ],
          ]}
        />
      )}
    </div>
  )
}

/** The server's waterfall as bars: costs are shown as money out (negative), the rest as they are. */
function steps(p: ProfitLoss): Step[] {
  return p.steps.map((s) => ({
    label: s.label,
    value: s.kind === 'cost' ? -Math.abs(s.amount) : s.amount,
    kind: s.kind === 'cost' ? 'cost' : s.kind === 'profit' ? 'profit' : 'total',
  }))
}

type Panel = 'expense' | 'investment' | 'progress' | null

export default function CashFlowPage() {
  const { projectId } = useFinance()
  const toast = useToast()
  const canSpend = useCan('finance:expenses')
  const canManage = useCan('finance:manage')
  const [mode, setMode] = useState<Granularity>('month')
  const [rev, setRev] = useState(0)
  const [panel, setPanel] = useState<Panel>(null)
  const [stmt, setStmt] = useState(false)
  const cash = useAsync(`cash:${projectId}:${mode}:${rev}`, () => loadCashFlow(projectId, mode))
  const pnl = useAsync(`pnl:${projectId}:${rev}`, () => loadProfitLoss(projectId))

  const changed = (message: string) => {
    toast(message)
    setRev((n) => n + 1)
  }
  const header = (
    <PageHeader
      eyebrow="Finance"
      title="Cash flow & P&L"
      subtitle="How much went in, what is coming in, what has gone out, and the profit it all adds up to."
      actions={
        <>
          <ExportButton
            filename="cash-flow"
            disabled={!cash.data || cash.data.series.length === 0}
            rows={() => cash.data?.series ?? []}
            columns={[
              { header: 'Period', value: (s) => periodLabel(s.period) },
              { header: 'Investment', value: (s) => s.invested },
              { header: 'Money in', value: (s) => s.inflow },
              { header: 'Money out', value: (s) => s.outflow },
              { header: 'Net', value: (s) => s.net },
            ]}
          />
          {canManage && <Button onClick={() => setPanel('progress')}>Construction progress</Button>}
          {canSpend && (
            <>
              <Button onClick={() => setPanel('expense')}>
                <Plus size={13} className="mr-2" /> Add expense
              </Button>
              <Button variant="primary" onClick={() => setPanel('investment')}>
                <Plus size={13} className="mr-2" /> Add investment
              </Button>
            </>
          )}
        </>
      }
    />
  )

  const c = cash.data
  const p = pnl.data
  if (cash.error || pnl.error) {
    return (
      <div className="flex flex-col gap-4">
        {header}
        <EmptyState
          title="Could not load the report"
          description={errorMessage(cash.error ?? pnl.error)}
        />
      </div>
    )
  }

  const groups: Group[] = (c?.series ?? []).map((s) => ({
    label: periodLabel(s.period),
    investment: s.invested,
    moneyIn: s.inflow,
    moneyOut: s.outflow,
    net: s.net,
  }))
  const rows = p ? steps(p) : []

  return (
    <div className="flex flex-col gap-4">
      {header}

      {!c ? (
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading the report…
          </p>
        </Card>
      ) : (
        <>
          <div className="grid gap-3 lg:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]">
            <Strip
              label="Invested"
              value={inrShort(c.invested)}
              note={`Equity ${inrShort(c.equity)} · loan ${inrShort(c.loans)}`}
            />
            <Op>+</Op>
            <Strip label="Inflow" value={inrShort(c.inflow)} note="Collections from buyers" />
            <Op>−</Op>
            <Strip
              label="Outflow"
              value={inrShort(c.outflow)}
              note="Construction, land, overheads"
            />
            <Op>=</Op>
            <Strip
              dark
              label="Cash in hand"
              value={inrShort(c.cashInHand)}
              note={`As of ${fmtDayYear(lastDay(c.to))}`}
            />
          </div>
          <p className="text-body text-foreground-muted">
            Still to come in:{' '}
            <strong className="text-foreground-ink">{inrShort(c.expected)}</strong> from open
            invoices, which would take cash to{' '}
            <strong className="text-foreground-ink">{inrShort(c.cashInHand + c.expected)}</strong>.
          </p>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
            <Card>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-eyebrow uppercase text-foreground-muted">
                    Cash flow · from {fmtDayYear(c.from)}
                  </div>
                  <h2 className="text-heading">Money in above the line, money out below</h2>
                </div>
                <Segmented
                  label="Period"
                  value={mode}
                  onChange={setMode}
                  options={[
                    { id: 'month', label: 'Monthly' },
                    { id: 'quarter', label: 'Quarterly' },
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
              <div className="text-eyebrow uppercase text-foreground-muted">Inflow by source</div>
              <h2 className="text-heading">Where the money came from</h2>
              <StackedBar
                className="mt-4"
                segments={c.bySource.map((r, i) => ({
                  value: r.amount,
                  className: HEAD_COLOR[i % HEAD_COLOR.length],
                  label: r.head,
                }))}
              />
              <ul aria-label="Inflow by source" className="mt-4 flex flex-col gap-2">
                {c.bySource.map((r, i) => (
                  <li
                    key={r.head}
                    className="grid grid-cols-[12px_1fr_44px_80px] items-center gap-2 text-body"
                  >
                    <span
                      className={`h-[9px] w-[9px] rounded-full ${HEAD_COLOR[i % HEAD_COLOR.length]}`}
                    />
                    <span>{r.head}</span>
                    <span className="text-right text-foreground-muted">
                      {pct(r.amount, c.inflow)}%
                    </span>
                    <span className="text-right font-semibold">{inrShort(r.amount)}</span>
                  </li>
                ))}
                {c.bySource.length === 0 && (
                  <li className="text-body text-foreground-muted">No money received yet.</li>
                )}
              </ul>
              <hr className="my-3 border-line" />
              <div className="flex justify-between text-subheading">
                <span>Total in</span>
                <span>{inrShort(c.inflow)}</span>
              </div>
            </Card>

            <Card>
              <div className="text-eyebrow uppercase text-foreground-muted">Outflow by head</div>
              <h2 className="text-heading">Where the money went</h2>
              <StackedBar
                className="mt-4"
                segments={c.byHead.map((r, i) => ({
                  value: r.amount,
                  className: HEAD_COLOR[i % HEAD_COLOR.length],
                  label: r.head,
                }))}
              />
              <ul className="mt-4 flex flex-col gap-2">
                {c.byHead.map((r, i) => (
                  <li
                    key={r.head}
                    className="grid grid-cols-[12px_1fr_44px_80px] items-center gap-2 text-body"
                  >
                    <span
                      className={`h-[9px] w-[9px] rounded-full ${HEAD_COLOR[i % HEAD_COLOR.length]}`}
                    />
                    <span>{r.head}</span>
                    <span className="text-right text-foreground-muted">
                      {pct(r.amount, c.outflow)}%
                    </span>
                    <span className="text-right font-semibold">{inrShort(r.amount)}</span>
                  </li>
                ))}
                {c.byHead.length === 0 && (
                  <li className="text-body text-foreground-muted">No expenses recorded yet.</li>
                )}
              </ul>
              <hr className="my-3 border-line" />
              <div className="flex justify-between text-subheading">
                <span>Total out</span>
                <span>{inrShort(c.outflow)}</span>
              </div>
            </Card>
          </div>
        </>
      )}

      <Card>
        <div className="flex items-start justify-between">
          <div>
            <div className="text-eyebrow uppercase text-foreground-muted">
              Profit & loss{p ? ` · from ${fmtDayYear(p.from)}` : ''}
            </div>
            <h2 className="text-heading">From revenue to profit</h2>
          </div>
          <Button disabled={!p} onClick={() => setStmt(true)}>
            <Download size={13} className="mr-2" /> Statement
          </Button>
        </div>
        {p && p.completion === null && (
          <div
            role="alert"
            className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-control bg-warning-soft px-3 py-2 text-body"
          >
            <span>
              Completion % is not set, so revenue shows nothing and the result below is not a real
              loss. Enter how far construction has got.
            </span>
            {canManage && (
              <Button size="sm" onClick={() => setPanel('progress')}>
                Enter completion %
              </Button>
            )}
          </div>
        )}
        {p ? (
          <>
            <Waterfall rows={rows} />
            <p className="mt-2 text-caption text-foreground-muted">
              {p.completion === null
                ? 'Revenue is recognised as construction progresses. No progress has been recorded yet, so revenue shows nothing.'
                : `Revenue is recognised as construction progresses (${p.completion}% complete) on the agreements booked.`}{' '}
              Costs come from expense entries and marketing from the Marketing spend log. No GST
              filing here.
            </p>
          </>
        ) : (
          <p role="status" className="py-6 text-body text-foreground-muted">
            Loading profit and loss…
          </p>
        )}
      </Card>

      {panel === 'expense' && (
        <ExpenseDrawer
          projectId={projectId}
          onClose={() => setPanel(null)}
          onDone={() => changed('Expense added')}
        />
      )}
      {panel === 'investment' && (
        <InvestmentDrawer
          projectId={projectId}
          onClose={() => setPanel(null)}
          onDone={() => changed('Investment added')}
        />
      )}
      {panel === 'progress' && (
        <ProgressDrawer
          projectId={projectId}
          onClose={() => setPanel(null)}
          onDone={() => changed('Construction progress recorded')}
        />
      )}

      <Modal
        open={stmt}
        onClose={() => setStmt(false)}
        title="Profit & loss statement"
        subtitle={p ? `${fmtDayYear(p.from)} to date` : ''}
        footer={<Button onClick={() => window.print()}>Print</Button>}
      >
        <table className="w-full text-body">
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.label + i} className="border-b border-line">
                <td className="py-2">{r.label}</td>
                <td className="py-2 text-right font-semibold">{inr(r.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {p && p.revenue > 0 && (
          <div className="mt-3">
            <Badge tone="info">Net margin {pct(p.profit, p.revenue, 1)}%</Badge>
          </div>
        )}
      </Modal>
    </div>
  )
}

/** The last day shown: the range's end is exclusive. */
function lastDay(exclusiveEnd: string): string {
  const d = new Date(`${exclusiveEnd}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().slice(0, 10)
}

type DrawerProps = { projectId: string; onClose: () => void; onDone: () => void }

function Problem({ message }: { message: string }) {
  return (
    <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger">
      {message}
    </p>
  )
}

function ExpenseDrawer({ projectId, onClose, onDone }: DrawerProps) {
  const keyFor = useAttemptKey()
  const heads = useAsync(`heads:${projectId}`, () => loadHeads(projectId))
  const accounts = useAsync(`accounts:${projectId}`, () => loadBankAccounts(projectId))
  // The partner commission and refund heads are filled by their own features, not by hand.
  const choices = (heads.data ?? []).filter((h) => !h.isSystem)
  const [headId, setHeadId] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today())
  const [payee, setPayee] = useState('')
  const [reference, setReference] = useState('')
  const [note, setNote] = useState('')
  const [bankAccountId, setBankAccountId] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const head = headId || choices[0]?.id || ''
  const valid = head !== '' && isAmount(amount) && payee.trim() !== ''

  const submit = async () => {
    const input = { headId: head, amount, date, payee, reference, note, bankAccountId }
    setSaving(true)
    setError(undefined)
    try {
      await createExpense(projectId, input, keyFor(input))
      onDone()
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title="Add expense"
      subtitle="Money paid out for the project (not a vendor invoice)."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!valid || saving} onClick={() => void submit()}>
            {saving ? 'Adding…' : 'Add expense'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="Head">
          <select
            aria-label="Head"
            value={head}
            onChange={(e) => setHeadId(e.target.value)}
            className={SELECT}
          >
            {choices.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Paid to" required>
          <Input value={payee} maxLength={200} onChange={(e) => setPayee(e.target.value)} />
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Amount (₹)" required>
            <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </FormField>
          <FormField label="Date">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </FormField>
        </div>
        <FormField label="Reference">
          <Input value={reference} onChange={(e) => setReference(e.target.value)} />
        </FormField>
        {(accounts.data ?? []).length > 0 && (
          <FormField label="Paid from">
            <select
              aria-label="Paid from"
              value={bankAccountId}
              onChange={(e) => setBankAccountId(e.target.value)}
              className={SELECT}
            >
              <option value="">Not recorded</option>
              {(accounts.data ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ••{a.last4}
                </option>
              ))}
            </select>
          </FormField>
        )}
        <FormField label="Note">
          <Input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
        </FormField>
        {error && <Problem message={error} />}
      </div>
    </Drawer>
  )
}

function InvestmentDrawer({ projectId, onClose, onDone }: DrawerProps) {
  const keyFor = useAttemptKey()
  const [kind, setKind] = useState<'equity' | 'loan'>('equity')
  const [source, setSource] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today())
  const [rate, setRate] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const valid = source.trim() !== '' && isAmount(amount)

  const submit = async () => {
    const input = { kind, source, amount, date, interestRate: rate, note }
    setSaving(true)
    setError(undefined)
    try {
      await createInvestment(projectId, input, keyFor(input))
      onDone()
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title="Add investment"
      subtitle="Equity put in or a loan drawn for the project."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!valid || saving} onClick={() => void submit()}>
            {saving ? 'Adding…' : 'Add investment'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="Type">
          <select
            aria-label="Type"
            value={kind}
            onChange={(e) => setKind(e.target.value as 'equity' | 'loan')}
            className={SELECT}
          >
            <option value="equity">Equity</option>
            <option value="loan">Loan</option>
          </select>
        </FormField>
        <FormField label={kind === 'loan' ? 'Lender' : 'Investor'} required>
          <Input value={source} maxLength={150} onChange={(e) => setSource(e.target.value)} />
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Amount (₹)" required>
            <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </FormField>
          <FormField label="Date">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </FormField>
        </div>
        {kind === 'loan' && (
          <FormField label="Interest rate (% a year)">
            <Input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
          </FormField>
        )}
        <FormField label="Note">
          <Input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
        </FormField>
        {error && <Problem message={error} />}
      </div>
    </Drawer>
  )
}

function ProgressDrawer({ projectId, onClose, onDone }: DrawerProps) {
  const [asOf, setAsOf] = useState(today())
  const [percent, setPercent] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const valid = /^\d{1,3}(\.\d{1,2})?$/.test(percent.trim()) && Number(percent) <= 100

  const submit = async () => {
    setSaving(true)
    setError(undefined)
    try {
      await createCompletion(projectId, { asOf, percent, note })
      onDone()
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title="Construction progress"
      subtitle="How far construction has got. Revenue in the profit and loss follows it."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!valid || saving} onClick={() => void submit()}>
            {saving ? 'Saving…' : 'Record progress'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Complete (%)" required>
            <Input
              inputMode="decimal"
              value={percent}
              onChange={(e) => setPercent(e.target.value)}
            />
          </FormField>
          <FormField label="As of">
            <Input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} />
          </FormField>
        </div>
        <FormField label="Note">
          <Input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
        </FormField>
        {error && <Problem message={error} />}
      </div>
    </Drawer>
  )
}
