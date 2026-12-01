import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { canPreview } from '../utils/filePreview'
import { FilePreview, FileThumb } from './FilePreview'

const sizeText = (bytes: number): string =>
  bytes >= 1048576
    ? `${(bytes / 1048576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`

/**
 * A file chosen in a form but not yet uploaded: a small picture, its name and size, a Preview that
 * opens the file right here (image or PDF) so the person can check it is the right one, and Remove.
 */
export function ChosenFile({ file, onRemove }: { file: File; onRemove: () => void }) {
  const [open, setOpen] = useState(false)
  const previewable = canPreview(file.type)
  return (
    <li className="flex flex-col gap-2 rounded-control border border-line p-2">
      <div className="flex items-center gap-3">
        <FileThumb file={file} />
        <div className="min-w-0 flex-1">
          <span className="block truncate text-body">{file.name}</span>
          <span className="block text-caption text-foreground-muted">{sizeText(file.size)}</span>
        </div>
        {previewable && (
          <button
            type="button"
            aria-expanded={open}
            aria-label={`${open ? 'Hide preview of' : 'Preview'} ${file.name}`}
            className="inline-flex items-center gap-1 text-caption font-medium text-brand"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <EyeOff size={14} /> : <Eye size={14} />}
            {open ? 'Hide' : 'Preview'}
          </button>
        )}
        <button
          type="button"
          aria-label={`Remove ${file.name}`}
          className="text-caption text-foreground-muted"
          onClick={onRemove}
        >
          Remove
        </button>
      </div>
      {open && <FilePreview file={file} name={file.name} height="360px" />}
    </li>
  )
}
