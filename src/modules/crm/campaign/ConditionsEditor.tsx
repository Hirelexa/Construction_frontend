import { useState } from 'react'
import {
  LABEL_VALUES,
  LEAD_STATUS_VALUES,
  QUALIFICATION_VALUES,
  RATING_VALUES,
  type SegmentConditions,
} from '@shared/api/audiences'
import { Checkbox, Chip, FormField, Input, Segmented, Select } from '@shared/components'
import { inrShort, parseRupees } from '@shared/utils/format'
import { MAX_CITY, PROPERTY_TYPES, PURCHASE_TIMELINES } from '@shared/utils/leadPreferences'
import { budgetsCrossed, scoresCrossed, type Lookups } from './rules'

type Option = { id: string; name: string }
const plain = (values: readonly string[]): Option[] => values.map((v) => ({ id: v, name: v }))
const NO_OWNER = '__no_owner__'
const TIMELINES: Option[] = PURCHASE_TIMELINES.map((t) => ({ id: t.id, name: t.label }))
const NRI_CHOICES = [
  { id: 'either', label: 'Either' },
  { id: 'yes', label: 'NRI' },
  { id: 'no', label: 'Not NRI' },
] as const

type Props = {
  value: SegmentConditions
  onChange: (patch: SegmentConditions) => void
  lookups: Lookups
}

/**
 * Every condition a segment can use, for one set of conditions: the segment's own, a group's or
 * the leads to leave out. How the set combines (all or any) is chosen by whoever shows it.
 */
export default function ConditionsEditor({ value: rules, onChange: set, lookups }: Props) {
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
        label="Source"
        options={lookups.sources}
        value={rules.source_id ?? []}
        onChange={(v) => set({ source_id: v })}
        empty="No sources to choose from."
      />
      <ChipGroup
        label="Status"
        options={plain(LEAD_STATUS_VALUES)}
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
        options={plain(RATING_VALUES)}
        value={rules.rating ?? []}
        onChange={(v) => set({ rating: v })}
      />
      <ChipGroup label="Owner" options={owners} value={ownerValue} onChange={setOwners} />
      <ChipGroup
        label="Label"
        options={plain(LABEL_VALUES)}
        value={rules.labels ?? []}
        onChange={(v) => set({ labels: v })}
      />
      <ChipGroup
        label="Site visit"
        options={[
          { id: 'done', name: 'Done' },
          { id: 'none', name: 'Not yet' },
        ]}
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
      <FormField label="Campaign name contains">
        <Input
          value={rules.campaign ?? ''}
          maxLength={200}
          placeholder="Diwali"
          onChange={(e) => set({ campaign: e.target.value })}
        />
      </FormField>
      <FormField label="In list">
        <Select
          options={lookups.lists.map((l) => l.name)}
          placeholder="Any list"
          value={lookups.lists.find((l) => l.id === rules.list_id)?.name ?? ''}
          onChange={(e) =>
            set({ list_id: lookups.lists.find((l) => l.name === e.target.value)?.id })
          }
        />
      </FormField>
      <Checkbox
        label="Follow-up is due"
        checked={!!rules.follow_up_due}
        onChange={(e) => set({ follow_up_due: e.target.checked })}
      />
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
