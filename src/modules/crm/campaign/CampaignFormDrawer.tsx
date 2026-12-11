import { useState } from 'react'
import { Lock, Sparkles } from 'lucide-react'
import { ApiError, errorMessage } from '@shared/api/client'
import {
  EMPTY_AUDIENCE,
  MAX_CHANNELS,
  MAX_CONTACTED_DAYS,
  MAX_REPEAT_DAYS,
  channelsFor,
  createCampaign,
  hasIncluded,
  previewAudience,
  previewTracking,
  updateCampaign,
  type AudiencePreview,
  type Campaign,
  type CampaignAudience,
  type CampaignChannel,
  type CampaignInput,
  type CampaignKind,
  type CampaignStatus,
} from '@shared/api/campaigns'
import {
  addMembers,
  createList,
  listLists,
  loadMembers,
  type MemberRow,
  type Named,
} from '@shared/api/audiences'
import { useAsync } from '@shared/api/useAsync'
import {
  Button,
  Checkbox,
  Chip,
  Drawer,
  FormField,
  Input,
  Modal,
  SearchField,
  Select,
  Textarea,
} from '@shared/components'
import { cn } from '@shared/utils/cn'
import { inrShort, parseRupees } from '@shared/utils/format'
import { CAMPAIGN_PRESETS, WIZARD_STEPS, type CampaignPreset } from './campaignPresets'
import { changeable, leadsText, lockNote, peopleText, pickedListName } from './campaignText'
import { count } from './rules'
import { useDebounced } from './useDebounced'
import { useCampaignChoices } from './useLookups'

const KINDS: readonly { id: CampaignKind; title: string; hint: string }[] = [
  {
    id: 'engagement',
    title: 'Reach leads we already have',
    hint: 'Engagement: pick lists and segments of this project’s leads.',
  },
  {
    id: 'acquisition',
    title: 'Bring in new leads',
    hint: 'Acquisition: ads, portals or expos, counted by campaign name.',
  },
]

const CHIP_OFF = 'disabled:cursor-not-allowed disabled:opacity-50'

type Form = {
  name: string
  kind: CampaignKind
  objective: string
  channels: string[]
  ownerId: string | null
  /** As typed: 95 L, 1.4 Cr, 9500000. */
  budget: string
  startDate: string
  endDate: string
  message: string
  trackingName: string
  audience: CampaignAudience
  /** Recurring: days between occurrences as typed, empty for a one-off campaign. */
  repeatEvery: string
  repeatUntil: string
}

const formOf = (c: Campaign | undefined): Form => ({
  name: c?.name ?? '',
  kind: c?.kind ?? 'engagement',
  objective: c?.objective ?? '',
  channels: c?.channels ?? [],
  ownerId: c?.ownerId ?? null,
  budget: c?.budget ? c.budget.toLocaleString('en-IN') : '',
  startDate: c?.startDate ?? '',
  endDate: c?.endDate ?? '',
  message: c?.message ?? '',
  trackingName: c?.trackingName ?? '',
  audience: c?.audience ?? EMPTY_AUDIENCE,
  repeatEvery: c?.repeatEveryDays ? String(c.repeatEveryDays) : '',
  repeatUntil: c?.repeatUntil ?? '',
})

const wholeNumber = (text: string): number | null =>
  /^\d+$/.test(text.trim()) ? Number(text.trim()) : null

/** What the form asks for: the audience for engagement, the campaign name for acquisition. */
function inputOf(f: Form): CampaignInput {
  const budget = parseRupees(f.budget)
  const base = {
    name: f.name.trim(),
    kind: f.kind,
    objective: f.objective.trim(),
    channels: f.channels,
    ownerId: f.ownerId,
    budget: budget === null || Number.isNaN(budget) ? null : budget,
    startDate: f.startDate || null,
    endDate: f.endDate || null,
    message: f.message.trim(),
    repeatEveryDays: wholeNumber(f.repeatEvery),
    repeatUntil: wholeNumber(f.repeatEvery) && f.repeatUntil ? f.repeatUntil : null,
  }
  return f.kind === 'engagement'
    ? { ...base, audience: f.audience }
    : { ...base, trackingName: f.trackingName.trim() || null }
}

