import { useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge, Button, Drawer, FormField, Input, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { addDays, fmtDay, inr } from '@shared/utils/format'
import { FIELD_MAX, optionalTextError, positiveAmountError } from '@shared/utils/validators'
import {
  applyPlan,
  completeMilestone,
  completeStage,
  loadPlanTowers,
  loadBankAccounts,
  loadBookingFinance,
  loadPlans,
  MODE_LABEL,
  raiseInvoice,
  recordPayment,
  type BookingPick,
  type InvoiceRow,
  type Plan,
  type PaymentMode,
} from './api'
import { bookingCode } from './bookingNumber'
import BuyerPicker from './BuyerPicker'
import PlanEditor from './PlanEditor'
import { useAttemptKey } from './useAttemptKey'

type Common = { open: boolean; onClose: () => void; projectId: string }

const MODES = Object.keys(MODE_LABEL) as PaymentMode[]
const SELECT = 'h-[38px] w-full rounded-control border border-line-input bg-surface px-3 text-input'
const TRIGGER: Record<string, string> = {
  on_booking: 'On booking',
  on_agreement: 'At agreement',
  on_registration: 'At registration',
  on_date: 'On a date',
  on_stage: 'Construction stage',
}
const today = () => new Date().toISOString().slice(0, 10)

const isAmount = (text: string) => /^\d+(\.\d{1,2})?$/.test(text.trim()) && Number(text) > 0

function Problem({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger">
      {children}
    </p>
  )
}

/** Record a payment: find the buyer, say which invoice it pays (or the oldest first), enter the receipt. */
export function RecordPaymentDrawer({
  open,
  onClose,
  projectId,
  invoice,
  booking,
  onDone,
}: Common & { invoice?: InvoiceRow; booking?: BookingPick; onDone: () => void }) {
  if (!open) return null
  return (
    <RecordForm
      key={invoice?.id ?? booking?.id ?? 'none'}
      onClose={onClose}
      projectId={projectId}
      invoice={invoice}
      booking={booking}
      onDone={onDone}
    />
  )
}

function RecordForm({
  onClose,
  projectId,
  invoice,
  booking,
  onDone,
}: Omit<Common, 'open'> & { invoice?: InvoiceRow; booking?: BookingPick; onDone: () => void }) {
  const toast = useToast()
  const keyFor = useAttemptKey()
  const canAddAccount = useCan('finance:manage')
  const [picked, setPicked] = useState<BookingPick | null>(booking ?? null)
  const [invoiceId, setInvoiceId] = useState(invoice?.id ?? '')
  const [amount, setAmount] = useState('')
  const [mode, setMode] = useState<PaymentMode>('bank_transfer')
  const [reference, setReference] = useState('')
  const [instrumentDate, setInstrumentDate] = useState('')
  const [receivedOn, setReceivedOn] = useState(today())
  const [bankAccountId, setBankAccountId] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()

  const bookingId = invoice?.bookingId ?? picked?.id
  const book = useAsync(`booking:${bookingId ?? ''}`, () =>
    bookingId ? loadBookingFinance(projectId, bookingId) : Promise.resolve(null),
  )
  const accounts = useAsync(`accounts:${projectId}`, () => loadBankAccounts(projectId))
  // Money that reached a bank can only be reconciled against the account it was paid into.
  const needsAccount = mode !== 'cash'
  const active = (accounts.data ?? []).filter((a) => a.isActive)
  const offered = needsAccount ? active : (accounts.data ?? [])
  const accountId = offered.some((a) => a.id === bankAccountId)
    ? bankAccountId
    : needsAccount && active.length === 1
      ? active[0].id
      : ''
  const owing = (book.data?.invoices ?? []).filter((i) => i.balance > 0 && i.status !== 'void')
  const chosen = owing.find((i) => i.id === invoiceId)
  // What "Fill balance" enters: the chosen invoice's balance, or all that is invoiced and unpaid.
  // Only with nothing invoiced is it the rest of the agreement, which then waits as an advance.
  const toFill = chosen
    ? chosen.balance
    : owing.length > 0
      ? Math.round(owing.reduce((sum, i) => sum + i.balance, 0) * 100) / 100
      : Math.max(0, (book.data?.agreementValue ?? 0) - (book.data?.received ?? 0))

  const dated = mode === 'cheque' || mode === 'demand_draft'
  const problem =
    (amount.trim() ? positiveAmountError(amount) : undefined) ??
    (chosen && isAmount(amount) && Number(amount) > chosen.balance
      ? 'More than the balance due on this invoice'
      : undefined)
  const referenceErr =
    mode !== 'cash' ? optionalTextError(reference, FIELD_MAX.reference, 'Reference') : undefined
  // Said once the rest is being filled in, not on a form nobody has touched.
  const accountErr =
    needsAccount && !accountId && (amount.trim() !== '' || reference.trim() !== '')
      ? 'Choose the bank account the money was paid into'
      : undefined
  const valid =
    Boolean(bookingId) &&
    isAmount(amount) &&
    !problem &&
    !referenceErr &&
    (mode === 'cash' || reference.trim() !== '') &&
    (!dated || instrumentDate !== '') &&
    (!needsAccount || accountId !== '')

  const submit = async () => {
    if (!bookingId || !valid) return
    const input = {
      bookingId,
      amount,
      mode,
      reference,
      instrumentDate: dated ? instrumentDate : undefined,
      receivedOn,
      bankAccountId: accountId || undefined,
      invoiceId: invoiceId || undefined,
    }
    setSaving(true)
    setError(undefined)
    try {
      const receipt = await recordPayment(projectId, input, keyFor(input))
      toast(`${inr(receipt.amount)} recorded · receipt ${receipt.receipt}`)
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
      title="Record payment"
      subtitle="Money received from a buyer, applied to their invoices."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!valid || saving} onClick={() => void submit()}>
            {saving ? 'Recording…' : 'Record payment'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {invoice ? (
          <div className="rounded-control border border-line px-3 py-2">
            <div className="text-subheading">{invoice.buyer}</div>
            <div className="text-caption text-foreground-muted">
              {invoice.unit ? `Flat ${invoice.unit} · ` : ''}Booking{' '}
              {bookingCode(invoice.bookingNumber)}
            </div>
          </div>
        ) : (
          <BuyerPicker
            projectId={projectId}
            picked={picked}
            onPick={(b) => {
              setPicked(b)
              setInvoiceId('')
            }}
          />
        )}
        {book.data && (
          <div className="grid grid-cols-3 gap-2 rounded-control border border-line bg-canvas p-3 text-caption">
            <div>
              <div className="text-foreground-muted">Agreement value</div>
              <div className="text-body font-semibold tabular-nums">
                {inr(book.data.agreementValue)}
              </div>
            </div>
            <div>
              <div className="text-foreground-muted">
                Total paid (
                {book.data.agreementValue > 0
                  ? Math.min(100, Math.round((book.data.received / book.data.agreementValue) * 100))
                  : 0}
                %)
              </div>
              <div className="text-body font-semibold text-success tabular-nums">
                {inr(book.data.received)}
              </div>
            </div>
            <div>
              <div className="text-foreground-muted">Balance left</div>
              <div className="text-body font-semibold tabular-nums">
                {inr(Math.max(0, book.data.agreementValue - book.data.received))}
              </div>
            </div>
          </div>
        )}
        {bookingId && (
          <FormField label="Pays">
            <select
              aria-label="Invoice"
              value={invoiceId}
              onChange={(e) => setInvoiceId(e.target.value)}
              className={SELECT}
            >
              <option value="">Oldest due invoice first</option>
              {owing.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.number} · {i.milestone ?? 'Invoice'} · balance {inr(i.balance)}
                </option>
              ))}
            </select>
          </FormField>
        )}
        {book.data && book.data.advance > 0 && (
          <p className="text-caption text-foreground-muted">
            {inr(book.data.advance)} already received is not applied to an invoice yet.
          </p>
        )}
        <FormField label="Amount (₹)" required error={problem}>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <Input
                inputMode="decimal"
                value={amount}
                placeholder={chosen ? String(chosen.balance) : ''}
                onChange={(e) => setAmount(e.target.value)}
              />
              {toFill > 0 && (
                <Button
                  type="button"
                  size="sm"
                  className="shrink-0"
                  onClick={() => setAmount(String(toFill))}
                >
                  Fill balance
                </Button>
              )}
            </div>
            {book.data && Number(amount) > 0 && !Number.isNaN(Number(amount)) && (
              <p className="text-caption text-foreground-muted">
                {Number(amount) > Math.max(0, book.data.agreementValue - book.data.received) ? (
                  <span className="text-warning">
                    Exceeds balance left by{' '}
                    {inr(
                      Number(amount) - Math.max(0, book.data.agreementValue - book.data.received),
                    )}
                  </span>
                ) : (
                  <>
                    Remaining after this payment:{' '}
                    <strong className="text-foreground-ink">
                      {inr(
                        Math.max(0, book.data.agreementValue - book.data.received - Number(amount)),
                      )}
                    </strong>
                  </>
                )}
              </p>
            )}
          </div>
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Mode">
            <select
              aria-label="Mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as PaymentMode)}
              className={SELECT}
            >
              {MODES.map((m) => (
                <option key={m} value={m}>
                  {MODE_LABEL[m]}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Received on">
            <Input type="date" value={receivedOn} onChange={(e) => setReceivedOn(e.target.value)} />
          </FormField>
        </div>
        {mode !== 'cash' && (
          <FormField label="Reference" required error={referenceErr}>
            <Input
              maxLength={FIELD_MAX.reference}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="UTR, cheque number or transaction id"
            />
          </FormField>
        )}
        {dated && (
          <FormField label="Date on the cheque or draft" required>
            <Input
              type="date"
              value={instrumentDate}
              onChange={(e) => setInstrumentDate(e.target.value)}
            />
          </FormField>
        )}
        {offered.length > 0 && (
          <FormField label="Paid into" required={needsAccount} error={accountErr}>
            <select
              aria-label="Bank account"
              value={accountId}
              onChange={(e) => setBankAccountId(e.target.value)}
              className={SELECT}
            >
              {!needsAccount ? (
                <option value="">Not recorded</option>
              ) : (
                active.length > 1 && <option value="">Choose the bank account</option>
              )}
              {offered.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ••{a.last4}
                </option>
              ))}
            </select>
          </FormField>
        )}
        {needsAccount && accounts.data && active.length === 0 && (
          <Problem>
            This project has no active bank account, so only cash can be recorded.{' '}
            {canAddAccount ? (
              <>
                Add the account first in{' '}
                <Link to="/crm/finance/reconciliation" className="font-semibold underline">
                  Finance → Reconciliation
                </Link>
                .
              </>
            ) : (
              'Ask someone who manages finance to add it in Finance → Reconciliation.'
            )}
          </Problem>
        )}
        {needsAccount && accounts.error !== undefined && !accounts.data && (
          <Problem>
            The bank accounts could not be loaded, so only cash can be recorded.{' '}
            {errorMessage(accounts.error)}
          </Problem>
        )}
        {error && <Problem>{error}</Problem>}
      </div>
    </Drawer>
  )
}

