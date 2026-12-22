import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { Button } from '@shared/components'
import { InlineShimmer } from '@shared/components/LoadingShimmer'
import {
  loadImage,
  removeImage,
  uploadImage,
  type GeneralInfo,
  type ImageKind,
} from './foundationApi'

const MB = 1024 * 1024
const LIMITS: Record<ImageKind, number> = { logo: 2 * MB, cover: 5 * MB }

type ProjectImageProps = {
  projectId: string
  kind: ImageKind
  label: string
  /** The saved version, or null when the project has none. */
  version: number | null
  onChanged: (info: GeneralInfo) => void
  /** Show the image only: it cannot be replaced or removed from here. */
  readOnly?: boolean
}

/** The logo or the cover image: shows it, replaces it, removes it. The server checks the file. */
export default function ProjectImage({
  projectId,
  kind,
  label,
  version,
  onChanged,
  readOnly = false,
}: ProjectImageProps) {
  const input = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (version === null) return
    let live = true
    let made: string | null = null
    loadImage(projectId, kind, version)
      .then((blob) => {
        made = URL.createObjectURL(blob)
        if (live) setUrl(made)
        else URL.revokeObjectURL(made)
      })
      .catch(() => live && setUrl(null))
    return () => {
      live = false
      if (made) URL.revokeObjectURL(made)
      setUrl(null)
    }
  }, [projectId, kind, version])

  const choose = async (file: File | undefined) => {
    if (!file) return
    setError('')
    if (file.type !== 'image/png' && file.type !== 'image/jpeg') {
      setError('Choose a PNG or JPEG image.')
      return
    }
    if (file.size > LIMITS[kind]) {
      setError(`Keep the image to ${LIMITS[kind] / MB} MB or less.`)
      return
    }
    setBusy(true)
    try {
      onChanged(await uploadImage(projectId, kind, file))
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  const remove = async () => {
    setBusy(true)
    setError('')
    try {
      onChanged(await removeImage(projectId, kind))
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-label font-medium text-foreground-body">{label}</span>
      <div
        className={
          kind === 'logo'
            ? 'flex h-[120px] w-[120px] items-center justify-center overflow-hidden rounded-card border border-line bg-surface'
            : 'flex h-[120px] w-full max-w-[320px] items-center justify-center overflow-hidden rounded-card border border-line bg-surface'
        }
      >
        {url ? (
          <img src={url} alt={`${label} preview`} className="h-full w-full object-contain" />
        ) : (
          <span className="px-2 text-center text-caption text-foreground-muted">
            {version === null ? (
              'No file chosen'
            ) : (
              <InlineShimmer label={`Loading ${label.toLowerCase()}`} className="h-6 w-6" />
            )}
          </span>
        )}
      </div>
      <input
        ref={input}
        disabled={readOnly}
        type="file"
        accept="image/png,image/jpeg"
        aria-label={`Choose ${label.toLowerCase()}`}
        className="sr-only"
        onChange={(e) => void choose(e.target.files?.[0])}
      />
      {!readOnly && (
        <div className="flex gap-2">
          <Button size="sm" disabled={busy} onClick={() => input.current?.click()}>
            <ImagePlus size={14} className="mr-1" />
            {version === null ? 'Choose file' : 'Replace'}
          </Button>
          {version !== null && (
            <Button size="sm" disabled={busy} onClick={() => void remove()}>
              <Trash2 size={14} className="mr-1" /> Remove
            </Button>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
