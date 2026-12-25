import { useRef, useState } from 'react'
import { Badge, Button, DataTable } from '@shared/components'
import { IntentKeys, fpna, planning, type rc4, type rc4_final_2 } from '@shared/api/planning'
import { downloadBlob } from '@shared/utils/download'
import { errorMessage } from '@shared/api/client'
import { useRc2Query } from './fpnaQuery'
import { useFpna } from './fpnaState'
import { useLabels, useUserNames } from './lookupApi'
import { label } from './format'
import Rc432Boundary from './Rc432Boundary'
import { Panel } from './ui'

type Row = rc4_final_2.Rc432Export

/** Reports that can be prepared again from a register row alone (a forecast export also needs its forecast). */
const AGAIN: ReadonlySet<string> = new Set(['budget', 'revenue', 'cash', 'loan', 'reconciliation', 'audit'])

/**
 * Reports prepared for this project, with who asked, when, for which scope, the state of the file and its expiry. A Download button
 * appears only when the server says this person may download that file now; an expired or revoked file, or someone else's, shows
 * why instead of an active button. Another person's files are never offered.
 */
export default function ExportRegister() {
  const { projectId, projectName, limit, range, can } = useFpna()
  const name = useUserNames()
  const labels = useLabels()
  // RC4 final.2: a file records the departments it covers (null: every department); a file made earlier did not record it.
  const departmentScope = (r: Row): string =>
    r.scope_recorded === false
      ? 'Not recorded (made before department scope was recorded)'
      : r.departments === null || r.departments === undefined
        ? 'Every department'
        : r.departments.length
          ? r.departments.map((d) => labels(d)).join(', ')
          : 'No department'
  const [error, setError] = useState<string | null>(null)
  const keys = useRef(new IntentKeys())
  const [again, setAgain] = useState<{ id: string; busy: boolean; done?: string } | null>(null)
  // Prepares the same report again for the fiscal year in view. The server filters it to what this person may see now (for a
  // department-limited person, their departments), and the new file appears in this register.
  const prepareAgain = async (r: Row) => {
    const body: rc4.Rc4Export = {
      report: r.report as rc4.Rc4Export['report'],
      scope: r.scope === 'organization' ? 'organization' : 'project',
      start: range.start,
      end: range.end,
      format: r.format === 'csv' ? 'csv' : 'xlsx',
    }
    setError(null)
    setAgain({ id: r.id, busy: true })
    try {
      await fpna.exportReport(projectId, keys.current.keyFor(`again-${r.id}`, body), body)
      setAgain({ id: r.id, busy: false, done: 'Prepared again for this fiscal year.' })
      q.reload()
    } catch (e) {
      setAgain(null)
      setError(`The report could not be prepared again: ${errorMessage(e)}`)
    }
  }
  const canAgain = (r: Row) =>
    can('fpna_report:export') &&
    AGAIN.has(r.report) &&
    (r.status !== 'ready' || !r.can_download) &&
    !(limit.limited && r.scope === 'organization')
  const q = useRc2Query(`fpna-export-register:${projectId}`, () =>
    fpna.exportRegister.list(projectId, { limit: 50 }),
  )
  const download = async (r: Row) => {
    if (!r.file_id) return
    setError(null)
    try {
      downloadBlob(`${r.report}.${r.format}`, await planning.download(projectId, r.file_id))
    } catch (e) {
      setError(`The file could not be downloaded: ${errorMessage(e)} Your access may have changed.`)
      q.reload()
    }
  }
  return (
    <Panel title="Your prepared reports">
      {error && (
        <p role="alert" className="mb-2 text-danger">
          {error}
        </p>
      )}
      <Rc432Boundary
        query={q}
        what="The export register"
        operations={['rc432ListExports']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No report has been prepared yet"
      >
        {(d) => (
          <>
            {/* RC4 final.2: whether a file can be downloaded is the server's answer (can_download), checked again on download. A
              department-limited person may download a project budget or cash file that recorded its departments, all still
              theirs; a file that recorded no scope fails closed and can be prepared again, filtered to their departments. */}
            {(d.items.some((r) => r.scope_recorded === false && !r.can_download) ||
              d.items.some((r) => r.status === 'revoked')) && (
              <p role="note" className="mb-2 rounded-control bg-info-soft px-3 py-2 text-caption">
                {d.items.some((r) => r.scope_recorded === false && !r.can_download)
                  ? 'Some reports were saved before their department scope was recorded, so they cannot be downloaded with your access. '
                  : 'A report whose access was withdrawn cannot be downloaded. '}
                Prepare it again
                {limit.limited ? '; the new file is filtered to your departments.' : '.'}
              </p>
            )}
            <DataTable
              embedded
              rowKey={(r) => r.id}
              rows={d.items}
              columns={[
                { id: 'r', header: 'Report', render: (r: Row) => label(r.report).replace(/^./, (c) => c.toUpperCase()) },
                { id: 'p', header: 'Project', render: () => projectName },
                { id: 'f', header: 'Format', render: (r: Row) => r.format.toUpperCase() },
                { id: 'b', header: 'Requested by', render: (r: Row) => name(r.created_by) },
                {
                  id: 's',
                  header: 'Scope',
                  render: (r: Row) =>
                    r.scope === 'organization'
                      ? 'Organization'
                      : r.scope === 'project'
                        ? 'This project'
                        : r.scope,
                },
                { id: 'dp', header: 'Departments', render: (r: Row) => departmentScope(r) },
                {
                  id: 'a',
                  header: 'Download',
                  render: (r: Row) => (r.status === 'ready' && r.can_download ? 'Available' : 'Not available'),
                },
                {
                  id: 'g',
                  header: 'Generated',
                  render: (r: Row) => new Date(r.created_at).toLocaleString('en-IN'),
                },
                {
                  id: 'x',
                  header: 'Expires',
                  render: (r: Row) =>
                    r.expires_at ? new Date(r.expires_at).toLocaleString('en-IN') : '—',
                },
                {
                  id: 't',
                  header: 'Status',
                  render: (r: Row) => (
                    <Badge tone={r.status === 'ready' ? 'success' : 'neutral'}>
                      {r.status === 'ready'
                        ? 'Ready'
                        : r.status === 'expired'
                          ? 'Expired'
                          : 'Access withdrawn'}
                    </Badge>
                  ),
                },
                {
                  id: 'd',
                  header: '',
                  render: (r: Row) =>
                    r.status === 'ready' && r.can_download ? (
                      <Button size="sm" onClick={() => download(r)}>
                        Download
                      </Button>
                    ) : (
                      <div className="flex flex-col items-start gap-1">
                        <span className="text-caption text-foreground-muted">
                          {r.reason ??
                            (r.status === 'expired'
                              ? 'The file has expired; prepare it again.'
                              : 'Not available to you.')}
                        </span>
                        {canAgain(r) &&
                          (again?.id === r.id && again.done ? (
                            <span role="status" className="text-caption text-success">
                              {again.done}
                            </span>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={again?.busy}
                              onClick={() => prepareAgain(r)}
                            >
                              {again?.id === r.id && again.busy
                                ? 'Preparing…'
                                : limit.limited
                                  ? 'Prepare again for your departments'
                                  : 'Prepare again'}
                            </Button>
                          ))}
                      </div>
                    ),
                },
              ]}
            />
          </>
        )}
      </Rc432Boundary>
    </Panel>
  )
}
