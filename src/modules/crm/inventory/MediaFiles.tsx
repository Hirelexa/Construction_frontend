import { useState } from 'react'
import { Download, Eye, FileText, Image as ImageIcon, Trash2 } from 'lucide-react'
import { Badge, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { downloadBlob } from '@shared/utils/download'
import { fmtDayYear } from '@shared/utils/format'
import { deleteMedia, fetchMedia, fileSize, isImage, type Media } from './mediaApi'
import { MediaViewer } from './MediaParts'

/**
 * A list of media files. Preview opens an image or a PDF in a larger view (next and previous
 * through the files of this list), and Download saves it. A file cannot be opened until the
 * server's virus scan has passed it.
 */
export default function MediaFiles({
  projectId,
  items,
  canEdit,
  onChanged,
}: {
  projectId: string
  items: Media[]
  canEdit: boolean
  /** A file was deleted, so the list should be loaded again. */
  onChanged: () => void
}) {
  const toast = useToast()
  const [viewing, setViewing] = useState<string | null>(null)
  // Every file that has passed the virus check can be previewed here, a PDF as well as a picture.
  const viewable = items.filter((m) => m.scan === 'clean')

  const open = (m: Media) => {
    if (m.scan === 'clean') setViewing(m.id)
  }
  const save = async (m: Media) => {
    try {
      downloadBlob(m.fileName, await fetchMedia(projectId, m.id))
    } catch (error) {
      toast(errorMessage(error))
    }
  }
  const remove = async (m: Media) => {
    try {
      await deleteMedia(projectId, m.id)
      onChanged()
      toast(`${m.fileName} deleted`)
    } catch (error) {
      toast(errorMessage(error))
    }
  }

  return (
    <>
      <ul className="flex flex-col gap-2">
        {items.map((m) => (
          <li
            key={m.id}
            className="flex items-start gap-2 rounded-control border border-line p-2 text-body"
          >
            {isImage(m) ? (
              <ImageIcon size={18} className="shrink-0" />
            ) : (
              <FileText size={18} className="shrink-0" />
            )}
            <button
              type="button"
              disabled={m.scan !== 'clean'}
              title={
                m.scan === 'pending'
                  ? 'The file is being checked for viruses. Try again shortly.'
                  : m.scan === 'infected'
                    ? 'The file was blocked by the virus check'
                    : 'Open'
              }
              className="min-w-0 flex-1 text-left disabled:opacity-60"
              onClick={() => open(m)}
            >
              <span className="block truncate font-medium">{m.fileName}</span>
              {m.description && (
                <span className="block whitespace-pre-line text-body text-foreground-body">
                  {m.description}
                </span>
              )}
              <span className="block text-caption text-foreground-muted">
                {fileSize(m.sizeBytes)} · {fmtDayYear(m.uploadedAt.slice(0, 10))}
              </span>
              {m.scan !== 'clean' && (
                <Badge tone={m.scan === 'infected' ? 'danger' : 'warning'} className="mt-1">
                  {m.scan === 'infected' ? 'Blocked' : 'Being checked'}
                </Badge>
              )}
            </button>
            <button
              type="button"
              aria-label={`Preview ${m.fileName}`}
              title={m.scan === 'clean' ? 'Preview' : 'Available once the virus check has passed'}
              disabled={m.scan !== 'clean'}
              className="shrink-0 disabled:opacity-40"
              onClick={() => open(m)}
            >
              <Eye size={15} />
            </button>
            <button
              type="button"
              aria-label={`Download ${m.fileName}`}
              title={m.scan === 'clean' ? 'Download' : 'Available once the virus check has passed'}
              disabled={m.scan !== 'clean'}
              className="shrink-0 disabled:opacity-40"
              onClick={() => void save(m)}
            >
              <Download size={15} />
            </button>
            {canEdit && (
              <button
                type="button"
                aria-label={`Delete ${m.fileName}`}
                onClick={() => void remove(m)}
              >
                <Trash2 size={15} />
              </button>
            )}
          </li>
        ))}
      </ul>
      {viewing && (
        <MediaViewer
          projectId={projectId}
          items={viewable}
          startId={viewing}
          onClose={() => setViewing(null)}
        />
      )}
    </>
  )
}
