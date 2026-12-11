import { useState } from 'react'
import { Calendar, Lock, Send } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  DataTable,
  FormField,
  Input,
  Modal,
  Select,
  Textarea,
  useToast,
  type Column,
} from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import {
  type TowerRef,
  type UnitMilestone,
  submitUnitMilestone,
  triggerLabel,
  updateUnitDates,
} from './milestonesApi'

type Props = {
  projectId: string
  towers: TowerRef[]
  towerId: string
  onTowerChange: (towerId: string) => void
  items: UnitMilestone[]
  onRefresh: () => void
}

const STATUS_TONE: Record<string, 'neutral' | 'warning' | 'success' | 'danger'> = {
  yet_to_start: 'neutral',
  in_progress: 'neutral',
  submitted: 'warning',
  approved: 'success',
  rejected: 'danger',
}

export default function UnitMilestonesTab({
  projectId,
  towers,
  towerId,
  onTowerChange,
  items,
  onRefresh,
}: Props) {
  const canManage = useCan('inventory:manage')
  const toast = useToast()

  const [editing, setEditing] = useState<UnitMilestone | null>(null)
  const [baseline, setBaseline] = useState('')
  const [forecast, setForecast] = useState('')

  const [submitting, setSubmitting] = useState<UnitMilestone | null>(null)
  const [evidenceText, setEvidenceText] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)

  const selectedTower = towers.find((t) => t.id === towerId)

  const saveDates = async () => {
    if (!editing) return
    setBusy(true)
    try {
      await updateUnitDates(projectId, editing.id, {
        baseline_date: baseline || null,
        revised_forecast_date: forecast || null,
      })
      toast(`Updated unit ${editing.unit_number ?? ''} dates.`)
      setEditing(null)
      onRefresh()
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const handleSubmit = async () => {
    if (!submitting) return
    const docs = evidenceText
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean)
    setBusy(true)
    try {
      await submitUnitMilestone(projectId, submitting.id, {
        evidence_doc_ids: docs,
        notes: notes.trim() || undefined,
      })
      toast(`Submitted unit stage "${submitting.name}" for verification.`)
      setSubmitting(null)
      setEvidenceText('')
      setNotes('')
      onRefresh()
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const columns: Column<UnitMilestone>[] = [
    {
      id: 'unit',
      header: 'Unit',
      width: 110,
      render: (r) => (
        <span className="font-medium text-foreground-ink">{r.unit_number ?? '—'}</span>
      ),
    },
    {
      id: 'stage',
      header: 'Stage',
      width: 240,
      render: (r) => (
        <div>
          <span className="mr-2 font-mono text-caption text-foreground-muted">{r.code}</span>
          <span>{r.name}</span>
        </div>
      ),
    },
    {
      id: 'trigger',
      header: 'Trigger',
      width: 160,
      render: (r) => <Badge tone="neutral">{triggerLabel(r.trigger_type)}</Badge>,
    },
    {
      id: 'baseline',
      header: 'Baseline',
      width: 130,
      render: (r) => (r.baseline_date ? fmtDayYear(r.baseline_date) : '—'),
    },
    {
      id: 'forecast',
      header: 'Forecast',
      width: 130,
      render: (r) => (r.revised_forecast_date ? fmtDayYear(r.revised_forecast_date) : '—'),
    },
    {
      id: 'actual',
      header: 'Actual',
      width: 130,
      render: (r) => (r.actual_approved_date ? fmtDayYear(r.actual_approved_date) : '—'),
    },
    {
      id: 'status',
      header: 'Status',
      width: 120,
      render: (r) => (
        <span className="inline-flex items-center gap-1">
          <Badge tone={STATUS_TONE[r.status] ?? 'neutral'}>{r.status}</Badge>
          {r.status === 'approved' && <Lock size={12} className="text-foreground-muted" />}
        </span>
      ),
    },
    {
      id: 'actions',
      header: 'Actions',
      width: 200,
      render: (r) =>
        canManage && r.status !== 'approved' ? (
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => {
                setEditing(r)
                setBaseline(r.baseline_date ?? '')
                setForecast(r.revised_forecast_date ?? '')
              }}
            >
              <Calendar size={12} className="mr-1" /> Dates
            </Button>
            {(r.status === 'yet_to_start' ||
              r.status === 'in_progress' ||
              r.status === 'rejected') && (
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  setSubmitting(r)
                  setEvidenceText(r.evidence_doc_ids.join(', '))
                }}
              >
                <Send size={12} className="mr-1" /> Submit
              </Button>
            )}
          </div>
        ) : (
          <span className="text-caption text-foreground-muted">—</span>
        ),
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="max-w-[260px]">
        <FormField label="Filter by tower">
          <Select
            aria-label="Filter by tower"
            options={towers.map((t) => t.name)}
            placeholder="All towers"
            value={selectedTower?.name ?? ''}
            onChange={(e) => {
              const found = towers.find((t) => t.name === e.target.value)
              onTowerChange(found?.id ?? '')
            }}
          />
        </FormField>
      </div>

      <DataTable
        columns={columns}
        rows={items}
        rowKey={(r) => r.id}
        emptyMessage="No unit-level milestones yet. Apply a template with unit construction or handover triggers."
      />

      {editing && (
        <Modal
          open
          title={`Dates · Unit ${editing.unit_number ?? ''} (${editing.name})`}
          onClose={() => setEditing(null)}
          footer={
            <>
              <Button onClick={() => setEditing(null)}>Cancel</Button>
              <Button variant="primary" disabled={busy} onClick={() => void saveDates()}>
                Save dates
              </Button>
            </>
          }
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Baseline date">
              <Input type="date" value={baseline} onChange={(e) => setBaseline(e.target.value)} />
            </FormField>
            <FormField label="Revised forecast date">
              <Input type="date" value={forecast} onChange={(e) => setForecast(e.target.value)} />
            </FormField>
          </div>
        </Modal>
      )}

      {submitting && (
        <Modal
          open
          title={`Submit Unit ${submitting.unit_number ?? ''} · ${submitting.name}`}
          onClose={() => setSubmitting(null)}
          footer={
            <>
              <Button onClick={() => setSubmitting(null)}>Cancel</Button>
              <Button variant="primary" disabled={busy} onClick={() => void handleSubmit()}>
                Submit
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <FormField label="Evidence document IDs (comma-separated)">
              <Input
                value={evidenceText}
                placeholder="unit-inspection-photo.jpg"
                onChange={(e) => setEvidenceText(e.target.value)}
              />
            </FormField>
            <FormField label="Inspection notes">
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
            </FormField>
          </div>
        </Modal>
      )}
    </div>
  )
}
