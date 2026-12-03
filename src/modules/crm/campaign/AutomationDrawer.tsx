import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Plus, X } from 'lucide-react'
import { LEAD_STATUS_VALUES, type Named, type SegmentConditions } from '@shared/api/audiences'
import {
  AUTOMATION_RATINGS,
  CALL_DISPOSITIONS,
  CALL_OUTCOMES,
  LIMITS,
  MAX_ACTIONS,
  QUALIFICATIONS,
  SETTABLE_STATUSES,
  createAutomation,
  isStateTrigger,
  previewDraft,
  updateAutomation,
  type Automation,
  type AutomationDraft,
  type TriggerType,
} from '@shared/api/automations'
import { ApiError, errorMessage } from '@shared/api/client'
import { TEMPLATE_CHANNELS, outreachChannelLabel } from '@shared/api/outreach'
import { useAsync } from '@shared/api/useAsync'
import { statusLabel } from '@shared/utils/leadStatus'
import {
  Button,
  Checkbox,
  Chip,
  Drawer,
  FormField,
  Input,
  Segmented,
  Select,
  Textarea,
} from '@shared/components'
import ConditionsEditor from './ConditionsEditor'
import { PreviewBox } from './AutomationParts'
import {
  STARTERS,
  blankAction,
  changesOf,
  draftOf,
  formOf,
  inputOf,
  starterForm,
  type ActionForm,
  type AutomationForm,
  type StarterId,
  type TriggerForm,
} from './automationForm'
import {
  ACTION_CHOICES,
  CALL_DISPOSITION_LABEL,
  CALL_OUTCOME_LABEL,
  TRIGGER_CHOICES,
} from './automationText'
import { useDebounced } from './useDebounced'
import { useAutomationChoices, type AutomationChoices } from './useLookups'

const MATCHES = [
  { id: 'all', label: 'All' },
  { id: 'any', label: 'Any' },
] as const

const ASSIGN = [
  { id: 'one', label: 'One person' },
  { id: 'round_robin', label: 'Round robin' },
] as const

type Props = {
  projectId: string
  /** The automation to edit, as the page last loaded it; none to create one. */
  automation?: Automation
  onClose: () => void
  onSaved: (automation: Automation) => void
  /** The server refused with a conflict (stale version, name taken): the page loads it again. */
  onConflict?: () => void
}

/**
 * Create an automation or change one: when it acts, on which leads, and what it does. A new one is
 * saved switched off. The preview shows who it would catch as the choices change.
 */
