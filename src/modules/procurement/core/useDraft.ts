import { useRef, useState } from 'react'
import { IntentKeys, isStaleVersion, type rc5 } from '@shared/api/planning'
import { ApiError } from '@shared/api/client'
import { useUnsavedWarning } from '@shared/planning'
import { docs, type DataOf, type DocKind, type DocTypes, type RecordOf } from './api'
import { useAccess } from './context'
import { invalidateProcurement } from './query'
import { fieldErrors } from './ui'

/** A stable client line key (UUID) for a new line; kept for the life of the line while editing. */
export const newLineKey = (): string => crypto.randomUUID()

export type DraftState<K extends DocKind> = {
  data: DataOf<K>
  /** Replace the whole draft (or update with a function). Any change invalidates the preview and its digest. */
  setData: (next: DataOf<K> | ((d: DataOf<K>) => DataOf<K>)) => void
  /** The current preview, only while it still describes exactly `data`. */
  preview: rc5.Rc5Preview | null
  previewing: boolean
  saving: boolean
  error: unknown
  /** 422 field messages keyed by field path (data.lines.0.quantity → "lines.0.quantity"). */
  fields: Record<string, string>
  /** A 409: the source changed; the person must reload and preview again. */
  stale: boolean
  dirty: boolean
  /** The preview has expired (expires_at passed); preview again before saving. */
  expired: boolean
  blocked: boolean
  runPreview: () => Promise<void>
  /** Create (new) or revise (existing, with a reason). Uses the current preview's digest; refuses without one. */
  save: (reason?: string) => Promise<RecordOf<K> | null>
  reset: (data: DataOf<K>) => void
}

/**
 * The draft flow every family shares: data → preview (server totals, blockers, warnings, authority impact) → explicit
 * confirmation → create or revise with the digest. An edit after a preview drops the digest, so a changed draft can never be
 * saved under an older preview. Each command intent keeps its own idempotency key, reused only for an identical retry; nothing
 * is retried automatically. A 422 keeps what was entered and maps field messages; a 409 marks the draft stale.
 */
export function useDraft<K extends DocKind>(
  kind: K,
  initial: DataOf<K>,
  existing?: { id: string; version: number } | null,
): DraftState<K> {
  const { projectId } = useAccess()
  const keys = useRef(new IntentKeys())
  const [data, setDataRaw] = useState<DataOf<K>>(initial)
  const [preview, setPreview] = useState<{ for: string; p: rc5.Rc5Preview } | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [stale, setStale] = useState(false)
  const [dirty, setDirty] = useState(false)
  useUnsavedWarning(dirty)
  const text = JSON.stringify(data)
  const current = preview && preview.for === text ? preview.p : null
  const expired = Boolean(current && Date.parse(current.expires_at) < Date.now())
  const blocked = Boolean(current?.issues.some((i) => i.severity === 'block'))
  const setData: DraftState<K>['setData'] = (next) => {
    setDataRaw((d) => (typeof next === 'function' ? (next as (d: DataOf<K>) => DataOf<K>)(d) : next))
    setDirty(true)
  }
  const ref = existing ? ({ kind, id: existing.id, version: existing.version } as rc5.Rc5Ref) : undefined
  const runPreview = async () => {
    setPreviewing(true)
    setError(null)
    const body = { data, ...(ref ? { existing: ref } : {}) } as DocTypes[K]['check']
    try {
      const p = await docs.preview(kind, projectId, keys.current.keyFor(`preview:${text}`, body), body)
      keys.current.settle(`preview:${text}`)
      setPreview({ for: text, p })
      setStale(false)
    } catch (e) {
      if (isStaleVersion(e) || (e instanceof ApiError && e.status === 409)) setStale(true)
      setError(e)
    } finally {
      setPreviewing(false)
    }
  }
  const save = async (reason?: string) => {
    if (!current || expired || blocked) return null
    setSaving(true)
    setError(null)
    const intent = existing ? `revise:${existing.id}` : 'create'
    try {
      const r = existing
        ? await (() => {
            const body = { data, expected_version: existing.version, reason: reason ?? '', digest: current.digest } as DocTypes[K]['edit']
            return docs.revise(kind, projectId, keys.current.keyFor(intent, body), existing.id, body)
          })()
        : await (() => {
            const body = { data, digest: current.digest } as DocTypes[K]['create']
            return docs.create(kind, projectId, keys.current.keyFor(intent, body), body)
          })()
      keys.current.settle(intent)
      setDirty(false)
      invalidateProcurement()
      return r
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setStale(true)
        setPreview(null)
      }
      setError(e)
      return null
    } finally {
      setSaving(false)
    }
  }
  const reset = (d: DataOf<K>) => {
    setDataRaw(d)
    setPreview(null)
    setDirty(false)
    setStale(false)
    setError(null)
  }
  return {
    data,
    setData,
    preview: current,
    previewing,
    saving,
    error,
    fields: Object.fromEntries(Object.entries(fieldErrors(error)).map(([k, v]) => [k.replace(/^data\./, ''), v])),
    stale,
    dirty,
    expired,
    blocked,
    runPreview,
    save,
    reset,
  }
}
