import { useState } from 'react'
import { Archive, ArchiveRestore, Download, Eye, ExternalLink, Plus } from 'lucide-react'
import { ApiError, errorMessage } from '@shared/api/client'
import {
  ASSET_KINDS,
  FILE_KINDS,
  addAssetLink,
  assetKindId,
  assetKindLabel,
  openCampaignAsset,
  fileProblem,
  fileSize,
  listAssets,
  updateAsset,
  uploadAsset,
  type AssetKind,
  type CampaignAsset,
} from '@shared/api/campaignContent'
import { useAsync } from '@shared/api/useAsync'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  ChosenFile,
  FileDrop,
  FilePreviewDialog,
  FormField,
  Input,
  Modal,
  Segmented,
  Select,
  useToast,
} from '@shared/components'
import { saveFile } from '@shared/utils/fileSource'
import { fmtDay } from '@shared/utils/format'

type Props = { projectId: string; canEdit: boolean }

/**
 * The content library: brochures, floor plans, price lists and images (files) and videos or pages
 * (links) that templates send as tracked links.
 */
export default function ContentLibrary({ projectId, canEdit }: Props) {
  const toast = useToast()
  const [archived, setArchived] = useState(false)
  const [rev, setRev] = useState(0)
  const [adding, setAdding] = useState(false)
  const loaded = useAsync(`campaign-assets:${projectId}:${archived}:${rev}`, () =>
    listAssets(projectId, archived),
  )
  const refresh = () => setRev((r) => r + 1)

  const shelve = async (a: CampaignAsset) => {
    try {
      await updateAsset(projectId, a.id, a.version, { archived: !a.archived })
      toast(a.archived ? `"${a.name}" restored` : `"${a.name}" archived`)
    } catch (e) {
      toast(errorMessage(e))
    }
    refresh()
  }

  const [previewing, setPreviewing] = useState<CampaignAsset | null>(null)

  const download = async (a: CampaignAsset) => {
    try {
      saveFile(a.fileName ?? a.name, await openCampaignAsset(projectId, a.id))
    } catch (e) {
      toast(errorMessage(e))
    }
  }

  return (
    <section aria-label="Content" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-subheading">Content</h2>
          <p className="text-caption text-foreground-muted">
            Brochures, floor plans, price lists and videos a template can send. Each lead gets their
            own tracked link, so you see who opened what.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Checkbox
            aria-label="Show archived content"
            label="Show archived"
            checked={archived}
            onChange={(e) => setArchived(e.target.checked)}
          />
          {canEdit && (
            <Button onClick={() => setAdding(true)}>
              <Plus size={14} className="mr-2" /> Add content
            </Button>
          )}
        </div>
      </div>
      {loaded.error ? (
        <Card>
          <p className="text-caption text-danger">{errorMessage(loaded.error)}</p>
        </Card>
      ) : !loaded.data ? (
        <Card>
          <p role="status" className="text-caption text-foreground-muted">
            Loading content…
          </p>
        </Card>
      ) : loaded.data.length === 0 ? (
        <Card>
          <p className="text-caption text-foreground-muted">
            {archived ? 'No archived content.' : 'No content yet. Add a brochure or a video link.'}
          </p>
        </Card>
      ) : (
        <ul aria-label="Content items" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {loaded.data.map((a) => (
            <li key={a.id}>
              <Card className="flex h-full flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="min-w-0 truncate text-body font-medium text-foreground-ink">
                    {a.name}
                  </h3>
                  <span className="flex shrink-0 gap-1">
                    {a.archived && <Badge tone="outline">Archived</Badge>}
                    <Badge tone="info">{assetKindLabel(a.kind)}</Badge>
                  </span>
                </div>
                <ScanBadge asset={a} />
                <p className="truncate text-caption text-foreground-muted">
                  {a.url ? a.url : [a.fileName, fileSize(a.sizeBytes)].filter(Boolean).join(' · ')}
                </p>
                <p className="mt-auto text-caption text-foreground-muted">
                  Added {fmtDay(a.createdAt)}
                  {a.createdByName ? ` · by ${a.createdByName}` : ''}
                </p>
                <div className="flex flex-wrap gap-2">
                  {a.url ? (
                    <a
                      href={a.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 text-caption text-brand hover:underline"
                    >
                      <ExternalLink size={14} aria-hidden="true" /> Open link
                    </a>
                  ) : (
                    a.scanStatus === 'clean' && (
                      <>
                        <Button
                          size="sm"
                          aria-label={`Preview ${a.name}`}
                          onClick={() => setPreviewing(a)}
                        >
                          <Eye size={14} className="mr-2" /> Preview
                        </Button>
                        <Button
                          size="sm"
                          aria-label={`Download ${a.name}`}
                          onClick={() => void download(a)}
                        >
                          <Download size={14} className="mr-2" /> Download
                        </Button>
                      </>
                    )
                  )}
                  {canEdit && (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`${a.archived ? 'Restore' : 'Archive'} ${a.name}`}
                      onClick={() => void shelve(a)}
                    >
                      {a.archived ? (
                        <ArchiveRestore size={14} className="mr-2" />
                      ) : (
                        <Archive size={14} className="mr-2" />
                      )}
                      {a.archived ? 'Restore' : 'Archive'}
                    </Button>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {previewing && (
        <FilePreviewDialog
          title={previewing.fileName ?? previewing.name}
          subtitle={previewing.name}
          cacheKey={`campaign-content:${previewing.id}`}
          load={() => openCampaignAsset(projectId, previewing.id)}
          onClose={() => setPreviewing(null)}
        />
      )}
      {adding && (
        <AddContentModal
          projectId={projectId}
          onClose={() => setAdding(false)}
          onAdded={(a) => {
            toast(
              a.scanStatus === 'pending'
                ? `"${a.name}" added. It is waiting for the virus scan.`
                : `"${a.name}" added`,
            )
            setAdding(false)
            if (archived) setArchived(false)
            refresh()
          }}
        />
      )}
    </section>
  )
}

function ScanBadge({ asset }: { asset: CampaignAsset }) {
  if (asset.url || asset.scanStatus === 'clean') return null
  return asset.scanStatus === 'pending' ? (
    <Badge tone="warning" className="self-start">
      Waiting for virus scan
    </Badge>
  ) : (
    <Badge tone="danger" className="self-start">
      Virus found: cannot be sent
    </Badge>
  )
}

type Mode = 'file' | 'link'
const MODES: readonly { id: Mode; label: string }[] = [
  { id: 'file', label: 'File' },
  { id: 'link', label: 'Link' },
]

function AddContentModal({
  projectId,
  onClose,
  onAdded,
}: {
  projectId: string
  onClose: () => void
  onAdded: (asset: CampaignAsset) => void
}) {
  const [mode, setMode] = useState<Mode>('file')
  const [name, setName] = useState('')
  const [kind, setKind] = useState<AssetKind>('brochure')
  const [file, setFile] = useState<File | null>(null)
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const kinds = mode === 'file' ? FILE_KINDS : ASSET_KINDS

  const pick = (files: File[]) => {
    const f = files[0]
    if (!f) return
    const problem = fileProblem(f)
    setError(problem)
    setFile(problem ? null : f)
    if (!problem && !name.trim()) setName(f.name.replace(/\.[^.]+$/, '').slice(0, 120))
  }

  const save = async () => {
    if (!name.trim()) return setError('Give it a name.')
    if (mode === 'file' && !file) return setError('Choose a PDF, PNG or JPEG file.')
    if (mode === 'link' && !/^https?:\/\/\S+$/.test(url.trim()))
      return setError('Enter the full address, starting with https://')
    setBusy(true)
    setError('')
    try {
      onAdded(
        mode === 'file' && file
          ? await uploadAsset(projectId, { file, name: name.trim(), kind })
          : await addAssetLink(projectId, { name: name.trim(), kind, url: url.trim() }),
      )
    } catch (e) {
      setError(e instanceof ApiError ? e.message : errorMessage(e))
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title="Add content"
      subtitle="A file (PDF, PNG or JPEG, up to 10 MB) or a link to a video or page."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy} onClick={() => void save()}>
            {busy ? 'Adding…' : 'Add'}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <Segmented
          label="Content type"
          options={MODES}
          value={mode}
          onChange={(m) => {
            setMode(m)
            setError('')
            if (m === 'file' && kind === 'video') setKind('brochure')
          }}
        />
        {mode === 'file' ? (
          <div className="flex flex-col gap-1">
            <FileDrop
              multiple={false}
              accept="application/pdf,image/png,image/jpeg"
              label="Choose a file or drop it here"
              hint="PDF, PNG or JPEG, up to 10 MB"
              onFiles={pick}
            />
            {file && (
              <ul aria-label="Chosen file" className="mt-1">
                <ChosenFile file={file} onRemove={() => setFile(null)} />
              </ul>
            )}
          </div>
        ) : (
          <FormField label="Address" required>
            <Input
              aria-label="Link address"
              value={url}
              maxLength={500}
              placeholder="https://www.youtube.com/watch?v=…"
              onChange={(e) => setUrl(e.target.value)}
            />
          </FormField>
        )}
        <FormField label="Name" required>
          <Input
            aria-label="Content name"
            value={name}
            maxLength={120}
            placeholder="Tower B brochure"
            onChange={(e) => setName(e.target.value)}
          />
        </FormField>
        <FormField label="Kind">
          <Select
            aria-label="Content kind"
            options={kinds.map((k) => k.label)}
            value={assetKindLabel(kind)}
            onChange={(e) => setKind(assetKindId(e.target.value))}
          />
        </FormField>
        {mode === 'file' && (
          <p className="text-caption text-foreground-muted">
            Files are checked for viruses first; a file can be sent once the scan is done.
          </p>
        )}
        {error && (
          <p role="alert" className="text-caption text-danger">
            {error}
          </p>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}
