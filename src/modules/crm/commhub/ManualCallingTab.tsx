import { useState } from 'react'
import { PhoneCall } from 'lucide-react'
import type { MemberRow } from '@shared/api/audiences'
import { errorMessage } from '@shared/api/client'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  DataTable,
  FormField,
  Input,
  Select,
  Textarea,
  useToast,
  type Column,
} from '@shared/components'
import { fmtDayTime } from '@shared/utils/format'
import {
  createCallLog,
  type CallDirection,
  type CallLog,
  type ManualCallStatus,
} from './commHubApi'

type Props = {
  projectId: string
  leads: MemberRow[]
  calls: CallLog[]
  onRefresh: () => void
}

const DIRECTIONS: readonly CallDirection[] = ['outbound', 'inbound']
const STATUSES: readonly ManualCallStatus[] = [
  'connected',
  'no_answer',
  'busy',
  'failed',
  'initiated',
  'completed',
]

export default function ManualCallingTab({ projectId, leads, calls, onRefresh }: Props) {
  const canSales = useCan('sales:edit')
  const canCampaign = useCan('marketing:campaign')
  const canEdit = canSales || canCampaign
  const toast = useToast()

  const [selectedLeadId, setSelectedLeadId] = useState('')
  const [phone, setPhone] = useState('')
  const [direction, setDirection] = useState<CallDirection>('outbound')
  const [status, setStatus] = useState<ManualCallStatus>('connected')
  const [outcome, setOutcome] = useState('')
  const [duration, setDuration] = useState('120')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)

  const leadOptions = leads.map((l) => `${l.number} · ${l.name}`)
  const pickedLead = leads.find((l) => l.id === selectedLeadId)

  const handleLog = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedLeadId) return toast('Pick a lead or recipient first.')
    if (!phone.trim() || phone.trim().length < 4) return toast('Enter a valid phone number.')
    const sec = Math.max(0, Number(duration) || 0)
    setBusy(true)
    try {
      await createCallLog(projectId, {
        entity_type: 'lead',
        entity_id: selectedLeadId,
        direction,
        phone_e164: phone.trim(),
        status,
        outcome: outcome.trim() || null,
        duration_seconds: sec,
        notes: notes.trim(),
      })
      toast('Manual call logged to Communication Hub & Lead timeline.')
      setOutcome('')
      setNotes('')
      onRefresh()
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const columns: Column<CallLog>[] = [
    {
      id: 'when',
      header: 'Called at',
      width: 170,
      render: (r) => fmtDayTime(r.called_at),
    },
    {
      id: 'direction',
      header: 'Direction',
      width: 110,
      render: (r) => (
        <Badge tone={r.direction === 'outbound' ? 'info' : 'neutral'}>{r.direction}</Badge>
      ),
    },
    {
      id: 'phone',
      header: 'Phone',
      width: 150,
      render: (r) => <span className="font-mono text-caption">{r.phone_e164}</span>,
    },
    {
      id: 'status',
      header: 'Status',
      width: 120,
      render: (r) => (
        <Badge tone={r.status === 'connected' || r.status === 'completed' ? 'success' : 'warning'}>
          {r.status}
        </Badge>
      ),
    },
    {
      id: 'outcome',
      header: 'Outcome / notes',
      width: 280,
      render: (r) => (
        <span className="text-body text-foreground-ink">
          {[r.outcome, r.notes].filter(Boolean).join(' — ') || '—'}
        </span>
      ),
    },
    {
      id: 'duration',
      header: 'Duration',
      width: 100,
      render: (r) => <span className="tabular-nums">{r.duration_seconds}s</span>,
    },
  ]

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {canEdit && (
        <Card className="lg:col-span-5">
          <form className="flex flex-col gap-3" onSubmit={(e) => void handleLog(e)}>
            <div className="flex items-center gap-2 text-subheading text-foreground-ink">
              <PhoneCall size={18} aria-hidden="true" />
              <span>Dial &amp; log call</span>
            </div>
            <FormField label="Lead" required>
              <Select
                aria-label="Lead"
                options={leadOptions}
                placeholder="Select lead…"
                value={pickedLead ? `${pickedLead.number} · ${pickedLead.name}` : ''}
                onChange={(e) => {
                  const found = leads.find((l) => `${l.number} · ${l.name}` === e.target.value)
                  setSelectedLeadId(found?.id ?? '')
                  if (found?.phone) setPhone(found.phone)
                }}
              />
            </FormField>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Phone number" required>
                <Input
                  value={phone}
                  placeholder="+919876543210"
                  onChange={(e) => setPhone(e.target.value)}
                />
              </FormField>
              <FormField label="Direction">
                <Select
                  aria-label="Direction"
                  options={DIRECTIONS}
                  value={direction}
                  onChange={(e) => setDirection(e.target.value as CallDirection)}
                />
              </FormField>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Call status">
                <Select
                  aria-label="Call status"
                  options={STATUSES}
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ManualCallStatus)}
                />
              </FormField>
              <FormField label="Duration (seconds)">
                <Input
                  type="number"
                  min={0}
                  max={86400}
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                />
              </FormField>
            </div>
            <FormField label="Outcome">
              <Input
                value={outcome}
                placeholder="Site visit interested, Requested brochure…"
                onChange={(e) => setOutcome(e.target.value)}
              />
            </FormField>
            <FormField label="Call notes">
              <Textarea
                value={notes}
                placeholder="Key buyer requirements, unit budget & next follow-up"
                onChange={(e) => setNotes(e.target.value)}
              />
            </FormField>
            <Button type="submit" variant="primary" disabled={busy}>
              Log manual call
            </Button>
          </form>
        </Card>
      )}

      <div className={canEdit ? 'lg:col-span-7' : 'lg:col-span-12'}>
        <DataTable
          columns={columns}
          rows={calls}
          rowKey={(r) => r.id}
          emptyMessage="No manual calls logged for this project yet."
        />
      </div>
    </div>
  )
}
