import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Send } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import type { CampaignDetail } from '@shared/api/campaigns'
import {
  OUTREACH_CHANNELS,
  SKIP_LABEL,
  deliveryNote,
  listTemplates,
  outreachChannelLabel,
  sendCampaign,
  type MessageTemplate,
  type OutreachChannel,
  type SendResult,
  type SkipReason,
} from '@shared/api/outreach'
import { useAsync } from '@shared/api/useAsync'
import { Badge, Button, Card, Modal, Segmented, Select } from '@shared/components'
import { peopleText } from './campaignText'
import { count } from './rules'

type Props = { projectId: string; campaign: CampaignDetail; onSent: () => void }

/** "3 no consent, 1 opted out", most first. */
function skippedText(skipped: Partial<Record<SkipReason, number>>): string {
  return Object.entries(skipped)
    .filter(([, n]) => !!n)
    .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
    .map(([reason, n]) => `${count(n ?? 0)} ${SKIP_LABEL[reason as SkipReason]}`)
    .join(', ')
}

/** "Will send 12 · skipped: 3 no consent, 1 opted out · 2 already sent" */
function dryRunText(r: SendResult): string {
  const parts = [`Will send ${count(r.willSend)}`]
  const skipped = skippedText(r.skipped)
  if (skipped) parts.push(`skipped: ${skipped}`)
  if (r.alreadySent) parts.push(`${count(r.alreadySent)} already sent`)
  return parts.join(' · ')
}

/**
 * Send the campaign's message to its fixed members from the app: choose a channel and a template,
 * check who gets it (nothing is sent), confirm, then see what happened.
 */
export default function SendPanel({ projectId, campaign: c, onSent }: Props) {
  const [open, setOpen] = useState(false)
  return (
    <Card role="region" aria-label="Send messages" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h2 className="text-subheading text-foreground-ink">Send from the app</h2>
          <p className="text-caption text-foreground-muted">
            Goes to the {peopleText(c.audienceSize)} fixed when the campaign started. Each person
            gets a message once per channel, however often you send.
          </p>
        </div>
        {!open && (
          <Button onClick={() => setOpen(true)}>
            <Send size={14} className="mr-2" /> Send messages
          </Button>
        )}
      </div>
      {open && <SendForm projectId={projectId} campaign={c} onSent={onSent} />}
    </Card>
  )
}

function SendForm({ projectId, campaign: c, onSent }: Props) {
  const [channel, setChannel] = useState<OutreachChannel>('whatsapp')
  const [templateId, setTemplateId] = useState<string | null>(null)
  const [check, setCheck] = useState<SendResult | null>(null)
  const [done, setDone] = useState<SendResult | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const calls = channel === 'call'
  const templates = useAsync<MessageTemplate[]>(`send-templates:${projectId}:${channel}`, () =>
    calls ? Promise.resolve([]) : listTemplates(projectId, { channel }),
  )
  const choices = templates.data ?? []
  const chosen = choices.find((t) => t.id === templateId) ?? null
  const label = outreachChannelLabel(channel)

  const reset = () => {
    setCheck(null)
    setDone(null)
    setError('')
  }

  const run = async (dryRun: boolean) => {
    setBusy(true)
    setError('')
    try {
      const result = await sendCampaign(projectId, c.id, { channel, templateId, dryRun })
      if (dryRun) setCheck(result)
      else {
        setDone(result)
        setCheck(null)
        onSent()
      }
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
      setConfirming(false)
    }
  }

  const ready = calls || !!chosen
  return (
    <div className="flex flex-col gap-3">
      <Segmented
        label="Channel"
        options={OUTREACH_CHANNELS}
        value={channel}
        onChange={(next) => {
          setChannel(next)
          setTemplateId(null)
          reset()
        }}
      />
      {calls ? (
        <p className="text-caption text-foreground-muted">
          AI calls use the calling agent&apos;s script: no template.
        </p>
      ) : templates.error ? (
        <p className="text-caption text-danger">{errorMessage(templates.error)}</p>
      ) : templates.data && choices.length === 0 ? (
        <p className="text-caption text-foreground-muted">
          No {label} templates yet.{' '}
          <Link to="/campaign/templates" className="text-brand hover:underline">
            Write one
          </Link>
          .
        </p>
      ) : (
        <Select
          aria-label="Template"
          className="max-w-[360px]"
          placeholder={templates.data ? 'Choose a template' : 'Loading templates…'}
          options={choices.map((t) => t.name)}
          value={chosen?.name ?? ''}
          onChange={(e) => {
            setTemplateId(choices.find((t) => t.name === e.target.value)?.id ?? null)
            reset()
          }}
        />
      )}
      {chosen && (
        <p className="line-clamp-3 max-w-[560px] whitespace-pre-wrap rounded-control bg-canvas px-3 py-2 text-caption text-foreground-body">
          {chosen.subject ? `${chosen.subject}\n` : ''}
          {chosen.body}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button disabled={!ready || busy} onClick={() => void run(true)}>
          Check who gets it
        </Button>
      </div>

      {check && (
        <div
          role="status"
          aria-label="Who gets it"
          className="flex flex-col gap-2 rounded-control border border-line p-3"
        >
          <p className="text-body text-foreground-ink">{dryRunText(check)}</p>
          <p className="text-caption text-foreground-muted">
            {deliveryNote(check.channel, check.delivery)}
          </p>
          <Button
            variant="primary"
            className="self-start"
            disabled={busy || check.willSend === 0 || check.delivery === null}
            onClick={() => setConfirming(true)}
          >
            {check.willSend === 0 ? 'Nobody to send to' : `Send to ${peopleText(check.willSend)}`}
          </Button>
        </div>
      )}

      {done && (
        <div
          role="status"
          aria-label="Sent"
          className="flex flex-col gap-1 rounded-control bg-success-soft/50 p-3"
        >
          <p className="flex items-center gap-2 text-body text-foreground-ink">
            <Badge tone="success">Done</Badge>
            {done.channel === 'call'
              ? `${count(done.willSend)} calls queued.`
              : `${count(done.sentNow)} sent now${done.stillQueued ? `, ${count(done.stillQueued)} waiting to go out` : ''}.`}
          </p>
          {skippedText(done.skipped) && (
            <p className="text-caption text-foreground-body">
              Skipped: {skippedText(done.skipped)}.
            </p>
          )}
          <p className="text-caption text-foreground-muted">
            {deliveryNote(done.channel, done.delivery)}
          </p>
        </div>
      )}

      {error && (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      )}

      <Modal
        open={confirming && !!check}
        title={`Send ${label}`}
        subtitle={c.name}
        onClose={() => setConfirming(false)}
        footer={
          <>
            <Button onClick={() => setConfirming(false)}>Not yet</Button>
            <Button variant="primary" disabled={busy} onClick={() => void run(false)}>
              Send now
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-2 text-body">
          <p>
            {calls
              ? `Queue AI calls to ${peopleText(check?.willSend ?? 0)}?`
              : `Send “${chosen?.name ?? ''}” to ${peopleText(check?.willSend ?? 0)}?`}{' '}
            Each person gets it once.
          </p>
          <p className="text-foreground-muted">
            {check ? deliveryNote(check.channel, check.delivery) : ''}
          </p>
        </div>
      </Modal>
    </div>
  )
}
