import { useState } from 'react'
import { FileText, Image as ImageIcon, Trash2 } from 'lucide-react'
import { Badge, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { fmtDayYear } from '@shared/utils/format'
import { deleteMedia, fetchMedia, fileSize, isImage, type Media } from './mediaApi'
import { MediaViewer } from './MediaParts'

/**
 * A list of media files. An image opens in a larger view (next and previous through the images
 * of this list), a PDF in the browser's own viewer. A file cannot be opened until the server's
 * virus scan has passed it.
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
  const images = items.filter((m) => isImage(m) && m.scan === 'clean')

  const open = async (m: Media) => {
    if (m.scan !== 'clean') return
    if (isImage(m)) return setViewing(m.id)
    try {
      const url = URL.createObjectURL(await fetchMedia(projectId, m.id))
      window.open(url, '_blank', 'noopener')
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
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
            className="flex items-center gap-2 rounded-control border border-line p-2 text-body"
          >
            {isImage(m) ? <ImageIcon size={18} /> : <FileText size={18} />}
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
              onClick={() => void open(m)}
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
            </button>
            {m.scan !== 'clean' && (
              <Badge tone={m.scan === 'infected' ? 'danger' : 'warning'}>
                {m.scan === 'infected' ? 'Blocked' : 'Being checked'}
              </Badge>
            )}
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
          items={images}
          startId={viewing}
          onClose={() => setViewing(null)}
        />
      )}
    </>
  )
}
