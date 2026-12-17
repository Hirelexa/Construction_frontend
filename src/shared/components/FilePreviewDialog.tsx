import { useEffect } from 'react'
import { errorMessage } from '../api/client'
import { useAsync } from '../api/useAsync'
import { saveFile, type FileSource } from '../utils/fileSource'
import Button from './Button'
import { FilePreview } from './FilePreview'
import { Modal } from './Modal'

/**
 * A file from the server, opened in a larger view: an image, or a PDF in the browser's own viewer.
 * `load` fetches the bytes (the request needs the sign-in, so a plain link cannot do it) and
 * `cacheKey` names the file, so another file is fetched afresh. A reason the file cannot be opened
 * (still being virus-checked, no permission) is shown in place of the file. The dialog closes with
 * its X, Escape (only this one, if it is on top of another) or a click outside.
 */
export default function FilePreviewDialog({
  title,
  subtitle,
  cacheKey,
  load,
  onClose,
  wide = false,
}: {
  title: string
  subtitle?: string
  cacheKey: string
  load: () => Promise<FileSource>
  onClose: () => void
  /** A document to read, such as a payslip: a wider dialog, a taller frame, a PDF fitted to it. */
  wide?: boolean
}) {
  const file = useAsync(`file-preview:${cacheKey}`, load)
  // This dialog often opens on top of another one (a drawer, a library). Escape closes this one
  // only: the listener runs first and keeps the key from reaching the dialog underneath.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])
  const ready = file.data && !file.loading ? file.data : null
  return (
    <Modal
      open
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      className={wide ? 'max-w-[min(1100px,95vw)]' : undefined}
      footer={<>{ready && <Button onClick={() => saveFile(title, ready)}>Download</Button>}</>}
    >
      {file.error ? (
        <p role="alert" className="text-caption text-danger">
          Could not open the file: {errorMessage(file.error)}
        </p>
      ) : ready ? (
        <FilePreview
          file={ready}
          name={title}
          fitWidth={wide}
          height={wide ? '75vh' : undefined}
          fallback={<Button onClick={() => saveFile(title, ready)}>Download it instead</Button>}
        />
      ) : (
        <p role="status" className="text-body text-foreground-muted">
          Loading…
        </p>
      )}
    </Modal>
  )
}
