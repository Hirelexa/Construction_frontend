import { useState } from 'react'
import { errorMessage } from '@shared/api/client'
import {
  BULK_CONSENT_SOURCES,
  MAX_BULK_LEADS,
  recordBulkConsent,
  type BulkConsentResult,
  type BulkConsentSource,
} from '@shared/api/campaignContent'
import {
  CONSENT_RULE,
  OUTREACH_CHANNELS,
  outreachChannelLabel,
  type ConsentStatus,
  type OutreachChannel,
} from '@shared/api/outreach'
import { Button, Checkbox, FormField, Input, Modal, Segmented, Select } from '@shared/components'

type Props = {
  projectId: string
  /** Every member of a list, or the leads chosen. */
  target: { listId: string; listName: string } | { leadIds: string[] }
  onClose: () => void
  onDone: (result: BulkConsentResult) => void
}

const STATUSES: readonly { id: ConsentStatus; label: string }[] = [
  { id: 'opted_in', label: 'Opted in' },
  { id: 'opted_out', label: 'Opted out' },
]

/** Record one channel's consent for many leads at once (it goes on each lead's activity log). */
export default function BulkConsentModal({ projectId, target, onClose, onDone }: Props) {
  const [channel, setChannel] = useState<OutreachChannel>('whatsapp')
  const [status, setStatus] = useState<ConsentStatus>('opted_in')
  const [source, setSource] = useState<BulkConsentSource>('manual')
  const [note, setNote] = useState('')
  const [replace, setReplace] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const many = 'leadIds' in target
  const who = many
    ? `${target.leadIds.length} selected ${target.leadIds.length === 1 ? 'lead' : 'leads'}`
    : `everyone in ${target.listName}`

  const save = async () => {
    if (many && target.leadIds.length > MAX_BULK_LEADS)
      return setError(
        `Choose at most ${MAX_BULK_LEADS} leads, or record it for the whole list instead.`,
      )
    setBusy(true)
    setError('')
    try {
      onDone(
        await recordBulkConsent(projectId, {
          target: many ? { leadIds: target.leadIds } : { listId: target.listId },
          channel,
          status,
          source,
          note: note.trim(),
          replaceOptOuts: status === 'opted_in' && replace,
        }),
      )
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title="Record consent"
      subtitle={`For ${who}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy} onClick={() => void save()}>
            Record consent
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <Segmented
            label="Consent channel"
            options={OUTREACH_CHANNELS}
            value={channel}
            onChange={setChannel}
          />
          <p className="text-caption text-foreground-muted">
            {outreachChannelLabel(channel)}: {CONSENT_RULE[channel]}
          </p>
        </div>
        <Segmented label="Consent" options={STATUSES} value={status} onChange={setStatus} />
        <FormField label="How we know">
          <Select
            aria-label="Consent source"
            options={BULK_CONSENT_SOURCES.map((s) => s.label)}
            value={BULK_CONSENT_SOURCES.find((s) => s.id === source)?.label}
            onChange={(e) =>
              setSource(
                BULK_CONSENT_SOURCES.find((s) => s.label === e.target.value)?.id ?? 'manual',
              )
            }
          />
        </FormField>
        <FormField label="Note">
          <Input
            aria-label="Consent note"
            value={note}
            maxLength={300}
            placeholder="Signed the form at the property expo"
            onChange={(e) => setNote(e.target.value)}
          />
        </FormField>
        {status === 'opted_in' && (
          <div className="flex flex-col gap-1">
            <Checkbox
              aria-label="Replace opt-outs"
              label="Also replace opt-outs already recorded"
              checked={replace}
              onChange={(e) => setReplace(e.target.checked)}
            />
            <p className="text-caption text-foreground-muted">
              Leave this off unless an opt-out was recorded by mistake: a person who said no is kept
              as opted out.
            </p>
          </div>
        )}
        {error && (
          <p role="alert" className="text-caption text-danger">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
