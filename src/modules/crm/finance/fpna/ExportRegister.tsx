import { useState } from 'react'
import { Badge, Button, DataTable } from '@shared/components'
import { fpna, planning, type rc4_3_2 } from '@shared/api/planning'
import { downloadBlob } from '@shared/utils/download'
import { errorMessage } from '@shared/api/client'
import { useRc2Query } from './fpnaQuery'
import { useFpna } from './fpnaState'
import { useUserNames } from './lookupApi'
import Rc432Boundary from './Rc432Boundary'
import { Panel } from './ui'

type Row = rc4_3_2.Rc432Export

/**
 * Reports prepared for this project, with who asked, when, for which scope, the state of the file and its expiry. A Download button
 * appears only when the server says this person may download that file now; an expired or revoked file, or someone else's, shows
 * why instead of an active button. Another person's files are never offered.
 */
export default function ExportRegister() {
  const { projectId } = useFpna()
  const name = useUserNames()
  const [error, setError] = useState<string | null>(null)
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
          <DataTable
            embedded
            rowKey={(r) => r.id}
            rows={d.items}
            columns={[
              { id: 'r', header: 'Report', render: (r: Row) => r.report },
              { id: 'f', header: 'Format', render: (r: Row) => r.format.toUpperCase() },
              { id: 'b', header: 'Requested by', render: (r: Row) => name(r.created_by) },
              { id: 's', header: 'Scope', render: (r: Row) => r.scope },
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
                    <span className="text-caption text-foreground-muted">
                      {r.status === 'expired'
                        ? 'The file has expired; prepare it again.'
                        : (r.reason ?? 'Not available to you.')}
                    </span>
                  ),
              },
            ]}
          />
        )}
      </Rc432Boundary>
    </Panel>
  )
}