export default function AutomationDrawer({
  projectId,
  automation,
  onClose,
  onSaved,
  onConflict,
}: Props) {
  const choices = useAutomationChoices(projectId)
  // Saved actions get keys 1..n; actions added here continue from there.
  const keys = useRef(automation?.actions.length ?? 1)
  const nextKey = () => (keys.current += 1)
  // What the form started from. Only fields changed since then are sent, even after a reload.
  const [baseline] = useState(automation)
  const [starting, setStarting] = useState(!automation)
  const [form, setForm] = useState<AutomationForm>(() => formOf(automation))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<AutomationForm>) => setForm((f) => ({ ...f, ...patch }))
  const setTrigger = (patch: Partial<TriggerForm>) =>
    setForm((f) => ({ ...f, trigger: { ...f.trigger, ...patch } }))
  const setAction = (key: number, next: ActionForm) =>
    setForm((f) => ({ ...f, actions: f.actions.map((a) => (a.key === key ? next : a)) }))

  const pick = (id: StarterId | null) => {
    setForm(id ? starterForm(id, choices.templates, nextKey) : formOf())
    setError('')
    setStarting(false)
  }

  const built = draftOf(form)
  const draftText = built.draft ? JSON.stringify(built.draft) : ''
  const wanted = useDebounced(draftText, 400)
  const asked = wanted ? (JSON.parse(wanted) as AutomationDraft) : null
  const preview = useAsync(`automation-preview:${projectId}:${wanted}`, () =>
    asked ? previewDraft(projectId, asked) : Promise.resolve(null),
  )

  const save = async () => {
    const input = inputOf(form)
    if (!input.ok) return setError(input.problem)
    setBusy(true)
    setError('')
    try {
      if (!automation || !baseline) {
        onSaved(await createAutomation(projectId, input.value))
        return
      }
      const before = inputOf(formOf(baseline))
      const changes = before.ok ? changesOf(input.value, before.value) : input.value
      if (Object.keys(changes).length === 0) return onClose()
      onSaved(await updateAutomation(projectId, automation.id, automation.version, changes))
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
      if (automation && e instanceof ApiError && e.status === 409) onConflict?.()
    }
  }

  const state = isStateTrigger(form.trigger.type)
  return (
    <Drawer
      open
      title={automation ? 'Edit automation' : 'New automation'}
      subtitle={
        automation
          ? 'Changes apply to what it does from now on.'
          : 'Saved switched off. Switch it on when it is ready.'
      }
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          {!starting && (
            <Button variant="primary" disabled={busy} onClick={() => void save()}>
              {automation ? 'Save' : 'Create automation'}
            </Button>
          )}
        </>
      }
    >
      {starting ? (
        <Starters ready={choices.ready} onPick={pick} />
      ) : (
        <form
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          {!automation && (
            <Button
              variant="ghost"
              size="sm"
              className="self-start"
              onClick={() => setStarting(true)}
            >
              Pick another starting point
            </Button>
          )}
          <PreviewBox
            triggerType={built.draft?.triggerType ?? form.trigger.type}
            actions={asked?.actions ?? []}
            preview={wanted ? preview.data : null}
            loading={preview.loading || wanted !== draftText}
            error={preview.error}
            hint={built.draft ? undefined : built.hint}
          />

          <FormField label="Name" required>
            <Input
              value={form.name}
              maxLength={LIMITS.name}
              placeholder="e.g. Diwali offer — Physical leads"
              onChange={(e) => set({ name: e.target.value })}
            />
          </FormField>
          <FormField label="Description">
            <Textarea
              value={form.description}
              maxLength={LIMITS.description}
              onChange={(e) => set({ description: e.target.value })}
            />
          </FormField>

          <Section title="When" hint="What sets it off for a lead.">
            <TriggerEditor trigger={form.trigger} choices={choices} onChange={setTrigger} />
          </Section>

          <Section title="Only if (optional)" hint="Act only on leads who match these conditions.">
            {form.useConditions ? (
              <>
                <div className="flex flex-wrap items-center gap-2 text-body text-foreground-body">
                  <span>Match</span>
                  <Segmented
                    label="Match"
                    options={MATCHES}
                    value={form.conditions.match ?? 'all'}
                    onChange={(match) =>
                      setForm((f) => ({ ...f, conditions: { ...f.conditions, match } }))
                    }
                  />
                  <span>of these conditions</span>
                </div>
                {!!(form.conditions.groups?.length || form.conditions.exclude) && (
                  <p className="text-caption text-foreground-muted">
                    Its groups and leads left out are kept as they are.
                  </p>
                )}
                <ConditionsEditor
                  value={form.conditions}
                  onChange={(patch: SegmentConditions) =>
                    setForm((f) => ({ ...f, conditions: { ...f.conditions, ...patch } }))
                  }
                  lookups={choices}
                  includeCampaignFields={false}
                />
                <Button
                  className="self-start"
                  onClick={() => set({ useConditions: false, conditions: {} })}
                >
                  <X size={14} className="mr-2" /> Remove conditions
                </Button>
              </>
            ) : (
              <>
                <p className="text-caption text-foreground-body">
                  No conditions: every lead it catches.
                </p>
                <Button className="self-start" onClick={() => set({ useConditions: true })}>
                  <Plus size={14} className="mr-2" /> Add conditions
                </Button>
              </>
            )}
          </Section>

          <Section title="Then" hint={`What it does, in this order. Up to ${MAX_ACTIONS} actions.`}>
            {form.actions.map((a, i) => (
              <ActionEditor
                key={a.key}
                index={i}
                action={a}
                triggerType={form.trigger.type}
                choices={choices}
                onChange={(next) => setAction(a.key, next)}
                onRemove={
                  form.actions.length > 1
                    ? () =>
                        setForm((f) => ({
                          ...f,
                          actions: f.actions.filter((x) => x.key !== a.key),
                        }))
                    : undefined
                }
              />
            ))}
            <Button
              className="self-start"
              disabled={form.actions.length >= MAX_ACTIONS}
              onClick={() =>
                setForm((f) => ({ ...f, actions: [...f.actions, blankAction(nextKey())] }))
              }
            >
              <Plus size={14} className="mr-2" /> Add an action
            </Button>
          </Section>

          {state && (
            <div className="flex flex-col gap-1">
              <Checkbox
                label="Also apply to leads who already match"
                checked={form.includeExisting}
                onChange={(e) => set({ includeExisting: e.target.checked })}
              />
              <p className="text-caption text-foreground-muted">
                {form.includeExisting
                  ? 'Leads who match when you switch it on are handled too.'
                  : 'Leads who match when you switch it on are left alone.'}
              </p>
            </div>
          )}

          {error && (
            <p role="alert" className="text-caption text-danger">
              {error}
            </p>
          )}
          <button type="submit" hidden />
        </form>
      )}
    </Drawer>
  )
}

