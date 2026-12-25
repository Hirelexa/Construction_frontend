import { useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button, Card, FormField, Input } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { IntentKeys, fpna, fromPaise, moneyInput, toPaise, type rc4 } from '@shared/api/planning'
import { NamedSelect, QueryBoundary } from '@shared/planning'
import { useRc2Query } from '../fpnaQuery'
import { useFpna } from '../fpnaState'
import { usePagedList } from '../usePagedList'
import { percentToRate, rateToPercent } from '../rate'
import { CustomRows } from '../CustomRows'
import { blankRow, problemsWith, toInstalments, type CustomRow } from '../customSchedule'
import { DebtBasis, ScheduleView } from '../ScheduleTable'
import { Panel } from '../ui'

/**
 * S14 Debt schedule. The lender's contractual schedule is shown as it is. A simulation (instalments,
 * moratorium, partial draws) is calculated on the server and labelled indicative: it never posts to
 * cash and never replaces the contractual schedule.
 */
export default function Schedule() {
  const { projectId, today } = useFpna()
  const list = usePagedList(`fpna-sched-fac:${projectId}`, (cursor) =>
    fpna.facilities.list(projectId, { limit: 50, cursor }),
  )
  const [id, setId] = useState('')
  const fac = list.items.find((f) => f.id === id)
  const sched = useRc2Query(
    `fpna-sched:${projectId}:${id}:${today}`,
    () => fpna.facilities.schedule(projectId, id, today),
    Boolean(id),
  )
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <FormField label="Facility">
          <NamedSelect
            options={list.items.map((f) => ({
              id: f.id,
              label: `${f.terms.reference} · ${f.terms.purpose}`,
            }))}
            placeholder="Choose a facility"
            value={id}
            onChange={setId}
          />
        </FormField>
      </Card>
      {fac && (
        <Panel title="How the forecast charges this facility">
          <DebtBasis facility={fac} />
        </Panel>
      )}
      {id && (
        <Panel title="Schedule on record">
          <QueryBoundary query={sched} what="Schedule" operations={['rc4GetSchedule']}>
            {(s) => <ScheduleView schedule={s} />}
          </QueryBoundary>
        </Panel>
      )}
      <Simulator key={id} facility={fac ?? null} />
    </div>
  )
}

