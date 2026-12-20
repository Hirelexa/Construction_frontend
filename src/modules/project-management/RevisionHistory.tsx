import { useState } from 'react'
import { useAsync } from '@shared/api/useAsync'
import { Select } from '@shared/components'
import { loadAllRows } from '@modules/admin/foundation/foundationApi'
import { AREA_STATUS, labelOf } from '@modules/admin/foundation/registers'
import { loadRevisions } from './designChecks'
import TypeTable from './TypeTable'

const when = (iso: string): string =>
  new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

/** The revisions and statuses one design deliverable has had, with who set each. */
export default function RevisionHistory({
  projectId,
  version,
}: {
  projectId: string
  version: string
}) {
  const [chosen, setChosen] = useState('')
  const deliverables = useAsync(`mgmt-rev-list:${projectId}:${version}`, () =>
    loadAllRows(projectId, 'design-deliverables'),
  )
  const rows = deliverables.data ?? []
  const labels = rows.map((r) => `${String(r.code)} • ${String(r.name)}`)
  const current = rows.find((_, i) => labels[i] === chosen)
  const history = useAsync(
    `mgmt-rev:${projectId}:${String(current?.id ?? '')}:${version}`,
    () => loadRevisions(projectId, String(current?.id)),
    { enabled: current !== undefined },
  )
  if (rows.length === 0) return null
  return (
    <div className="flex flex-col gap-2">
      <div>
        <h3 className="text-subheading">Revision history</h3>
        <p className="text-caption text-foreground-muted">
          Every change of revision or status of a deliverable, with who made it.
        </p>
      </div>
      <div className="max-w-sm">
        <Select
          aria-label="Deliverable"
          options={labels}
          placeholder="Choose a deliverable"
          value={chosen}
          onChange={(e) => setChosen(e.target.value)}
        />
      </div>
      {current && history.data && (
        <TypeTable
          head={['When', 'Revision', 'Status', 'By']}
          empty="No revisions are recorded for this deliverable."
          rows={history.data.map((h) => [
            when(h.created_at),
            h.revision ?? '—',
            labelOf(AREA_STATUS, h.status),
            h.changed_by_name ?? '—',
          ])}
        />
      )}
    </div>
  )
}