function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h3 className="text-subheading text-foreground-ink">{title}</h3>
        <p className="text-caption text-foreground-muted">{hint}</p>
      </div>
      {children}
    </section>
  )
}

/** The four starting points, and a blank one. */
function Starters({ ready, onPick }: { ready: boolean; onPick: (id: StarterId | null) => void }) {
  const card =
    'flex w-full cursor-pointer flex-col gap-1 rounded-card border border-line-input bg-surface px-3 py-2 text-left transition-colors hover:border-brand-light hover:bg-hover'
  return (
    <div className="flex flex-col gap-3">
      <p className="text-body text-foreground-body">
        Start from one of these and change anything before saving.
      </p>
      {!ready ? (
        <p role="status" className="text-body text-foreground-muted">
          Loading…
        </p>
      ) : (
        <ul aria-label="Starting points" className="flex flex-col gap-2">
          {STARTERS.map((s) => (
            <li key={s.id}>
              <button type="button" className={card} onClick={() => onPick(s.id)}>
                <span className="text-body font-medium text-foreground-ink">{s.title}</span>
                <span className="text-caption text-foreground-muted">{s.hint}</span>
              </button>
            </li>
          ))}
          <li>
            <button type="button" className={card} onClick={() => onPick(null)}>
              <span className="text-body font-medium text-foreground-ink">Start from scratch</span>
              <span className="text-caption text-foreground-muted">
                Choose the trigger and the actions yourself.
              </span>
            </button>
          </li>
        </ul>
      )}
    </div>
  )
}

/** The options of a picker, with the saved one first when it is no longer offered. */
function withCurrent(options: readonly Named[], id: string, name: string): readonly Named[] {
  return id && !options.some((o) => o.id === id) ? [{ id, name }, ...options] : options
}

function NamedSelect({
  label,
  options,
  value,
  placeholder,
  onChange,
}: {
  label: string
  options: readonly Named[]
  value: string
  placeholder: string
  onChange: (id: string) => void
}) {
  return (
    <FormField label={label}>
      <Select
        options={options.map((o) => o.name)}
        placeholder={placeholder}
        value={options.find((o) => o.id === value)?.name ?? ''}
        onChange={(e) => onChange(options.find((o) => o.name === e.target.value)?.id ?? '')}
      />
    </FormField>
  )
}

