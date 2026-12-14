import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { useCan } from '@shared/auth/useCan'
import { Button, Modal, useToast } from '@shared/components'
import { cn } from '@shared/utils/cn'
import {
  createBooking,
  discardBookingDraft,
  errorText,
  findBookableUnits,
  findLeads,
  getBookingDetail,
  getBookingDraft,
  getBookingTerms,
  isApiError,
  listProjects,
  PERM,
  possibleMatches,
  saveBookingDraft,
  uploadDocument,
  type BookableUnit,
  type BookingDraft,
  type LeadPick,
  type PossibleMatch,
} from './api'
import {
  applicantFor,
  bookingRequest,
  draftPayload,
  emptyForm,
  firstBadStep,
  leadName,
  readDraft,
  STEPS,
  validate,
  type Abilities,
  type Applicant,
  type BookingForm,
  type Errors,
  type StepId,
} from './bookingForm'
import { ApplicantsStep, CostStep, LeadStep, PaymentStep, ReviewStep } from './BookingSteps'
import { useDebounced, useLoad } from './hooks'

type Props = {
  open: boolean
  onClose: () => void
  /** The project the Owners page is showing; the form starts on it. */
  projectId: string
  /** Called with the new booking's id once it is saved. */
  onCreated: (bookingId: string) => void
  /** Start on this unit, as when "Book this flat" is pressed on the inventory page. */
  startUnit?: { id: string; number: string }
  /** Start with this lead pre-selected, as when "Convert" is pressed on an Opportunity. */
  startLeadId?: string
  /** Full lead details when opened from a specific lead/opportunity page. */
  startLead?: LeadPick
}

/**
 * The five-step "New booking" form. One request to the Sales API makes the booking, its buyers, its
 * deposits and its receipt together, and the server works out every total: the cost sheet here is
 * only a preview. An unfinished form is the person's draft on the server, which holds the unit.
 */
export default function NewBookingModal({ open, ...rest }: Props) {
  if (!open) return null
  return <Draft {...rest} />
}

const newKey = () => crypto.randomUUID().replace(/-/g, '')

/**
 * Each applicant's photo becomes their customer's KYC photo. The booking is already made, so a
 * failed upload does not undo it: the count of photos that could not be uploaded is returned.
 */
async function uploadPhotos(form: BookingForm, bookingId: string): Promise<number> {
  const people = form.second ? form.applicants : [form.applicants[0]]
  const photos = people.map((a) => a.photo ?? null)
  if (!photos.some(Boolean)) return 0
  let missed = 0
  try {
    // The buyers are saved in the applicants' order: the primary first, then the co-owner.
    const { parties } = await getBookingDetail(form.projectId, bookingId)
    await Promise.all(
      photos.map(async (photo, i) => {
        const customerId = parties[i]?.customer_id
        if (!photo) return
        if (!customerId) {
          missed += 1
          return
        }
        try {
          await uploadDocument({ customerId }, 'kyc_photo', photo)
        } catch {
          missed += 1
        }
      }),
    )
  } catch {
    missed = photos.filter(Boolean).length
  }
  return missed
}
const bookingLabel = (n: string | number) => (/^\d+$/.test(String(n)) ? `#${n}` : String(n))

/** Looks for the person's saved draft before the form opens, so a draft is never typed over. */
function Draft({
  projectId,
  onClose,
  onCreated,
  startUnit,
  startLeadId,
  startLead,
}: Omit<Props, 'open'>) {
  const draft = useLoad(useCallback(() => getBookingDraft(projectId), [projectId]))
  if (draft.state.status !== 'ready') {
    const failed = draft.state.status === 'error' ? draft.state.message : null
    return (
      <Modal open onClose={onClose} title="New booking" className="max-w-[900px]">
        {failed ? (
          <div role="alert" className="flex flex-col items-start gap-3 text-body text-danger">
            <p>Your saved draft could not be checked. {failed}</p>
            <Button onClick={draft.reload}>Try again</Button>
          </div>
        ) : (
          <p role="status" className="text-body text-foreground-muted">
            Checking for a saved draft…
          </p>
        )}
      </Modal>
    )
  }
  return (
    <Wizard
      saved={draft.state.data}
      projectId={projectId}
      onClose={onClose}
      onCreated={onCreated}
      startUnit={startUnit}
      startLeadId={startLeadId}
      startLead={startLead}
    />
  )
}

const SHOWN_ALWAYS: readonly StepId[] = ['applicants', 'cost', 'payment']

