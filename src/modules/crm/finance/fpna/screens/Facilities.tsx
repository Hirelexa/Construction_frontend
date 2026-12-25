import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  DataTable,
  Drawer,
  FileDrop,
  FormField,
  Input,
  StatTile,
  Textarea,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { IntentKeys, fpna, moneyInput, toPaise, type rc4 } from '@shared/api/planning'
import { NamedSelect, QueryBoundary, displayMoney } from '@shared/planning'
import { useRc2Query } from '../fpnaQuery'
import { useFpna } from '../fpnaState'
import { LookupField } from '../LookupField'
import { usePagedList } from '../usePagedList'
import { percentToRate, rateToPercent } from '../rate'
import { DecisionBar, LoadMore, Money, Panel, StatusBadge } from '../ui'
import { label } from '../format'
import { CustomRows } from '../CustomRows'
import { DebtBasis, ScheduleView, useForecastEngine } from '../ScheduleTable'
import { blankRow, problemsWith, toInstalments, type CustomRow } from '../customSchedule'

const METHODS: rc4.Rc4FacilityInput['method'][] = ['emi', 'equal_principal', 'bullet', 'custom']
const EVENT_KINDS: rc4.Rc4LoanEventInput['kind'][] = [
  'draw',
  'repayment',
  'prepayment',
  'fee',
  'reversal',
]

/**
 * S13 Company facilities. A facility is the company's own borrowing, separate from customer
 * home-loans. A sanction authorizes a limit; it is not cash. Draws, repayments and fees are recorded
 * with evidence and verified by a second person, and recording evidence never moves money.
 */
