import { useAsync } from '@shared/api/useAsync'
import { Badge } from '@shared/components'
import { loadSalesReadiness } from './designChecks'

/**
 * Whether the flats can be released for sale: what the plan and the design have settled and what
 * is still open. It informs the team; a booking is not stopped by it.
 */
export default function SalesReadiness({
  projectId,
  version,
}: {
  projectId: string
  version: string
}) {
  const report = useAsync(`mgmt-sales-readiness:${projectId}:${version}`, () =>
    loadSalesReadiness(projectId),
  )
  if (!report.data) return null
  const open = report.data.checks.filter((c) => !c.passed)
  return (
    <section
      aria-label="Readiness for sales release"
      className="flex flex-col gap-2 rounded-card bg-white p-4 shadow-card"
    >
      <div className="flex items-center gap-2">
        <h3 className="text-subheading">Readiness for sales release</h3>
        <Badge tone={report.data.ready ? 'success' : 'warning'}>
          {report.data.ready ? 'Ready' : `${open.length} open`}
        </Badge>
      </div>
      {report.data.ready ? (
        <p className="text-caption text-foreground-muted">
          The plan matches the flats and the design is approved and frozen.
        </p>
      ) : (
        <ul className="flex flex-col gap-1 text-caption">
          {open.map((c) => (
            <li key={c.key}>
              <span className="font-medium text-foreground-ink">{c.label}.</span>{' '}
              <span className="text-foreground-muted">{c.detail}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
