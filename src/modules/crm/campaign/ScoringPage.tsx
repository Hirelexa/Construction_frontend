import { useState, type ReactNode } from 'react'
import { RotateCcw } from 'lucide-react'
import { ApiError, errorMessage } from '@shared/api/client'
import {
  DEFAULT_HIGH_FROM,
  DEFAULT_MEDIUM_FROM,
  FACTOR_GROUPS,
  FACTORS,
  MAX_POINTS,
  MIN_POINTS,
  getScoring,
  previewScoring,
  resetScoring,
  saveScoring,
  type Distribution,
  type FactorKey,
  type ScoringInput,
  type ScoringModel,
  type Weights,
} from '@shared/api/scoring'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import {
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  PageHeader,
  StackedBar,
  useToast,
} from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import { count } from './rules'
import { useDebounced } from './useDebounced'

type Props = { projectId: string; projectName: string }

const STALE = 'Someone else changed the scoring meanwhile. Reload it and try again.'

/** How leads are scored: the points per factor and where the bands start. */
export default function ScoringPage({ projectId, projectName }: Props) {
  const [rev, setRev] = useState(0)
  const loaded = useAsync(`scoring:${projectId}:${rev}`, () => getScoring(projectId))
  const header = (
    <PageHeader
      eyebrow={`Campaign · ${projectName}`}
      title="Lead scoring"
      subtitle="Each lead gets points for what holds for it, from 0 to 100. Scores follow the leads as they change. Lost and junk leads score 0."
    />
  )
  if (loaded.error) {
    return (
      <div className="flex flex-col gap-4">
        {header}
        <EmptyState title="Could not load the scoring" description={errorMessage(loaded.error)} />
      </div>
    )
  }
  if (!loaded.data || loaded.loading) {
    return (
      <div className="flex flex-col gap-4">
        {header}
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading scoring…
          </p>
        </Card>
      </div>
    )
  }
  return (
    <ScoringView
      key={rev}
      projectId={projectId}
      header={header}
      initial={loaded.data}
      reload={() => setRev((r) => r + 1)}
    />
  )
}

/** What is being typed: text, so a half-typed "-" or an empty box can be shown and refused. */
type Draft = { weights: Record<FactorKey, string>; highFrom: string; mediumFrom: string }

const toDraft = (m: ScoringInput): Draft => ({
  weights: Object.fromEntries(FACTORS.map((f) => [f.key, String(m.weights[f.key])])) as Record<
    FactorKey,
    string
  >,
  highFrom: String(m.highFrom),
  mediumFrom: String(m.mediumFrom),
})

const whole = (text: string): number | null => (/^-?\d+$/.test(text.trim()) ? Number(text) : null)

type Checked = {
  input: ScoringInput | null
  pointErrors: Partial<Record<FactorKey, string>>
  bandError: string | null
}

/** The draft as numbers the server takes, or what is wrong with it. */
function check(draft: Draft): Checked {
  const pointErrors: Checked['pointErrors'] = {}
  const weights = {} as Weights
  for (const f of FACTORS) {
    const n = whole(draft.weights[f.key])
    if (n === null || n < MIN_POINTS || n > MAX_POINTS)
      pointErrors[f.key] = `From ${MIN_POINTS} to ${MAX_POINTS}`
    else weights[f.key] = n
  }
  const high = whole(draft.highFrom)
  const medium = whole(draft.mediumFrom)
  let bandError: string | null = null
  if (high === null || medium === null || medium < 1 || high > 100)
    bandError = 'Use whole numbers from 1 to 100.'
  else if (medium >= high) bandError = 'Medium has to start below High.'
  const ok = Object.keys(pointErrors).length === 0 && bandError === null
  return {
    input: ok ? { weights, highFrom: high!, mediumFrom: medium! } : null,
    pointErrors,
    bandError,
  }
}

const same = (a: ScoringInput, b: ScoringInput) =>
  a.highFrom === b.highFrom &&
  a.mediumFrom === b.mediumFrom &&
  FACTORS.every((f) => a.weights[f.key] === b.weights[f.key])

