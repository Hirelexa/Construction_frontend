import { useRef, useState } from 'react'
import { Plus, X } from 'lucide-react'
import {
  MAX_GROUPS,
  channelWithoutStatus,
  cleanRules,
  createSegment,
  emptyBlocks,
  hasRules,
  loadSegmentOptions,
  previewSegment,
  updateSegment,
  type Match,
  type Segment,
  type SegmentBlock,
  type SegmentConditions,
  type SegmentRules,
} from '@shared/api/audiences'
import { listCampaigns } from '@shared/api/campaigns'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Button, Drawer, FormField, Input, Segmented, Textarea } from '@shared/components'
import ConditionsEditor from './ConditionsEditor'
import { budgetsCrossed, copyName, matchingText, scoresCrossed, type Lookups } from './rules'
import { useDebounced } from './useDebounced'

const MATCHES = [
  { id: 'all', label: 'All' },
  { id: 'any', label: 'Any' },
] as const

type Props = {
  projectId: string
  lookups: Lookups
  /** The segment to edit; none to create one. */
  segment?: Segment
  /** A segment to start a new one from (Duplicate): its rules, and "Copy of" its name. */
  copyOf?: Segment
  onClose: () => void
  onSaved: (segment: Segment) => void
}

/** A group being edited, with a key that stays with it when an earlier group is removed. */
type Group = { key: number; block: SegmentBlock }

/** Name a segment and set its conditions; the matching count updates as you go. */
export default function SegmentBuilder({
  projectId,
  lookups: given,
  segment,
  copyOf,
  onClose,
  onSaved,
}: Props) {
  const lookups = useBuilderLookups(projectId, given)
  const source = segment ?? copyOf
  const { groups: savedGroups, exclude: savedExclude, ...savedTop } = source?.rules ?? {}
  // Saved groups get keys 1..n; groups added here continue from there.
  const keys = useRef(savedGroups?.length ?? 0)
  const nextKey = () => (keys.current += 1)
  const [name, setName] = useState(segment?.name ?? (copyOf ? copyName(copyOf.name) : ''))
  const [description, setDescription] = useState(source?.description ?? '')
  const [top, setTop] = useState<SegmentBlock>(savedTop)
  const [groups, setGroups] = useState<Group[]>(() =>
    (savedGroups ?? []).map((block, i) => ({ key: i + 1, block })),
  )
  const [exclude, setExclude] = useState<SegmentBlock | undefined>(savedExclude)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const rules: SegmentRules = {
    ...top,
    ...(groups.length > 0 && { groups: groups.map((g) => g.block) }),
    ...(exclude && { exclude }),
  }
  const setGroup = (key: number, patch: SegmentBlock) =>
    setGroups((all) =>
      all.map((g) => (g.key === key ? { ...g, block: { ...g.block, ...patch } } : g)),
    )

  const ready = hasRules(rules)
  const wanted = useDebounced(ready ? JSON.stringify(cleanRules(rules)) : '', 400)
  const preview = useAsync(`preview:${projectId}:${wanted}`, () =>
    wanted === ''
      ? Promise.resolve(null)
      : previewSegment(projectId, JSON.parse(wanted) as SegmentRules),
  )

  const blocks = [top, ...groups.map((g) => g.block), ...(exclude ? [exclude] : [])]
  const crossed = blocks.some(budgetsCrossed)
  const scoresAreCrossed = blocks.some(scoresCrossed)
  const statusMissing = blocks.some(channelWithoutStatus)

  const save = async () => {
    if (!name.trim()) return setError('Give the segment a name.')
    if (crossed) return setError('The lowest budget is above the highest.')
    if (scoresAreCrossed) return setError('The lowest score is above the highest.')
    if (statusMissing)
      return setError('Choose what happened to the messages on the channel you picked.')
    if (emptyBlocks(rules))
      return setError('Each group and the leave-out block need a condition. Add one or remove it.')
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
            {wanted === ''
              ? 'Add a condition to see who matches'
              : preview.error
                ? errorMessage(preview.error)
                : preview.loading || preview.data === undefined || preview.data === null
                  ? 'Counting…'
                  : matchingText(preview.data.count, preview.data.ofTotal)}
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

        <div className="flex flex-col gap-2">
          <h3 className="text-subheading text-foreground-ink">Conditions</h3>
          <MatchSwitch
            label="Match"
            value={top.match ?? 'all'}
            onChange={(match) => setTop((t) => ({ ...t, match }))}
          />
          <p className="text-caption text-foreground-muted">
            {top.match === 'any'
              ? 'A lead needs to match just one of the conditions and groups you set.'
              : 'A lead must match every condition and group you set.'}{' '}
            Within one condition, any of the ticked choices is enough.
          </p>
        </div>

        <ConditionsEditor
          value={top}
          onChange={(patch: SegmentConditions) => setTop((t) => ({ ...t, ...patch }))}
          lookups={lookups}
        />

        {groups.map((g, i) => (
          <Block
            key={g.key}
            title={`Group ${i + 1}`}
            hint="Counts as one condition above."
            block={g.block}
            lookups={lookups}
            onChange={(patch) => setGroup(g.key, patch)}
            onRemove={() => setGroups((all) => all.filter((x) => x.key !== g.key))}
          />
        ))}
        <Button
          className="self-start"
          disabled={groups.length >= MAX_GROUPS}
          onClick={() => setGroups((all) => [...all, { key: nextKey(), block: {} }])}
        >
          <Plus size={14} className="mr-2" /> Add a group
        </Button>

        {exclude ? (
          <Block
            title="Leave out leads who match"
            hint="Leads matching these are not in the segment."
            block={exclude}
            lookups={lookups}
            onChange={(patch) => setExclude((e) => ({ ...e, ...patch }))}
            onRemove={() => setExclude(undefined)}
          />
        ) : (
          <Button className="self-start" onClick={() => setExclude({})}>
            <Plus size={14} className="mr-2" /> Leave out leads who match…
          </Button>
        )}

        {error && (
          <p role="alert" className="text-caption text-danger">
            {error}
          </p>
        )}
      </div>
    </Drawer>
  )
}

