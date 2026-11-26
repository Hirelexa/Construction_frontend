import { useState } from 'react'
import { errorMessage } from '@shared/api/client'
import {
  CONSENT_RULE,
  CONSENT_SOURCES,
  OUTREACH_CHANNELS,
  consentSourceLabel,
  getConsents,
  setConsent,
  type Consent,
  type ConsentChange,
  type ConsentStatus,
  type OutreachChannel,
} from '@shared/api/outreach'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { Badge, Button, Chip, Input, Select, type BadgeTone } from '@shared/components'
import { fmtDay } from '@shared/utils/format'
import { isServerId } from '../leadsApi'
import { isLive, liveProjectId } from '../liveLeads'
import type { Lead } from '../types'

const STATUS: Record<ConsentStatus | 'none', { label: string; tone: BadgeTone }> = {
  opted_in: { label: 'Opted in', tone: 'success' },
  opted_out: { label: 'Opted out', tone: 'danger' },
  none: { label: 'Not asked', tone: 'neutral' },
}
const CHOICES: readonly [ConsentStatus | null, string][] = [
  ['opted_in', 'Opted in'],
  ['opted_out', 'Opted out'],
  [null, 'Not asked'],
]
type ManualSource = NonNullable<ConsentChange['source']>
const SOURCE_LABELS = CONSENT_SOURCES.map((s) => s.label)

/**
 * Per-channel consent in the lead's details panel: whether the lead may get WhatsApp, SMS, email
 * and AI calls from a campaign. Only for leads that live on the server (the demo data has none).
 */
export default function ContactPreferences({ lead }: { lead: Lead }) {
  const projectId = isLive() && isServerId(lead.id) ? liveProjectId() : null
  if (!projectId) return null
  return <ConsentPanel key={lead.id} projectId={projectId} leadId={lead.id} />
}

export function ConsentPanel({ projectId, leadId }: { projectId: string; leadId: string }) {
  const canEdit = useCan('sales:edit')
  const loaded = useAsync(`consents:${projectId}:${leadId}`, () => getConsents(projectId, leadId))
  const [saved, setSaved] = useState<Consent[] | null>(null)
  const [editing, setEditing] = useState<OutreachChannel | null>(null)
  const consents = saved ?? loaded.data

  return (
    <section aria-label="Contact preferences" className="flex flex-col gap-2">
      <h3 className="text-label text-foreground-muted">Contact preferences</h3>
      {loaded.error && !consents ? (
        <p className="text-caption text-danger">{errorMessage(loaded.error)}</p>
      ) : !consents ? (
        <p role="status" className="text-caption text-foreground-muted">
          Loading…
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {OUTREACH_CHANNELS.map(({ id, label }) => {
            const consent = consents.find((c) => c.channel === id)
            if (!consent) return null
            return (
              <li key={id} className="rounded-control border border-line px-3 py-2">
                {editing === id ? (
                  <ConsentEditor
                    label={label}
                    consent={consent}
                    onCancel={() => setEditing(null)}
                    onSave={async (change) => {
                      setSaved(await setConsent(projectId, leadId, change))
                      setEditing(null)
                    }}
                  />
                ) : (
                  <ConsentRow
                    label={label}
                    consent={consent}
                    onChange={canEdit ? () => setEditing(id) : undefined}
                  />
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function ConsentRow({
  label,
  consent,
  onChange,
}: {
  label: string
  consent: Consent
  onChange?: () => void
}) {
  const status = STATUS[consent.status ?? 'none']
  const meta = [
    consent.source && consentSourceLabel(consent.source),
    consent.changedAt && fmtDay(consent.changedAt),
    consent.changedByName,
  ].filter(Boolean)
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-body font-medium text-foreground-ink">{label}</span>
        <span className="flex items-center gap-2">
          <Badge tone={status.tone}>{status.label}</Badge>
          {onChange && (
            <Button size="sm" variant="ghost" aria-label={`Change ${label}`} onClick={onChange}>
              Change
            </Button>
          )}
        </span>
      </div>
      <p className="text-caption text-foreground-muted">
        {CONSENT_RULE[consent.channel]}
        {meta.length > 0 && ` · ${meta.join(' · ')}`}
      </p>
      {consent.note && <p className="text-caption text-foreground-body">{consent.note}</p>}
    </div>
  )
}

function ConsentEditor({
  label,
  consent,
  onSave,
  onCancel,
}: {
  label: string
  consent: Consent
  onSave: (change: ConsentChange) => Promise<void>
  onCancel: () => void
}) {
  const [status, setStatus] = useState<ConsentStatus | null>(consent.status)
  const [source, setSource] = useState<ManualSource>(
    consent.source && consent.source !== 'unsubscribe_link' ? consent.source : 'manual',
  )
  const [note, setNote] = useState(consent.note)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      await onSave({ channel: consent.channel, status, source, note: note.trim() })
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-body font-medium text-foreground-ink">{label}</span>
      <div role="group" aria-label={`${label} consent`} className="flex flex-wrap gap-1">
        {CHOICES.map(([value, text]) => (
          <Chip key={text} active={status === value} onClick={() => setStatus(value)}>
            {text}
          </Chip>
        ))}
      </div>
      {status && (
        <Select
          aria-label="How we know"
          options={SOURCE_LABELS}
          value={CONSENT_SOURCES.find((s) => s.id === source)?.label}
          onChange={(e) =>
            setSource(CONSENT_SOURCES.find((s) => s.label === e.target.value)?.id ?? 'manual')
          }
        />
      )}
      <Input
        aria-label="Note"
        placeholder="Note (optional)"
        maxLength={300}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      {error && (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button size="sm" variant="primary" disabled={busy} onClick={() => void save()}>
          Save
        </Button>
        <Button size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  )
}