const signed = (n: number) => (n > 0 ? `+${n}` : String(n))

type ViewProps = {
  projectId: string
  header: ReactNode
  initial: ScoringModel
  reload: () => void
}

function ScoringView({ projectId, header, initial, reload }: ViewProps) {
  const canEdit = useCan('marketing:campaign')
  const toast = useToast()
  const [model, setModel] = useState(initial)
  const [draft, setDraft] = useState(() => toDraft(initial))
  const [busy, setBusy] = useState(false)
  const [stale, setStale] = useState(false)
  const [confirming, setConfirming] = useState(false)

  const checked = check(draft)
  const changed = checked.input !== null && !same(checked.input, model)
  // The proposal, once typing has paused: the server says how the leads would fall.
  const proposal = useDebounced(changed ? JSON.stringify(checked.input) : '', 400)
  const preview = useAsync(`scoring-preview:${projectId}:${proposal}`, () =>
    proposal
      ? previewScoring(projectId, JSON.parse(proposal) as ScoringInput)
      : Promise.resolve(null),
  )

  const setPoints = (key: FactorKey, text: string) =>
    setDraft((d) => ({ ...d, weights: { ...d.weights, [key]: text } }))

  const adopt = (next: ScoringModel) => {
    setModel(next)
    setDraft(toDraft(next))
  }

  const save = async () => {
    if (!checked.input) return
    setBusy(true)
    try {
      adopt(await saveScoring(projectId, model.version, checked.input))
      toast('Scoring saved')
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) setStale(true)
      else toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const reset = async () => {
    setBusy(true)
    try {
      adopt(await resetScoring(projectId))
      setConfirming(false)
      toast('Scoring is back to the defaults')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const resetDisabled = busy || (model.isDefault && !changed)
  const actions = canEdit ? (
    <>
      <Button disabled={resetDisabled} onClick={() => setConfirming(true)}>
        <RotateCcw size={14} className="mr-2" /> Reset to defaults
      </Button>
      <Button variant="primary" disabled={busy || !changed} onClick={() => void save()}>
        Save
      </Button>
    </>
  ) : null

  const proposed = changed && proposal && preview.data && !preview.loading ? preview.data : null
  return (
    <div className="flex flex-col gap-4">
      {header}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-caption text-foreground-muted">
          {model.isDefault
            ? 'Using the default points.'
            : `Saved${model.updatedByName ? ` by ${model.updatedByName}` : ''}${
                model.updatedAt ? ` on ${fmtDayYear(model.updatedAt)}` : ''
              }.`}
        </p>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>

      {stale && (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <p role="alert" className="text-body text-danger">
            {STALE}
          </p>
          <Button onClick={reload}>Reload</Button>
        </Card>
      )}

      <Card className="flex flex-col gap-4">
        <h2 className="text-subheading text-foreground-ink">How the leads score</h2>
        <Spread label="Now" now={model.distribution} />
        {changed && (
          <>
            {proposed ? (
              <Spread label="With these points" now={model.distribution} next={proposed} />
            ) : preview.error && proposal ? (
              <p className="text-caption text-danger">{errorMessage(preview.error)}</p>
            ) : (
              <p role="status" className="text-caption text-foreground-muted">
                Working out the new scores…
              </p>
            )}
          </>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-subheading text-foreground-ink">Bands</h2>
        {canEdit ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Threshold
                label="High from"
                value={draft.highFrom}
                onChange={(highFrom) => setDraft((d) => ({ ...d, highFrom }))}
              />
              <Threshold
                label="Medium from"
                value={draft.mediumFrom}
                onChange={(mediumFrom) => setDraft((d) => ({ ...d, mediumFrom }))}
              />
            </div>
            {checked.bandError ? (
              <p role="alert" className="text-caption text-danger">
                {checked.bandError}
              </p>
            ) : (
              <p className="text-caption text-foreground-muted">
                Low is everything below {checked.input?.mediumFrom}. Defaults: High from{' '}
                {DEFAULT_HIGH_FROM}, Medium from {DEFAULT_MEDIUM_FROM}.
              </p>
            )}
          </>
        ) : (
          <p className="text-body text-foreground-body">
            High: {model.highFrom} and above · Medium: {model.mediumFrom} to {model.highFrom - 1} ·
            Low: below {model.mediumFrom}
          </p>
        )}
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {FACTOR_GROUPS.map((group) => (
          <Card key={group} className="flex flex-col gap-3">
            <h2 className="text-subheading text-foreground-ink">{group}</h2>
            <ul aria-label={group} className="flex flex-col gap-2">
              {FACTORS.filter((f) => f.group === group).map((f) => (
                <li key={f.key} className="flex items-center justify-between gap-3">
                  <span className="text-body text-foreground-body">{f.short}</span>
                  {canEdit ? (
                    <div className="flex flex-col items-end gap-1">
                      <Input
                        type="number"
                        min={MIN_POINTS}
                        max={MAX_POINTS}
                        step={1}
                        inputMode="numeric"
                        aria-label={f.label}
                        aria-invalid={!!checked.pointErrors[f.key] || undefined}
                        className="w-[88px] text-right"
                        value={draft.weights[f.key]}
                        onChange={(e) => setPoints(f.key, e.target.value)}
                      />
                      {checked.pointErrors[f.key] && (
                        <span role="alert" className="text-caption text-danger">
                          {checked.pointErrors[f.key]}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span
                      aria-label={`${f.label}: ${signed(model.weights[f.key])} points`}
                      className="text-body font-medium tabular-nums text-foreground-ink"
                    >
                      {signed(model.weights[f.key])}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>

      <Modal
        open={confirming}
        title="Reset to defaults"
        onClose={() => setConfirming(false)}
        footer={
          <>
            <Button onClick={() => setConfirming(false)}>Cancel</Button>
            <Button variant="primary" disabled={busy} onClick={() => void reset()}>
              Reset
            </Button>
          </>
        }
      >
        <p className="text-body">
          Every factor goes back to its default points, and the bands to High from{' '}
          {DEFAULT_HIGH_FROM} and Medium from {DEFAULT_MEDIUM_FROM}.
        </p>
      </Modal>
    </div>
  )
}

function Threshold({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (text: string) => void
}) {
  return (
    <label className="flex flex-col gap-[6px]">
      <span className="text-label font-medium text-foreground-body">{label}</span>
      <Input
        type="number"
        min={1}
        max={100}
        step={1}
        inputMode="numeric"
        className="w-[120px]"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}

const BANDS = [
  { key: 'high', label: 'High', bar: 'bg-success', dot: 'bg-success' },
  { key: 'medium', label: 'Medium', bar: 'bg-warning', dot: 'bg-warning' },
  { key: 'low', label: 'Low', bar: 'bg-foreground-off', dot: 'bg-foreground-off' },
] as const

const change = (n: number) => (n === 0 ? '' : ` (${n > 0 ? '+' : ''}${count(n)})`)

/** One bar of how many leads are High, Medium and Low; with `next`, the change from `now`. */
function Spread({ label, now, next }: { label: string; now: Distribution; next?: Distribution }) {
  const shown = next ?? now
  const total = shown.high + shown.medium + shown.low
  return (
    <section aria-label={label} className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-label font-medium text-foreground-body">{label}</span>
        <span className="text-caption text-foreground-muted">
          {count(total)} {total === 1 ? 'lead' : 'leads'}
        </span>
      </div>
      <StackedBar
        segments={BANDS.map((b) => ({
          value: shown[b.key],
          className: b.bar,
          label: `${b.label}: ${count(shown[b.key])}`,
        }))}
      />
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-caption text-foreground-body">
        {BANDS.map((b) => (
          <li key={b.key} className="inline-flex items-center gap-[6px]">
            <span aria-hidden="true" className={`inline-block h-2 w-2 rounded-full ${b.dot}`} />
            {`${b.label} ${count(shown[b.key])}${next ? change(next[b.key] - now[b.key]) : ''}`}
          </li>
        ))}
      </ul>
    </section>
  )
}
