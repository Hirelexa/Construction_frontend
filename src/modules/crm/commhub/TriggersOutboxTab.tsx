import { useState } from 'react'
import { Play, RefreshCw } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useCan } from '@shared/auth/useCan'
import { Badge, Button, Card, Chip, DataTable, useToast, type Column } from '@shared/components'
import { fmtDayTime } from '@shared/utils/format'
import { processOutboxBatch, type OutboxEvent, type TriggerCatalogItem } from './commHubApi'

type Props = {
  projectId: string
  triggers: TriggerCatalogItem[]
  outboxEvents: OutboxEvent[]
  statusFilter: string
  onStatusChange: (next: string) => void
  onRefresh: () => void
}

const OUTBOX_CHIPS = [
  ['', 'All statuses'],
  ['pending', 'Pending'],
  ['processed', 'Processed'],
  ['failed', 'Failed'],
  ['dead_letter', 'Dead letter'],
] as const

const STATUS_TONE: Record<string, 'neutral' | 'warning' | 'success' | 'danger'> = {
  pending: 'warning',
  processing: 'warning',
  processed: 'success',
  failed: 'danger',
  dead_letter: 'danger',
}

export default function TriggersOutboxTab({
  projectId,
  triggers,
  outboxEvents,
  statusFilter,
  onStatusChange,
  onRefresh,
}: Props) {
  const canProcess = useCan('marketing:campaign')
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  const drainOutbox = async () => {
    setBusy(true)
    try {
      const report = await processOutboxBatch(projectId)
      toast(
        `Outbox processed: ${report.processed}/${report.picked} succeeded (${report.failed} retry, ${report.dead_lettered} dead-letter).`,
      )
      onRefresh()
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const columns: Column<OutboxEvent>[] = [
    {
      id: 'created',
      header: 'Queued at',
      width: 170,
      render: (r) => fmtDayTime(r.created_at),
    },
    {
      id: 'event',
      header: 'Event type',
      width: 210,
      render: (r) => (
        <code className="text-caption font-medium text-foreground-ink">{r.event_type}</code>
      ),
    },
    {
      id: 'entity',
      header: 'Entity',
      width: 180,
      render: (r) => (
        <span className="text-caption text-foreground-body">
          {r.entity_type} · {r.entity_id.slice(0, 8)}
        </span>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      width: 120,
      render: (r) => <Badge tone={STATUS_TONE[r.status] ?? 'neutral'}>{r.status}</Badge>,
    },
    {
      id: 'attempts',
      header: 'Attempts',
      width: 90,
      render: (r) => <span className="tabular-nums">{r.attempts}/5</span>,
    },
    {
      id: 'error',
      header: 'Last error',
      width: 240,
      render: (r) => <span className="text-caption text-danger">{r.last_error ?? '—'}</span>,
    },
  ]

  return (
    <div className="flex flex-col gap-6">
      <section aria-label="CRM lifecycle triggers" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-heading text-foreground-ink">18 CRM Lifecycle Triggers</h2>
            <p className="text-caption text-foreground-muted">
              Standard domain events published transactionally across Pre-Sales, Sales, Construction
              &amp; Post-Sales.
            </p>
          </div>
          <Button size="sm" onClick={onRefresh}>
            <RefreshCw size={13} className="mr-1" /> Refresh
          </Button>
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {triggers.map((t) => (
            <Card key={t.event_type} className="flex flex-col justify-between gap-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-subheading text-foreground-ink">{t.label}</div>
                  <code className="text-caption text-foreground-muted">{t.event_type}</code>
                </div>
                <Badge tone={t.outbox_count > 0 ? 'info' : 'neutral'}>
                  {t.outbox_count} queued
                </Badge>
              </div>
              <p className="text-caption text-foreground-body">{t.description}</p>
              <div className="flex flex-wrap items-center gap-1 pt-1">
                <Badge tone="neutral">{t.category}</Badge>
                {t.channels.map((ch) => (
                  <Badge key={ch} tone="info">
                    {ch}
                  </Badge>
                ))}
              </div>
            </Card>
          ))}
        </div>
      </section>

      <section aria-label="Domain event outbox" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Outbox status filter" className="flex flex-wrap gap-2">
            {OUTBOX_CHIPS.map(([id, label]) => (
              <Chip
                key={id || 'all'}
                active={statusFilter === id}
                onClick={() => onStatusChange(id)}
              >
                {label}
              </Chip>
            ))}
          </div>
          {canProcess && (
            <Button variant="primary" size="sm" disabled={busy} onClick={() => void drainOutbox()}>
              <Play size={13} className="mr-1" /> Process outbox batch
            </Button>
          )}
        </div>

        <DataTable
          columns={columns}
          rows={outboxEvents}
          rowKey={(r) => r.id}
          emptyMessage="No domain events queued in the outbox for this filter."
        />
      </section>
    </div>
  )
}
