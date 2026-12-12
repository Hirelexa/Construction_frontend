import { Badge, Chip, DataTable, type Column } from '@shared/components'
import { fmtDayTime } from '@shared/utils/format'
import type { CommHubHistoryItem } from './commHubApi'

type Props = {
  items: CommHubHistoryItem[]
  channelFilter: string
  onChannelChange: (next: string) => void
}

const CHANNEL_CHIPS = [
  ['', 'All channels'],
  ['manual_call', 'Manual Calls'],
  ['ai_call', 'AI Calls'],
  ['whatsapp', 'WhatsApp'],
  ['email', 'Email'],
  ['sms', 'SMS'],
] as const

const CHANNEL_TONE: Record<string, 'info' | 'success' | 'warning' | 'neutral'> = {
  manual_call: 'info',
  ai_call: 'warning',
  whatsapp: 'success',
  email: 'neutral',
  sms: 'neutral',
}

export default function UnifiedHistoryTab({ items, channelFilter, onChannelChange }: Props) {
  const columns: Column<CommHubHistoryItem>[] = [
    {
      id: 'time',
      header: 'Occurred at',
      width: 170,
      render: (r) => fmtDayTime(r.occurred_at),
    },
    {
      id: 'channel',
      header: 'Channel',
      width: 130,
      render: (r) => <Badge tone={CHANNEL_TONE[r.channel] ?? 'neutral'}>{r.channel}</Badge>,
    },
    {
      id: 'entity',
      header: 'Recipient',
      width: 140,
      render: (r) => <span className="capitalize">{r.entity_type}</span>,
    },
    {
      id: 'status',
      header: 'Status',
      width: 120,
      render: (r) => <Badge tone="neutral">{r.status}</Badge>,
    },
    {
      id: 'summary',
      header: 'Interaction summary',
      width: 420,
      render: (r) => r.summary,
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="Channel filter" className="flex flex-wrap gap-2">
        {CHANNEL_CHIPS.map(([id, label]) => (
          <Chip key={id || 'all'} active={channelFilter === id} onClick={() => onChannelChange(id)}>
            {label}
          </Chip>
        ))}
      </div>

      <DataTable
        columns={columns}
        rows={items}
        rowKey={(r) => `${r.kind}:${r.id}`}
        emptyMessage="No omnichannel interactions recorded yet."
      />
    </div>
  )
}
