import { useState } from 'react'
import { CalendarDays, Check } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { Badge, Button, Card, FormField, Input, Select, useToast } from '@shared/components'
import { cn } from '@shared/utils/cn'
import { fmtDayYear } from '@shared/utils/format'
import type { Row } from '@modules/admin/foundation/foundationApi'
import { labelOf } from '@modules/admin/foundation/registers'
import {
  BASELINE_STATUS,
  approveBaseline,
  createBaseline,
  nextVersion,
  sequenceOf,
  submitBaseline,
  text,
  type ScheduleBaseline,
} from './constructionApi'

const ALL_PHASES = 'All phases'

type BaselineSequenceProps = {
  projectId: string
  milestones: readonly Row[]
  baselines: readonly ScheduleBaseline[]
  onChanged: () => void
}

/**
 * The milestones as numbered steps, in their order; the first one not yet achieved is the current
 * step. The header carries the baseline's lifecycle: create a draft, submit it (the server checks
 * the dependencies first), approve it.
 */
export default function BaselineSequence({
  projectId,
  milestones,
  baselines,
  onChanged,
}: BaselineSequenceProps) {
  const toast = useToast()
  const phases = [...new Set(milestones.map((m) => text(m, 'phase')).filter(Boolean))].sort()
  const [phase, setPhase] = useState<string | null>(null)
  const shownPhase = phase ?? (phases.length > 1 ? phases[0] : '')
  const inPhase = shownPhase
    ? milestones.filter((m) => text(m, 'phase') === shownPhase)
    : milestones
  const { steps } = sequenceOf(inPhase)

  const latest = baselines[0]
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [creating, setCreating] = useState(false)
  const [version, setVersion] = useState('')

  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true)
    setProblem('')
    try {
      await action()
      toast(done)
      setCreating(false)
      onChanged()
    } catch (e) {
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const canCreate = !latest || latest.status === 'approved' || latest.status === 'superseded'

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2">
          <CalendarDays size={18} className="mt-[2px] text-info" aria-hidden="true" />
          <div>
            <h3 className="text-subheading">Baseline activity sequence</h3>
            <p className="text-caption text-foreground-muted">
              {`${shownPhase || (phases.length === 1 ? phases[0] : 'Project')} schedule`}
              {latest && (
                <>
                  {' · '}Baseline {latest.version}{' '}
                  <Badge tone={latest.status === 'approved' ? 'success' : 'warning'}>
                    {labelOf(BASELINE_STATUS, latest.status)}
                  </Badge>
                </>
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {phases.length > 1 && (
            <Select
              aria-label="Phase"
              className="max-w-[160px]"
              options={[ALL_PHASES, ...phases]}
              value={shownPhase || ALL_PHASES}
              onChange={(e) => setPhase(e.target.value === ALL_PHASES ? '' : e.target.value)}
            />
          )}
          {canCreate && !creating && (
            <Button
              size="sm"
              disabled={busy}
              onClick={() => {
                setVersion(nextVersion(baselines))
                setCreating(true)
                setProblem('')
              }}
            >
              Create baseline
            </Button>
          )}
          <Button
            size="sm"
            disabled={busy || latest?.status !== 'draft'}
            onClick={() =>
              latest &&
              void run(
                () => submitBaseline(projectId, latest.id),
                `Baseline ${latest.version} submitted`,
              )
            }
          >
            Submit baseline
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={busy || latest?.status !== 'awaiting_approval'}
            onClick={() =>
              latest &&
              void run(
                () => approveBaseline(projectId, latest.id),
                `Baseline ${latest.version} approved`,
              )
            }
          >
            Approve baseline
          </Button>
        </div>
      </div>

      {creating && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            const v = version.trim()
            if (!v) {
              setProblem('Enter the baseline version.')
              return
            }
            void run(() => createBaseline(projectId, v), `Baseline ${v} created`)
          }}
        >
          <div className="w-[160px]">
            <FormField label="Baseline version">
              <Input maxLength={20} value={version} onChange={(e) => setVersion(e.target.value)} />
            </FormField>
          </div>
          <Button type="submit" size="sm" variant="primary" disabled={busy}>
            Save draft baseline
          </Button>
          <Button size="sm" disabled={busy} onClick={() => setCreating(false)}>
            Cancel
          </Button>
        </form>
      )}

      {steps.length === 0 ? (
        <p className="text-caption text-foreground-muted">
          No milestones yet. Add them on the Milestones tab; they become the steps of the sequence.
        </p>
      ) : (
        <ol
          aria-label="Baseline activity sequence"
          className="thin-scroll flex overflow-x-auto pb-1"
        >
          {steps.map(({ row, state }, i) => (
            <li
              key={row.id}
              aria-current={state === 'current' ? 'step' : undefined}
              className="relative flex min-w-[110px] flex-1 flex-col items-center text-center"
            >
              {i < steps.length - 1 && (
                <span
                  aria-hidden="true"
                  className="absolute left-[calc(50%+18px)] top-[15px] h-[2px] w-[calc(100%-36px)] bg-line"
                />
              )}
              <span
                className={cn(
                  'mb-2 grid h-[30px] w-[30px] place-items-center rounded-full border text-caption font-semibold',
                  state === 'current' && 'border-brand bg-brand text-white',
                  state === 'done' && 'border-success bg-success-soft text-success',
                  state === 'next' && 'border-line bg-neutral-soft text-foreground-muted',
                )}
              >
                {state === 'done' ? <Check size={14} aria-label="Achieved" /> : i + 1}
              </span>
              <span
                className={cn(
                  'text-caption font-semibold',
                  state === 'current' ? 'text-foreground-ink' : 'text-foreground-muted',
                )}
              >
                {text(row, 'name')}
              </span>
              {text(row, 'target_date') && (
                <span className="text-caption text-foreground-muted">
                  {fmtDayYear(text(row, 'target_date'))}
                </span>
              )}
            </li>
          ))}
        </ol>
      )}

      {problem && (
        <p
          role="alert"
          className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
        >
          {problem}
        </p>
      )}
    </Card>
  )
}
