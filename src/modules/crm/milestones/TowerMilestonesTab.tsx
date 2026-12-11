import { useState } from 'react'
import { Calendar, Lock, Send } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  Modal,
  ProgressBar,
  Select,
  Textarea,
  useToast,
} from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import {
  type TowerMilestone,
  type TowerMilestoneReport,
  type TowerRef,
  submitTowerMilestone,
  triggerLabel,
  updateTowerDates,
} from './milestonesApi'

type Props = {
  projectId: string
  towers: TowerRef[]
  towerId: string
  onTowerChange: (towerId: string) => void
  report: TowerMilestoneReport | null
  onRefresh: () => void
}

const APPROVAL_TONE: Record<string, 'neutral' | 'warning' | 'success' | 'danger'> = {
  pending: 'neutral',
  submitted: 'warning',
  approved: 'success',
  rejected: 'danger',
}

export default function TowerMilestonesTab({
  projectId,
  towers,
  towerId,
  onTowerChange,
  report,
  onRefresh,
}: Props) {
  const canManage = useCan('inventory:manage')
  const toast = useToast()

  const [editingDates, setEditingDates] = useState<TowerMilestone | null>(null)
  const [baseline, setBaseline] = useState('')
  const [forecast, setForecast] = useState('')

  const [submitting, setSubmitting] = useState<TowerMilestone | null>(null)
  const [evidenceText, setEvidenceText] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)

  const selectedTower = towers.find((t) => t.id === towerId)

  const openDates = (m: TowerMilestone) => {
    setEditingDates(m)
    setBaseline(m.baseline_date ?? '')
    setForecast(m.revised_forecast_date ?? '')
  }

  const saveDates = async () => {
    if (!editingDates) return
    setBusy(true)
    try {
      await updateTowerDates(projectId, editingDates.id, {
        baseline_date: baseline || null,
        revised_forecast_date: forecast || null,
      })
      toast(`Updated baseline/forecast dates for "${editingDates.name}".`)
      setEditingDates(null)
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
      await submitTowerMilestone(projectId, submitting.id, {
        evidence_doc_ids: docs,
        notes: notes.trim() || undefined,
      })
      toast(`Submitted "${submitting.name}" to the Approvals Queue.`)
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

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="w-full max-w-[260px]">
          <FormField label="Tower">
            <Select
              aria-label="Tower"
              options={towers.map((t) => t.name)}
              value={selectedTower?.name ?? ''}
              onChange={(e) => {
                const t = towers.find((row) => row.name === e.target.value)
                if (t) onTowerChange(t.id)
              }}
            />
          </FormField>
        </div>
        {report && (
          <Card className="flex min-w-[260px] flex-1 flex-col gap-2">
            <div className="flex items-center justify-between text-caption text-foreground-muted">
              <span>Tower schedule completion</span>
              <span className="font-medium text-foreground-ink tabular-nums">
                {report.progress.completed}/{report.progress.total} ({report.progress.percent}%)
              </span>
            </div>
            <ProgressBar value={report.progress.percent} />
          </Card>
        )}
      </div>

      {!report || report.items.length === 0 ? (
        <EmptyState
          title="No tower milestones generated yet"
          description="Apply a milestone template to this tower from the Templates tab."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {report.items.map((m) => (
            <Card key={m.id} className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-caption text-foreground-muted">
                    {m.code ?? `#${m.seq}`}
                  </span>
                  <span className="text-subheading text-foreground-ink">{m.name}</span>
                  <Badge tone="neutral">{triggerLabel(m.trigger_type)}</Badge>
                  <Badge tone={APPROVAL_TONE[m.approval_status] ?? 'neutral'}>
                    {m.approval_status}
                  </Badge>
                  {m.approval_status === 'approved' && (
                    <span
                      title="Actual approved date is immutable"
                      className="inline-flex items-center gap-1 text-caption text-foreground-muted"
                    >
                      <Lock size={12} /> Locked
                    </span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-caption text-foreground-muted">
                  <span>Baseline: {m.baseline_date ? fmtDayYear(m.baseline_date) : '—'}</span>
                  <span>
                    Forecast: {m.revised_forecast_date ? fmtDayYear(m.revised_forecast_date) : '—'}
                  </span>
                  <span>
                    Actual: {m.actual_approved_date ? fmtDayYear(m.actual_approved_date) : '—'}
                  </span>
                </div>
                {m.rejection_reason && (
                  <p className="mt-1 text-caption text-danger">Rejected: {m.rejection_reason}</p>
                )}
              </div>

              {canManage && (
                <div className="flex shrink-0 items-center gap-2">
                  {m.approval_status !== 'approved' && (
                    <Button size="sm" onClick={() => openDates(m)}>
                      <Calendar size={13} className="mr-1" /> Edit dates
                    </Button>
                  )}
                  {(m.approval_status === 'pending' || m.approval_status === 'rejected') && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        setSubmitting(m)
                        setEvidenceText(m.evidence_doc_ids.join(', '))
                      }}
                    >
                      <Send size={13} className="mr-1" /> Submit for approval
                    </Button>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {editingDates && (
        <Modal
          open
          title={`Dates · ${editingDates.name}`}
          subtitle="Baseline and Revised Forecast remain editable until verified & approved."
          onClose={() => setEditingDates(null)}
          footer={
            <>
              <Button onClick={() => setEditingDates(null)}>Cancel</Button>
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
          title={`Submit "${submitting.name}"`}
          subtitle="Attach site engineer verification photos or certificate references."
          onClose={() => setSubmitting(null)}
          footer={
            <>
              <Button onClick={() => setSubmitting(null)}>Cancel</Button>
              <Button variant="primary" disabled={busy} onClick={() => void handleSubmit()}>
                Submit for verification
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <FormField label="Evidence document IDs (comma-separated)">
              <Input
                value={evidenceText}
                placeholder="slab-photo-01.jpg, engineer-cert.pdf"
                onChange={(e) => setEvidenceText(e.target.value)}
              />
            </FormField>
            <FormField label="Site notes">
              <Textarea
                value={notes}
                placeholder="Concrete cube test passed & shuttering verified"
                onChange={(e) => setNotes(e.target.value)}
              />
            </FormField>
          </div>
        </Modal>
      )}
    </div>
  )
}
