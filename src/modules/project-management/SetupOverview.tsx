import { ArrowRight, Check, Clock } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge, Button, Card, ProgressBar } from '@shared/components'
import { STATUS_WORDS, type FoundationSummary } from '@modules/admin/foundation/foundationApi'
import { useAsync } from '@shared/api/useAsync'
import { cn } from '@shared/utils/cn'
import { loadPlanningSummary } from './planning/planningSummary'
import { setupProgress, setupSteps, type SetupStep, type StepGroup } from './setupSteps'
import type { ReadinessSummary } from './readinessApi'
import type { WorkflowSummary } from './workflowApi'

const GROUPS: readonly StepGroup[] = [
  'Foundation',
  'Design & engineering',
  'Planning & commercial',
  'Governance & activation',
]

type SetupOverviewProps = {
  projectId: string
  projectName: string
  summary: FoundationSummary | undefined
  /** Why the figures could not be read. */
  problem?: string
  workflow?: WorkflowSummary
  readiness?: ReadinessSummary
}

/** Where a project's set-up stands, step by step, and what to open next. */
export default function SetupOverview({
  projectId,
  projectName,
  summary,
  problem,
  workflow,
  readiness,
}: SetupOverviewProps) {
  // Changes only when someone saves, and a save ends this early (see `useAsync`).
  const planning = useAsync(`planning-summary:${projectId}`, () => loadPlanningSummary(projectId), {
    freshFor: 120_000,
  })
  if (!summary) {
    if (problem) {
      return (
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
          Could not load the project set-up. {problem}
        </p>
      )
    }
    return (
      <p role="status" className="text-body text-foreground-muted">
        Loading the project set-up…
      </p>
    )
  }
  const steps = setupSteps(summary, workflow, readiness, planning.data)
  const { built, complete, percent, next, coming } = setupProgress(steps)
  let number = 0

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-heading">Setup progress</h2>
        <p className="text-body text-foreground-muted">
          {projectName}: take the steps in order; what each one holds feeds the ones after it.
        </p>
      </div>

      <Card className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-subheading">
              {complete} of {built} steps complete
            </p>
            <p className="text-caption text-foreground-muted">
              {coming > 0
                ? `${coming} more ${coming === 1 ? 'step is' : 'steps are'} coming next.`
                : 'Every step is built.'}
            </p>
          </div>
          {next?.to ? (
            <Link to={next.to}>
              <Button variant="primary" size="sm">
                Continue with {next.title} <ArrowRight size={14} className="ml-1" />
              </Button>
            </Link>
          ) : (
            <Badge tone="success">Set-up complete</Badge>
          )}
        </div>
        <ProgressBar value={percent} label="Set-up progress" />
      </Card>

      {GROUPS.map((group) => (
        <section key={group} aria-label={group} className="flex flex-col gap-2">
          <h3 className="px-1 text-label font-semibold uppercase text-foreground-muted">{group}</h3>
          <Card padded={false}>
            <ol>
              {steps
                .filter((s) => s.group === group)
                .map((step) => (
                  <StepRow
                    key={step.id}
                    step={step}
                    number={++number}
                    isNext={step.id === next?.id}
                  />
                ))}
            </ol>
          </Card>
        </section>
      ))}
    </div>
  )
}

function StepRow({ step, number, isNext }: { step: SetupStep; number: number; isNext: boolean }) {
  const waiting = step.status === 'coming'
  const action = step.status === 'not_started' ? 'Start' : 'Open'
  return (
    <li
      className={cn(
        'flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 last:border-b-0',
        isNext && 'bg-pale',
      )}
      aria-current={isNext ? 'step' : undefined}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-full text-caption font-semibold',
          step.status === 'complete'
            ? 'bg-success text-white'
            : waiting
              ? 'bg-neutral-soft text-foreground-muted'
              : 'bg-brand text-white',
        )}
      >
        {step.status === 'complete' ? <Check size={14} /> : waiting ? <Clock size={14} /> : number}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-subheading">{step.title}</span>
          {isNext && <Badge tone="info">Next</Badge>}
        </div>
        <p className="text-caption text-foreground-muted">{step.description}</p>
        <p className="mt-1 text-body text-foreground-body">{step.detail}</p>
      </div>
      {waiting ? (
        <Badge tone="neutral">Coming next</Badge>
      ) : (
        <div className="flex items-center gap-3">
          <Badge
            tone={
              step.status === 'complete'
                ? 'success'
                : step.status === 'in_progress'
                  ? 'info'
                  : 'neutral'
            }
          >
            {STATUS_WORDS[step.status as keyof typeof STATUS_WORDS]}
          </Badge>
          {step.to && (
            <Link
              to={step.to}
              aria-label={`${action} ${step.title}`}
              className="text-body font-semibold text-brand"
            >
              {action}
            </Link>
          )}
        </div>
      )}
    </li>
  )
}