export default function Facilities() {
  const { projectId, can } = useFpna()
  const [search, setSearch] = useSearchParams()
  const [creating, setCreating] = useState(false)
  const open = search.get('facility') ?? ''
  const list = usePagedList(`fpna-facilities:${projectId}`, (cursor) =>
    fpna.facilities.list(projectId, { limit: 20, cursor }),
  )
  const engine = useForecastEngine()
  return (
    <div className="flex flex-col gap-4">
      <p role="note" className="rounded-control bg-info-soft px-3 py-2 text-caption">
        Company debt is different from customer loans (those are on Customer payments). Sanctioning
        a facility, simulating a draw or recording evidence does not transfer any money; cash moves
        only when the bank clears it through bank reconciliation.
      </p>
      <p role="note" className="rounded-control bg-neutral-soft px-3 py-2 text-caption">
        Interest on the drawn amount: the forecast charges interest and repayments on what has been
        drawn, not on the sanction; fees are unchanged. Draws are financing in, never revenue;
        interest and repayments are financing out.
        {engine ? ` Forecast calculation version: ${engine}.` : ''}
      </p>
      <div className="flex justify-end">
        <Button
          variant="primary"
          disabled={!can('fpna_debt:create')}
          title={can('fpna_debt:create') ? undefined : 'Your role cannot create facilities'}
          onClick={() => setCreating(true)}
        >
          <Plus size={14} aria-hidden="true" /> New facility
        </Button>
      </div>
      <QueryBoundary
        query={list.query}
        what="Facilities"
        operations={['rc4ListFacilities']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No company facilities"
        emptyHint="Record a sanctioned loan or credit line to track draws and repayments."
      >
        {() => (
          <Card padded={false}>
            <DataTable
              rowKey={(f) => f.id}
              rows={list.items}
              columns={[
                {
                  id: 'r',
                  header: 'Reference',
                  render: (f) => (
                    <button
                      className="text-left text-brand hover:underline"
                      onClick={() => setSearch({ facility: f.id }, { replace: true })}
                    >
                      {f.terms.reference}
                    </button>
                  ),
                },
                { id: 'p', header: 'Purpose', render: (f) => f.terms.purpose },
                { id: 's', header: 'Status', render: (f) => <StatusBadge status={f.status} /> },
                {
                  id: 'a',
                  header: 'Sanctioned',
                  render: (f) => <Money value={f.terms.sanctioned} />,
                },
                { id: 'd', header: 'Drawn', render: (f) => <Money value={f.drawn} /> },
                { id: 'u', header: 'Undrawn', render: (f) => <Money value={f.undrawn} /> },
                {
                  id: 'o',
                  header: 'Outstanding principal',
                  render: (f) => <Money value={f.principal_outstanding} />,
                },
                {
                  id: 'i',
                  header: 'Accrued interest',
                  render: (f) => <Money value={f.accrued_interest} />,
                },
              ]}
            />
            <LoadMore list={list} />
          </Card>
        )}
      </QueryBoundary>
      {creating && (
        <CreateFacility
          onClose={() => setCreating(false)}
          onDone={() => {
            setCreating(false)
            list.reload()
          }}
        />
      )}
      {open && (
        <FacilityDrawer
          id={open}
          onClose={() => setSearch({}, { replace: true })}
          onChanged={list.reload}
        />
      )}
    </div>
  )
}

function CreateFacility({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { projectId, today } = useFpna()
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const [f, setF] = useState({
    lender_id: '',
    reference: '',
    purpose: '',
    sanctioned: '',
    percent: '',
    term: '',
    first_due: '',
    method: 'emi' as rc4.Rc4FacilityInput['method'],
    moratorium: '0',
    treatment: 'pay' as rc4.Rc4FacilityInput['interest_treatment'],
    fees: '0.00',
  })
  const [rows, setRows] = useState<CustomRow[]>([blankRow()])
  const [checked, setChecked] = useState('')
  const [preview, setPreview] = useState<rc4.Rc4Schedule | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const custom = f.method === 'custom'
  const rate = percentToRate(f.percent)
  const sanctioned = moneyInput(f.sanctioned)
  const term = /^\d+$/.test(f.term) ? Number(f.term) : 0
  const mor = /^\d+$/.test(f.moratorium) ? Number(f.moratorium) : -1
  const fees = moneyInput(f.fees)
  const problems = [
    !f.lender_id && 'Choose the lender.',
    f.reference.trim().length < 2 && 'Enter the sanction reference.',
    f.purpose.trim().length < 2 && 'State the purpose.',
    (!sanctioned || toPaise(sanctioned) <= 0n) && 'Enter the sanctioned amount.',
    !rate && 'Enter the annual rate as a percent from 0 to 100.',
    !custom && term < 1 && 'Enter the term in months.',
    mor < 0 && 'Moratorium is a whole number of months.',
    !custom &&
      mor >= term &&
      term > 0 &&
      'The term includes the moratorium and must be longer than it.',
    !f.first_due && 'Enter the first due date.',
    ...(custom ? problemsWith(rows, sanctioned ?? '') : []),
    custom &&
      checked !== JSON.stringify({ f, rows }) &&
      'Check the schedule on the server before saving.',
    !fees && 'Fees must be an amount (zero if none).',
  ].filter(Boolean) as string[]
  const buildBody = (): rc4.Rc4FacilityInput => ({
    lender_id: f.lender_id,
    reference: f.reference.trim(),
    purpose: f.purpose.trim(),
    sanctioned: sanctioned!,
    currency: 'INR',
    annual_rate: rate!,
    term_months: custom ? rows.length : term,
    first_due: custom ? (rows[0]?.due_on ?? f.first_due) : f.first_due,
    method: f.method,
    moratorium_months: mor,
    interest_treatment: f.treatment,
    fees: fees!,
    ...(custom ? { schedule: toInstalments(rows, sanctioned!) ?? [] } : {}),
  })
  const check = async () => {
    const body = buildBody()
    setBusy(true)
    setError(null)
    setPreview(null)
    try {
      const sim: rc4.Rc4Simulation = { terms: body, draws: [{ amount: sanctioned!, on: today }] }
      setPreview(await fpna.facilities.simulate(projectId, keys.current.keyFor('check', sim), sim))
      setChecked(JSON.stringify({ f, rows }))
    } catch (e) {
      setChecked('')
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  const save = async () => {
    if (problems.length) return
    const body = buildBody()
    setBusy(true)
    setError(null)
    try {
      await fpna.facilities.create(projectId, keys.current.keyFor('create', body), body)
      toast('Facility saved as a draft. It is not usable until approved and activated.')
      onDone()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Panel title="New company facility">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <LookupField
          kind="lender"
          label="Lender"
          required
          value={f.lender_id}
          onChange={(id) => setF({ ...f, lender_id: id })}
        />
        <FormField label="Sanction reference" required>
          <Input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} />
        </FormField>
        <FormField label="Purpose" required>
          <Input value={f.purpose} onChange={(e) => setF({ ...f, purpose: e.target.value })} />
        </FormField>
        <FormField label="Sanctioned amount (₹)" required>
          <Input
            inputMode="decimal"
            value={f.sanctioned}
            onChange={(e) => setF({ ...f, sanctioned: e.target.value.trim() })}
          />
        </FormField>
        <FormField label="Annual rate (%)" required>
          <Input
            inputMode="decimal"
            value={f.percent}
            onChange={(e) => setF({ ...f, percent: e.target.value.trim() })}
          />
        </FormField>
        <FormField label="Term (months, with moratorium)" required>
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
        <FormField label="First due date" required>
          <Input
            type="date"
            min={today}
            value={f.first_due}
            onChange={(e) => setF({ ...f, first_due: e.target.value })}
          />
        </FormField>
        <FormField label="Schedule method">
          <NamedSelect
            options={METHODS.map((m) => ({ id: m, label: label(m) }))}
            value={f.method}
            onChange={(m) => setF({ ...f, method: m as typeof f.method })}
          />
        </FormField>
        <FormField label="Interest in the moratorium">
          <NamedSelect
            options={[
              { id: 'pay', label: 'Paid as it falls due' },
              { id: 'capitalize', label: 'Added to the principal' },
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
      {custom && <CustomRows rows={rows} onChange={setRows} opening={sanctioned ?? ''} />}
      {error && (
        <p role="alert" className="mt-2 text-danger">
          {error}
        </p>
      )}
      {preview && <ScheduleView schedule={preview} />}
      {problems[0] && <p className="mt-2 text-caption text-foreground-muted">{problems[0]}</p>}
      <div className="mt-3 flex flex-wrap gap-3">
        {custom && (
          <Button
            disabled={
              busy || problems.some((p) => p !== 'Check the schedule on the server before saving.')
            }
            onClick={check}
          >
            Check on the server
          </Button>
        )}
        <Button variant="primary" disabled={busy || problems.length > 0} onClick={save}>
          {busy ? 'Saving…' : 'Save as draft'}
        </Button>
        <Button onClick={onClose}>Cancel</Button>
      </div>
    </Panel>
  )
}

function FacilityDrawer({
  id,
  onClose,
  onChanged,
}: {
  id: string
  onClose: () => void
  onChanged: () => void
}) {
  const { projectId, can } = useFpna()
  const q = useRc2Query(`fpna-facility:${projectId}:${id}`, () =>
    fpna.facilities.get(projectId, id),
  )
  const [recording, setRecording] = useState(false)
  const events = usePagedList(`fpna-events:${projectId}:${id}`, (cursor) =>
    fpna.facilities.events(projectId, id, { limit: 20, cursor }),
  )
  return (
    <Drawer open title="Facility" subtitle={q.data?.terms.reference} onClose={onClose}>
      <QueryBoundary query={q} what="Facility" operations={['rc4GetFacility']}>
        {(f) => (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <StatusBadge status={f.status} />
              <span className="text-caption text-foreground-muted">
                v{f.version} · {rateToPercent(f.terms.annual_rate)} · {f.terms.term_months} months ·{' '}
                {label(f.terms.method)}
              </span>
            </div>
            <DebtBasis facility={f} />
            <StatTile label="Accrued interest" value={displayMoney(f.accrued_interest)} />
            <DecisionBar
              record={{
                id: f.id,
                version: f.version,
                status: f.status,
                approval_id: f.approval_id,
                actions: f.actions,
              }}
              noun="facility"
              permission="fpna_debt:act"
              run={(key, body) => fpna.facilities.act(projectId, key, f.id, body)}
              onDone={() => {
                q.reload()
                onChanged()
              }}
            />
            <section aria-label="Debt events" className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h3 className="text-label font-medium">Draws, repayments and fees</h3>
                <Button
                  size="sm"
                  disabled={!can('fpna_debt:record') || f.status !== 'active'}
                  title={f.status === 'active' ? undefined : 'Only an active facility takes events'}
                  onClick={() => setRecording(true)}
                >
                  Record an event
                </Button>
              </div>
              <QueryBoundary
                query={events.query}
                what="Events"
                operations={['rc4ListDebtEvents']}
                isEmpty={(d) => d.items.length === 0}
                emptyTitle="No events yet"
              >
                {() => (
                  <>
                    <DataTable
                      embedded
                      rowKey={(e) => e.id}
                      rows={events.items}
                      columns={[
                        {
                          id: 'k',
                          header: 'Kind',
                          render: (e) => <Badge>{label(e.data.kind)}</Badge>,
                        },
                        { id: 'o', header: 'On', render: (e) => e.data.on },
                        {
                          id: 'p',
                          header: 'Principal',
                          render: (e) => <Money value={e.data.principal} />,
                        },
                        {
                          id: 'i',
                          header: 'Interest',
                          render: (e) => <Money value={e.data.interest} />,
                        },
                        {
                          id: 's',
                          header: 'Status',
                          render: (e) => <StatusBadge status={e.status} />,
                        },
                        {
                          id: 'a',
                          header: 'Decision',
                          render: (e) => (
                            <DecisionBar
                              record={{
                                id: e.id,
                                version: e.version,
                                status: e.status,
                                approval_id: e.approval_id,
                                actions: e.actions,
                              }}
                              noun="debt event"
                              permission="fpna_debt:act"
                              run={(key, body) => fpna.debtEvents.act(projectId, key, e.id, body)}
                              onDone={() => {
                                events.reload()
                                q.reload()
                              }}
                            />
                          ),
                        },
                      ]}
                    />
                    <LoadMore list={events} />
                  </>
                )}
              </QueryBoundary>
            </section>
            {recording && (
              <RecordEvent
                facility={f}
                onClose={() => setRecording(false)}
                onDone={() => {
                  setRecording(false)
                  events.reload()
                  q.reload()
                }}
              />
            )}
          </div>
        )}
      </QueryBoundary>
    </Drawer>
  )
}

function RecordEvent({
  facility,
  onClose,
  onDone,
}: {
  facility: rc4.Rc4Facility
  onClose: () => void
  onDone: () => void
}) {
  const { projectId, today } = useFpna()
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const [f, setF] = useState({
    kind: 'draw' as rc4.Rc4LoanEventInput['kind'],
    on: today,
    principal: '',
    interest: '0.00',
    fees: '0.00',
    reference: '',
    reason: '',
    evidence_id: '',
    evidence_name: '',
    reverses_id: '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const events = useRc2Query(`fpna-rev-events:${projectId}:${facility.id}`, () =>
    fpna.facilities.events(projectId, facility.id, { limit: 100 }),
  )
  const p = moneyInput(f.principal),
    i = moneyInput(f.interest),
    fe = moneyInput(f.fees)
  const over = f.kind === 'draw' && p && toPaise(p) > toPaise(facility.undrawn)
  const overPay =
    (f.kind === 'repayment' || f.kind === 'prepayment') &&
    p &&
    toPaise(p) > toPaise(facility.principal_outstanding)
  const problems = [
    !p && 'Enter the principal (zero if none).',
    !i && 'Enter the interest (zero if none).',
    !fe && 'Enter the fees (zero if none).',
    over && `A draw cannot exceed the undrawn ${displayMoney(facility.undrawn)}.`,
    overPay &&
      `A repayment cannot exceed the outstanding principal ${displayMoney(facility.principal_outstanding)}.`,
    f.reference.trim().length < 2 && 'Enter the bank or lender reference.',
    !f.evidence_id && 'Attach the evidence (bank advice or lender letter).',
    f.kind === 'reversal' && !f.reverses_id && 'Choose the event being reversed.',
    f.reason.trim().length < 3 && 'Give the reason.',
  ].filter(Boolean) as string[]
  const upload = async (file: File) => {
    try {
      // The dedicated debt-evidence upload: scanned, and classified as debt evidence rather than a
      // settlement or a customer document.
      const d = await fpna.setup.uploadEvidence(
        projectId,
        keys.current.keyFor('upload', { n: file.name, s: file.size, f: facility.id }),
        facility.id,
        file,
      )
      setF((x) => ({ ...x, evidence_id: d.document_id, evidence_name: file.name }))
    } catch (e) {
      setError(errorMessage(e))
    }
  }
  const save = async () => {
    if (problems.length) return
    const body: rc4.Rc4LoanEventInput = {
      expected_version: facility.version,
      kind: f.kind,
      on: f.on,
      principal: p!,
      interest: i!,
      fees: fe!,
      reference: f.reference.trim(),
      evidence_id: f.evidence_id,
      reason: f.reason.trim(),
      ...(f.kind === 'reversal' ? { reverses_id: f.reverses_id } : {}),
    }
    setBusy(true)
    setError(null)
    try {
      await fpna.facilities.createEvent(
        projectId,
        keys.current.keyFor('event', body),
        facility.id,
        body,
      )
      toast('Event recorded for verification. No money has moved.')
      onDone()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card>
      <h3 className="text-label font-medium">Record an event</h3>
      <p className="text-caption text-foreground-muted">
        A second person verifies it. Cash is cleared once, through bank reconciliation.
      </p>
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <FormField label="Kind">
          <NamedSelect
            options={EVENT_KINDS.map((k) => ({ id: k, label: label(k) }))}
            value={f.kind}
            onChange={(k) => setF({ ...f, kind: k as typeof f.kind })}
          />
        </FormField>
        <FormField label="On" required>
          <Input type="date" value={f.on} onChange={(e) => setF({ ...f, on: e.target.value })} />
        </FormField>
        <FormField label="Principal (₹)" required>
          <Input
            inputMode="decimal"
            value={f.principal}
            onChange={(e) => setF({ ...f, principal: e.target.value.trim() })}
          />
        </FormField>
        <FormField label="Interest (₹)">
          <Input
            inputMode="decimal"
            value={f.interest}
            onChange={(e) => setF({ ...f, interest: e.target.value.trim() })}
          />
        </FormField>
        <FormField label="Fees (₹)">
          <Input
            inputMode="decimal"
            value={f.fees}
            onChange={(e) => setF({ ...f, fees: e.target.value.trim() })}
          />
        </FormField>
        <FormField label="Bank / lender reference" required>
          <Input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} />
        </FormField>
        {f.kind === 'reversal' && (
          <FormField label="Event being reversed" required>
            <NamedSelect
              options={(events.data?.items ?? []).map((e) => ({
                id: e.id,
                label: `${label(e.data.kind)} ${e.data.on} · ${displayMoney(e.data.principal)}`,
              }))}
              placeholder="Choose"
              value={f.reverses_id}
              onChange={(v) => setF({ ...f, reverses_id: v })}
            />
          </FormField>
        )}
      </div>
      <div className="mt-3">
        <FileDrop
          multiple={false}
          accept="application/pdf,image/png,image/jpeg"
          label="Attach the evidence"
          onFiles={(fs) => fs[0] && void upload(fs[0])}
        />
        {f.evidence_name && (
          <p className="text-caption text-foreground-muted">{f.evidence_name} attached</p>
        )}
      </div>
      <FormField label="Reason" required>
        <Textarea
          maxLength={1000}
          value={f.reason}
          onChange={(e) => setF({ ...f, reason: e.target.value })}
        />
      </FormField>
      {error && (
        <p role="alert" className="mt-2 text-danger">
          {error}
        </p>
      )}
      {problems[0] && <p className="mt-2 text-caption text-foreground-muted">{problems[0]}</p>}
      <div className="mt-3 flex flex-wrap gap-3">
        <Button variant="primary" disabled={busy || problems.length > 0} onClick={save}>
          {busy ? 'Recording…' : 'Record for verification'}
        </Button>
        <Button onClick={onClose}>Cancel</Button>
      </div>
    </Card>
  )
}
