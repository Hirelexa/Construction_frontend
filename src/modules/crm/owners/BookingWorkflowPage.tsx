import { useEffect, useState } from 'react'
import { CheckCircle2, FileCheck2, KeyRound } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { authedFetch } from '@shared/auth/authedFetch'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  PageHeader,
  useToast,
} from '@shared/components'
import { listBookings } from './api'

type WorkflowState = {
  booking_id: string
  workflow_step: string
  step_index: number
  total_steps: number
  booking_approval_status: string
  aos_document_number: string | null
  aos_registered_at: string | null
  sale_deed_number: string | null
  sale_deed_registered_at: string | null
  handover_completed_at: string | null
  handover_checklist: Record<string, boolean>
}

const STEPS = [
  ['temp_reserve', '1. Temp Reserve'],
  ['unit_blocked', '2. Unit Blocked'],
  ['cost_sheet_frozen', '3. Cost Sheet Frozen'],
  ['applicant_kyc', '4. Applicant KYC'],
  ['token_payment', '5. Token Payment'],
  ['finance_verification', '6. Finance Verification'],
  ['booking_approval', '7. Booking Approval'],
  ['booking_confirmed', '8. Booking Confirmed'],
  ['aos_registration', '9. AOS Registration'],
  ['sale_deed', '10. Sale Deed'],
  ['key_handover', '11. Key Handover'],
] as const

const DEFAULT_CHECKLIST_KEYS = [
  'all_dues_cleared',
  'snag_list_signed_off',
  'keys_handed_over',
  'possession_letter_signed',
] as const

