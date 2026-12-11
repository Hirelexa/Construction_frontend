import { useEffect, useState } from 'react'
import { Download, Eye, FileText, Image as ImageIcon, Trash2 } from 'lucide-react'
import {
  Button,
  ChosenFile,
  FileDrop,
  FilePreviewDialog,
  Modal,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import {
  downloadAsset,
  openAsset,
  fileProblem,
  loadAssets,
  removeAsset,
  uploadAsset,
  type MarketingAsset,
} from './api'

const PAGE_SIZE = 50

function sizeLabel(size: number): string {
  return size < 1024 * 1024
    ? `${Math.max(1, Math.round(size / 1024))} KB`
    : `${(size / (1024 * 1024)).toFixed(1)} MB`
}

export default function AssetsLibrary({
  open,
  projectId,
  sourceId,
  channelName,
  canManage,
  onClose,
}: {
  open: boolean
  projectId: string
  /** The channel whose assets these are. Without it the whole project's library is shown. */
  sourceId?: string
  channelName?: string
  canManage: boolean
  onClose: () => void
}) {
  const toast = useToast()
  const [page, setPage] = useState<{
    key: string
    projectId: string
    items: MarketingAsset[]
    total: number
    error?: unknown
  } | null>(null)
  const [refresh, setRefresh] = useState(0)
  const [loadingMore, setLoadingMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [selected, setSelected] = useState<File | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const pageKey = `${projectId}:${sourceId ?? ''}:${refresh}`

  useEffect(() => {
    if (!open) return
    let cancelled = false
    loadAssets(projectId, 0, PAGE_SIZE, sourceId)
      .then((page) => {
        if (!cancelled) {
          setPage({ key: pageKey, projectId, items: page.items, total: page.total })
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setPage((current) => ({
            key: pageKey,
            projectId,
            items: current?.projectId === projectId ? current.items : [],
            total: current?.projectId === projectId ? current.total : 0,
            error: cause,
          }))
        }
      })
    return () => {
      cancelled = true
    }
  }, [open, pageKey, projectId, sourceId])

  const assets = page?.projectId === projectId ? page.items : []
  const total = page?.projectId === projectId ? page.total : 0
  const loading = page?.key !== pageKey
  const error =
    actionError ?? (page?.key === pageKey && page.error ? errorMessage(page.error) : null)

  const close = () => {
    if (busy) return
    setSelected(null)
    setRemoving(null)
    setActionError(null)
    onClose()
  }

  const choose = (file: File | undefined) => {
    setActionError(null)
    setSelected(null)
    if (!file) return
    const problem = fileProblem(file)
    if (problem) {
      setActionError(problem)
      return
    }
    setSelected(file)
  }

  const upload = async () => {
    if (!selected || !canManage) return
    setBusy(true)
    setActionError(null)
    try {
      await uploadAsset(projectId, selected, sourceId)
      setSelected(null)
      setRefresh((value) => value + 1)
      toast('Asset uploaded.')
    } catch (cause) {
      setActionError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  const showMore = async () => {
    setLoadingMore(true)
    setActionError(null)
    try {
      const next = await loadAssets(projectId, assets.length, PAGE_SIZE, sourceId)
      setPage({ key: pageKey, projectId, items: [...assets, ...next.items], total: next.total })
    } catch (cause) {
      setActionError(errorMessage(cause))
    } finally {
      setLoadingMore(false)
    }
  }

  const remove = async (asset: MarketingAsset) => {
    if (!canManage) return
    setBusy(true)
    setActionError(null)
    try {
      await removeAsset(projectId, asset.id)
      setRemoving(null)
      setRefresh((value) => value + 1)
      toast(`${asset.fileName} removed.`)
    } catch (cause) {
      setActionError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  const [previewing, setPreviewing] = useState<MarketingAsset | null>(null)

  const download = async (asset: MarketingAsset) => {
    try {
      await downloadAsset(projectId, asset)
    } catch (cause) {
      setActionError(errorMessage(cause))
    }
  }

  return (
    <>
      <Modal
        open={open}
        title="Marketing assets"
        subtitle={
          channelName
            ? `Brochures and images for ${channelName}.`
            : 'Project brochures and digital images.'
        }
        onClose={close}
        className="max-w-[720px]"
        footer={
          <Button onClick={close} disabled={busy}>
            Close
          </Button>
        }
      >
        <div className="flex flex-col gap-4">
          {canManage ? (
            <div className="rounded-card border border-line p-4">
              <FileDrop
                label="Choose a brochure or image"
                hint="PDF, PNG or JPEG · up to 10 MB (brochures, newspaper ads, creatives)"
                accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                multiple={false}
                onFiles={(files) => choose(files[0])}
              />
              {selected && (
                <div className="mt-3 flex flex-col gap-3">
                  <ul aria-label="Chosen file">
                    <ChosenFile file={selected} onRemove={() => setSelected(null)} />
                  </ul>
                  <div className="flex justify-end">
                    <Button variant="primary" disabled={busy} onClick={() => void upload()}>
                      {busy ? 'Uploading…' : 'Upload asset'}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="rounded-card border border-line bg-canvas px-4 py-3 text-caption text-foreground-muted">
              You can download assets. You need the Manage marketing assets permission to upload or
              remove them.
            </p>
          )}

          <div className="flex items-center justify-between">
            <h3 className="text-subheading">
              {channelName ? `${channelName} library` : 'Project library'}
            </h3>
            <span className="text-caption text-foreground-muted">{total} assets</span>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-card border border-danger/30 bg-danger/5 px-3 py-2 text-caption text-danger"
            >
              {error}
            </p>
          )}

          {loading && assets.length === 0 ? (
            <p role="status" className="text-body text-foreground-muted">
              Loading assets…
            </p>
          ) : assets.length === 0 ? (
            <p className="rounded-card border border-line px-4 py-5 text-center text-body text-foreground-muted">
              {channelName
                ? `No assets have been uploaded for ${channelName}.`
                : 'No marketing assets have been uploaded for this project.'}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {assets.map((asset) => (
                <li key={asset.id} className="rounded-card border border-line px-3 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-pale text-brand">
                        {asset.contentType === 'application/pdf' ? (
                          <FileText size={17} aria-hidden="true" />
                        ) : (
                          <ImageIcon size={17} aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-body font-medium">{asset.fileName}</p>
                        <p className="text-caption text-foreground-muted">
                          {asset.contentType === 'application/pdf' ? 'PDF' : 'Image'} ·{' '}
                          {sizeLabel(asset.sizeBytes)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        aria-label={`Preview ${asset.fileName}`}
                        onClick={() => setPreviewing(asset)}
                      >
                        <Eye size={14} className="mr-1" /> Preview
                      </Button>
                      <Button
                        aria-label={`Download ${asset.fileName}`}
                        onClick={() => void download(asset)}
                      >
                        <Download size={14} className="mr-1" /> Download
                      </Button>
                      {canManage &&
                        (removing === asset.id ? (
                          <>
                            <span className="text-caption text-foreground-muted">Remove?</span>
                            <Button disabled={busy} onClick={() => setRemoving(null)}>
                              Keep
                            </Button>
                            <Button
                              variant="danger"
                              disabled={busy}
                              onClick={() => void remove(asset)}
                            >
                              Confirm
                            </Button>
                          </>
                        ) : (
                          <Button
                            aria-label={`Remove ${asset.fileName}`}
                            disabled={busy}
                            onClick={() => setRemoving(asset.id)}
                          >
                            <Trash2 size={14} />
                          </Button>
                        ))}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {assets.length < total && (
            <Button disabled={loadingMore} onClick={() => void showMore()}>
              {loadingMore ? 'Loading…' : 'Show more'}
            </Button>
          )}
        </div>
      </Modal>
      {previewing && (
        <FilePreviewDialog
          title={previewing.fileName}
          cacheKey={`marketing-asset:${previewing.id}`}
          load={() => openAsset(projectId, previewing.id)}
          onClose={() => setPreviewing(null)}
        />
      )}
    </>
  )
}