/**
 * The builder's choices: the ones given, plus the labels in use, the opportunity stages and the
 * campaigns of the project. Any that cannot be loaded are left out; the rest still work.
 */
function useBuilderLookups(projectId: string, given: Lookups): Lookups {
  const extra = useAsync(`segment-choices:${projectId}`, async () => {
    const [options, campaigns] = await Promise.all([
      loadSegmentOptions(projectId).catch(() => null),
      listCampaigns(projectId, { limit: 100 })
        .then((page) => page.items.map((c) => ({ id: c.id, name: c.name })))
        .catch(() => undefined),
    ])
    return {
      labels: options?.labels.map((l) => l.label),
      stages: options?.opportunityStages,
      campaigns,
    }
  })
  return { ...given, ...extra.data }
}

function MatchSwitch({
  label,
  value,
  onChange,
}: {
  label: string
  value: Match
  onChange: (match: Match) => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-body text-foreground-body">
      <span>Match</span>
      <Segmented label={label} options={MATCHES} value={value} onChange={onChange} />
      <span>of these conditions</span>
    </div>
  )
}

/** A group, or the leads to leave out: a box with its own all/any switch and conditions. */
function Block({
  title,
  hint,
  block,
  lookups,
  onChange,
  onRemove,
}: {
  title: string
  hint: string
  block: SegmentBlock
  lookups: Lookups
  onChange: (patch: SegmentBlock) => void
  onRemove: () => void
}) {
  return (
    <section
      aria-label={title}
      className="flex flex-col gap-4 rounded-card border border-line bg-surface p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h3 className="text-subheading text-foreground-ink">{title}</h3>
          <p className="text-caption text-foreground-muted">{hint}</p>
        </div>
        <Button variant="ghost" aria-label={`Remove ${title}`} onClick={onRemove}>
          <X size={14} />
        </Button>
      </div>
      <MatchSwitch
        label={`${title}: match`}
        value={block.match ?? 'all'}
        onChange={(match) => onChange({ match })}
      />
      <ConditionsEditor value={block} onChange={onChange} lookups={lookups} />
    </section>
  )
}
