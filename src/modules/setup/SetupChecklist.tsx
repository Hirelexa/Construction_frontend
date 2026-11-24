import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Circle, CircleCheck } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Badge, Button, Card } from '@shared/components'
import { getSetupStatus, type SetupStatus } from './setupApi'
import { SETUP_LINKS } from './setupLinks'

type SetupChecklistProps = {
  projectId: string
  /** Called with the status each time one arrives (also after a refresh). */
  onChange?: (status: SetupStatus) => void
  /** Change this value to load the status again, for example after a step was completed. */
  refreshToken?: string | number
}

const headline = (status: SetupStatus): string => {
  if (status.complete) return 'Your project is ready'
  const left = status.steps.filter((s) => s.required && !s.done).length
  return `${left} required ${left === 1 ? 'step' : 'steps'} left`
}

/** The project's setup steps with a tick or an open circle, what is done, and where to go next. */
export default function SetupChecklist({ projectId, onChange, refreshToken }: SetupChecklistProps) {
  const [rev, setRev] = useState(0)
  const status = useAsync(`setup:${projectId}:${String(refreshToken ?? '')}:${rev}`, () =>
    getSetupStatus(projectId),
  )

  const notify = useRef(onChange)
  useEffect(() => {
    notify.current = onChange
  })
  const { data } = status
  useEffect(() => {
    if (data) notify.current?.(data)
  }, [data])

  if (!data) {
    return status.error ? (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="text-body text-danger">{errorMessage(status.error)}</p>
        <Button onClick={() => setRev((r) => r + 1)}>Try again</Button>
      </div>
    ) : (
      <p role="status" className="text-body text-foreground-muted">
        Loading the setup steps…
      </p>
    )
  }

  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-subheading text-foreground-ink">{headline(data)}</h3>
        <Button onClick={() => setRev((r) => r + 1)} disabled={status.loading}>
          Refresh
        </Button>
      </div>
      <ul aria-label="Setup steps" className="mt-3 flex flex-col divide-y divide-line">
        {data.steps.map((step) => {
          const link = step.done ? undefined : SETUP_LINKS[step.id]
          return (
            <li key={step.id} className="flex items-start gap-3 py-2">
              {step.done ? (
                <CircleCheck size={18} aria-label="Done" className="mt-[2px] text-success" />
              ) : (
                <Circle
                  size={18}
                  aria-label="Not done"
                  className="mt-[2px] text-foreground-muted"
                />
              )}
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-body font-medium text-foreground-ink">{step.label}</span>
                {step.detail && (
                  <span className="text-desc text-foreground-muted">{step.detail}</span>
                )}
              </div>
              <Badge tone={step.required ? 'warning' : 'neutral'}>
                {step.required ? 'Required' : 'Optional'}
              </Badge>
              {link && (
                <Link to={link.to} className="whitespace-nowrap text-caption text-brand underline">
                  {link.label}
                </Link>
              )}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