function problemOf(f: Form): string | null {
  if (!f.name.trim()) return 'Give the campaign a name.'
  if (f.channels.length === 0) return 'Pick at least one channel.'
  if (Number.isNaN(parseRupees(f.budget))) return 'Write the budget like 95 L, 1.4 Cr or 9500000.'
  if (f.startDate && f.endDate && f.endDate < f.startDate)
    return 'The end date is before the start date.'
  const days = f.audience.skip_contacted_within_days
  if (days !== null && (!Number.isInteger(days) || days < 1 || days > MAX_CONTACTED_DAYS))
    return `Skip recently contacted leads for 1 to ${MAX_CONTACTED_DAYS} days.`
  if (f.repeatEvery.trim()) {
    const every = wholeNumber(f.repeatEvery)
    if (every === null || every < 1 || every > MAX_REPEAT_DAYS)
      return `Repeat every 1 to ${MAX_REPEAT_DAYS} days.`
    if (!f.startDate) return 'A recurring campaign needs a start date.'
    if (f.repeatUntil && f.repeatUntil < f.startDate)
      return 'The repeat end date is before the start date.'
  }
  return null
}

const KEYS = [
  'name',
  'kind',
  'objective',
  'channels',
  'ownerId',
  'budget',
  'startDate',
  'endDate',
  'message',
  'trackingName',
  'audience',
  'repeatEveryDays',
  'repeatUntil',
] as const

/** Lists compared as sets: the same channels picked in another order are no change. */
const norm = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(norm).sort()
    : v !== null && typeof v === 'object'
      ? Object.fromEntries(
          Object.entries(v)
            .map(([k, x]) => [k, norm(x)] as const)
            .sort(([a], [b]) => a.localeCompare(b)),
        )
      : v
const same = (a: unknown, b: unknown) =>
  JSON.stringify(norm(a ?? null)) === JSON.stringify(norm(b ?? null))

/** The fields that changed and that the status still lets change: all a PATCH needs to carry. */
function changesOf(
  form: CampaignInput,
  before: CampaignInput,
  status: CampaignStatus,
): Partial<CampaignInput> {
  const can = changeable(status)
  const out: Record<string, unknown> = {}
  for (const key of KEYS) {
    if (!(key in form)) continue
    const allowed =
      key === 'message' ||
      (can.fields && (key !== 'kind' || can.kind) && (key !== 'audience' || can.audience))
    if (allowed && !same(form[key], before[key])) out[key] = form[key]
  }
  return out as Partial<CampaignInput>
}

type Props = {
  projectId: string
  /** The campaign to edit, as the page last loaded it; none to create one. */
  campaign?: Campaign
  onClose: () => void
  onSaved: (campaign: Campaign) => void
  /** The server refused with a conflict (stale version, name taken): the page loads it again. */
  onConflict?: () => void
}

/**
 * Create a campaign or change one. Saving sends nothing: messages go out from the campaign page once it runs. Fields the
 * status no longer lets change are locked, and an edit sends only what changed.
 */
