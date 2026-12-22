import { useEffect, useRef, useState } from 'react'
import { Button, Modal } from '@shared/components'
import { downloadBlob } from '@shared/utils/download'

/**
 * A Word (.docx) file shown in the page. It is drawn by docx-preview, loaded only when a Word file
 * is opened. The drawing is text and styles, never scripts, and stays inside this box.
 */
export default function DocxPreviewDialog({
  title,
  load,
  onClose,
}: {
  title: string
  cacheKey: string
  load: () => Promise<Blob>
  onClose: () => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')

  useEffect(() => {
    let live = true
    const draw = async () => {
      try {
        const file = await load()
        const { renderAsync } = await import('docx-preview')
        if (!live || !box.current) return
        box.current.replaceChildren()
        await renderAsync(file, box.current, undefined, {
          inWrapper: true,
          breakPages: true,
          ignoreWidth: false,
        })
        if (live) {
          setBlob(file)
          setState('ready')
        }
      } catch {
        if (live) setState('failed')
      }
    }
    void draw()
    return () => {
      live = false
    }
    // `load` is a fresh function on every render; the file is drawn once per dialog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // This dialog opens on top of the drawer: Escape closes this one only.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  return (
    <Modal
      open
      title={title}
      onClose={onClose}
      footer={<>{blob && <Button onClick={() => downloadBlob(title, blob)}>Download</Button>}</>}
    >
      {state === 'loading' && (
        <p role="status" className="text-body text-foreground-muted">
          Loading…
        </p>
      )}
      {state === 'failed' && (
        <p role="alert" className="text-caption text-danger">
          This Word file could not be shown.
        </p>
      )}
      <div ref={box} className="max-h-[70vh] overflow-auto bg-neutral-soft" />
    </Modal>
  )
}