function Simulator({ facility }: { facility: rc4.Rc4Facility | null }) {
  const { projectId, today, can } = useFpna()
  const keys = useRef(new IntentKeys())
  const t = facility?.terms
  const [f, setF] = useState({
    sanctioned: t?.sanctioned ?? '',
    percent: t ? rateToPercent(t.annual_rate).replace('%', '') : '',
    term: t ? String(t.term_months) : '',
    first_due: t?.first_due ?? today,
    method: (t?.method ?? 'emi') as rc4.Rc4FacilityInput['method'],
    moratorium: t ? String(t.moratorium_months) : '0',
    treatment: (t?.interest_treatment ?? 'pay') as rc4.Rc4FacilityInput['interest_treatment'],
    fees: t?.fees ?? '0.00',
  })
  const [draws, setDraws] = useState<{ amount: string; on: string }[]>([])
  const [rows, setRows] = useState<CustomRow[]>([blankRow()])
  const [result, setResult] = useState<rc4.Rc4Schedule | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const rate = percentToRate(f.percent)
  const sanctioned = moneyInput(f.sanctioned)
  const term = /^\d+$/.test(f.term) ? Number(f.term) : 0
  const mor = /^\d+$/.test(f.moratorium) ? Number(f.moratorium) : -1
  const fees = moneyInput(f.fees)
  const drawVals = draws.map((d) => ({ amount: moneyInput(d.amount), on: d.on }))
  const custom = f.method === 'custom'
  // The custom rows start from what is drawn: the listed draws, or the whole amount when none are listed.
  const opening =
    drawVals.length > 0 && drawVals.every((d) => d.amount)
      ? fromPaise(drawVals.reduce((a, d) => a + toPaise(d.amount as string), 0n))
      : (sanctioned ?? '')
  const problems = [
    !sanctioned && 'Enter the amount.',
    !rate && 'Enter the annual rate as a percent from 0 to 100.',
    !custom && term < 1 && 'Enter the term in months.',
    mor < 0 && 'Moratorium is a whole number of months.',
    !custom && mor >= term && term > 0 && 'The term must be longer than the moratorium.',
    !f.first_due && 'Enter the first due date.',
    ...(custom ? problemsWith(rows, opening) : []),
    !fees && 'Fees must be an amount.',
    drawVals.some((d) => !d.amount || !d.on) && 'Every draw needs an amount and a date.',
  ].filter(Boolean) as string[]
  const run = async () => {
    if (problems.length) return
    const body: rc4.Rc4Simulation = {
      terms: {
        lender_id: t?.lender_id ?? '',
        reference: t?.reference ?? 'simulation',
        purpose: t?.purpose ?? 'simulation',
        sanctioned: sanctioned!,
        currency: 'INR',
        annual_rate: rate!,
        term_months: custom ? rows.length : term,
        first_due: custom ? (rows[0]?.due_on ?? f.first_due) : f.first_due,
        method: f.method,
        moratorium_months: mor,
        interest_treatment: f.treatment,
        fees: fees!,
        ...(custom ? { schedule: toInstalments(rows, opening) ?? [] } : {}),
      },
      draws: drawVals.map((d) => ({ amount: d.amount!, on: d.on })),
    }
    setBusy(true)
    setError(null)
    try {
      setResult(
        await fpna.facilities.simulate(projectId, keys.current.keyFor('simulate', body), body),
      )
    } catch (e) {
      setResult(null)
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Panel title="Simulate (indicative, nothing is saved)">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FormField label="Amount (₹)">
          <Input
            inputMode="decimal"
            value={f.sanctioned}
            onChange={(e) => setF({ ...f, sanctioned: e.target.value.trim() })}
          />
        </FormField>
        <FormField label="Annual rate (%)">
          <Input
            inputMode="decimal"
            value={f.percent}
            onChange={(e) => setF({ ...f, percent: e.target.value.trim() })}
          />
        </FormField>
        <FormField label="Term (months)">
          <Input
            inputMode="numeric"
            value={f.term}
            onChange={(e) => setF({ ...f, term: e.target.value.trim() })}
          />
        </FormField>
        <FormField label="Moratorium (months)">
          <Input
            inputMode="numeric"
            value={f.moratorium}
            onChange={(e) => setF({ ...f, moratorium: e.target.value.trim() })}
          />
        </FormField>
        <FormField label="First due">
          <Input
            type="date"
            value={f.first_due}
            onChange={(e) => setF({ ...f, first_due: e.target.value })}
          />
        </FormField>
        <FormField label="Method">
          <NamedSelect
            options={[
              { id: 'emi', label: 'Equal instalments' },
              { id: 'equal_principal', label: 'Equal principal' },
              { id: 'bullet', label: 'Bullet' },
              { id: 'custom', label: 'Custom (lender rows)' },
            ]}
            value={f.method}
            onChange={(m) => setF({ ...f, method: m as typeof f.method })}
          />
        </FormField>
        <FormField label="Moratorium interest">
          <NamedSelect
            options={[
              { id: 'pay', label: 'Paid' },
              { id: 'capitalize', label: 'Capitalized' },
            ]}
            value={f.treatment}
            onChange={(m) => setF({ ...f, treatment: m as typeof f.treatment })}
          />
        </FormField>
        <FormField label="Fees (₹)">
          <Input
            inputMode="decimal"
            value={f.fees}
            onChange={(e) => setF({ ...f, fees: e.target.value.trim() })}
          />
        </FormField>
      </div>
      {custom && <CustomRows rows={rows} onChange={setRows} opening={opening} />}
      <div className="mt-3 flex flex-col gap-2">
        {draws.map((d, i) => (
          <div key={i} className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <FormField label={`Partial draw ${i + 1} (₹)`}>
              <Input
                inputMode="decimal"
                value={d.amount}
                onChange={(e) =>
                  setDraws((x) =>
                    x.map((y, n) => (n === i ? { ...y, amount: e.target.value.trim() } : y)),
                  )
                }
              />
            </FormField>
            <FormField label="On">
              <Input
                type="date"
                value={d.on}
                onChange={(e) =>
                  setDraws((x) => x.map((y, n) => (n === i ? { ...y, on: e.target.value } : y)))
                }
              />
            </FormField>
            <Button
              size="sm"
              aria-label={`Remove draw ${i + 1}`}
              onClick={() => setDraws((x) => x.filter((_, n) => n !== i))}
            >
              <Trash2 size={14} aria-hidden="true" />
            </Button>
          </div>
        ))}
        <div>
          <Button size="sm" onClick={() => setDraws((x) => [...x, { amount: '', on: today }])}>
            <Plus size={14} aria-hidden="true" /> Add a partial draw
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-danger">
          {error}
        </p>
      )}
      {problems[0] && <p className="mt-2 text-caption text-foreground-muted">{problems[0]}</p>}
      <div className="mt-3">
        <Button
          variant="primary"
          disabled={busy || problems.length > 0 || !can('fpna_debt:view')}
          onClick={run}
        >
          {busy ? 'Calculating…' : 'Calculate on the server'}
        </Button>
      </div>
      {result && (
        <div className="mt-4">
          <ScheduleView schedule={result} />
        </div>
      )}
    </Panel>
  )
}