function ChipPicker({
  label,
  options,
  value,
  onChange,
  empty,
}: {
  label: string
  options: readonly Named[]
  value: readonly string[]
  onChange: (value: string[]) => void
  empty: string
}) {
  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-label font-medium text-foreground-body">{label}</legend>
      {options.length === 0 ? (
        <p className="text-caption text-foreground-muted">{empty}</p>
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

function NumberField({
  label,
  value,
  range: [lo, hi],
  onChange,
}: {
  label: string
  value: string
  range: readonly [number, number]
  onChange: (value: string) => void
}) {
  return (
    <FormField label={label}>
      <Input
        type="number"
        inputMode="numeric"
        min={lo}
        max={hi}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </FormField>
  )
}

const STATUS_OPTIONS: Named[] = LEAD_STATUS_VALUES.map((s) => ({ id: s, name: statusLabel(s) }))
const OUTCOME_OPTIONS: Named[] = CALL_OUTCOMES.map((o) => ({ id: o, name: CALL_OUTCOME_LABEL[o] }))
const DISPOSITION_OPTIONS: Named[] = CALL_DISPOSITIONS.map((d) => ({
  id: d,
  name: CALL_DISPOSITION_LABEL[d],
}))
/** Triggers about a site visit: their messages can use the visit's date, time and host. */
const VISIT_TRIGGERS: readonly TriggerType[] = [
  'site_visit_scheduled',
  'site_visit_upcoming',
  'site_visit_completed',
  'site_visit_missed',
]

function TriggerEditor({
  trigger: t,
  choices,
  onChange,
}: {
  trigger: TriggerForm
  choices: AutomationChoices
  onChange: (patch: Partial<TriggerForm>) => void
}) {
  return (
    <>
      <NamedSelect
        label="When this happens"
        options={TRIGGER_CHOICES.map((c) => ({ id: c.id, name: c.label }))}
        value={t.type}
        placeholder="Choose what sets it off"
        onChange={(id) => id && onChange({ type: id as TriggerForm['type'] })}
      />
      {t.type === 'no_response' && (
        <NumberField
          label="Hours without a response"
          value={t.hours}
          range={LIMITS.hours}
          onChange={(hours) => onChange({ hours })}
        />
      )}
      {t.type === 'call_attempts' && (
        <NumberField
          label="Calls without reaching the lead"
          value={t.count}
          range={LIMITS.count}
          onChange={(count) => onChange({ count })}
        />
      )}
      {t.type === 'status_changed' && (
        <ChipPicker
          label="To any of these statuses"
          options={STATUS_OPTIONS}
          value={t.statuses}
          onChange={(statuses) => onChange({ statuses })}
          empty="No statuses."
        />
      )}
      {t.type === 'score_reached' && (
        <NumberField
          label="Score reaches"
          value={t.minScore}
          range={LIMITS.minScore}
          onChange={(minScore) => onChange({ minScore })}
        />
      )}
      {t.type === 'joined_segment' &&
        (choices.ready && choices.segments.length === 0 && !t.segmentId ? (
          <p className="text-caption text-foreground-muted">
            No segments yet.{' '}
            <Link to="/crm/campaign/segments" className="text-brand hover:underline">
              Create one
            </Link>
            .
          </p>
        ) : (
          <NamedSelect
            label="Segment"
            options={withCurrent(choices.segments, t.segmentId, 'Current segment')}
            value={t.segmentId}
            placeholder={choices.ready ? 'Choose a segment' : 'Loading segments…'}
            onChange={(segmentId) => onChange({ segmentId })}
          />
        ))}
      {t.type === 'site_visit_upcoming' && (
        <NumberField
          label="Hours before the visit"
          value={t.hoursBefore}
          range={LIMITS.hoursBefore}
          onChange={(hoursBefore) => onChange({ hoursBefore })}
        />
      )}
      {t.type === 'ai_call_completed' && (
        <>
          <ChipPicker
            label="Call outcome (optional)"
            options={OUTCOME_OPTIONS}
            value={t.outcomes}
            onChange={(outcomes) => onChange({ outcomes })}
            empty="No outcomes."
          />
          <ChipPicker
            label="Lead disposition (optional)"
            options={DISPOSITION_OPTIONS}
            value={t.dispositions}
            onChange={(dispositions) => onChange({ dispositions })}
            empty="No dispositions."
          />
          <p className="text-caption text-foreground-muted">
            None picked: any outcome or disposition.
          </p>
        </>
      )}
      {!isStateTrigger(t.type) && (
        <p className="text-caption text-foreground-muted">
          It acts on what happens after you switch it on.
        </p>
      )}
    </>
  )
}

const ACTION_OPTIONS: Named[] = ACTION_CHOICES.map((c) => ({ id: c.id, name: c.label }))
const plainOptions = (values: readonly string[]): Named[] => values.map((v) => ({ id: v, name: v }))

function ActionEditor({
  index,
  action: a,
  triggerType,
  choices,
  onChange,
  onRemove,
}: {
  index: number
  action: ActionForm
  triggerType: TriggerType
  choices: AutomationChoices
  onChange: (next: ActionForm) => void
  onRemove?: () => void
}) {
  const title = `Action ${index + 1}`
  const set = (patch: Partial<ActionForm>) => onChange({ ...a, ...patch })
  const templates = choices.templates
    .filter((t) => t.channel === a.channel)
    .map((t) => ({ id: t.id, name: t.name }))
  return (
    <section
      aria-label={title}
      className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-label font-medium text-foreground-body">{title}</h4>
        {onRemove && (
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Remove ${title.toLowerCase()}`}
            onClick={onRemove}
          >
            <X size={14} />
          </Button>
        )}
      </div>
      <NamedSelect
        label="Do this"
        options={ACTION_OPTIONS}
        value={a.type}
        placeholder="Choose an action"
        onChange={(type) => type && onChange(blankAction(a.key, type as ActionForm['type']))}
      />

      {a.type === 'send_message' && (
        <>
          <Segmented
            label="Channel"
            className="self-start"
            options={TEMPLATE_CHANNELS}
            value={a.channel}
            onChange={(channel) => set({ channel, templateId: '' })}
          />
          {choices.ready && templates.length === 0 && !a.templateId ? (
            <p className="text-caption text-foreground-muted">
              No {outreachChannelLabel(a.channel)} templates yet.{' '}
              <Link to="/crm/campaign/templates" className="text-brand hover:underline">
                Write one
              </Link>
              .
            </p>
          ) : (
            <NamedSelect
              label="Template"
              options={withCurrent(templates, a.templateId, 'Current template')}
              value={a.templateId}
              placeholder={choices.ready ? 'Choose a template' : 'Loading templates…'}
              onChange={(templateId) => set({ templateId })}
            />
          )}
          {VISIT_TRIGGERS.includes(triggerType) && (
            <p className="text-caption text-foreground-muted">
              The template can use {'{visit_date}'}, {'{visit_time}'} and {'{visit_host}'} for this
              site visit.
            </p>
          )}
        </>
      )}

      {a.type === 'ai_call' && (
        <p className="text-caption text-foreground-muted">
          Uses the calling agent&apos;s script. Only leads who opted in to calls are called.
        </p>
      )}

      {a.type === 'assign_owner' && (
        <>
          <Segmented
            label="Assign to"
            className="self-start"
            options={ASSIGN}
            value={a.assign}
            onChange={(assign) => set({ assign })}
          />
          {a.assign === 'one' ? (
            <NamedSelect
              label="Person"
              options={withCurrent(choices.owners, a.userId, 'Current person')}
              value={a.userId}
              placeholder={choices.ready ? 'Choose a person' : 'Loading people…'}
              onChange={(userId) => set({ userId })}
            />
          ) : (
            <>
              <ChipPicker
                label="People, in turn"
                options={a.roundRobin.reduce(
                  (all, id) => withCurrent(all, id, 'Current person'),
                  choices.owners,
                )}
                value={a.roundRobin}
                onChange={(roundRobin) => set({ roundRobin })}
                empty={choices.ready ? 'No people to choose from.' : 'Loading people…'}
              />
              <p className="text-caption text-foreground-muted">
                Each new lead goes to the next person. Pick {LIMITS.roundRobin[0]} to{' '}
                {LIMITS.roundRobin[1]}.
              </p>
            </>
          )}
        </>
      )}

      {(a.type === 'add_to_list' || a.type === 'remove_from_list') &&
        (choices.ready && choices.lists.length === 0 && !a.listId ? (
          <p className="text-caption text-foreground-muted">
            No lists yet.{' '}
            <Link to="/crm/campaign/lists" className="text-brand hover:underline">
              Create one
            </Link>
            .
          </p>
        ) : (
          <NamedSelect
            label="List"
            options={withCurrent(choices.lists, a.listId, 'Current list')}
            value={a.listId}
            placeholder={choices.ready ? 'Choose a list' : 'Loading lists…'}
            onChange={(listId) => set({ listId })}
          />
        ))}

      {a.type === 'set_status' && (
        <>
          <NamedSelect
            label="Status"
            options={plainOptions(SETTABLE_STATUSES)}
            value={a.status}
            placeholder="Choose a status"
            onChange={(status) => set({ status })}
          />
          {a.status === 'Lost' && (
            <FormField label="Why lost" required>
              <Input
                value={a.lostReason}
                maxLength={LIMITS.lostReason}
                placeholder="No response after follow-ups"
                onChange={(e) => set({ lostReason: e.target.value })}
              />
            </FormField>
          )}
        </>
      )}

      {a.type === 'set_qualification' && (
        <NamedSelect
          label="Qualification"
          options={plainOptions(QUALIFICATIONS)}
          value={a.qualification}
          placeholder="Choose a qualification"
          onChange={(qualification) => set({ qualification })}
        />
      )}

      {a.type === 'set_rating' && (
        <NamedSelect
          label="Rating"
          options={plainOptions(AUTOMATION_RATINGS)}
          value={a.rating}
          placeholder="Choose a rating"
          onChange={(rating) => set({ rating })}
        />
      )}

      {(a.type === 'add_label' || a.type === 'remove_label') && (
        <FormField label="Label">
          <Input
            value={a.label}
            maxLength={LIMITS.label}
            placeholder="Follow up"
            onChange={(e) => set({ label: e.target.value })}
          />
        </FormField>
      )}

      {a.type === 'create_follow_up' && (
        <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
          <FormField label="Follow-up">
            <Input
              value={a.title}
              maxLength={LIMITS.title}
              placeholder="Call this lead"
              onChange={(e) => set({ title: e.target.value })}
            />
          </FormField>
          <NumberField
            label="Due in (hours)"
            value={a.dueInHours}
            range={LIMITS.dueInHours}
            onChange={(dueInHours) => set({ dueInHours })}
          />
        </div>
      )}

      {a.type === 'apply_call_answers' && (
        <div className="flex flex-col gap-1">
          <p className="text-caption text-foreground-muted">
            Fills budget, BHK and timeline from the lead&apos;s latest AI call that has answers.
          </p>
          <Checkbox
            label="Replace what is already filled in"
            checked={a.overwrite}
            onChange={(e) => set({ overwrite: e.target.checked })}
          />
          <p className="text-caption text-foreground-muted">
            {a.overwrite
              ? 'The call’s answers replace what the sales team entered.'
              : 'Only empty fields are filled; what the sales team entered is kept.'}
          </p>
        </div>
      )}

      {a.type === 'stop_messages' && (
        <p className="text-caption text-foreground-muted">
          Cancels the lead&apos;s messages that are still waiting to go out.
        </p>
      )}
    </section>
  )
}
