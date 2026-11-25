import { useState } from 'react'
import {
  LABEL_VALUES,
  LEAD_STATUS_VALUES,
  QUALIFICATION_VALUES,
  RATING_VALUES,
  cleanRules,
  createSegment,
  hasRules,
  previewSegment,
  updateSegment,
  type Segment,
  type SegmentRules,
} from '@shared/api/audiences'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { inrShort, parseRupees } from '@shared/utils/format'
import {
  Button,
  Checkbox,
  Chip,
  Drawer,
  FormField,
  Input,
  Select,
  Textarea,
} from '@shared/components'
import { count, type Lookups } from './rules'
import { useDebounced } from './useDebounced'

type Option = { id: string; name: string }
const plain = (values: readonly string[]): Option[] => values.map((v) => ({ id: v, name: v }))
const NO_OWNER = '__no_owner__'

type Props = {
  projectId: string
  lookups: Lookups
  /** The segment to edit; none to create one. */
  segment?: Segment
  onClose: () => void
  onSaved: (segment: Segment) => void
}

/** Name a segment and set its conditions; the matching count updates as you go. */
export default function SegmentBuilder({ projectId, lookups, segment, onClose, onSaved }: Props) {
  const [name, setName] = useState(segment?.name ?? '')
  const [description, setDescription] = useState(segment?.description ?? '')
  const [rules, setRules] = useState<SegmentRules>(segment?.rules ?? {})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (patch: SegmentRules) => setRules((r) => ({ ...r, ...patch }))

  const wanted = useDebounced(JSON.stringify(cleanRules(rules)), 400)
  const preview = useAsync(`preview:${projectId}:${wanted}`, () =>
    wanted === '{}'
      ? Promise.resolve(null)
      : previewSegment(projectId, JSON.parse(wanted) as SegmentRules),
  )

  const owners: Option[] = [{ id: NO_OWNER, name: 'No owner' }, ...lookups.owners]
  const ownerValue = rules.unassigned ? [NO_OWNER] : (rules.owner_id ?? [])
  const setOwners = (next: string[]) =>
    next.includes(NO_OWNER) && !rules.unassigned
      ? set({ unassigned: true, owner_id: [] })
      : set({ unassigned: false, owner_id: next.filter((id) => id !== NO_OWNER) })

  const budgetsCrossed =
    !!rules.budget_min && !!rules.budget_max && rules.budget_min > rules.budget_max

  const save = async () => {
    if (!name.trim()) return setError('Give the segment a name.')
    if (budgetsCrossed) return setError('The lowest budget is above the highest.')
    if (!hasRules(rules)) return setError('Add at least one condition.')
    setBusy(true)
    setError('')
    const input = { name: name.trim(), description: description.trim(), rules }
    try {
      onSaved(
        segment
          ? await updateSegment(projectId, segment.id, segment.version, input)
          : await createSegment(projectId, input),
      )
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  const days = (value: number | undefined) => (value ? String(value) : '')
  const toDays = (raw: string) => {
    const n = Number.parseInt(raw, 10)
    return Number.isFinite(n) && n > 0 ? Math.min(n, 3650) : undefined
  }

  return (
    <Drawer
      open
      title={segment ? 'Edit segment' : 'Create segment'}
      subtitle="Leads join and leave a segment on their own as they change."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy} onClick={() => void save()}>
            {segment ? 'Save' : 'Create segment'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div
          role="status"
          aria-live="polite"
          className="rounded-card border border-line bg-pale px-4 py-3"
        >
          <div className="text-caption text-foreground-muted">Matching audience</div>
          <div className="text-heading text-foreground-ink">
            {wanted === '{}'
              ? 'Add a condition to see who matches'
              : preview.error
                ? errorMessage(preview.error)
                : preview.loading || preview.data === undefined || preview.data === null
                  ? 'Counting…'
                  : `${count(preview.data)} ${preview.data === 1 ? 'lead' : 'leads'}`}
          </div>
        </div>

        <FormField label="Name" required>
          <Input
            value={name}
            maxLength={80}
            placeholder="Hot leads, no site visit yet"
            onChange={(e) => setName(e.target.value)}
          />
        </FormField>
        <FormField label="Description">
          <Textarea
            value={description}
            maxLength={500}
            onChange={(e) => setDescription(e.target.value)}
          />
        </FormField>

        <div className="flex flex-col gap-1">
          <h3 className="text-subheading text-foreground-ink">Conditions</h3>
          <p className="text-caption text-foreground-muted">
            A lead must match every condition you set. Within one condition, any of the ticked
            choices is enough.
          </p>
        </div>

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
          onChange={(v) => set({ site_visit: v.at(-1) as SegmentRules['site_visit'] })}
        />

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
        {budgetsCrossed && (
          <p role="alert" className="text-caption text-danger">
            The lowest budget is above the highest.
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

        {error && (
          <p role="alert" className="text-caption text-danger">
            {error}
          </p>
        )}
      </div>
    </Drawer>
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
