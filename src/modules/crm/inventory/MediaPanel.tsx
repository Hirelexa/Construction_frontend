import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, FileText, Image as ImageIcon, Plus, Trash2 } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  Drawer,
  FileDrop,
  FormField,
  Modal,
  Select,
  Tabs,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { fmtDayYear } from '@shared/utils/format'
import {
  MEDIA_KINDS,
  MEDIA_MAX_COUNT,
  deleteMedia,
  fetchMedia,
  isImage,
  listMedia,
  mediaProblem,
  uploadMedia,
  type Media,
  type MediaKind,
} from './mediaApi'

type Tower = { id: string; name: string }

const size = (b: number) =>
  b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`

/**
 * Drawings, site layouts and the parking layout, to upload and to look at. Images open in a larger
 * view with next and previous; a PDF opens in the browser's own viewer. A file cannot be opened
 * until the server's virus scan has passed it.
 */
export default function MediaPanel({ projectId, towers }: { projectId: string; towers: Tower[] }) {
  const toast = useToast()
  const canEdit = useCan('inventory:open')
  const [kind, setKind] = useState<MediaKind>('drawing')
  const [rev, setRev] = useState(0)
  const [adding, setAdding] = useState(false)
  const [viewing, setViewing] = useState<string | null>(null)
  const media = useAsync(`inventory-media:${projectId}:${rev}`, () => listMedia(projectId))

  const all = media.data ?? []
  const shown = all.filter((m) => m.kind === kind)
  const images = shown.filter((m) => isImage(m) && m.scan === 'clean')
  const towerName = (id: string | null) => towers.find((t) => t.id === id)?.name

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
      setRev((n) => n + 1)
      toast(`${m.fileName} deleted`)
    } catch (error) {
      toast(errorMessage(error))
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-eyebrow uppercase text-foreground-muted">Project media</div>
          <h2 className="text-subheading">Drawings and layouts</h2>
        </div>
        <Button
          disabled={!canEdit}
          title={canEdit ? undefined : 'You need the Open for booking permission'}
          onClick={() => setAdding(true)}
        >
          <Plus size={14} className="mr-1" /> Add
        </Button>
      </div>

      <Tabs
        label="Media types"
        active={kind}
        onChange={(id) => setKind(id as MediaKind)}
        items={MEDIA_KINDS.map((k) => ({
          id: k.kind,
          label: k.label,
          count: all.filter((m) => m.kind === k.kind).length,
        }))}
      />

      {media.error ? (
        <p role="alert" className="text-caption text-danger">
          Could not load the media: {errorMessage(media.error)}
        </p>
      ) : media.loading && !media.data ? (
        <p role="status" className="text-body text-foreground-muted">
          Loading…
        </p>
      ) : shown.length === 0 ? (
        <p role="status" className="text-body text-foreground-muted">
          No data available
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {shown.map((m) => (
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
                <span className="block text-caption text-foreground-muted">
                  {[towerName(m.towerId) && `Tower ${towerName(m.towerId)}`, size(m.sizeBytes)]
                    .filter(Boolean)
                    .join(' · ')}{' '}
                  · {fmtDayYear(m.uploadedAt.slice(0, 10))}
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
      )}

      <AddMediaDrawer
        open={adding}
        projectId={projectId}
        towers={towers}
        startKind={kind}
        onClose={() => setAdding(false)}
        onSaved={(added) => {
          setKind(added)
          setRev((n) => n + 1)
        }}
      />
      {viewing && (
        <Viewer
          projectId={projectId}
          items={images}
          startId={viewing}
          onClose={() => setViewing(null)}
        />
      )}
    </Card>
  )
}

/** The picture in a larger view, with next and previous through the other pictures of the tab. */
function Viewer({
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

function AddMediaDrawer({
  open,
  projectId,
  towers,
  startKind,
  onClose,
  onSaved,
}: {
  open: boolean
  projectId: string
  towers: Tower[]
  startKind: MediaKind
  onClose: () => void
  onSaved: (kind: MediaKind) => void
}) {
  const toast = useToast()
  const [kind, setKind] = useState<MediaKind>(startKind)
  const [towerId, setTowerId] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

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
      const failed = await uploadMedia(projectId, kind, towerId, files, errorMessage)
      const added = files.length - failed.length
      if (added > 0) {
        toast(added === 1 ? 'File added' : `${added} files added`)
        onSaved(kind)
      }
      if (failed.length === 0) {
        setFiles([])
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
      open={open}
      onClose={onClose}
      title="Add media"
      subtitle="Drawings, site layouts and the parking layout, for everyone who sees Inventory."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={files.length === 0 || busy}
            onClick={() => void save()}
          >
            {busy ? 'Uploading…' : 'Add'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="Type" required>
          <Select
            options={MEDIA_KINDS.map((k) => k.singular)}
            value={MEDIA_KINDS.find((k) => k.kind === kind)?.singular}
            onChange={(e) =>
              setKind(MEDIA_KINDS.find((k) => k.singular === e.target.value)?.kind ?? 'drawing')
            }
          />
        </FormField>
        {kind === 'drawing' && (
          <FormField label="Tower">
            <Select
              options={towers.map((t) => t.name)}
              placeholder="Whole project"
              value={towers.find((t) => t.id === towerId)?.name ?? ''}
              onChange={(e) => setTowerId(towers.find((t) => t.name === e.target.value)?.id ?? '')}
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