const AD_HOC = 'ad-hoc'

/** Raise a demand invoice for a milestone of a booking's schedule, or an ad hoc one. */
export function RaiseInvoiceDrawer({
  open,
  onClose,
  projectId,
  onRaised,
}: Common & { onRaised: (invoice: InvoiceRow) => void }) {
  if (!open) return null
  return <RaiseForm onClose={onClose} projectId={projectId} onRaised={onRaised} />
}

function RaiseForm({
  onClose,
  projectId,
  onRaised,
}: Omit<Common, 'open'> & { onRaised: (invoice: InvoiceRow) => void }) {
  const toast = useToast()
  const keyFor = useAttemptKey()
  const canManage = useCan('finance:manage')
  const [picked, setPicked] = useState<BookingPick | null>(null)
  const [choice, setChoice] = useState('')
  const [amount, setAmount] = useState('')
  const [description, setDescription] = useState('')
  const [dueOn, setDueOn] = useState(addDays(today(), 15))
  const [tax, setTax] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()

  const book = useAsync(`raise:${picked?.id ?? ''}:${refresh}`, () =>
    picked ? loadBookingFinance(projectId, picked.id) : Promise.resolve(null),
  )
  const schedule = book.data?.milestones ?? []
  const waiting = schedule.filter((m) => m.invoiceId === null)
  const selected =
    choice === AD_HOC
      ? AD_HOC
      : (waiting.find((m) => m.id === choice)?.id ?? waiting[0]?.id ?? AD_HOC)
  const milestone = waiting.find((m) => m.id === selected)
  const adHoc = selected === AD_HOC
  const valid =
    Boolean(picked) &&
    (adHoc ? isAmount(amount) && description.trim() !== '' && dueOn !== '' : Boolean(milestone)) &&
    (tax.trim() === '' || (Number(tax) >= 0 && Number(tax) <= 100))

  const submit = async () => {
    if (!picked || !valid) return
    const input = {
      bookingId: picked.id,
      milestoneId: adHoc ? undefined : selected,
      amount: adHoc ? amount : undefined,
      description: adHoc ? description : undefined,
      dueOn: adHoc || dueOn ? dueOn : undefined,
      taxPercent: tax,
    }
    setSaving(true)
    setError(undefined)
    try {
      const invoice = await raiseInvoice(projectId, input, keyFor(input))
      toast(`Invoice ${invoice.number} raised for ${invoice.buyer}`)
      onRaised(invoice)
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  const applyDefaultPlan = async () => {
    if (!picked) return
    setError(undefined)
    try {
      await applyPlan(projectId, picked.id)
      setRefresh((n) => n + 1)
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title="Raise invoice"
      subtitle="A demand invoice to a buyer for a milestone, built from their booking."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!valid || saving} onClick={() => void submit()}>
            {saving ? 'Raising…' : 'Raise invoice'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <BuyerPicker projectId={projectId} picked={picked} onPick={setPicked} />
        {picked && book.data && schedule.length === 0 && (
          <div className="rounded-control border border-line px-3 py-2 text-body">
            This booking has no payment schedule yet.
            {canManage && (
              <Button className="mt-2" onClick={() => void applyDefaultPlan()}>
                Apply the default plan
              </Button>
            )}
          </div>
        )}
        {picked && book.data && (
          <>
            <FormField label="Invoice for">
              <select
                aria-label="Milestone"
                value={selected}
                onChange={(e) => setChoice(e.target.value)}
                className={SELECT}
              >
                {waiting.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} · {m.percent}% · {inr(m.amount)}
                  </option>
                ))}
                <option value={AD_HOC}>Another amount (ad hoc)</option>
              </select>
            </FormField>
            {adHoc && (
              <>
                <FormField label="Amount (₹)" required>
                  <Input
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </FormField>
                <FormField label="Description" required>
                  <Input
                    value={description}
                    maxLength={80}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. Parking charges"
                  />
                </FormField>
              </>
            )}
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Due date" required={adHoc}>
                <Input type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} />
              </FormField>
              <FormField label="Tax (%)">
                <Input
                  inputMode="decimal"
                  value={tax}
                  placeholder="Default"
                  onChange={(e) => setTax(e.target.value)}
                />
              </FormField>
            </div>
          </>
        )}
        {error && <Problem>{error}</Problem>}
      </div>
    </Drawer>
  )
}

