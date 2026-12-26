import { useEffect, useRef, useState } from 'react'
import { Badge, Button, FileDrop } from '@shared/components'
import { IntentKeys, type rc5 } from '@shared/api/planning'
import { files } from './api'
import { useAccess } from './context'
import { stamp } from './format'
import { useP5Query } from './query'
import { describeError } from './ui'

type Purpose = rc5.Rc5Upload['purpose']
const SCAN: Record<rc5.Rc5Evidence['scan'], { word: string; tone: 'success' | 'warning' | 'danger' }> = {
  pending: { word: 'Scan pending', tone: 'warning' },
  clean: { word: 'Clean', tone: 'success' },
  rejected: { word: 'Refused by scan', tone: 'danger' },
  failed: { word: 'Scan failed', tone: 'danger' },
}
export const isClean = (e: rc5.Rc5Evidence | undefined) => e?.scan === 'clean'

/** Polls one file's scan state until it is no longer pending (bounded; stops on unmount). */
function useScan(projectId: string, id: string, initial?: rc5.Rc5Evidence) {
  const [ev, setEv] = useState<rc5.Rc5Evidence | undefined>(initial)
  useEffect(() => {
    let live = true
    let tries = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const tick = async () => {
      try {
        const e = await files.get(projectId, id)
        if (!live) return
        setEv(e)
        if (e.scan === 'pending' && ++tries < 20) timer = setTimeout(tick, Math.min(2000 * tries, 15000))
      } catch {
        /* the list shows what it last knew */
      }
    }
    if (!initial || initial.scan === 'pending') void tick()
    return () => {
      live = false
      if (timer) clearTimeout(timer)
    }
  }, [projectId, id, initial])
  return ev
}

/**
 * Upload evidence for one purpose. Each file gets its own idempotency key (a retry of the same file reuses it). Uploaded ids
 * are handed to the form at once, with their scan state; a form that needs clean evidence checks `isClean` before submit.
 */
export function EvidenceUpload({
  purpose,
  value,
  onChange,
  disabled,
  label = 'Add evidence',
}: {
  purpose: Purpose
  value: readonly string[]
  onChange: (ids: string[]) => void
  disabled?: boolean
  label?: string
}) {
  const { projectId, can } = useAccess()
  const keys = useRef(new IntentKeys())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  if (!can('procurement_file:upload'))
    return <EvidenceList ids={value} onRemove={disabled ? undefined : (id) => onChange(value.filter((x) => x !== id))} />
  const add = async (list: File[]) => {
    setBusy(true)
    setError(null)
    const added: string[] = []
    try {
      for (const f of list) {
        const intent = `${purpose}:${f.name}:${f.size}:${f.lastModified}`
        const ev = await files.upload(projectId, keys.current.keyFor(intent, intent), purpose, f)
        keys.current.settle(intent)
        added.push(ev.id)
      }
    } catch (e) {
      setError(e)
    } finally {
      if (added.length) onChange([...value, ...added])
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-2">
      {!disabled && (
        <FileDrop
          multiple
          label={busy ? 'Uploading…' : label}
          hint="Files are scanned before they can be used or downloaded."
          onFiles={(fs) => {
            if (!busy) void add(fs)
          }}
        />
      )}
      {error ? (
        <p role="alert" className="text-caption text-danger">
          {describeError(error)}
        </p>
      ) : null}
      <EvidenceList ids={value} onRemove={disabled ? undefined : (id) => onChange(value.filter((x) => x !== id))} />
    </div>
  )
}

/** Evidence ids with name, scan state and an authorized download for clean files only. No storage URL is ever shown. */
export function EvidenceList({ ids, onRemove }: { ids: readonly string[]; onRemove?: (id: string) => void }) {
  if (ids.length === 0) return <p className="text-caption text-foreground-muted">No evidence attached.</p>
  return (
    <ul className="flex flex-col gap-1">
      {ids.map((id) => (
        <EvidenceRow key={id} id={id} onRemove={onRemove} />
      ))}
    </ul>
  )
}

function EvidenceRow({ id, onRemove }: { id: string; onRemove?: (id: string) => void }) {
  const { projectId, can } = useAccess()
  const q = useP5Query(`file:${projectId}:${id}`, () => files.get(projectId, id), can('procurement_file:view'))
  const ev = useScan(projectId, id, q.status === 'ready' ? q.data : undefined)
  const [error, setError] = useState<unknown>(null)
  const download = async () => {
    setError(null)
    try {
      const blob = await files.download(projectId, id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = ev?.name ?? 'evidence'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch (e) {
      setError(e)
    }
  }
  if (!can('procurement_file:view'))
    return <li className="text-caption text-foreground-muted">A document you cannot open</li>
  return (
    <li className="flex flex-wrap items-center gap-2 text-caption">
      <span className="font-medium">{ev?.name ?? (q.status === 'loading' ? 'Loading…' : 'Document not available')}</span>
      {ev && <Badge tone={SCAN[ev.scan].tone}>{SCAN[ev.scan].word}</Badge>}
      {ev && <span className="text-foreground-muted">{stamp(ev.uploaded_at)}</span>}
      {isClean(ev) && (
        <Button size="sm" variant="outline" onClick={() => void download()}>
          Download
        </Button>
      )}
      {onRemove && (
        <Button size="sm" variant="outline" onClick={() => onRemove(id)}>
          Remove
        </Button>
      )}
      {error ? <span className="text-danger">{describeError(error)}</span> : null}
    </li>
  )
}

/** Whether every id is known clean; used to block submit until the scans finish. */
export function useAllClean(ids: readonly string[]): boolean | null {
  const { projectId } = useAccess()
  const q = useP5Query(`files-clean:${projectId}:${ids.join(',')}`, () => Promise.all(ids.map((id) => files.get(projectId, id))), ids.length > 0)
  if (ids.length === 0) return true
  if (q.status !== 'ready') return null
  return q.data.every((e) => e.scan === 'clean')
}
