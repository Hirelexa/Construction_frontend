import { useState } from 'react'
import {
  isStateTrigger,
  setAutomationActive,
  type Automation,
  type AutomationAction,
  type AutomationPreview,
  type TriggerType,
} from '@shared/api/automations'
import { ApiError, errorMessage } from '@shared/api/client'
import { Badge, useToast } from '@shared/components'
import { cn } from '@shared/utils/cn'
import { actionLabel } from './automationText'
import { leadsText } from './campaignText'
import { count } from './rules'

type SwitchProps = {
  projectId: string
  automation: Automation
  onChanged: (automation: Automation) => void
  /** Someone changed it meanwhile: the page loads it again. */
  onConflict: () => void
}

/**
 * Switch an automation on or off. When the server refuses (a stale version, or something it uses is
 * no longer valid), its message shows under the switch.
 */
export function ActiveSwitch({ projectId, automation: a, onChanged, onConflict }: SwitchProps) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const flip = async () => {
    setBusy(true)
    setError('')
    try {
      const next = await setAutomationActive(projectId, a.id, a.version, !a.active)
      toast(next.active ? `“${next.name}” is on` : `“${next.name}” is off`)
      onChanged(next)
    } catch (e) {
      setError(errorMessage(e))
      if (e instanceof ApiError && e.status === 409) onConflict()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative z-10 flex flex-col items-end gap-1">
      <span className="inline-flex items-center gap-2 text-caption font-medium text-foreground-body">
        <span aria-hidden="true">{a.active ? 'On' : 'Off'}</span>
        <button
          type="button"
          role="switch"
          aria-checked={a.active}
          aria-label={a.name}
          disabled={busy}
          onClick={() => void flip()}
          className={cn(
            'relative h-[22px] w-[40px] shrink-0 cursor-pointer rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/35 disabled:cursor-wait disabled:opacity-60',
            a.active ? 'bg-brand' : 'bg-line-input',
          )}
        >
          <span
            className={cn(
              'absolute top-[2px] left-[2px] h-[18px] w-[18px] rounded-full bg-surface shadow transition-transform',
              a.active && 'translate-x-[18px]',
            )}
          />
        </button>
      </span>
      {error && (
        <p role="alert" className="max-w-[280px] text-right text-caption text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

/** On or off, for those who may not switch it. */
export function ActiveBadge({ active }: { active: boolean }) {
  return <Badge tone={active ? 'success' : 'neutral'}>{active ? 'On' : 'Off'}</Badge>
}

type PreviewProps = {
  label?: string
  triggerType: TriggerType
  /** The actions the preview was asked about, in its order. */
  actions: readonly AutomationAction[]
  preview: AutomationPreview | null | undefined
  loading: boolean
  error: unknown
  /** Why there is nothing to ask about yet. */
  hint?: string
}

/** "Would catch 12 leads now: Anna Rivera, Ben …" */
function nowText(p: AutomationPreview): string {
  if (p.count === 0) return 'Would catch no leads now.'
  const names = p.leads.map((l) => l.leadName ?? l.leadNumber)
  const size = p.more ? `${count(p.count)}+ leads` : leadsText(p.count)
  if (names.length === 0) return `Would catch ${size} now.`
  return `Would catch ${size} now: ${names.join(', ')}${p.count > names.length ? ' …' : ''}`
}

const lastWeekText = (n: number) => `Would have caught ${leadsText(n)} in the last 7 days.`

/** Who an automation, saved or being built, would catch right now, and what its actions would skip. */
export function PreviewBox({
  label = 'Who it would catch',
  triggerType,
  actions,
  preview: p,
  loading,
  error,
  hint,
}: PreviewProps) {
  let main: string
  const notes: string[] = []
  if (hint) main = hint
  else if (error) main = errorMessage(error)
  else if (loading || !p) main = 'Checking…'
  else {
    // An event trigger acts on what happens next: the last 7 days say more than "now".
    const showNow = isStateTrigger(triggerType) || p.count > 0 || p.last7Days === null
    main = showNow ? nowText(p) : lastWeekText(p.last7Days ?? 0)
    if (showNow && p.last7Days !== null) notes.push(lastWeekText(p.last7Days))
    if (p.more) notes.push('A run handles 500 leads at a time; the rest follow in the next runs.')
    if (p.alreadyMatching > 0)
      notes.push(
        `${p.alreadyMatching === 1 ? '1 lead already matches' : `${count(p.alreadyMatching)} leads already match`} and will be left alone.`,
      )
    p.actions.forEach((a, i) => {
      if (a.skipped.length === 0) return
      const skips = a.skipped.map((s) => `${count(s.count)} skipped: ${s.reason}`).join(' · ')
      notes.push(`${actionLabel(actions[i] ?? { type: a.type })}: ${skips}`)
    })
  }
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className="flex flex-col gap-1 rounded-card border border-line bg-pale px-4 py-3"
    >
      <div className="text-caption text-foreground-muted">{label}</div>
      <p className={cn('text-body', error && !hint ? 'text-danger' : 'text-foreground-ink')}>
        {main}
      </p>
      {notes.length > 0 && (
        <ul className="flex flex-col gap-[2px]">
          {notes.map((note) => (
            <li key={note} className="text-caption text-foreground-body">
              {note}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