function Wizard({
  saved,
  projectId,
  onClose,
  onCreated,
  startUnit,
  startLeadId,
  startLead,
}: Omit<Props, 'open'> & { saved: BookingDraft | null }) {
  const toast = useToast()
  const canEditOwners = useCan(PERM.edit)
  const canRecordPayments = useCan(PERM.payments)
  const can = useMemo<Abilities>(
    () => ({ applicants: canEditOwners, payments: canRecordPayments }),
    [canEditOwners, canRecordPayments],
  )

  const restored = useMemo(() => (saved ? readDraft(saved, projectId) : null), [saved, projectId])
  const [form, setForm] = useState<BookingForm>(() => {
    if (restored) return restored.form
    const base = emptyForm(projectId)
    if (!startLead) return base
    return {
      ...base,
      leadId: startLead.id,
      applicants: [
        {
          ...base.applicants[0],
          fullName: leadName(startLead),
          mobile: startLead.phone ?? '',
          email: startLead.email ?? '',
        },
        base.applicants[1],
      ],
    }
  })
  // The terms come from the chosen project: its own, or the default terms.
  const termsLoad = useLoad(useCallback(() => getBookingTerms(form.projectId), [form.projectId]))
  const terms = termsLoad.state.status === 'ready' ? termsLoad.state.data : null
  const [lead, setLead] = useState<LeadPick | null>(restored?.lead ?? startLead ?? null)
  const [leadLocked, setLeadLocked] = useState(Boolean(startLead || startLeadId))
  const [unit, setUnit] = useState<BookableUnit | null>(restored?.unit ?? null)
  // The project the saved draft belongs to, while there is one.
  const [draftProject, setDraftProject] = useState<string | null>(saved ? projectId : null)
  const [holdEnded, setHoldEnded] = useState(
    saved !== null && saved.unit_id !== null && !saved.unit_held,
  )
  const [step, setStep] = useState(0)
  const [visited, setVisited] = useState<ReadonlySet<number>>(new Set([0]))
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState<'save' | 'submit' | 'discard' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [matches, setMatches] = useState<PossibleMatch[]>([])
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
      () => (form.projectId ? findBookableUnits(form.projectId, '', 100) : Promise.resolve([])),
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

  const errors = useMemo(() => validate(form, can), [form, can])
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
    setMatches([])
    update((f) => ({
      ...f,
      leadId: l.id,
      applicants: [
        {
          ...f.applicants[0],
          customerId: undefined,
          fullName: leadName(l),
          mobile: l.phone ?? '',
          email: l.email ?? '',
        },
        f.applicants[1],
      ],
    }))
  }
  const pickUnit = (id: string) => takeUnit(id, unitRows.find((r) => r.id === id) ?? null)
  const takeUnit = (id: string, u: BookableUnit | null) => {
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
  // The flat chosen on the inventory page. A saved draft for another unit is not typed over: the
  // person finishes or discards it first, and the flat is filled in once it is discarded.
  const otherDraft = startUnit !== undefined && saved !== null && saved.unit_id !== startUnit.id
  const [pendingStart, setPendingStart] = useState(startUnit !== undefined && saved === null)
  useEffect(() => {
    if (!pendingStart || !startUnit) return
    let live = true
    // Asked by number, so a project with many open flats still finds it.
    findBookableUnits(form.projectId, startUnit.number, 20)
      .then((rows) => {
        if (!live) return
        setPendingStart(false)
        const u = rows.find((r) => r.id === startUnit.id)
        if (u) takeUnit(u.id, u)
        else setError(`${startUnit.number} is no longer open for booking. Choose another unit.`)
      })
      .catch((e: unknown) => {
        if (!live) return
        setPendingStart(false)
        setError(errorText(e))
      })
    return () => {
      live = false
    }
    // takeUnit is recreated each render; the start unit is filled in once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingStart, startUnit, form.projectId])

  useEffect(() => {
    if (!startLeadId || saved !== null || lead !== null) return
    let live = true
    findLeads(form.projectId, '')
      .then((rows) => {
        if (!live) return
        const found = rows.find((r) => r.id === startLeadId)
        if (found) pickLead(found)
      })
      .catch(() => {})
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startLeadId, form.projectId])

  const editApplicant = (index: 0 | 1, change: Partial<Applicant>) =>
    update((f) => {
      const applicants: BookingForm['applicants'] = [f.applicants[0], f.applicants[1]]
      applicants[index] = { ...applicants[index], ...change }
      return { ...f, applicants }
    })
  /** Send the chosen customer's id for the applicant it matches, so no second customer is made. */
  const chooseMatch = (match: PossibleMatch) => {
    const index = applicantFor(form, match)
    if (index !== null) editApplicant(index, { customerId: match.customer_id })
    setMatches((rows) => rows.filter((m) => m.customer_id !== match.customer_id))
  }

  const discard = async () => {
    setBusy('discard')
    setError(null)
    try {
      await discardBookingDraft(draftProject ?? form.projectId)
    } catch (e) {
      setError(errorText(e))
      setBusy(null)
      return
    }
    setBusy(null)
    setDraftProject(null)
    setHoldEnded(false)
    setLead(null)
    setUnit(null)
    setMatches([])
    key.current = newKey()
    setForm(emptyForm(projectId))
    setVisited(new Set([0]))
    setStep(0)
    setTried(false)
    if (startUnit) setPendingStart(true)
    toast('Draft discarded')
  }

  const saveAsDraft = async () => {
    if (!form.unitId) return setError('Choose a unit first: the draft holds it for you.')
    setBusy('save')
    setError(null)
    try {
      await saveBookingDraft(form.projectId, {
        lead_id: form.leadId || null,
        unit_id: form.unitId,
        form: draftPayload(form, lead, unit),
      })
      if (draftProject && draftProject !== form.projectId) {
        // The form moved to another project: the old project's draft and its hold go.
        await discardBookingDraft(draftProject).catch(() => undefined)
      }
      toast('Draft saved. The unit is held for you.')
      onClose()
    } catch (e) {
      // For example 409: the unit cannot be held. The draft is as it was, so the form stays open.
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
      const made = await createBooking(form.projectId, bookingRequest(form, can), key.current)
      // The server removes the draft and turns its hold into the booking.
      const missed = await uploadPhotos(form, made.id)
      toast(
        missed > 0
          ? `Booking ${bookingLabel(made.booking_number)} created. ${missed} photo(s) could not be uploaded; add them from the owner's documents.`
          : `Booking ${bookingLabel(made.booking_number)} created`,
      )
      onCreated(made.id)
      onClose()
    } catch (e) {
      const found = isApiError(e, 'possible_duplicates') ? possibleMatches(e) : []
      if (found.length > 0) {
        // Nothing was saved. Show who matched, on the step where it is settled.
        setMatches(found)
        go(1)
      } else {
        setError(errorText(e))
      }
    } finally {
      setBusy(null)
    }
  }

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
            {step < STEPS.length - 1 && (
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

        {draftProject !== null && (
          <div className="flex flex-col gap-2">
            <p
              role="status"
              className="flex items-center justify-between gap-3 rounded-control bg-pale px-3 py-2 text-body text-foreground-ink"
            >
              <span>
                {otherDraft && form.unitId !== startUnit?.id
                  ? `You have a saved draft for ${unit?.number ?? 'another unit'}. Discard it to book ${startUnit?.number}, or finish it first.`
                  : 'Continuing your saved draft. PAN and Aadhaar are not kept in drafts.'}
              </span>
              <Button
                className="h-[28px] px-3"
                disabled={busy !== null}
                onClick={() => void discard()}
              >
                Discard draft
              </Button>
            </p>
            {holdEnded && (
              <p
                role="alert"
                className="rounded-control bg-warning-soft px-3 py-2 text-body text-warning"
              >
                The hold on this unit has ended. Check that the unit is still available before you
                submit; saving the draft holds it again.
              </p>
            )}
          </div>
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
            lockedLead={leadLocked && lead && form.leadId === lead.id ? lead : null}
            onUnlockLead={() => setLeadLocked(false)}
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
            canEdit={can.applicants}
            matches={matches}
            onApplicant={editApplicant}
            onSecond={(second) => patch({ second })}
            onUseMatch={chooseMatch}
            onDismissMatches={() => setMatches([])}
          />
        )}
        {step === 2 && (
          <CostStep
            form={form}
            errors={visible('cost')}
            canDeposit={can.applicants}
            patch={patch}
          />
        )}
        {step === 3 && (
          <PaymentStep
            form={form}
            errors={visible('payment')}
            canPay={can.payments}
            patch={patch}
          />
        )}
        {step === 4 && (
          <ReviewStep
            form={form}
            errors={visible('review')}
            unit={unit}
            canPay={can.payments}
            terms={terms}
            patch={patch}
          />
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
