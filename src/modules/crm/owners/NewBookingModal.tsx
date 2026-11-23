import { useCallback, useMemo, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { ApiError } from '@shared/api/client'
import { useSession } from '@shared/auth/session'
import { useCan } from '@shared/auth/useCan'
import { Button, Modal, useToast } from '@shared/components'
import { cn } from '@shared/utils/cn'
import {
  createBooking,
  createCustomer,
  errorText,
  findBookableUnits,
  findLeads,
  holdUnit,
  listProjects,
  PERM,
  possibleMatches,
  releaseUnit,
  replaceParties,
  updateDetails,
  type BookableUnit,
  type CustomerInput,
  type LeadPick,
  type PartyInput,
} from './api'
import {
  firstBadStep,
  emptyForm,
  leadName,
  normalizeMobile,
  priceInputs,
  STEPS,
  validate,
  wire,
  costSheet,
  type Applicant,
  type BookingForm,
  type Errors,
  type StepId,
} from './bookingForm'
import { clearDraft, loadDraft, saveDraft, type Draft } from './bookingDraft'
import { ApplicantsStep, CostStep, LeadStep, PaymentStep, ReviewStep } from './BookingSteps'
import { useDebounced, useLoad } from './hooks'

type Props = {
  open: boolean
  onClose: () => void
  /** The project the Owners page is showing; the form starts on it. */
  projectId: string
  /** Called with the new booking's id once it is saved. */
  onCreated: (bookingId: string) => void
}

/**
 * The five-step "New booking" form. The booking itself is made by the Sales API from a lead and a
 * unit; the applicants and the corpus fund are saved to Owners afterwards. Totals are the server's:
 * the cost sheet is sent as a discount and charge lines so the agreement value matches the screen.
 */
export default function NewBookingModal({ open, onClose, projectId, onCreated }: Props) {
  if (!open) return null
  return <Wizard projectId={projectId} onClose={onClose} onCreated={onCreated} />
}

const newKey = () => crypto.randomUUID().replace(/-/g, '')
const bookingLabel = (n: string | number) => (/^\d+$/.test(String(n)) ? `#${n}` : String(n))

function applicantInput(
  a: Applicant,
  leadId: string | null,
): CustomerInput & { full_name: string } {
  const address = [a.address.trim(), a.landmark.trim() && `Near ${a.landmark.trim()}`]
    .filter(Boolean)
    .join(', ')
  const text = (v: string) => (v.trim() ? v.trim() : undefined)
  const aadhaar = a.aadhaar.replace(/\s/g, '')
  return {
    full_name: a.fullName.trim(),
    phone: normalizeMobile(a.mobile) ?? undefined,
    email: text(a.email),
    date_of_birth: text(a.dob),
    address_line: text(address.slice(0, 300)),
    city: text(a.city),
    state: text(a.state),
    postal_code: text(a.postalCode),
    pan: text(a.pan.toUpperCase()),
    // Only the last four digits ever leave the form.
    aadhaar_last4: aadhaar.length === 12 ? aadhaar.slice(-4) : undefined,
    ...(leadId ? { source_lead_id: leadId } : {}),
  }
}

/**
 * Saves what the booking needs beyond the Sales call: the applicants as customers and buyers, and
 * the corpus fund and caution deposit. The booking exists by now, so a failure here is reported
 * as a note, never as a failed booking.
 */
async function saveAround(
  projectId: string,
  bookingId: string,
  form: BookingForm,
): Promise<string[]> {
  const notes: string[] = []
  const people = form.second ? form.applicants : [form.applicants[0]]
  try {
    const parties: PartyInput[] = []
    for (const [i, applicant] of people.entries()) {
      let id: string
      try {
        id = (
          await createCustomer(applicantInput(applicant, i === 0 ? form.leadId : null), newKey())
        ).id
      } catch (error) {
        // The same person is already a customer: use that record instead of making a second one.
        const match = error instanceof ApiError ? possibleMatches(error)[0] : undefined
        if (!match) throw error
        id = match.customer_id
      }
      parties.push({
        customer_id: id,
        role: i === 0 ? 'primary' : 'co_owner',
        share_percent: people.length === 1 ? '100.00' : '50.00',
      })
    }
    await replaceParties(projectId, bookingId, parties)
  } catch (error) {
    notes.push(`The applicants were not saved (${errorText(error)}). Add them from the booking.`)
  }
  const c = costSheet(form)
  if (c.corpusFund > 0 || c.cautionDeposit > 0) {
    try {
      await updateDetails(
        projectId,
        bookingId,
        { corpus_fund: wire(c.corpusFund), maintenance_deposit: wire(c.cautionDeposit) },
        0,
      )
    } catch (error) {
      notes.push(`The corpus fund and caution deposit were not saved (${errorText(error)}).`)
    }
  }
  return notes
}

const SHOWN_ALWAYS: readonly StepId[] = ['applicants', 'cost', 'payment']

function Wizard({ projectId, onClose, onCreated }: Omit<Props, 'open'>) {
  const toast = useToast()
  const userId = useSession()?.id ?? 'anonymous'
  const canEditOwners = useCan(PERM.edit)

  const draft = useMemo(() => loadDraft(userId, projectId), [userId, projectId])
  const [form, setForm] = useState<BookingForm>(() => draft?.form ?? emptyForm(projectId))
  const [lead, setLead] = useState<LeadPick | null>(draft?.lead ?? null)
  const [unit, setUnit] = useState<BookableUnit | null>(draft?.unit ?? null)
  const [held, setHeld] = useState<string | null>(draft?.heldUnitId ?? null)
  const [resumed, setResumed] = useState(draft !== null)
  const [step, setStep] = useState(0)
  const [visited, setVisited] = useState<ReadonlySet<number>>(new Set([0]))
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState<'save' | 'submit' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [leadSearch, setLeadSearch] = useState('')
  // One key per distinct request: a retry of an unchanged form reuses it, an edit gets a new one.
  const key = useRef(newKey())

  const update = useCallback((change: (f: BookingForm) => BookingForm) => {
    key.current = newKey()
    setError(null)
    setForm(change)
  }, [])
  const patch = useCallback(
    (change: Partial<BookingForm>) => update((f) => ({ ...f, ...change })),
    [update],
  )

  const leadQ = useDebounced(leadSearch)
  const projects = useLoad(listProjects)
  const leads = useLoad(
    useCallback(
      () => (form.projectId ? findLeads(form.projectId, leadQ) : Promise.resolve([])),
      [form.projectId, leadQ],
    ),
  )
  const units = useLoad(
    useCallback(
      () => (form.projectId ? findBookableUnits(form.projectId, '', 200) : Promise.resolve([])),
      [form.projectId],
    ),
  )
  const unitRows = useMemo(() => {
    const rows = units.state.status === 'ready' ? units.state.data : []
    // A held draft unit is no longer "open", but it is the one this form is for.
    return unit && unit.id === form.unitId && !rows.some((u) => u.id === unit.id)
      ? [unit, ...rows]
      : rows
  }, [units.state, unit, form.unitId])

  const errors = useMemo(() => validate(form), [form])
  const visible = (id: StepId): Errors => (tried || SHOWN_ALWAYS.includes(id) ? errors[id] : {})
  const bad = (id: StepId) => Object.keys(errors[id]).length > 0

  const go = (to: number) => {
    setStep(to)
    setVisited((v) => new Set(v).add(to))
  }

  const pickProject = (id: string) => {
    setLead(null)
    setUnit(null)
    update((f) => ({ ...f, projectId: id, leadId: '', unitId: '', listPrice: '', unitCost: '' }))
  }
  const pickLead = (l: LeadPick) => {
    setLead(l)
    update((f) => ({
      ...f,
      leadId: l.id,
      applicants: [
        { ...f.applicants[0], fullName: leadName(l), mobile: l.phone ?? '', email: l.email ?? '' },
        f.applicants[1],
      ],
    }))
  }
  const pickUnit = (id: string) => {
    const u = unitRows.find((r) => r.id === id) ?? null
    setUnit(u)
    update((f) => ({
      ...f,
      unitId: id,
      listPrice: u ? String(Number(u.price)) : '',
      unitCost: u ? String(Number(u.price)) : '',
      superBuiltUp: u ? String(Number(u.saleable_area)) : '',
      carpet: u ? String(Number(u.carpet_area)) : '',
      builtUp: '',
    }))
  }
  const editApplicant = (index: 0 | 1, change: Partial<Applicant>) =>
    update((f) => {
      const applicants: BookingForm['applicants'] = [f.applicants[0], f.applicants[1]]
      applicants[index] = { ...applicants[index], ...change }
      return { ...f, applicants }
    })

  const discard = async () => {
    if (held) await releaseUnit(form.projectId, held).catch(() => undefined)
    clearDraft(userId, projectId)
    setHeld(null)
    setResumed(false)
    setLead(null)
    setUnit(null)
    setForm(emptyForm(projectId))
    setVisited(new Set([0]))
    setStep(0)
    setTried(false)
    toast('Draft discarded')
  }

  const saveAsDraft = async () => {
    if (!form.unitId) return setError('Choose a unit first: the draft holds it for you.')
    setBusy('save')
    setError(null)
    try {
      if (held && held !== form.unitId) {
        await releaseUnit(form.projectId, held).catch(() => undefined)
      }
      if (held !== form.unitId) await holdUnit(form.projectId, form.unitId)
      const next: Draft = { form, lead, unit, heldUnitId: form.unitId }
      if (!saveDraft(userId, projectId, next)) {
        setError('This browser would not keep the draft. The unit is held, but the form is lost.')
        return
      }
      setHeld(form.unitId)
      toast('Draft saved. The unit is held for you.')
      onClose()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(null)
    }
  }

  const submit = async () => {
    setTried(true)
    const target = firstBadStep(errors)
    if (target !== null) {
      go(target)
      return
    }
    setBusy('submit')
    setError(null)
    try {
      const { discount, lines } = priceInputs(form)
      const made = await createBooking(
        form.projectId,
        {
          unitId: form.unitId,
          leadId: form.leadId,
          tokenAmount: form.amount,
          bookedOn: form.bookedOn,
          discount,
          chargeLines: lines,
        },
        key.current,
      )
      clearDraft(userId, projectId)
      const notes = canEditOwners
        ? await saveAround(form.projectId, made.id, form)
        : ['The applicants were not saved: that needs the Owners edit permission.']
      toast([`Booking ${bookingLabel(made.booking_number)} created`, ...notes].join('. '))
      onCreated(made.id)
      onClose()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(null)
    }
  }

  const canNext = !bad('lead')
  return (
    <Modal
      open
      onClose={onClose}
      title="New booking"
      subtitle="Fern booking form — the unit is held while the booking is a draft. Totals are recalculated by the server."
      className="max-w-[900px]"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <Button
            className="border-transparent"
            disabled={step === 0 || busy !== null}
            onClick={() => go(step - 1)}
          >
            <ChevronLeft size={14} className="mr-2" /> Back
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            {step < STEPS.length - 1 && (step > 0 || canNext) && (
              <Button disabled={busy !== null} onClick={() => go(step + 1)}>
                Next <ChevronRight size={14} className="ml-2" />
              </Button>
            )}
            <Button disabled={busy !== null || !form.unitId} onClick={() => void saveAsDraft()}>
              {busy === 'save' ? 'Saving…' : 'Save draft'}
            </Button>
            <Button
              variant="primary"
              disabled={busy !== null || bad('lead')}
              onClick={() => void submit()}
            >
              <Check size={14} className="mr-2" />
              {busy === 'submit' ? 'Submitting…' : 'Submit booking'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <nav aria-label="Booking steps" className="flex flex-wrap gap-2">
          {STEPS.map((s, i) => {
            const problem = visited.has(i) && i !== step && bad(s.id)
            return (
              <button
                key={s.id}
                type="button"
                aria-current={i === step ? 'step' : undefined}
                onClick={() => go(i)}
                className={cn(
                  'inline-flex h-[34px] items-center gap-2 rounded-full border px-4 text-body',
                  i === step
                    ? 'border-brand bg-brand font-semibold text-white'
                    : problem
                      ? 'border-danger text-danger'
                      : 'border-line-input text-foreground-muted',
                )}
              >
                <span className="font-semibold">{i + 1}</span> {s.label}
              </button>
            )
          })}
        </nav>

        {resumed && (
          <p
            role="status"
            className="flex items-center justify-between gap-3 rounded-control bg-pale px-3 py-2 text-body text-foreground-ink"
          >
            <span>Continuing your saved draft. PAN and Aadhaar are not kept in drafts.</span>
            <Button className="h-[28px] px-3" onClick={() => void discard()}>
              Discard draft
            </Button>
          </p>
        )}

        {step === 0 && (
          <LeadStep
            form={form}
            errors={visible('lead')}
            projects={projects.state.status === 'ready' ? projects.state.data : []}
            leads={{
              loading: leads.state.status === 'loading',
              error: leads.state.status === 'error' ? leads.state.message : null,
              rows: leads.state.status === 'ready' ? leads.state.data : [],
            }}
            units={{
              loading: units.state.status === 'loading',
              error: units.state.status === 'error' ? units.state.message : null,
              rows: unitRows,
            }}
            leadSearch={leadSearch}
            onLeadSearch={setLeadSearch}
            onPickLead={pickLead}
            onPickProject={pickProject}
            onPickUnit={pickUnit}
            patch={patch}
          />
        )}
        {step === 1 && (
          <ApplicantsStep
            form={form}
            errors={visible('applicants')}
            onApplicant={editApplicant}
            onSecond={(second) => patch({ second })}
          />
        )}
        {step === 2 && <CostStep form={form} errors={visible('cost')} patch={patch} />}
        {step === 3 && <PaymentStep form={form} errors={visible('payment')} patch={patch} />}
        {step === 4 && (
          <ReviewStep form={form} errors={visible('review')} unit={unit} patch={patch} />
        )}

        {error && (
          <p role="alert" className="text-body text-danger">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
