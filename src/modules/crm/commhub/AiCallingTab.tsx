import { useState } from 'react'
import { Bot } from 'lucide-react'
import type { MemberRow } from '@shared/api/audiences'
import { errorMessage } from '@shared/api/client'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  DataTable,
  FormField,
  Select,
  useToast,
  type Column,
} from '@shared/components'
import { fmtDayTime } from '@shared/utils/format'
import { startAiCall, type CommHubHistoryItem } from './commHubApi'

type Props = {
  projectId: string
  leads: MemberRow[]
  aiHistory: CommHubHistoryItem[]
  onRefresh: () => void
}

export default function AiCallingTab({ projectId, leads, aiHistory, onRefresh }: Props) {
  const canEdit = useCan('sales:edit')
  const toast = useToast()

  const [leadId, setLeadId] = useState('')
  const [busy, setBusy] = useState(false)

  const leadOptions = leads.map((l) => `${l.number} · ${l.name}`)
  const picked = leads.find((l) => l.id === leadId)

  const handleDispatch = async () => {
    if (!leadId) return toast('Select a lead with recorded call consent first.')
    setBusy(true)
    try {
      const res = await startAiCall(projectId, leadId)
      toast(`AI voice call queued (status: ${res.status}).`)
      onRefresh()
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const columns: Column<CommHubHistoryItem>[] = [
    {
      id: 'occurred',
      header: 'Timestamp',
      width: 180,
      render: (r) => fmtDayTime(r.occurred_at),
    },
    {
      id: 'status',
      header: 'Status',
      width: 120,
      render: (r) => (
        <Badge
          tone={r.status === 'completed' ? 'success' : r.status === 'failed' ? 'danger' : 'warning'}
        >
          {r.status}
        </Badge>
      ),
    },
    {
      id: 'summary',
      header: 'Outcome & AI transcript summary',
      width: 420,
      render: (r) => r.summary,
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      {canEdit && (
        <Card className="flex flex-wrap items-end gap-3">
          <div className="min-w-[260px] flex-1">
            <FormField label="Launch AI voice qualification call">
              <Select
                aria-label="Launch AI voice call for lead"
                options={leadOptions}
                placeholder="Select opted-in lead…"
                value={picked ? `${picked.number} · ${picked.name}` : ''}
                onChange={(e) => {
                  const found = leads.find((l) => `${l.number} · ${l.name}` === e.target.value)
                  setLeadId(found?.id ?? '')
                }}
              />
            </FormField>
          </div>
          <Button
            variant="primary"
            disabled={!leadId || busy}
            onClick={() => void handleDispatch()}
          >
            <Bot size={14} className="mr-2" /> Queue AI call
          </Button>
        </Card>
      )}

      <DataTable
        columns={columns}
        rows={aiHistory}
        rowKey={(r) => r.id}
        emptyMessage="No AI voice calls recorded yet."
      />
    </div>
  )
}
