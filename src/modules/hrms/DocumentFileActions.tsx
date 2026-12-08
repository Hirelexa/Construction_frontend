import { useRef, useState } from 'react'
import { errorMessage } from '@shared/api/client'
import { Button, useToast } from '@shared/components'
import {
  downloadWorkerDocumentFile,
  uploadWorkerDocumentFile,
  type WorkerDocument,
} from './workforceApi'

const ACCEPT = 'application/pdf,image/png,image/jpeg'

/** Open a worker document's file, and (for whoever may) attach or replace it. */
export default function DocumentFileActions({
  workerId,
  document,
  canUpload,
  onChanged,
}: {
  workerId: string
  document: WorkerDocument
  canUpload: boolean
  onChanged: () => void
}) {
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  const upload = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    try {
      await uploadWorkerDocumentFile(workerId, document.id, file)
      toast('File uploaded. HR will verify it again.')
      onChanged()
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  const open = async () => {
    setBusy(true)
    try {
      await downloadWorkerDocumentFile(workerId, document)
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {document.file_key && (
        <Button size="sm" disabled={busy} onClick={open}>
          View file
        </Button>
      )}
      {canUpload && (
        <>
          <input
            ref={input}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            aria-label={`Upload file for ${document.document_type}`}
            onChange={(event) => void upload(event.target.files?.[0])}
          />
          <Button size="sm" disabled={busy} onClick={() => input.current?.click()}>
            {document.file_key ? 'Replace file' : 'Upload file'}
          </Button>
        </>
      )}
    </>
  )
}