export default function CampaignFormDrawer({
  projectId,
  campaign,
  onClose,
  onSaved,
  onConflict,
}: Props) {
  const choices = useCampaignChoices(projectId)
  // What the form started from. Only fields changed since then are sent, even after a reload.
  const [baseline] = useState(campaign)
  const [form, setForm] = useState<Form>(() => formOf(campaign))
  const [step, setStep] = useState<'all' | number>('all')
  const [selectedPreset, setSelectedPreset] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // Leads picked by hand: saved into a list of their own, which the audience includes.
  const [picked, setPicked] = useState<Map<string, MemberRow>>(new Map())
  const [picking, setPicking] = useState(false)
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }))
  const setAudience = (patch: Partial<CampaignAudience>) =>
    setForm((f) => ({ ...f, audience: { ...f.audience, ...patch } }))
  const showStep = (n: number) => step === 'all' || step === n

  const applyPreset = (p: CampaignPreset) => {
    setSelectedPreset(p.id)
    setForm((f) => ({
      ...f,
      name: p.name,
      kind: p.kind,
      objective: p.objective,
      channels: [...p.channels],
      budget: p.budget,
      repeatEvery: p.repeatEvery,
      message: p.message,
      trackingName: p.kind === 'acquisition' ? p.name : f.trackingName,
      audience: {
        ...f.audience,
        skip_converted: p.skipConverted,
        skip_lost: p.skipLost,
        skip_booked: p.skipBooked,
      },
    }))
  }

  const status = campaign?.status ?? 'draft'
  const can = changeable(status)
  const note = lockNote(status)
  const budget = parseRupees(form.budget)
  const badBudget = Number.isNaN(budget)

  const owners: readonly Named[] =
    form.ownerId && !choices.owners.some((o) => o.id === form.ownerId)
      ? [{ id: form.ownerId, name: baseline?.ownerName ?? 'Current owner' }, ...choices.owners]
      : choices.owners

  const save = async () => {
    const problem = problemOf(form)
    if (problem) return setError(problem)
    let input = inputOf(form)
    setBusy(true)
    setError('')
    try {
      if (input.kind === 'engagement' && input.audience && picked.size > 0) {
        const listId = await savePicked(projectId, input.name, [...picked.keys()])
        const include = input.audience.include_lists
        const include_lists = include.includes(listId) ? include : [...include, listId]
        input = { ...input, audience: { ...input.audience, include_lists } }
        // Saved once: trying again after a failure does not add the leads twice.
        setPicked(new Map())
        setAudience({ include_lists })
      }
      if (!campaign || !baseline) {
        onSaved(await createCampaign(projectId, input))
        return
      }
      const before: CampaignInput = {
        ...inputOf(formOf(baseline)),
        trackingName: baseline.trackingName,
        audience: baseline.audience,
      }
      const changes = changesOf(input, before, campaign.status)
      if (Object.keys(changes).length === 0) return onClose()
      onSaved(await updateCampaign(projectId, campaign.id, campaign.version, changes))
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
      if (campaign && e instanceof ApiError && e.status === 409) onConflict?.()
    }
  }

  const a = form.audience
  return (
    <Drawer
      open
      title={campaign ? 'Edit campaign' : 'Create campaign'}
      subtitle="Plan who it is for and track what it brings. Saving sends nothing."
      onClose={onClose}
      footer={
        <>
          {typeof step === 'number' && step > 1 && (
            <Button onClick={() => setStep(step - 1)}>Previous</Button>
          )}
          {typeof step === 'number' && step < 7 && (
            <Button onClick={() => setStep(step + 1)}>Next step</Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy} onClick={() => void save()}>
            {campaign ? 'Save' : 'Create campaign'}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <div
          role="group"
          aria-label="7-step campaign builder"
          className="flex flex-wrap items-center gap-1.5 rounded-card border border-line bg-canvas p-2"
        >
          <Chip active={step === 'all'} onClick={() => setStep('all')}>
            All 7 steps
          </Chip>
          {WIZARD_STEPS.map((s) => (
            <Chip key={s.id} active={step === s.id} onClick={() => setStep(s.id)}>
              {s.label}
            </Chip>
          ))}
        </div>

        {note && (
          <p className="flex items-center gap-2 rounded-card border border-line bg-canvas px-3 py-2 text-caption text-foreground-body">
            <Lock size={14} aria-hidden="true" className="shrink-0" /> {note}
          </p>
        )}

        {showStep(1) && (
          <div className="flex flex-col gap-4">
            {!campaign && can.fields && (
              <section aria-label="Campaign presets" className="flex flex-col gap-2">
                <div className="flex items-center gap-1.5 text-label font-medium text-foreground-body">
                  <Sparkles size={14} aria-hidden="true" />
                  <span>Quick-start presets (10)</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CAMPAIGN_PRESETS.map((p) => (
                    <Chip
                      key={p.id}
                      active={selectedPreset === p.id}
                      onClick={() => applyPreset(p)}
                    >
                      {p.title}
                    </Chip>
                  ))}
                </div>
              </section>
            )}
            <FormField label="Name" required>
              <Input
                value={form.name}
                maxLength={120}
                placeholder="Diwali open house"
                disabled={!can.fields}
                onChange={(e) => set({ name: e.target.value })}
              />
            </FormField>
          </div>
        )}

        {showStep(2) && (
          <div className="flex flex-col gap-4">
            <fieldset className="flex flex-col gap-2" disabled={!can.kind}>
              <legend className="mb-2 text-label font-medium text-foreground-body">
                What is it for?
              </legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {KINDS.map((k) => (
                  <label
                    key={k.id}
                    className={cn(
                      'flex flex-col gap-1 rounded-card border px-3 py-2 transition-colors',
                      form.kind === k.id
                        ? 'border-brand bg-pale'
                        : 'border-line-input bg-surface hover:border-brand-light',
                      can.kind ? 'cursor-pointer' : 'cursor-not-allowed opacity-60',
                    )}
                  >
                    <span className="flex items-center gap-2 text-body font-medium text-foreground-ink">
                      <input
                        type="radio"
                        name="campaign-kind"
                        value={k.id}
                        checked={form.kind === k.id}
                        onChange={() => set({ kind: k.id })}
                        className="h-4 w-4 accent-brand"
                      />
                      {k.title}
                    </span>
                    <span className="text-caption text-foreground-muted">{k.hint}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <FormField label="Objective">
              <Input
                value={form.objective}
                maxLength={300}
                placeholder="40 site visits before Diwali"
                disabled={!can.fields}
                onChange={(e) => set({ objective: e.target.value })}
              />
            </FormField>

            <FormField label="Owner">
              <Select
                options={owners.map((o) => o.name)}
                placeholder="No owner"
                value={owners.find((o) => o.id === form.ownerId)?.name ?? ''}
                disabled={!can.fields}
                onChange={(e) =>
                  set({ ownerId: owners.find((o) => o.name === e.target.value)?.id ?? null })
                }
              />
            </FormField>
          </div>
        )}

        {showStep(3) && (
          <ChannelPicker
            kind={form.kind}
            value={form.channels}
            disabled={!can.fields}
            onChange={(channels) => set({ channels })}
          />
        )}

        {showStep(4) && (
          <div className="flex flex-col gap-4">
            <FormField
              label="Planned budget"
              error={badBudget ? 'Write it like 95 L, 1.4 Cr or 9500000' : undefined}
            >
              <Input
                aria-label="Planned budget"
                placeholder="5 L"
                value={form.budget}
                aria-invalid={badBudget || undefined}
                disabled={!can.fields}
                onChange={(e) => set({ budget: e.target.value })}
              />
              {budget !== null && !badBudget && (
                <span className="text-caption text-foreground-muted">{inrShort(budget)}</span>
              )}
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Start date">
                <Input
                  type="date"
                  value={form.startDate}
                  disabled={!can.fields}
                  onChange={(e) => set({ startDate: e.target.value })}
                />
              </FormField>
              <FormField label="End date">
                <Input
                  type="date"
                  value={form.endDate}
                  min={form.startDate || undefined}
                  disabled={!can.fields}
                  onChange={(e) => set({ endDate: e.target.value })}
                />
              </FormField>
            </div>

            <fieldset className="flex flex-col gap-2" disabled={!can.fields}>
              <legend className="mb-2 text-label font-medium text-foreground-body">Repeat</legend>
              <div className="flex flex-wrap items-center gap-2 text-body text-foreground-body">
                Repeat every
                <Input
                  aria-label="Repeat every (days)"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_REPEAT_DAYS}
                  className="w-[80px]"
                  placeholder="—"
                  value={form.repeatEvery}
                  onChange={(e) => set({ repeatEvery: e.target.value })}
                />
                days until
                <Input
                  aria-label="Repeat until"
                  type="date"
                  className="w-[170px]"
                  value={form.repeatUntil}
                  min={form.startDate || undefined}
                  disabled={!can.fields || !form.repeatEvery.trim()}
                  onChange={(e) => set({ repeatUntil: e.target.value })}
                />
              </div>
              <span className="text-caption text-foreground-muted">
                Leave empty for a one-off campaign. Each occurrence is its own campaign with the
                same plan and audience, scheduled automatically once the one before has started.
                Needs a start date; no end date repeats until you cancel.
              </span>
            </fieldset>
          </div>
        )}

        {showStep(5) && (
          <FormField label="Message, script or notes">
            <Textarea
              aria-label="Message, script or notes"
              value={form.message}
              maxLength={4000}
              placeholder="What the team will say or show"
              onChange={(e) => set({ message: e.target.value })}
            />
            <span className="text-caption text-foreground-muted">
              Notes for the team. Messages use the templates you pick when sending.
            </span>
          </FormField>
        )}

        {showStep(6) &&
          (form.kind === 'engagement' ? (
            <section aria-label="Audience" className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <h3 className="text-subheading text-foreground-ink">Who it reaches</h3>
                <p className="text-caption text-foreground-muted">
                  Leads in any included list or segment, minus the ones left out. Starting the
                  campaign fixes the audience.
                </p>
              </div>
              {can.audience ? (
                <AudienceCount projectId={projectId} audience={a} />
              ) : (
                <p className="rounded-card border border-line bg-canvas px-4 py-3 text-body text-foreground-body">
                  {campaign?.startedAt
                    ? `Fixed at ${peopleText(campaign.audienceSize)} when it started.`
                    : 'The audience can no longer change.'}
                </p>
              )}
              <SourcePicker
                label="Lists to include"
                options={choices.lists}
                value={a.include_lists}
                taken={a.exclude_lists}
                takenNote="Already left out"
                disabled={!can.audience}
                empty={choices.ready ? 'No lists yet.' : 'Loading lists…'}
                onChange={(include_lists) => setAudience({ include_lists })}
              />
              <SourcePicker
                label="Segments to include"
                options={choices.segments}
                value={a.include_segments}
                taken={a.exclude_segments}
                takenNote="Already left out"
                disabled={!can.audience}
                empty={choices.ready ? 'No segments yet.' : 'Loading segments…'}
                onChange={(include_segments) => setAudience({ include_segments })}
              />
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Button disabled={!can.audience} onClick={() => setPicking(true)}>
                    Pick leads
                  </Button>
                  {picked.size > 0 && (
                    <>
                      <span aria-label="Picked leads" className="text-caption text-foreground-body">
                        {leadsText(picked.size)} picked
                      </span>
                      <Button variant="ghost" onClick={() => setPicked(new Map())}>
                        Clear
                      </Button>
                    </>
                  )}
                </div>
                <span className="text-caption text-foreground-muted">
                  {picked.size > 0
                    ? `Saving puts them in the list “${pickedListName(form.name.trim() || 'Campaign')}” and includes it.`
                    : 'Add particular leads by hand: they are saved in a list of their own, which the campaign includes.'}
                </span>
              </div>
              <SourcePicker
                label="Lists to leave out"
                options={choices.lists}
                value={a.exclude_lists}
                taken={a.include_lists}
                takenNote="Already included"
                disabled={!can.audience}
                empty={choices.ready ? 'No lists yet.' : 'Loading lists…'}
                onChange={(exclude_lists) => setAudience({ exclude_lists })}
              />
              <SourcePicker
                label="Segments to leave out"
                options={choices.segments}
                value={a.exclude_segments}
                taken={a.include_segments}
                takenNote="Already included"
                disabled={!can.audience}
                empty={choices.ready ? 'No segments yet.' : 'Loading segments…'}
                onChange={(exclude_segments) => setAudience({ exclude_segments })}
              />
              <Checkbox
                label="Skip leads already converted to an opportunity"
                checked={a.skip_converted}
                disabled={!can.audience}
                onChange={(e) => setAudience({ skip_converted: e.target.checked })}
              />
              <Checkbox
                label="Skip lost and junk leads"
                checked={a.skip_lost}
                disabled={!can.audience}
                onChange={(e) => setAudience({ skip_lost: e.target.checked })}
              />
              <Checkbox
                label="Skip customers with a live booking"
                checked={a.skip_booked}
                disabled={!can.audience}
                onChange={(e) => setAudience({ skip_booked: e.target.checked })}
              />
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2 text-body text-foreground-body">
                  Skip leads another campaign or automation messaged in the last
                  <Input
                    aria-label="Skip leads contacted within days"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={MAX_CONTACTED_DAYS}
                    className="w-[80px]"
                    placeholder="—"
                    value={a.skip_contacted_within_days ?? ''}
                    disabled={!can.audience}
                    onChange={(e) =>
                      setAudience({
                        skip_contacted_within_days:
                          e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                  />
                  days
                </div>
                <span className="text-caption text-foreground-muted">
                  Checked at every send, so people are not messaged too often. Leave empty to send
                  regardless.
                </span>
              </div>
            </section>
          ) : (
            <section aria-label="Tracking" className="flex flex-col gap-3">
              <FormField label="Campaign name on incoming leads">
                <Input
                  aria-label="Campaign name on incoming leads"
                  value={form.trackingName}
                  maxLength={200}
                  placeholder="Diwali Google Search"
                  disabled={!can.fields}
                  onChange={(e) => set({ trackingName: e.target.value })}
                />
                <span className="text-caption text-foreground-muted">
                  Leads and Marketing spend with this campaign name are counted here (case and extra
                  spaces do not matter).
                </span>
              </FormField>
              <TrackingCount projectId={projectId} name={form.trackingName} />
            </section>
          ))}

        {showStep(7) && (
          <section
            aria-label="Campaign summary"
            className="rounded-card border border-line bg-canvas px-4 py-3 text-caption text-foreground-body"
          >
            <div className="font-medium text-foreground-ink">Review summary</div>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
              <span>Name: {form.name.trim() || '—'}</span>
              <span>Type: {form.kind}</span>
              <span>Channels: {form.channels.length}</span>
              <span>Budget: {budget ? inrShort(budget) : '—'}</span>
            </div>
          </section>
        )}

        {error && (
          <p role="alert" className="text-caption text-danger">
            {error}
          </p>
        )}
        <button type="submit" hidden />
      </form>
      {picking && (
        <PickLeadsModal
          projectId={projectId}
          initial={picked}
          onClose={() => setPicking(false)}
          onPicked={(next) => {
            setPicked(next)
            setPicking(false)
          }}
        />
      )}
    </Drawer>
  )
}

type ChannelPickerProps = {
  kind: CampaignKind
  value: readonly string[]
  disabled: boolean
  onChange: (value: string[]) => void
}

/** The channels that suit the kind come first; every other channel stays available. */
function ChannelPicker({ kind, value, disabled, onChange }: ChannelPickerProps) {
  const { suggested, others } = channelsFor(kind)
  const full = value.length >= MAX_CHANNELS
  const chip = (c: CampaignChannel) => {
    const on = value.includes(c.id)
    return (
      <Chip
        key={c.id}
        active={on}
        disabled={disabled || (!on && full)}
        className={CHIP_OFF}
        onClick={() => onChange(on ? value.filter((v) => v !== c.id) : [...value, c.id])}
      >
        {c.label}
      </Chip>
    )
  }
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-label font-medium text-foreground-body">Channels</legend>
      <div className="flex flex-wrap gap-2">{suggested.map(chip)}</div>
      <p className="text-caption text-foreground-muted">Other channels</p>
      <div className="flex flex-wrap gap-2">{others.map(chip)}</div>
      <p className="text-caption text-foreground-muted">
        Where the team will run it. Pick one or more, up to {MAX_CHANNELS}.
      </p>
    </fieldset>
  )
}

type SourcePickerProps = {
  label: string
  options: readonly Named[]
  value: readonly string[]
  /** Picked on the other side (included or left out): a source cannot be both. */
  taken: readonly string[]
  takenNote: string
  disabled: boolean
  empty: string
  onChange: (value: string[]) => void
}

function SourcePicker({
  label,
  options,
  value,
  taken,
  takenNote,
  disabled,
  empty,
  onChange,
}: SourcePickerProps) {
  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-label font-medium text-foreground-body">{label}</legend>
      {options.length === 0 ? (
        <p className="text-caption text-foreground-muted">{empty}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {options.map((o) => {
            const elsewhere = taken.includes(o.id)
            return (
              <Chip
                key={o.id}
                active={value.includes(o.id)}
                disabled={disabled || elsewhere}
                title={elsewhere ? takenNote : undefined}
                className={CHIP_OFF}
                onClick={() => toggle(o.id)}
              >
                {o.name}
              </Chip>
            )
          })}
        </div>
      )}
    </fieldset>
  )
}

/** "771 picked · 120 were in more than one, counted once · 30 left out → 621 people" */
function breakdown(p: AudiencePreview): string {
  const parts = [`${count(p.picked)} picked`]
  if (p.duplicatesRemoved > 0)
    parts.push(
      `${count(p.duplicatesRemoved)} ${p.duplicatesRemoved === 1 ? 'was' : 'were'} in more than one, counted once`,
    )
  if (p.excluded > 0) parts.push(`${count(p.excluded)} left out`)
  return `${parts.join(' · ')} → ${peopleText(p.total)}`
}

/** Who the audience reaches right now, updated as the choices change. */
function AudienceCount({ projectId, audience }: { projectId: string; audience: CampaignAudience }) {
  const wanted = useDebounced(JSON.stringify(audience), 400)
  const asked = JSON.parse(wanted) as CampaignAudience
  const ready = hasIncluded(asked)
  const preview = useAsync(`audience-preview:${projectId}:${wanted}`, () =>
    ready ? previewAudience(projectId, asked) : Promise.resolve(null),
  )
  const p = preview.data
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Audience count"
      className="flex flex-col gap-1 rounded-card border border-line bg-pale px-4 py-3"
    >
      <div className="text-caption text-foreground-muted">Reaches now</div>
      {!ready ? (
        <div className="text-body text-foreground-ink">
          Pick a list or segment to see who it reaches.
        </div>
      ) : preview.error ? (
        <div className="text-body text-danger">{errorMessage(preview.error)}</div>
      ) : preview.loading || !p ? (
        <div className="text-heading text-foreground-ink">Counting…</div>
      ) : (
        <>
          <div className="text-heading text-foreground-ink">{peopleText(p.total)}</div>
          <p className="text-caption text-foreground-body">{breakdown(p)}</p>
          {p.sources.length > 0 && (
            <ul aria-label="Each source on its own" className="mt-1 flex flex-col gap-[2px]">
              {p.sources.map((s) => (
                <li
                  key={`${s.kind}:${s.id}`}
                  className="flex justify-between gap-3 text-caption text-foreground-body"
                >
                  <span className="min-w-0 truncate">
                    {s.name} <span className="text-foreground-muted">({s.kind})</span>
                  </span>
                  <span className="tabular-nums">{count(s.count)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <p className="text-caption text-foreground-muted">
        Each person is counted once, however many lists and segments they are in.
      </p>
    </div>
  )
}

function trackingText({ leads, spend }: { leads: number; spend: number }): string {
  if (leads === 0 && spend === 0) return 'No leads or spend carry this name yet'
  const money = spend > 0 ? `${inrShort(spend)} of spend` : 'no spend'
  return `${leadsText(leads)} and ${money} already carry this name`
}

/** What already carries the campaign name, updated as it is typed. */
function TrackingCount({ projectId, name }: { projectId: string; name: string }) {
  const wanted = useDebounced(name.trim(), 400)
  const preview = useAsync(`tracking-preview:${projectId}:${wanted}`, () =>
    wanted ? previewTracking(projectId, wanted) : Promise.resolve(null),
  )
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Already tracked"
      className="rounded-card border border-line bg-pale px-4 py-3 text-body text-foreground-ink"
    >
      {!wanted
        ? 'Type the name to see the leads and spend that already carry it.'
        : preview.error
          ? errorMessage(preview.error)
          : preview.loading || !preview.data
            ? 'Counting…'
            : trackingText(preview.data)}
    </div>
  )
}

/**
 * The campaign's own list of hand-picked leads ("<name> – picked leads"), made the first time and
 * reused after, with the leads added. Answers the list id.
 */
async function savePicked(projectId: string, campaignName: string, leadIds: string[]) {
  const name = pickedListName(campaignName)
  const same = (n: string) => n.trim().toLowerCase() === name.toLowerCase()
  let list = (await listLists(projectId)).find((l) => same(l.name))
  if (!list) {
    try {
      list = await createList(projectId, {
        name,
        category: 'other',
        description: `Leads picked by hand for the campaign “${campaignName}”.`,
      })
    } catch (e) {
      // Made meanwhile (a name is unique): use that one.
      list = (await listLists(projectId)).find((l) => same(l.name))
      if (!list) throw e
    }
  }
  await addMembers(projectId, list.id, leadIds)
  return list.id
}

type PickProps = {
  projectId: string
  initial: Map<string, MemberRow>
  onClose: () => void
  onPicked: (picked: Map<string, MemberRow>) => void
}

/** Find leads by name, phone or email and tick the ones the campaign should reach. */
function PickLeadsModal({ projectId, initial, onClose, onPicked }: PickProps) {
  const [text, setText] = useState('')
  const q = useDebounced(text.trim(), 300)
  const found = useAsync(`campaign-pick:${projectId}:${q}`, () =>
    loadMembers(projectId, { q, limit: 20 }),
  )
  const [picked, setPicked] = useState<Map<string, MemberRow>>(() => new Map(initial))
  const toggle = (row: MemberRow) =>
    setPicked((current) => {
      const next = new Map(current)
      if (!next.delete(row.id)) next.set(row.id, row)
      return next
    })
  const rows = found.data?.items ?? []
  return (
    <Modal
      open
      title="Pick leads"
      subtitle="For this campaign"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => onPicked(picked)}>
            {picked.size === 1 ? 'Pick 1 lead' : `Pick ${picked.size} leads`}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <SearchField
          aria-label="Find leads"
          placeholder="Name, phone or email"
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoFocus
        />
        <div className="thin-scroll flex max-h-[320px] flex-col overflow-y-auto">
          {found.error ? (
            <p role="alert" className="text-caption text-danger">
              {errorMessage(found.error)}
            </p>
          ) : found.loading && !found.data ? (
            <p role="status" className="text-caption text-foreground-muted">
              Searching…
            </p>
          ) : rows.length === 0 ? (
            <p className="text-caption text-foreground-muted">No leads found.</p>
          ) : (
            rows.map((row) => (
              <Checkbox
                key={row.id}
                checked={picked.has(row.id)}
                onChange={() => toggle(row)}
                className="rounded-control px-2 py-[6px] hover:bg-hover"
                label={
                  <span className="flex flex-col">
                    <span className="text-foreground-ink">{row.name}</span>
                    <span className="text-caption text-foreground-muted">
                      {[row.number, row.phone ?? row.email].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                }
              />
            ))
          )}
        </div>
        <p className="text-caption text-foreground-muted">
          {picked.size > 0 ? `${picked.size} selected. ` : ''}Nothing is saved until you save the
          campaign.
        </p>
      </div>
    </Modal>
  )
}
