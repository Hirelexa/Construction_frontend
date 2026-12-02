import { useState } from 'react'
import {
  CALL_DISPOSITIONS,
  CALL_OUTCOMES,
  LEAD_STATUS_VALUES,
  MESSAGE_CHANNELS,
  MESSAGE_STATUSES,
  QUALIFICATION_VALUES,
  RATING_CHOICES,
  SITE_VISIT_STATES,
  SOURCE_KINDS,
  channelWithoutStatus,
  type SegmentConditions,
  type YesNo,
} from '@shared/api/audiences'
import { Button, Checkbox, Chip, FormField, Input, Segmented } from '@shared/components'
import { inrShort, parseRupees } from '@shared/utils/format'
import { statusLabel } from '@shared/utils/leadStatus'
import { MAX_CITY, PROPERTY_TYPES, PURCHASE_TIMELINES } from '@shared/utils/leadPreferences'
import { budgetsCrossed, campaignOptions, labelChoices, scoresCrossed, type Lookups } from './rules'

type Option = { id: string; name: string }
const plain = (values: readonly string[]): Option[] => values.map((v) => ({ id: v, name: v }))
const NO_OWNER = '__no_owner__'
const TIMELINES: Option[] = [
  ...PURCHASE_TIMELINES.map((t) => ({ id: t.id, name: t.label })),
  { id: 'unknown', name: 'Not recorded' },
]
/** The most labels a condition takes, and the longest a label may be. */
const MAX_LABELS = 20
const MAX_LABEL = 40
const EITHER = 'either'
const NRI_CHOICES = [
  { id: 'either', label: 'Either' },
  { id: 'yes', label: 'NRI' },
  { id: 'no', label: 'Not NRI' },
] as const

type Props = {
  value: SegmentConditions
  onChange: (patch: SegmentConditions) => void
  lookups: Lookups
  /** Hide legacy campaign filters when shown inside Automation creation (automation Name is already the workflow identifier). */
  includeCampaignFields?: boolean
}

/**
 * Every condition a segment can use, for one set of conditions: the segment's own, a group's or
 * the leads to leave out. How the set combines (all or any) is chosen by whoever shows it.
 */
