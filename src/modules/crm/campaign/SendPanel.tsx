import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarClock, Send } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import type { CampaignDetail } from '@shared/api/campaigns'
import {
  PLANNED_STATUS_LABEL,
  cancelPlannedSend,
  listPlannedSends,
  planSend,
  type PlannedSend,
  type PlannedSendStatus,
} from '@shared/api/campaignSends'
import {
  OUTREACH_CHANNELS,
  deliveryNote,
  listTemplates,
  outreachChannelLabel,
  sendCampaign,
  type MessageTemplate,
  type OutreachChannel,
  type SendResult,
} from '@shared/api/outreach'
import { useAsync } from '@shared/api/useAsync'
import {
  Badge,
  Button,
  Card,
  Input,
  Modal,
  Segmented,
  Select,
  type BadgeTone,
} from '@shared/components'
import { fmtDayTime, toLocalMinute } from '@shared/utils/format'
import { localToIso, peopleText, skippedText } from './campaignText'
import { count } from './rules'

type Props = { projectId: string; campaign: CampaignDetail; onSent: () => void }

type When = 'now' | 'later'
const WHEN: readonly { id: When; label: string }[] = [
  { id: 'now', label: 'Send now' },
  { id: 'later', label: 'Send at…' },
]

const PLANNED_TONE: Record<PlannedSendStatus, BadgeTone> = {
  planned: 'info',
  done: 'success',
  failed: 'danger',
  cancelled: 'neutral',
}

const at = (iso: string) => fmtDayTime(toLocalMinute(iso))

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
 * check who gets it (nothing is sent), confirm, then see what happened. Or plan the send for a
 * later moment: it waits for the campaign to start.
 */
export default function SendPanel({ projectId, campaign: c, onSent }: Props) {
  const [open, setOpen] = useState(false)
  const [rev, setRev] = useState(0)
  const running = c.status === 'running'
  return (
    <Card role="region" aria-label="Send messages" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h2 className="text-subheading text-foreground-ink">Send from the app</h2>
          <p className="text-caption text-foreground-muted">
            {running
              ? `Goes to the ${peopleText(c.audienceSize)} fixed when the campaign started. Each person gets a message once per channel, however often you send.`
              : 'Not started yet: plan a send for later. It waits for the campaign to start, and a scheduled campaign starts on its start date by itself.'}
          </p>
        </div>
        {!open && (
          <Button onClick={() => setOpen(true)}>
            {running ? (
              <>
                <Send size={14} className="mr-2" /> Send messages
              </>
            ) : (
              <>
                <CalendarClock size={14} className="mr-2" /> Plan a send
              </>
            )}
          </Button>
        )}
      </div>
      {open && (
        <SendForm
          projectId={projectId}
          campaign={c}
          onSent={onSent}
          onPlanned={() => setRev((r) => r + 1)}
        />
      )}
      <PlannedSends
        projectId={projectId}
        campaignId={c.id}
        rev={rev}
        onChanged={() => setRev((r) => r + 1)}
      />
    </Card>
  )
}

function SendForm({
  projectId,
  campaign: c,
  onSent,
  onPlanned,
}: Props & { onPlanned: () => void }) {
  const running = c.status === 'running'
  const [when, setWhen] = useState<When>(running ? 'now' : 'later')
  const [sendAt, setSendAt] = useState('')
  const [planned, setPlanned] = useState('')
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
    setPlanned('')
    setError('')
  }

  const plan = async () => {
    if (!sendAt) return setError('Choose the day and time to send.')
    setBusy(true)
    setError('')
    try {
      await planSend(projectId, c.id, { channel, templateId, sendAt: localToIso(sendAt) })
      setPlanned(`Planned for ${fmtDayTime(sendAt)}.`)
      setSendAt('')
      onPlanned()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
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
          <Link to="/crm/campaign/templates" className="text-brand hover:underline">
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
      {running && (
        <Segmented
          label="When"
          options={WHEN}
          value={when}
          onChange={(next) => {
            setWhen(next)
            reset()
          }}
        />
      )}
      {when === 'now' ? (
        <div className="flex flex-wrap gap-2">
          <Button disabled={!ready || busy} onClick={() => void run(true)}>
            Check who gets it
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-label font-medium text-foreground-body">
            Send at
            <Input
              type="datetime-local"
              aria-label="Send at"
              className="w-[220px]"
              value={sendAt}
              onChange={(e) => {
                setSendAt(e.target.value)
                setPlanned('')
              }}
            />
          </label>
          <Button disabled={!ready || !sendAt || busy} onClick={() => void plan()}>
            <CalendarClock size={14} className="mr-2" /> Plan send
          </Button>
        </div>
      )}
      {planned && (
        <p role="status" aria-label="Planned" className="text-caption text-foreground-body">
          {planned} It goes out once the campaign is running, each person once per channel.
        </p>
      )}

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

/** The campaign's sends planned for later, with what happened to the ones that ran. */
function PlannedSends({
  projectId,
  campaignId,
  rev,
  onChanged,
}: {
  projectId: string
  campaignId: string
  rev: number
  onChanged: () => void
}) {
  const sends = useAsync(`planned-sends:${projectId}:${campaignId}:${rev}`, () =>
    listPlannedSends(projectId, campaignId),
  )
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')

  const cancel = async (send: PlannedSend) => {
    setBusy(send.id)
    setError('')
    try {
      await cancelPlannedSend(projectId, campaignId, send.id)
      onChanged()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  if (sends.error && !sends.data)
    return (
      <p className="text-caption text-foreground-muted">
        Could not load the planned sends. {errorMessage(sends.error)}
      </p>
    )
  const items = sends.data ?? []
  if (items.length === 0) return null
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-label font-medium text-foreground-body">Planned sends</h3>
      <ul aria-label="Planned sends" className="flex flex-col divide-y divide-line">
        {items.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="flex min-w-0 flex-col">
              <span className="flex flex-wrap items-center gap-2 text-body text-foreground-ink">
                {at(s.sendAt)} · {outreachChannelLabel(s.channel)}
                {s.templateName ? ` · ${s.templateName}` : ''}
                <Badge tone={PLANNED_TONE[s.status]}>{PLANNED_STATUS_LABEL[s.status]}</Badge>
              </span>
              {s.result && <span className="text-caption text-foreground-muted">{s.result}</span>}
            </span>
            {s.status === 'planned' && (
              <Button
                variant="ghost"
                aria-label={`Cancel the send at ${at(s.sendAt)}`}
                disabled={busy === s.id}
                onClick={() => void cancel(s)}
              >
                Cancel
              </Button>
            )}
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