export default function BookingWorkflowPage({ projectId }: { projectId: string }) {
  const canEdit = useCan('owners:edit')
  const toast = useToast()

  const [bookings, setBookings] = useState<{ id: string; label: string }[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [workflow, setWorkflow] = useState<WorkflowState | null>(null)
  const [aosNo, setAosNo] = useState('')
  const [deedNo, setDeedNo] = useState('')
  const [checklist, setChecklist] = useState<Record<string, boolean>>({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void listBookings(projectId, {}, null, 50).then((res) => {
      const picks = res.items.map((b) => ({
        id: b.id,
        label: `#${b.booking_number} · ${b.unit.number} (${b.buyer_name})`,
      }))
      setBookings(picks)
      if (picks[0]) setSelectedId((prev) => prev || picks[0].id)
    })
  }, [projectId])

  useEffect(() => {
    if (!selectedId) return
    let active = true
    authedFetch<WorkflowState>(`/projects/${projectId}/bookings/${selectedId}/workflow`)
      .then((wf) => {
        if (!active) return
        setWorkflow(wf)
        setAosNo(wf.aos_document_number ?? '')
        setDeedNo(wf.sale_deed_number ?? '')
        const merged: Record<string, boolean> = {}
        for (const k of DEFAULT_CHECKLIST_KEYS) {
          merged[k] = Boolean(wf.handover_checklist?.[k])
        }
        setChecklist(merged)
      })
      .catch((e) => {
        if (active) toast(errorMessage(e))
      })
    return () => {
      active = false
    }
  }, [projectId, selectedId, toast])

  const advance = async (approve?: boolean) => {
    if (!selectedId) return
    setBusy(true)
    try {
      const wf = await authedFetch<WorkflowState>(
        `/projects/${projectId}/bookings/${selectedId}/advance-step`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(approve !== undefined ? { approve_booking: approve } : {}),
        },
      )
      setWorkflow(wf)
      toast(`Moved to step ${wf.step_index} of ${wf.total_steps}.`)
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const saveRegistration = async (completeHandover = false) => {
    if (!selectedId) return
    setBusy(true)
    try {
      const wf = await authedFetch<WorkflowState>(
        `/projects/${projectId}/bookings/${selectedId}/registration-handover`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            aos_document_number: aosNo.trim() || null,
            aos_registered: Boolean(aosNo.trim()),
            sale_deed_number: deedNo.trim() || null,
            sale_deed_registered: Boolean(deedNo.trim()),
            handover_checklist: checklist,
            complete_handover: completeHandover,
          }),
        },
      )
      setWorkflow(wf)
      toast(
        completeHandover
          ? 'Key Handover completed and unit marked Sold.'
          : 'Registration & handover checklist saved.',
      )
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Post-Sales CRM"
        title="11-Step Booking Lifecycle & Key Handover"
        subtitle="Track gated booking approvals, Agreement for Sale (AOS), Sale Deed, and final possession handover."
        actions={
          <select
            aria-label="Select booking"
            className="h-[38px] rounded-control border border-line-input bg-surface px-3 text-input outline-none focus:border-brand"
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
          >
            {bookings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
        }
      />

      {!bookings.length ? (
        <EmptyState
          title="No bookings yet"
          description="Create a booking first to manage its 11-step approval, registration, and handover."
        />
      ) : (
        workflow && (
          <>
            <Card>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-subheading text-foreground-ink">
                    Step {workflow.step_index} of {workflow.total_steps}
                  </span>
                  <Badge
                    tone={workflow.booking_approval_status === 'approved' ? 'success' : 'warning'}
                  >
                    Approval: {workflow.booking_approval_status}
                  </Badge>
                </div>
                {canEdit && (
                  <div className="flex gap-2">
                    {workflow.booking_approval_status !== 'approved' && (
                      <Button disabled={busy} onClick={() => void advance(true)}>
                        Approve booking
                      </Button>
                    )}
                    <Button variant="primary" disabled={busy} onClick={() => void advance()}>
                      Advance to next step
                    </Button>
                  </div>
                )}
              </div>

              <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {STEPS.map(([key, label], idx) => {
                  const done = idx + 1 < workflow.step_index
                  const current = idx + 1 === workflow.step_index
                  return (
                    <div
                      key={key}
                      className={`flex items-center gap-2 rounded-control border px-3 py-2 text-caption ${
                        current
                          ? 'border-brand bg-pale font-semibold text-brand'
                          : done
                            ? 'border-line bg-surface text-foreground-ink'
                            : 'border-line/60 bg-canvas text-foreground-muted'
                      }`}
                    >
                      <CheckCircle2
                        size={14}
                        className={done || current ? 'text-brand' : 'text-foreground-muted'}
                      />
                      <span>{label}</span>
                    </div>
                  )
                })}
              </div>
            </Card>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <div className="mb-3 flex items-center gap-2 text-subheading text-foreground-ink">
                  <FileCheck2 size={18} />
                  <span>AOS &amp; Sale Deed Registration</span>
                </div>
                <div className="flex flex-col gap-3">
                  <FormField label="AOS Document Number">
                    <Input
                      placeholder="e.g. AOS/2026/BLR-0142"
                      value={aosNo}
                      onChange={(e) => setAosNo(e.target.value)}
                    />
                  </FormField>
                  <FormField label="Sale Deed Number">
                    <Input
                      placeholder="e.g. SD/2026/REG-889"
                      value={deedNo}
                      onChange={(e) => setDeedNo(e.target.value)}
                    />
                  </FormField>
                  {canEdit && (
                    <Button disabled={busy} onClick={() => void saveRegistration(false)}>
                      Save registration numbers
                    </Button>
                  )}
                </div>
              </Card>

              <Card>
                <div className="mb-3 flex items-center gap-2 text-subheading text-foreground-ink">
                  <KeyRound size={18} />
                  <span>Key Handover Checklist</span>
                </div>
                <div className="flex flex-col gap-2">
                  {DEFAULT_CHECKLIST_KEYS.map((key) => (
                    <label
                      key={key}
                      className="flex cursor-pointer items-center gap-2 rounded-control border border-line px-3 py-2 text-body"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(checklist[key])}
                        onChange={(e) =>
                          setChecklist((prev) => ({ ...prev, [key]: e.target.checked }))
                        }
                      />
                      <span className="capitalize">{key.replaceAll('_', ' ')}</span>
                    </label>
                  ))}
                  {canEdit && (
                    <div className="pt-2">
                      <Button
                        variant="primary"
                        disabled={busy || Boolean(workflow.handover_completed_at)}
                        onClick={() => void saveRegistration(true)}
                      >
                        {workflow.handover_completed_at
                          ? 'Handover completed (Unit Sold)'
                          : 'Complete key handover'}
                      </Button>
                    </div>
                  )}
                </div>
              </Card>
            </div>
          </>
        )
      )}
    </div>
  )
}