export default function ConditionsEditor({
  value: rules,
  onChange: set,
  lookups,
  includeCampaignFields = true,
}: Props) {
  const owners: Option[] = [{ id: NO_OWNER, name: 'No owner' }, ...lookups.owners]
  const ownerValue = rules.unassigned ? [NO_OWNER] : (rules.owner_id ?? [])
  const setOwners = (next: string[]) =>
    next.includes(NO_OWNER) && !rules.unassigned
      ? set({ unassigned: true, owner_id: [] })
      : set({ unassigned: false, owner_id: next.filter((id) => id !== NO_OWNER) })

  const days = (value: number | undefined) => (value ? String(value) : '')
  // A score is 0 to 100; 0 is a real value, so only "nothing typed" clears it.
  const score = (value: number | undefined) => (value === undefined ? '' : String(value))
  const toScore = (raw: string) => {
    const n = Number.parseInt(raw, 10)
    return Number.isFinite(n) ? Math.min(Math.max(n, 0), 100) : undefined
  }
  const toDays = (raw: string) => {
    const n = Number.parseInt(raw, 10)
    return Number.isFinite(n) && n > 0 ? Math.min(n, 3650) : undefined
  }

  return (
    <div className="flex flex-col gap-5">
      <ChipGroup
        label="Channel type"
        options={SOURCE_KINDS}
        value={rules.source_kind ?? []}
        onChange={(v) => set({ source_kind: v })}
      />
      <ChipGroup
        label="Source"
        options={lookups.sources}
        value={rules.source_id ?? []}
        onChange={(v) => set({ source_id: v })}
        empty="No sources to choose from."
      />
      <ChipGroup
        label="Status"
        options={LEAD_STATUS_VALUES.map((s) => ({ id: s, name: statusLabel(s) }))}
        value={rules.status ?? []}
        onChange={(v) => set({ status: v })}
      />
      <ChipGroup
        label="Qualification"
        options={plain(QUALIFICATION_VALUES)}
        value={rules.qualification ?? []}
        onChange={(v) => set({ qualification: v })}
      />
      <ChipGroup
        label="Rating"
        options={RATING_CHOICES}
        value={rules.rating ?? []}
        onChange={(v) => set({ rating: v })}
      />
      <ChipGroup label="Owner" options={owners} value={ownerValue} onChange={setOwners} />
      <LabelsField
        inUse={lookups.labels ?? []}
        value={rules.labels ?? []}
        onChange={(labels) => set({ labels })}
      />
      <ChipGroup
        label="Site visit"
        options={SITE_VISIT_STATES}
        value={rules.site_visit ? [rules.site_visit] : []}
        onChange={(v) => set({ site_visit: v.at(-1) as SegmentConditions['site_visit'] })}
      />
      <ChipGroup
        label="Property type"
        options={plain(PROPERTY_TYPES)}
        value={rules.property_types ?? []}
        onChange={(v) => set({ property_types: v })}
      />
      <ChipGroup
        label="Buying timeline"
        options={TIMELINES}
        value={rules.purchase_timeline ?? []}
        onChange={(v) => set({ purchase_timeline: v })}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <CitiesField value={rules.cities ?? []} onChange={(cities) => set({ cities })} />
        <div className="flex flex-col gap-[6px]">
          <span className="text-label font-medium text-foreground-body">NRI</span>
          <Segmented
            label="NRI"
            className="self-start"
            options={NRI_CHOICES}
            value={rules.nri ?? 'either'}
            onChange={(id) => set({ nri: id === 'either' ? undefined : id })}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Added in the last (days)">
          <Input
            type="number"
            min={1}
            max={3650}
            inputMode="numeric"
            value={days(rules.created_within_days)}
            onChange={(e) => set({ created_within_days: toDays(e.target.value) })}
          />
        </FormField>
        <FormField label="No activity for (days)">
          <Input
            type="number"
            min={1}
            max={3650}
            inputMode="numeric"
            value={days(rules.inactive_for_days)}
            onChange={(e) => set({ inactive_for_days: toDays(e.target.value) })}
          />
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <BudgetBound
          label="Budget at least"
          value={rules.budget_min}
          onChange={(budget_min) => set({ budget_min })}
        />
        <BudgetBound
          label="Budget at most"
          value={rules.budget_max}
          onChange={(budget_max) => set({ budget_max })}
        />
      </div>
      {budgetsCrossed(rules) && (
        <p role="alert" className="text-caption text-danger">
          The lowest budget is above the highest.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Score at least">
          <Input
            type="number"
            min={0}
            max={100}
            inputMode="numeric"
            placeholder="70"
            value={score(rules.score_min)}
            onChange={(e) => set({ score_min: toScore(e.target.value) })}
          />
        </FormField>
        <FormField label="Score at most">
          <Input
            type="number"
            min={0}
            max={100}
            inputMode="numeric"
            placeholder="100"
            value={score(rules.score_max)}
            onChange={(e) => set({ score_max: toScore(e.target.value) })}
          />
        </FormField>
      </div>
      {scoresCrossed(rules) && (
        <p role="alert" className="text-caption text-danger">
          The lowest score is above the highest.
        </p>
      )}
      {includeCampaignFields && (
        <FormField label="Campaign name contains">
          <Input
            value={rules.campaign ?? ''}
            maxLength={200}
            placeholder="Diwali"
            onChange={(e) => set({ campaign: e.target.value })}
          />
        </FormField>
      )}
      <ChipGroup
        label="Combine lists"
        options={lookups.lists}
        value={
          rules.in_lists?.length ? rules.in_lists : rules.list_id ? [rules.list_id] : []
        }
        onChange={(v) => set({ in_lists: v, list_id: undefined })}
        empty="No lists to choose from."
      />
      <Checkbox
        label="Follow-up is due"
        checked={!!rules.follow_up_due}
        onChange={(e) => set({ follow_up_due: e.target.checked })}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <YesNoField
          label="Budget recorded"
          yes="Recorded"
          no="Not recorded"
          value={rules.budget_known}
          onChange={(budget_known) => set({ budget_known })}
        />
        <YesNoField
          label="Property type recorded"
          yes="Recorded"
          no="Not recorded"
          value={rules.property_type_known}
          onChange={(property_type_known) => set({ property_type_known })}
        />
      </div>

      <h4 className="text-label font-semibold text-foreground-ink">Sales pipeline</h4>
      {(lookups.stages !== undefined || !!rules.opportunity_stage?.length) && (
        <ChipGroup
          label="Opportunity stage"
          options={plain([
            ...new Set([...(lookups.stages ?? []), ...(rules.opportunity_stage ?? [])]),
          ])}
          value={rules.opportunity_stage ?? []}
          onChange={(v) => set({ opportunity_stage: v })}
          empty="No opportunity stages to choose from."
        />
      )}
      <YesNoField
        label="Booking"
        yes="Has a booking"
        no="No booking"
        value={rules.booking}
        onChange={(booking) => set({ booking })}
      />

      <h4 className="text-label font-semibold text-foreground-ink">Engagement</h4>
      <YesNoField
        label="Email reply"
        yes="Replied"
        no="Not replied"
        value={rules.email_replied}
        onChange={(email_replied) => set({ email_replied })}
      />
      <ChipGroup
        label="AI call outcome"
        options={CALL_OUTCOMES}
        value={rules.ai_call_outcome ?? []}
        onChange={(v) => set({ ai_call_outcome: v as SegmentConditions['ai_call_outcome'] })}
      />
      <ChipGroup
        label="AI call result"
        options={CALL_DISPOSITIONS}
        value={rules.ai_call_disposition ?? []}
        onChange={(v) =>
          set({ ai_call_disposition: v as SegmentConditions['ai_call_disposition'] })
        }
      />
      {includeCampaignFields &&
        (lookups.campaigns !== undefined || !!rules.in_campaigns?.length) && (
          <ChipGroup
            label="Member of campaign"
            options={campaignOptions(lookups.campaigns ?? [], rules.in_campaigns ?? [])}
            value={rules.in_campaigns ?? []}
            onChange={(v) => set({ in_campaigns: v })}
            empty="No campaigns to choose from."
          />
        )}
      <ChipGroup
        label="Message channel"
        options={MESSAGE_CHANNELS}
        value={rules.message_channel ? [rules.message_channel] : []}
        onChange={(v) => set({ message_channel: v.at(-1) as SegmentConditions['message_channel'] })}
      />
      <ChipGroup
        label="Message status"
        options={MESSAGE_STATUSES}
        value={rules.message_status ?? []}
        onChange={(v) => set({ message_status: v as SegmentConditions['message_status'] })}
      />
      {channelWithoutStatus(rules) ? (
        <p role="alert" className="text-caption text-danger">
          Choose what happened to the messages on this channel.
        </p>
      ) : (
        !rules.message_channel &&
        !!rules.message_status?.length && (
          <p className="text-caption text-foreground-muted">Messages on any channel.</p>
        )
      )}
    </div>
  )
}

/** A condition that is yes, no or not set ("Either"). */
function YesNoField({
  label,
  yes,
  no,
  value,
  onChange,
}: {
  label: string
  yes: string
  no: string
  value: YesNo | undefined
  onChange: (value: YesNo | undefined) => void
}) {
  const choices = [
    { id: EITHER, label: 'Either' },
    { id: 'yes', label: yes },
    { id: 'no', label: no },
  ] as const
  return (
    <div className="flex flex-col gap-[6px]">
      <span className="text-label font-medium text-foreground-body">{label}</span>
      <Segmented
        label={label}
        className="self-start"
        options={choices}
        value={value ?? EITHER}
        onChange={(id) => onChange(id === EITHER ? undefined : id)}
      />
    </div>
  )
}

/** The fixed labels, those in use on the project's leads, and a box to type any other. */
function LabelsField({
  inUse,
  value,
  onChange,
}: {
  inUse: readonly string[]
  value: readonly string[]
  onChange: (labels: string[]) => void
}) {
  const [text, setText] = useState('')
  const typed = text.trim()
  const full = value.length >= MAX_LABELS
  const add = () => {
    if (!typed || full) return
    if (!value.includes(typed)) onChange([...value, typed])
    setText('')
  }
  const allChoices = labelChoices(inUse, value)
  const shownChoices = typed
    ? allChoices.filter(
        (l) => value.includes(l) || l.toLowerCase().includes(typed.toLowerCase()),
      )
    : allChoices
  return (
    <div className="flex flex-col gap-2">
      <ChipGroup
        label="Label"
        options={plain(shownChoices)}
        value={value}
        onChange={onChange}
        empty="No label matches that search — press Add label to add it."
      />
      <div className="flex gap-2">
        <Input
          aria-label="Other label"
          placeholder="Search or add label"
          maxLength={MAX_LABEL}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
        />
        <Button disabled={!typed || full} onClick={add}>
          Add label
        </Button>
      </div>
      {full && (
        <span className="text-caption text-foreground-muted">
          A condition takes up to {MAX_LABELS} labels.
        </span>
      )}
    </div>
  )
}

type ChipGroupProps = {
  label: string
  options: readonly Option[]
  value: readonly string[]
  onChange: (value: string[]) => void
  empty?: string
}

function ChipGroup({ label, options, value, onChange, empty }: ChipGroupProps) {
  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-label font-medium text-foreground-body">{label}</legend>
      {options.length === 0 ? (
        <p className="text-caption text-foreground-muted">{empty ?? 'Nothing to choose from.'}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {options.map((o) => (
            <Chip key={o.id} active={value.includes(o.id)} onClick={() => toggle(o.id)}>
              {o.name}
            </Chip>
          ))}
        </div>
      )}
    </fieldset>
  )
}

/** Cities typed with commas between them ("Pune, Mumbai"). The server ignores case. */
function CitiesField({
  value,
  onChange,
}: {
  value: readonly string[]
  onChange: (cities: string[]) => void
}) {
  const [text, setText] = useState(value.join(', '))
  const long = text.split(',').some((c) => c.trim().length > MAX_CITY)
  return (
    <FormField label="City" error={long ? `Keep each city to ${MAX_CITY} characters` : undefined}>
      <Input
        aria-label="City"
        placeholder="Pune, Mumbai"
        value={text}
        aria-invalid={long || undefined}
        onChange={(e) => {
          setText(e.target.value)
          const cities = e.target.value
            .split(',')
            .map((c) => c.trim())
            .filter((c) => c && c.length <= MAX_CITY)
          onChange([...new Set(cities)])
        }}
      />
    </FormField>
  )
}

/**
 * One end of the budget range. Typed the way people say it (95 L, 1.4 Cr, 9500000); the rule gets
 * rupees, or nothing while the text is empty or cannot be read.
 */
function BudgetBound({
  label,
  value,
  onChange,
}: {
  label: string
  value: number | undefined
  onChange: (rupees: number | undefined) => void
}) {
  const [text, setText] = useState(value ? inrShort(value).replace('₹', '') : '')
  const parsed = parseRupees(text)
  const bad = Number.isNaN(parsed)
  return (
    <FormField label={label} error={bad ? 'Write it like 95 L, 1.4 Cr or 9500000' : undefined}>
      <Input
        aria-label={label}
        placeholder="1 Cr"
        value={text}
        aria-invalid={bad || undefined}
        onChange={(e) => {
          setText(e.target.value)
          const next = parseRupees(e.target.value)
          onChange(next === null || Number.isNaN(next) ? undefined : next)
        }}
      />
      {parsed !== null && !bad && (
        <span className="text-caption text-foreground-muted">{inrShort(parsed)}</span>
      )}
    </FormField>
  )
}
