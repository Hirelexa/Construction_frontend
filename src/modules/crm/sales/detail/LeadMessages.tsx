import { Link } from 'react-router-dom'
import { errorMessage } from '@shared/api/client'
import {
  MESSAGE_STATUSES,
  SKIP_LABEL,
  outreachChannelLabel,
  type MessageStatus,
} from '@shared/api/outreach'
import { useAsync } from '@shared/api/useAsync'
import { Badge, type BadgeTone } from '@shared/components'
import { fmtDayTime, toLocalMinute } from '@shared/utils/format'
import { isServerId } from '../leadsApi'
import { isLive, liveProjectId } from '../liveLeads'
import type { Lead } from '../types'
import { getLeadMessages, type LeadMessage } from './leadCampaignApi'

const STATUS_TONE: Record<MessageStatus, BadgeTone> = {
  queued: 'info',
  sent: 'success',
  delivered: 'success',
  failed: 'danger',
  skipped: 'neutral',
}
const statusLabel = (s: MessageStatus) => MESSAGE_STATUSES.find((m) => m.id === s)?.label ?? s
const when = (iso: string) => fmtDayTime(toLocalMinute(iso))

/**
 * The messages campaigns and automations sent the lead (or tried to), in its details panel. Only
 * for leads that live on the server.
 */
export default function LeadMessages({ lead }: { lead: Lead }) {
  const projectId = isLive() && isServerId(lead.id) ? liveProjectId() : null
  if (!projectId) return null
  return <MessagesPanel key={lead.id} projectId={projectId} leadId={lead.id} />
}

export function MessagesPanel({ projectId, leadId }: { projectId: string; leadId: string }) {
  const loaded = useAsync(`lead-messages:${projectId}:${leadId}`, () =>
    getLeadMessages(projectId, leadId),
  )
  const messages = loaded.data
  return (
    <section aria-label="Messages" className="flex flex-col gap-2">
      <h3 className="text-label text-foreground-muted">Messages</h3>
      {loaded.error && !messages ? (
        <p className="text-caption text-danger">{errorMessage(loaded.error)}</p>
      ) : !messages ? (
        <p role="status" className="text-caption text-foreground-muted">
          Loading…
        </p>
      ) : messages.length === 0 ? (
        <p className="text-caption text-foreground-muted">
          No messages from campaigns or automations yet.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {messages.map((m) => (
            <MessageRow key={m.id} message={m} />
          ))}
        </ul>
      )}
    </section>
  )
}

function MessageRow({ message: m }: { message: LeadMessage }) {
  const channel = outreachChannelLabel(m.channel)
  const why = m.skipReason ? SKIP_LABEL[m.skipReason] : m.error
  const times = [
    `Queued ${when(m.queuedAt)}`,
    m.sentAt && `sent ${when(m.sentAt)}`,
    m.deliveredAt && `delivered ${when(m.deliveredAt)}`,
  ].filter(Boolean)
  return (
    <li
      aria-label={`${channel} message ${m.id}`}
      className="flex flex-col gap-1 rounded-control border border-line px-3 py-2"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-body font-medium text-foreground-ink">
          {channel}
          {m.templateName && (
            <span className="font-normal text-foreground-body"> · {m.templateName}</span>
          )}
        </span>
        <Badge tone={STATUS_TONE[m.status]}>{statusLabel(m.status)}</Badge>
      </div>
      <p className="text-caption text-foreground-muted">
        {m.campaignId ? (
          <>
            Campaign{' '}
            <Link
              to={`/crm/campaign/campaigns/${m.campaignId}`}
              className="text-brand hover:underline"
            >
              {m.campaignName ?? 'Campaign'}
            </Link>
          </>
        ) : m.automationId ? (
          <>
            Automation{' '}
            <Link
              to={`/crm/campaign/automations/${m.automationId}`}
              className="text-brand hover:underline"
            >
              {m.automationName ?? 'Automation'}
            </Link>
          </>
        ) : (
          'Sent from the app'
        )}
        {' · '}
        {times.join(', ')}
      </p>
      {why && <p className="text-caption text-foreground-body">{why}</p>}
    </li>
  )
}
