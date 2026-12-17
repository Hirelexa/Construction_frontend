import type { ReactNode } from 'react'
import { FileText } from 'lucide-react'
import { cn } from '../utils/cn'
import { canPreview, useObjectUrl } from '../utils/filePreview'
import { isRemote, type FileSource } from '../utils/fileSource'

const isImage = (type: string): boolean => type.startsWith('image/')

/**
 * The file itself, large: an image is shown whole, a PDF in the browser's own viewer. Anything else
 * has no preview, and says so (with `fallback` if the caller has a way to download it). The file is
 * either held in the page (a Blob) or a short-lived direct link to it in storage.
 */
export function FilePreview({
  file,
  name,
  height = '70vh',
  className,
  fallback,
  fitWidth = false,
}: {
  file: FileSource
  name: string
  /** Open a PDF fitted to the frame's width, without the page thumbnails beside it. */
  fitWidth?: boolean
  /** A CSS length: the tallest an image gets, and the height of a PDF's frame. */
  height?: string
  className?: string
  fallback?: ReactNode
}) {
  const held = useObjectUrl(isRemote(file) ? null : file)
  const url = isRemote(file) ? file.url : held
  const type = isRemote(file) ? file.contentType : file.type
  if (!url || !canPreview(type)) {
    return (
      <div
        className={cn(
          'flex flex-col items-center gap-2 py-6 text-body text-foreground-muted',
          className,
        )}
      >
        <FileText size={28} aria-hidden="true" />
        <p role="status">No preview is available for this kind of file.</p>
        {fallback}
      </div>
    )
  }
  return isImage(type) ? (
    <img
      src={url}
      alt={name}
      style={{ maxHeight: height }}
      className={cn('w-full object-contain', className)}
    />
  ) : (
    <iframe
      src={fitWidth ? `${url}#view=FitH&navpanes=0` : url}
      title={`Preview of ${name}`}
      style={{ height }}
      className={cn('w-full rounded-control border border-line', className)}
    />
  )
}

/** A small picture of a chosen file: the image itself, or an icon for a PDF. */
export function FileThumb({ file, size = 44 }: { file: Blob; size?: number }) {
  const url = useObjectUrl(isImage(file.type) ? file : null)
  const box = { width: size, height: size }
  return url ? (
    <img
      src={url}
      alt=""
      aria-hidden="true"
      style={box}
      className="shrink-0 rounded-control border border-line object-cover"
    />
  ) : (
    <span
      aria-hidden="true"
      style={box}
      className="flex shrink-0 items-center justify-center rounded-control border border-line bg-pale text-foreground-muted"
    >
      <FileText size={20} />
    </span>
  )
}
