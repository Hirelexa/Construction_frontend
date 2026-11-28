import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
  Button,
  Drawer,
  FileDrop,
  FormField,
  Modal,
  Select,
  Textarea,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import {
  DESCRIPTION_MAX,
  KIND_LABEL,
  MEDIA_MAX_COUNT,
  fetchMedia,
  mediaProblem,
  uploadMedia,
  type Media,
  type MediaKind,
} from './mediaApi'

/** The picture in a larger view, with next and previous through the other pictures of the list. */
export function MediaViewer({
  projectId,
  items,
  startId,
  onClose,
}: {
  projectId: string
  items: Media[]
  startId: string
  onClose: () => void
}) {
  const [id, setId] = useState(startId)
  const at = Math.max(
    0,
    items.findIndex((m) => m.id === id),
  )
  const current = items[at]
  const blob = useAsync(`media-file:${current?.id ?? ''}`, () =>
    current ? fetchMedia(projectId, current.id) : Promise.resolve(null),
  )
  const url = useMemo(
    () => (blob.data && !blob.loading ? URL.createObjectURL(blob.data) : null),
    [blob.data, blob.loading],
  )
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )
  const step = (by: number) => setId(items[(at + by + items.length) % items.length]!.id)
  if (!current) return null

  return (
    <Modal
      open
      title={current.fileName}
      subtitle={`${at + 1} of ${items.length}`}
      onClose={onClose}
      footer={
        items.length > 1 ? (
          <>
            <Button onClick={() => step(-1)}>
              <ChevronLeft size={14} className="mr-1" /> Previous
            </Button>
            <Button onClick={() => step(1)}>
              Next <ChevronRight size={14} className="ml-1" />
            </Button>
          </>
        ) : undefined
      }
    >
      {blob.error ? (
        <p role="alert" className="text-caption text-danger">
          Could not open the file: {errorMessage(blob.error)}
        </p>
      ) : url ? (
        <img src={url} alt={current.fileName} className="max-h-[70vh] w-full object-contain" />
      ) : (
        <p role="status" className="text-body text-foreground-muted">
          Loading…
        </p>
      )}
    </Modal>
  )
}

/**
 * Upload files. `kinds` are the types on offer: a drawing is of `unit` (the flat on the page), a
 * site layout or the parking layout is of the whole project. An "other" picture needs a
 * description of what it shows.
 */
export function AddMediaDrawer({
  open,
  projectId,
  unit,
  kinds,
  onClose,
  onSaved,
}: {
  open: boolean
  projectId: string
  /** The flat a drawing is added to; needed when `drawing` is one of the kinds. */
  unit?: { id: string; number: string }
  kinds: readonly MediaKind[]
  onClose: () => void
  onSaved: (kind: MediaKind) => void
}) {
  const toast = useToast()
  const [kind, setKind] = useState<MediaKind>(kinds[0]!)
  const [files, setFiles] = useState<File[]>([])
  const [description, setDescription] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const other = kind === 'media_other'

  const label = (k: MediaKind) =>
    k === 'drawing' && unit
      ? `Drawing of ${unit.number}`
      : k === 'site_layout'
        ? 'Site layout (all flats)'
        : KIND_LABEL[k]

  const pick = (picked: File[]) => {
    const all = [...files, ...picked.filter((p) => !files.some((f) => f.name === p.name))]
    const bad = all.map(mediaProblem).find(Boolean)
    if (all.length > MEDIA_MAX_COUNT) return setProblem(`Up to ${MEDIA_MAX_COUNT} files at a time.`)
    setProblem(bad ?? null)
    if (!bad) setFiles(all)
  }

  const save = async () => {
    setBusy(true)
    setProblem(null)
    try {
      const failed = await uploadMedia(
        projectId,
        kind,
        unit?.id,
        files,
        kind === 'media_other' ? description.trim() : undefined,
        errorMessage,
      )
      const added = files.length - failed.length
      if (added > 0) {
        toast(added === 1 ? 'File added' : `${added} files added`)
        onSaved(kind)
      }
      if (failed.length === 0) {
        setFiles([])
        setDescription('')
        onClose()
      } else {
        setFiles(files.filter((f) => failed.some((x) => x.name === f.name)))
        setProblem(failed.map((f) => `${f.name}: ${f.why}`).join(' '))
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Drawer
      closeOnBackdrop={!busy}
      open={open}
      onClose={onClose}
      title="Add media"
      subtitle={
        kinds.includes('drawing') && unit
          ? `Drawings are kept with ${unit.number}. A site layout is shown on every flat.`
          : 'Kept with the project for everyone who sees Inventory.'
      }
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={files.length === 0 || busy || (other && !description.trim())}
            onClick={() => void save()}
          >
            {busy ? 'Uploading…' : 'Add'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {kinds.length > 1 && (
          <FormField label="Type" required>
            <Select
              options={kinds.map(label)}
              value={label(kind)}
              onChange={(e) => setKind(kinds.find((k) => label(k) === e.target.value) ?? kinds[0]!)}
            />
          </FormField>
        )}
        {other && (
          <FormField label="Description" required>
            <Textarea
              value={description}
              maxLength={DESCRIPTION_MAX}
              placeholder="What do these pictures show?"
              onChange={(e) => setDescription(e.target.value)}
            />
          </FormField>
        )}
        <FileDrop
          accept="application/pdf,image/png,image/jpeg"
          label="Drop files here or click to choose"
          hint={`PDF, PNG or JPEG, up to 10 MB each, ${MEDIA_MAX_COUNT} at a time`}
          onFiles={pick}
        />
        {files.length > 0 && (
          <ul className="flex flex-col gap-1">
            {files.map((f) => (
              <li key={f.name} className="flex justify-between gap-2 text-body">
                <span className="min-w-0 truncate">{f.name}</span>
                <button
                  type="button"
                  aria-label={`Remove ${f.name}`}
                  className="text-caption text-foreground-muted"
                  onClick={() => setFiles(files.filter((x) => x !== f))}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        {problem && (
          <p role="alert" className="text-caption text-danger">
            {problem}
          </p>
        )}
      </div>
    </Drawer>
  )
}
