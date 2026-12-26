import { useEffect, useRef, useState } from 'react'
import { Badge, Button } from '@shared/components'
import { IntentKeys, type rc5 } from '@shared/api/planning'
import { exportsApi, files } from './api'
import { useAccess } from './context'
import { stamp } from './format'
import { describeError } from './ui'

export type Report = rc5.Rc5Report
export type Task = rc5.Rc5Task
const TERMINAL = new Set<Task['state']>(['failed', 'completed'])

/**
 * Follows one export task until it is terminal: bounded polling with backoff, stopped on unmount, on a terminal state, on a
 * refusal (403/404: access revoked) or when `scopeKey` changes (project or filters). Never retried without the person asking.
 */
export function useExportTask(scopeKey: string) {
  const { projectId } = useAccess()
  const [task, setTask] = useState<{ scope: string; t: Task } | null>(null)
  const [error, setError] = useState<unknown>(null)
  const current = task && task.scope === scopeKey ? task.t : null
  const id = current?.id
  const state = current?.state
  useEffect(() => {
    if (!id || !state || TERMINAL.has(state)) return
    let live = true
    let tries = 0
    let timer: ReturnType<typeof setTimeout>
    const tick = async () => {
      try {
        const t = await exportsApi.get(projectId, id)
        if (!live) return
        setTask({ scope: scopeKey, t })
        if (!TERMINAL.has(t.state) && ++tries < 30) timer = setTimeout(tick, Math.min(1500 * 2 ** Math.min(tries, 4), 20000))
      } catch (e) {
        if (live) setError(e)
      }
    }
    timer = setTimeout(tick, 1500)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [id, state, projectId, scopeKey])
  return {
    task: current,
    error,
    start: (t: Task) => {
      setError(null)
      setTask({ scope: scopeKey, t })
    },
    fail: setError,
  }
}

/**
 * Request one report and follow it: state, scope recorded, departments, expiry, the server's denial reason and a download only
 * when the task says download_allowed (re-checked at download by the server). Restricted saved reports are default-deny; the note
 * says so before preparing.
 */
export function ExportButton({
  report,
  label = 'Export',
  scopeKey,
  disabled,
}: {
  report: Report
  label?: string
  /** Changes when the project or filters change; an older task is then dropped. */
  scopeKey: string
  disabled?: boolean
}) {
  const { projectId, can, ctx } = useAccess()
  const keys = useRef(new IntentKeys())
  const ex = useExportTask(scopeKey)
  const [busy, setBusy] = useState(false)
  if (!can('procurement_report:export')) return null
  const request = async () => {
    setBusy(true)
    try {
      const intent = `export:${JSON.stringify(report)}`
      const t = await exportsApi.request(projectId, keys.current.keyFor(intent, report), report)
      keys.current.settle(intent)
      ex.start(t)
    } catch (e) {
      ex.fail(e)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-2">
      {ctx?.department_scope === 'limited' && (
        <p role="note" className="text-caption text-foreground-muted">
          Your access is limited to some departments: the file is prepared for that scope, and a saved file covering other
          departments cannot be downloaded by you.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" disabled={disabled || busy || (ex.task !== null && !TERMINAL.has(ex.task.state))} onClick={() => void request()}>
          {busy ? 'Requesting…' : label} ({report.format.toUpperCase()})
        </Button>
        {ex.task && <TaskStatus task={ex.task} />}
      </div>
      {ex.error ? (
        <p role="alert" className="text-caption text-danger">
          {describeError(ex.error)}
        </p>
      ) : null}
    </div>
  )
}

const WORD: Record<Task['state'], { w: string; tone: 'neutral' | 'info' | 'danger' | 'success' }> = {
  queued: { w: 'Queued', tone: 'neutral' },
  running: { w: 'Preparing', tone: 'info' },
  failed: { w: 'Failed', tone: 'danger' },
  completed: { w: 'Ready', tone: 'success' },
}

export function TaskStatus({ task }: { task: Task }) {
  const { projectId } = useAccess()
  const [error, setError] = useState<unknown>(null)
  const expired = task.expires_at ? Date.parse(task.expires_at) < Date.now() : false
  const download = async () => {
    if (!task.document_id) return
    setError(null)
    try {
      const blob = await files.download(projectId, task.document_id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `report-${task.id.slice(0, 8)}`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch (e) {
      setError(e)
    }
  }
  return (
    <span className="flex flex-wrap items-center gap-2 text-caption">
      <Badge tone={WORD[task.state].tone}>{WORD[task.state].w}</Badge>
      {task.failure && <span className="text-danger">{task.failure}</span>}
      {!task.scope_recorded && <span>Scope not recorded (older file): restricted</span>}
      {task.scope_recorded && (
        <span>{task.all_departments ? 'Every department' : task.departments.map((d) => d.label).join(', ') || 'No department'}</span>
      )}
      {task.generated_at && <span>Generated {stamp(task.generated_at)}</span>}
      {task.expires_at && <span>{expired ? 'Expired' : `Expires ${stamp(task.expires_at)}`}</span>}
      {task.state === 'completed' && task.download_allowed && !expired && task.document_id ? (
        <Button size="sm" onClick={() => void download()}>
          Download
        </Button>
      ) : task.state === 'completed' ? (
        <span>{task.denial_reason ?? (expired ? 'The file has expired; prepare it again.' : 'Download is not allowed for your access.')}</span>
      ) : null}
      {error ? <span className="text-danger">{describeError(error)}</span> : null}
    </span>
  )
}
