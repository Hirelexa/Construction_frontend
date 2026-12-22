import { useRef, useState } from 'react'
import { Download } from 'lucide-react'
import { Badge, Button, FileDrop } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { IntentKeys, disputeDocuments, planning } from '@shared/api/planning'
import { QueryBoundary, usePlanningCan, useRc2Query } from '@shared/planning'
import { downloadBlob } from '@shared/utils/download'

const TYPES = 'application/pdf,image/png,image/jpeg'

/**
 * Evidence for a dispute (PDF, PNG or JPEG). Files are scanned on the server; one that has not been
 * cleared cannot be downloaded. Evidence is never a receipt and changes nothing the customer owes.
 */
export default function DisputeDocuments({
  projectId,
  followupId,
}: {
  projectId: string
  followupId: string
}) {
  const can = usePlanningCan(projectId)
  const keys = useRef(new IntentKeys())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const q = useRc2Query(`dispute-docs:${projectId}:${followupId}`, () =>
    disputeDocuments.list(projectId, followupId),
  )
  const upload = async (file: File) => {
    setBusy(true)
    setError(null)
    try {
      await disputeDocuments.upload(
        projectId,
        keys.current.keyFor('upload', { n: file.name, s: file.size, m: file.lastModified }),
        followupId,
        file,
      )
      q.reload()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  const open = async (id: string, name: string) => {
    try {
      downloadBlob(name, await planning.download(projectId, id))
    } catch (e) {
      setError(errorMessage(e))
    }
  }
  return (
    <section aria-label="Supporting documents" className="flex flex-col gap-2">
      <h3 className="text-label font-medium">Supporting documents</h3>
      <QueryBoundary
        query={q}
        what="Documents"
        operations={['listDisputeDocuments']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No documents attached"
      >
        {(d) => (
          <ul className="flex flex-col gap-1">
            {d.items.map((x) => (
              <li key={x.document_id} className="flex flex-wrap items-center gap-2 text-body">
                <span className="min-w-0 truncate">{x.file_name}</span>
                <Badge
                  tone={
                    x.scan_status === 'clean'
                      ? 'success'
                      : x.scan_status === 'infected'
                        ? 'danger'
                        : 'warning'
                  }
                >
                  {x.scan_status === 'clean' ? 'Scanned' : x.scan_status}
                </Badge>
                <Button
                  size="sm"
                  disabled={x.scan_status !== 'clean'}
                  title={x.scan_status === 'clean' ? undefined : 'Available once the scan is clean'}
                  onClick={() => void open(x.document_id, x.file_name)}
                >
                  <Download size={14} aria-hidden="true" /> Download
                </Button>
              </li>
            ))}
          </ul>
        )}
      </QueryBoundary>
      {can('collections:action') && (
        <FileDrop
          multiple={false}
          accept={TYPES}
          label={busy ? 'Uploading…' : 'Attach a PDF, PNG or JPEG'}
          onFiles={(fs) => fs[0] && void upload(fs[0])}
        />
      )}
      {error && (
        <p role="alert" className="text-body text-danger">
          {error}
        </p>
      )}
    </section>
  )
}
