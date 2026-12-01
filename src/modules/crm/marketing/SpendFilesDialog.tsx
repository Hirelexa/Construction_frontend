import { useState } from 'react'
import { Download, Eye, FileText, Image as ImageIcon } from 'lucide-react'
import { FilePreviewDialog, Modal, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { downloadBlob } from '@shared/utils/download'
import { fmtDay, fileSize } from '@shared/utils/format'
import { fetchAttachment, loadSpendFiles, type SpendFile, type SpendItem } from './api'

/**
 * The invoices and receipts attached to one spend entry, each with Preview (an image or a PDF opens
 * in a larger view) and Download. Until now the log only showed how many files an entry had.
 */
export default function SpendFilesDialog({
  projectId,
  entry,
  onClose,
}: {
  projectId: string
  entry: SpendItem
  onClose: () => void
}) {
  const toast = useToast()
  const files = useAsync(`spend-files:${entry.id}`, () => loadSpendFiles(projectId, entry.id))
  const [previewing, setPreviewing] = useState<SpendFile | null>(null)

  const save = async (file: SpendFile) => {
    try {
      downloadBlob(file.fileName, await fetchAttachment(projectId, entry.id, file.id))
    } catch (error) {
      toast(errorMessage(error))
    }
  }

  return (
    <>
      <Modal
        open
        title="Invoices and receipts"
        subtitle={`${fmtDay(entry.date)} · ${entry.campaign ?? 'No campaign'}`}
        onClose={onClose}
      >
        {files.error ? (
          <p role="alert" className="text-caption text-danger">
            Could not load the files: {errorMessage(files.error)}
          </p>
        ) : files.loading ? (
          <p role="status" className="text-body text-foreground-muted">
            Loading…
          </p>
        ) : (files.data ?? []).length === 0 ? (
          <p className="text-body text-foreground-muted">No files are attached to this entry.</p>
        ) : (
          <ul aria-label="Attached files" className="flex flex-col gap-2">
            {(files.data ?? []).map((f) => (
              <li
                key={f.id}
                className="flex items-center gap-3 rounded-control border border-line p-2 text-body"
              >
                {f.contentType === 'application/pdf' ? (
                  <FileText size={18} className="shrink-0" />
                ) : (
                  <ImageIcon size={18} className="shrink-0" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{f.fileName}</span>
                  <span className="block text-caption text-foreground-muted">
                    {fileSize(f.sizeBytes)}
                  </span>
                </span>
                <button
                  type="button"
                  aria-label={`Preview ${f.fileName}`}
                  title="Preview"
                  onClick={() => setPreviewing(f)}
                >
                  <Eye size={16} />
                </button>
                <button
                  type="button"
                  aria-label={`Download ${f.fileName}`}
                  title="Download"
                  onClick={() => void save(f)}
                >
                  <Download size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Modal>
      {previewing && (
        <FilePreviewDialog
          title={previewing.fileName}
          cacheKey={`spend-file:${previewing.id}`}
          load={() => fetchAttachment(projectId, entry.id, previewing.id)}
          onClose={() => setPreviewing(null)}
        />
      )}
    </>
  )
}
