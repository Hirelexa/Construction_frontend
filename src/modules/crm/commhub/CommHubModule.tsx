import { useState } from 'react'
import { loadMembers } from '@shared/api/audiences'
import { errorMessage } from '@shared/api/client'
import { findProjectId } from '@shared/api/projects'
import { useAsync } from '@shared/api/useAsync'
import { Card, EmptyState, PageHeader, Tabs, type HeaderKpi } from '@shared/components'
import { useProject } from '@shared/project/project'
import AiCallingTab from './AiCallingTab'
import {
  listCallLogs,
  listCommHubHistory,
  listCommHubTriggers,
  listOutboxEvents,
} from './commHubApi'
import ManualCallingTab from './ManualCallingTab'
import QuickMessageTab from './QuickMessageTab'
import TriggersOutboxTab from './TriggersOutboxTab'
import UnifiedHistoryTab from './UnifiedHistoryTab'

type Props = {
  projectId?: string
  projectName?: string
}

type TabId = 'manual' | 'message' | 'ai' | 'history' | 'triggers'

/**
 * Unified Communication Hub (S27 + T4):
 * - Manual WebRTC/telephony calling & outcome logger
 * - Quick WhatsApp / Email / SMS composer with consent enforcement
 * - AI Calling queue & history (Sarvam integration)
 * - Omnichannel unified timeline
 * - 18-trigger registry & transactional Domain Event Outbox monitor
 */
export default function CommHubModule({ projectId: propProjectId, projectName }: Props) {
  const project = useProject()
  const activeName = projectName ?? project.name
  const resolved = useAsync(
    propProjectId ? `fixed:${propProjectId}` : `project:${activeName}`,
    () => (propProjectId ? Promise.resolve(propProjectId) : findProjectId(activeName)),
  )

  if (resolved.error) {
    return (
      <EmptyState
        title="Could not load Communication Hub"
        description={errorMessage(resolved.error)}
      />
    )
  }
  if (!resolved.data) {
    return (
      <Card>
        <p role="status" className="text-body text-foreground-muted">
          Loading Communication Hub…
        </p>
      </Card>
    )
  }

  return <CommHubWorkspace key={resolved.data} projectId={resolved.data} projectName={activeName} />
}

function CommHubWorkspace({ projectId, projectName }: { projectId: string; projectName: string }) {
  const [tab, setTab] = useState<TabId>('manual')
  const [historyChannel, setHistoryChannel] = useState('')
  const [outboxStatus, setOutboxStatus] = useState('')
  const [tick, setTick] = useState(0)
  const refresh = () => setTick((t) => t + 1)

  const leadsPage = useAsync(`ch-leads:${projectId}`, () => loadMembers(projectId, { limit: 20 }))
  // Calls are logged as they happen: always ask again.
  const callsPage = useAsync(
    `ch-calls:${projectId}:${tick}`,
    () => listCallLogs(projectId, { limit: 20 }),
    { freshFor: 0 },
  )
  const historyPage = useAsync(`ch-history:${projectId}:${historyChannel}:${tick}`, () =>
    listCommHubHistory(projectId, { channel: historyChannel || undefined, limit: 20 }),
  )
  const aiPage = useAsync(`ch-ai:${projectId}:${tick}`, () =>
    listCommHubHistory(projectId, { channel: 'ai_call', limit: 20 }),
  )
  const triggersList = useAsync(`ch-triggers:${projectId}:${tick}`, () =>
    listCommHubTriggers(projectId),
  )
  const outboxPage = useAsync(`ch-outbox:${projectId}:${outboxStatus}:${tick}`, () =>
    listOutboxEvents(projectId, { status: outboxStatus || undefined, limit: 20 }),
  )

  const leads = leadsPage.data?.items ?? []

  const kpis: HeaderKpi[] = [
    { label: 'Manual calls', value: String(callsPage.data?.total ?? 0) },
    { label: 'AI calls', value: String(aiPage.data?.total ?? 0) },
    { label: 'Total interactions', value: String(historyPage.data?.total ?? 0) },
    { label: 'Active triggers', value: String(triggersList.data?.length ?? 18) },
  ]

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={`Communication Hub · ${projectName}`}
        title="Unified Communication Hub"
        subtitle="Call leads manually, dispatch WhatsApp/Email/SMS updates, monitor AI qualification calls, and inspect the 18 lifecycle event triggers."
        kpis={kpis}
      />

      <Tabs
        label="Communication Hub channels"
        variant="line"
        active={tab}
        onChange={(next) => setTab(next as TabId)}
        items={[
          { id: 'manual', label: 'Manual Calling', count: callsPage.data?.total },
          { id: 'message', label: 'Quick Message' },
          { id: 'ai', label: 'AI Calling', count: aiPage.data?.total },
          { id: 'history', label: 'Unified History', count: historyPage.data?.total },
          { id: 'triggers', label: '18 Triggers & Outbox', count: outboxPage.data?.total },
        ]}
      />

      {tab === 'manual' && (
        <ManualCallingTab
          projectId={projectId}
          leads={leads}
          calls={callsPage.data?.items ?? []}
          onRefresh={refresh}
        />
      )}

      {tab === 'message' && (
        <QuickMessageTab projectId={projectId} leads={leads} onSent={refresh} />
      )}

      {tab === 'ai' && (
        <AiCallingTab
          projectId={projectId}
          leads={leads}
          aiHistory={aiPage.data?.items ?? []}
          onRefresh={refresh}
        />
      )}

      {tab === 'history' && (
        <UnifiedHistoryTab
          items={historyPage.data?.items ?? []}
          channelFilter={historyChannel}
          onChannelChange={setHistoryChannel}
        />
      )}

      {tab === 'triggers' && (
        <TriggersOutboxTab
          projectId={projectId}
          triggers={triggersList.data ?? []}
          outboxEvents={outboxPage.data?.items ?? []}
          statusFilter={outboxStatus}
          onStatusChange={setOutboxStatus}
          onRefresh={refresh}
        />
      )}
    </div>
  )
}