/** The project's payment plans, and one booking's schedule with its construction-stage milestones. */
export function MilestonesDrawer({ open, onClose, projectId }: Common) {
  if (!open) return null
  return <MilestonesView onClose={onClose} projectId={projectId} />
}

function MilestonesView({ onClose, projectId }: Omit<Common, 'open'>) {
  const toast = useToast()
  const canManage = useCan('finance:manage')
  const [picked, setPicked] = useState<BookingPick | null>(null)
  const [refresh, setRefresh] = useState(0)
  const [busy, setBusy] = useState<string>()
  const [error, setError] = useState<string>()
  const [planRev, setPlanRev] = useState(0)
  const [editing, setEditing] = useState<Plan | 'new' | null>(null)
  const plans = useAsync(`plans:${projectId}:${planRev}`, () => loadPlans(projectId))
  const towers = useAsync(`plan-towers:${projectId}`, () => loadPlanTowers(projectId))
  const towerName = (id: string | null) => towers.data?.find((t) => t.id === id)?.name
  const stageDone = async (plan: Plan, seq: number, name: string) => {
    setBusy(`${plan.id}:${seq}`)
    setError(undefined)
    try {
      const r = await completeStage(projectId, plan.id, seq)
      toast(`${name} done: ${r.changed} booking(s) billed`)
      setPlanRev((n) => n + 1)
      setRefresh((n) => n + 1)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(undefined)
    }
  }
  const book = useAsync(`schedule:${picked?.id ?? ''}:${refresh}`, () =>
    picked ? loadBookingFinance(projectId, picked.id) : Promise.resolve(null),
  )

  const complete = async (id: string, name: string) => {
    setBusy(id)
    setError(undefined)
    try {
      await completeMilestone(projectId, id)
      toast(`${name} complete: invoice raised`)
      setRefresh((n) => n + 1)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(undefined)
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title="Payment milestones"
      subtitle="The plans a booking can follow, and a booking's own schedule."
    >
      <div className="flex flex-col gap-4">
        <section aria-label="Payment plans">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-subheading">Payment plans</h3>
            {canManage && editing === null && (
              <Button className="h-[30px] px-3" onClick={() => setEditing('new')}>
                New plan
              </Button>
            )}
          </div>
          {editing !== null && (
            <div className="mt-2">
              <PlanEditor
                key={editing === 'new' ? 'new' : editing.id}
                projectId={projectId}
                towers={towers.data ?? []}
                plan={editing === 'new' ? undefined : editing}
                onCancel={() => setEditing(null)}
                onSaved={() => {
                  setEditing(null)
                  setPlanRev((n) => n + 1)
                }}
              />
            </div>
          )}
          {plans.error ? (
            <Problem>{errorMessage(plans.error)}</Problem>
          ) : (
            <ul className="mt-2 flex flex-col gap-2">
              {(plans.data ?? []).map((p) => (
                <li key={p.id} className="rounded-control border border-line px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-body">{p.name}</span>
                    <span className="flex items-center gap-2">
                      {p.towerId && (
                        <Badge tone="outline">Tower {towerName(p.towerId) ?? ''}</Badge>
                      )}
                      {p.isDefault && <Badge tone="info">Default</Badge>}
                      {!p.isActive && <Badge tone="neutral">Not in use</Badge>}
                      {canManage && editing === null && (
                        <Button
                          variant="ghost"
                          className="h-[28px] px-2"
                          aria-label={`Edit ${p.name}`}
                          onClick={() => setEditing(p)}
                        >
                          Edit
                        </Button>
                      )}
                    </span>
                  </div>
                  <ol className="mt-1 flex flex-col gap-1" aria-label={`${p.name} stages`}>
                    {p.milestones.map((m) => (
                      <li
                        key={m.id}
                        className="flex items-center justify-between gap-2 text-caption text-foreground-muted"
                      >
                        <span>
                          {m.name} · {m.percent}%
                          {m.expectedOn ? ` · expected ${fmtDay(m.expectedOn)}` : ''}
                        </span>
                        {m.trigger === 'on_stage' &&
                          (m.completedOn ? (
                            <Badge tone="success">Done {fmtDay(m.completedOn)}</Badge>
                          ) : (
                            canManage &&
                            p.isActive && (
                              <Button
                                className="h-[26px] px-2"
                                disabled={busy !== undefined}
                                onClick={() => void stageDone(p, m.seq, m.name)}
                              >
                                Mark done
                              </Button>
                            )
                          ))}
                      </li>
                    ))}
                  </ol>
                </li>
              ))}
              {plans.data?.length === 0 && (
                <li className="text-caption text-foreground-muted">No payment plan yet.</li>
              )}
            </ul>
          )}
        </section>
        <section aria-label="Booking schedule" className="flex flex-col gap-3">
          <h3 className="text-subheading">A booking&apos;s schedule</h3>
          <BuyerPicker projectId={projectId} picked={picked} onPick={setPicked} />
          {picked && book.data && (
            <ul className="flex flex-col gap-2">
              {book.data.milestones.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center justify-between gap-3 rounded-control border border-line px-3 py-2"
                >
                  <span>
                    <span className="block text-body">{m.name}</span>
                    <span className="block text-caption text-foreground-muted">
                      {m.percent}% · {inr(m.amount)} · {TRIGGER[m.trigger] ?? m.trigger}
                      {m.dueOn ? ` · due ${fmtDay(m.dueOn)}` : ''}
                    </span>
                  </span>
                  {m.invoiceId ? (
                    <Badge tone="success">
                      <Check size={11} /> Invoiced
                    </Badge>
                  ) : m.trigger === 'on_stage' && !m.completed && canManage ? (
                    <Button
                      className="h-[32px] px-[10px]"
                      disabled={busy === m.id}
                      onClick={() => void complete(m.id, m.name)}
                    >
                      Mark complete
                    </Button>
                  ) : (
                    <Badge tone="neutral">{m.completed ? 'Complete' : 'Waiting'}</Badge>
                  )}
                </li>
              ))}
              {book.data.milestones.length === 0 && (
                <li className="text-caption text-foreground-muted">
                  No schedule yet. Raise an invoice to set one up.
                </li>
              )}
            </ul>
          )}
          {error && <Problem>{error}</Problem>}
        </section>
      </div>
    </Drawer>
  )
}
