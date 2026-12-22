import { useState } from 'react'
import { ClipboardCheck, Plus } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  Tabs,
  Text,
  useToast,
  type BadgeTone,
  type Column,
} from '@shared/components'
import { fmtDayYear, inr } from '@shared/utils/format'
import { listShifts } from './hrmsApi'
import { PanelShimmer } from './TableShimmer'
import { useRevision } from './helpers'
import OptionField from './OptionField'
import { Problem } from './ui'
import {
  generateMuster,
  getMuster,
  listAllocations,
  listMusters,
  listSiteAttendance,
  listWorkers,
  listWorkOrders,
  musterAction,
  recordSiteAttendance,
  returnMuster,
  type AttendanceState,
  type AttendanceStatus,
  type Muster,
  type MusterStatus,
  type SiteAttendance,
} from './workforceApi'

type Tab = 'attendance' | 'muster'

const todayIso = () => new Date().toISOString().slice(0, 10)

const STATE_TONE: Record<AttendanceState, BadgeTone> = {
  recorded: 'neutral',
  submitted: 'info',
  hr_verified: 'warning',
  locked: 'success',
}
const STATE_LABEL: Record<AttendanceState, string> = {
  recorded: 'Recorded',
  submitted: 'Submitted',
  hr_verified: 'HR verified',
  locked: 'Locked',
}
const MUSTER_TONE: Record<MusterStatus, BadgeTone> = {
  draft: 'neutral',
  submitted: 'info',
  hr_verified: 'warning',
  locked: 'success',
  returned: 'danger',
}
const MUSTER_LABEL: Record<MusterStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  hr_verified: 'HR verified',
  locked: 'Locked',
  returned: 'Returned',
}
const STATUS_LABEL: Record<AttendanceStatus, string> = {
  present: 'Present',
  absent: 'Absent',
  half_day: 'Half day',
}

/**
 * Daily attendance of contract workers and the muster rolls built from it. A site manager records
 * the day and generates and submits the roll; HR verifies, returns or locks it. Wages show only
 * to people who may see them (the server leaves the figures out for everyone else).
 */
/** `musterOnly` is the Site portal's Muster rolls page: its Daily attendance screens are separate there. */
export default function SiteAttendancePage({ musterOnly = false }: { musterOnly?: boolean }) {
  const canRecord = useCan('hrms:attendance_record')
  const canGenerate = useCan('hrms:muster_generate')
  const canVerify = useCan('hrms:muster_verify')
  const canLock = useCan('hrms:muster_lock')
  const canAudit = useCan('hrms:attendance_audit')
  const canMusterView = useCan('hrms:muster_view')
  const canAttend = !musterOnly && (canRecord || canAudit)
  const canMuster = canMusterView || canGenerate || canVerify || canLock
  const toast = useToast()
  const [rev, bump] = useRevision()
  const [tab, setTab] = useState<Tab>(canAttend ? 'attendance' : 'muster')
  const [date, setDate] = useState(todayIso)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const attendance = useAsync(
    `hrms:site:attendance:${date}:${rev}`,
    () => listSiteAttendance({ work_date: date }),
    // Attendance is marked all day, by others and by devices: always ask again.
    { enabled: canAttend, freshFor: 0 },
  )
  const musters = useAsync(`hrms:site:muster:${rev}`, () => listMusters(), { enabled: canMuster })
  const workers = useAsync('hrms:site:workers', () => listWorkers({ status: 'active' }), {
    enabled: canAttend || canGenerate,
  })
  const orders = useAsync('hrms:site:orders', () => listWorkOrders('active'), {
    enabled: canAttend || canGenerate,
  })
  const shifts = useAsync('hrms:site:shifts', () => listShifts('active'), {
    enabled: canAttend || canGenerate,
  })
  const allocations = useAsync('hrms:site:allocations', () => listAllocations(), {
    enabled: canRecord,
  })

  const workerRows = workers.data?.items ?? []
  const orderRows = orders.data?.items ?? []
  const shiftRows = shifts.data?.items ?? []
  const workerName = new Map(workerRows.map((w) => [w.id, `${w.worker_code} · ${w.full_name}`]))
  const orderNo = new Map(orderRows.map((o) => [o.id, o.work_order_no]))
  const shiftName = new Map(shiftRows.map((s) => [s.id, s.name]))
  const allocatedWorkerIds = new Set(
    (allocations.data?.items ?? []).filter((a) => a.status === 'active').map((a) => a.worker_id),
  )

  const run = async (work: () => Promise<unknown>, done: string, close?: () => void) => {
    setBusy(true)
    setProblem(null)
    try {
      await work()
      toast(done)
      close?.()
      bump()
    } catch (err) {
      setProblem(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  // Record attendance
  const [recOpen, setRecOpen] = useState(false)
  const [rWorker, setRWorker] = useState('')
  const [rShift, setRShift] = useState('')
  const [rStatus, setRStatus] = useState<AttendanceStatus>('present')
  const [rOvertime, setROvertime] = useState('0')

  // Generate muster
  const [genOpen, setGenOpen] = useState(false)
  const [gOrder, setGOrder] = useState('')
  const [gShift, setGShift] = useState('')
  const [gDate, setGDate] = useState(todayIso)

  // Detail and return
  const [detailId, setDetailId] = useState<string | null>(null)
  const detail = useAsync(
    `hrms:site:muster:${detailId ?? ''}:${rev}`,
    () => getMuster(detailId ?? ''),
    {
      enabled: detailId !== null,
    },
  )
  const [returning, setReturning] = useState<Muster | null>(null)
  const [reason, setReason] = useState('')

  const attendanceColumns: Column<SiteAttendance>[] = [
    { id: 'code', header: 'Ref', width: 110, render: (a) => a.attendance_code },
    { id: 'worker', header: 'Worker', render: (a) => workerName.get(a.worker_id) ?? '—' },
    { id: 'order', header: 'Work order', render: (a) => orderNo.get(a.work_order_id) ?? '—' },
    { id: 'shift', header: 'Shift', render: (a) => shiftName.get(a.shift_id) ?? '—' },
    { id: 'status', header: 'Status', render: (a) => STATUS_LABEL[a.status] },
    { id: 'days', header: 'Days', width: 70, render: (a) => Number(a.payable_days) },
    { id: 'ot', header: 'OT hrs', width: 80, render: (a) => Number(a.overtime_hours) },
    {
      id: 'wage',
      header: 'Wage',
      width: 110,
      render: (a) => (a.total_wage === null ? '—' : inr(Number(a.total_wage))),
    },
    {
      id: 'state',
      header: 'State',
      render: (a) => <Badge tone={STATE_TONE[a.state]}>{STATE_LABEL[a.state]}</Badge>,
    },
  ]

  const musterColumns: Column<Muster>[] = [
    { id: 'date', header: 'Date', render: (m) => fmtDayYear(m.work_date) },
    {
      id: 'order',
      header: 'Work order',
      render: (m) => (m.work_order_id ? (orderNo.get(m.work_order_id) ?? '—') : '—'),
    },
    {
      id: 'shift',
      header: 'Shift',
      render: (m) => (m.shift_id ? (shiftName.get(m.shift_id) ?? '—') : '—'),
    },
    {
      id: 'workers',
      header: 'Workers',
      width: 160,
      render: (m) =>
        `${m.present_count} present · ${m.absent_count} absent · ${m.half_day_count} half`,
    },
    { id: 'ot', header: 'OT hrs', width: 80, render: (m) => Number(m.total_overtime_hours) },
    {
      id: 'wage',
      header: 'Wages',
      width: 120,
      render: (m) => (m.total_wage === null ? '—' : inr(Number(m.total_wage))),
    },
    {
      id: 'status',
      header: 'Status',
      render: (m) => (
        <div className="flex flex-col gap-1">
          <Badge tone={MUSTER_TONE[m.status]}>{MUSTER_LABEL[m.status]}</Badge>
          {m.status === 'returned' && m.return_reason && (
            <Text variant="caption" tone="muted">
              {m.return_reason}
            </Text>
          )}
        </div>
      ),
    },
    {
      id: 'actions',
      header: '',
      width: 290,
      render: (m) => (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setDetailId(m.id)}>
            View
          </Button>
          {canGenerate && m.status === 'draft' && (
            <Button
              size="sm"
              variant="primary"
              disabled={busy}
              onClick={() => void run(() => musterAction(m.id, 'submit'), 'Muster roll submitted')}
            >
              Submit
            </Button>
          )}
          {canVerify && m.status === 'submitted' && (
            <>
              <Button
                size="sm"
                variant="primary"
                disabled={busy}
                onClick={() => void run(() => musterAction(m.id, 'verify'), 'Muster roll verified')}
              >
                Verify
              </Button>
              <Button
                size="sm"
                disabled={busy}
                onClick={() => {
                  setProblem(null)
                  setReason('')
                  setReturning(m)
                }}
              >
                Return
              </Button>
            </>
          )}
          {canLock && m.status === 'hr_verified' && (
            <Button
              size="sm"
              variant="primary"
              disabled={busy}
              onClick={() => void run(() => musterAction(m.id, 'lock'), 'Muster roll locked')}
            >
              Lock
            </Button>
          )}
        </div>
      ),
    },
  ]

  const attendanceRows = attendance.data?.items ?? []
  const musterRows = musters.data?.items ?? []
  const loadError = attendance.error ?? musters.error

  if (!canAttend && !canMuster) {
    return (
      <EmptyState
        icon={<ClipboardCheck size={28} />}
        title="You do not have access to site attendance"
        description="Ask an administrator for the site attendance or muster roll permission."
      />
    )
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Site attendance"
        hideTitle
        subtitle="Record the day for each contract worker, build the muster roll, and take it through HR verification."
        actions={
          <>
            {canRecord && (
              <Button
                variant="primary"
                disabled={workerRows.length === 0 || shiftRows.length === 0}
                onClick={() => {
                  setProblem(null)
                  setRWorker(workerRows.find((w) => allocatedWorkerIds.has(w.id))?.id ?? '')
                  setRShift(shiftRows[0]?.id ?? '')
                  setRStatus('present')
                  setROvertime('0')
                  setRecOpen(true)
                }}
              >
                <Plus size={15} className="mr-1.5" />
                Record attendance
              </Button>
            )}
            {canGenerate && (
              <Button
                disabled={orderRows.length === 0 || shiftRows.length === 0}
                onClick={() => {
                  setProblem(null)
                  setGOrder(orderRows[0]?.id ?? '')
                  setGShift(shiftRows[0]?.id ?? '')
                  setGDate(date)
                  setGenOpen(true)
                }}
              >
                <Plus size={15} className="mr-1.5" />
                Generate muster roll
              </Button>
            )}
          </>
        }
        kpis={[
          {
            label: 'Recorded on the day',
            value: String(attendanceRows.length),
            info: fmtDayYear(date),
          },
          {
            label: 'Awaiting HR',
            value: String(musterRows.filter((m) => m.status === 'submitted').length),
            info: 'Submitted rolls',
          },
          {
            label: 'Locked rolls',
            value: String(musterRows.filter((m) => m.status === 'locked').length),
            info: 'Ready to bill',
          },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          items={[
            ...(canAttend
              ? [{ id: 'attendance', label: 'Daily attendance', count: attendanceRows.length }]
              : []),
            ...(canMuster
              ? [{ id: 'muster', label: 'Muster rolls', count: musterRows.length }]
              : []),
          ]}
          active={tab}
          onChange={(id) => setTab(id as Tab)}
        />
        {tab === 'attendance' && (
          <div className="w-[170px]">
            <Input
              aria-label="Attendance date"
              type="date"
              value={date}
              max={todayIso()}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        )}
      </div>

      {loadError !== undefined && loadError !== null && (
        <Card role="alert" className="border-danger/40 bg-danger-soft/40">
          <Text variant="body" tone="danger">
            {errorMessage(loadError)}
          </Text>
        </Card>
      )}

      {tab === 'attendance' ? (
        attendanceRows.length === 0 ? (
          <EmptyState
            icon={<ClipboardCheck size={28} />}
            title="No attendance recorded for this day"
            description="Record each allocated worker's day. Rates come from the work order."
          />
        ) : (
          <Card padded={false}>
            <DataTable columns={attendanceColumns} rows={attendanceRows} rowKey={(a) => a.id} />
          </Card>
        )
      ) : musterRows.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck size={28} />}
          title="No muster rolls yet"
          description="Generate a muster roll from a day's recorded attendance."
        />
      ) : (
        <Card padded={false}>
          <DataTable columns={musterColumns} rows={musterRows} rowKey={(m) => m.id} />
        </Card>
      )}

      <Modal
        open={recOpen}
        onClose={() => setRecOpen(false)}
        title={`Record attendance · ${fmtDayYear(date)}`}
        footer={
          <>
            <Button onClick={() => setRecOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !rWorker || !rShift}
              onClick={() =>
                void run(
                  () =>
                    recordSiteAttendance({
                      worker_id: rWorker,
                      work_date: date,
                      shift_id: rShift,
                      status: rStatus,
                      overtime_hours: rStatus === 'absent' ? '0' : rOvertime || '0',
                    }),
                  'Attendance recorded',
                  () => setRecOpen(false),
                )
              }
            >
              Save
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {problem && <Problem>{problem}</Problem>}
          <FormField label="Worker" required>
            <OptionField
              aria-label="Attendance worker"
              value={rWorker}
              placeholder="Choose a worker"
              onChange={(e) => setRWorker(e.target.value)}
              options={workerRows
                .filter((w) => allocatedWorkerIds.has(w.id))
                .map((w) => ({ value: w.id, label: `${w.worker_code} · ${w.full_name}` }))}
            />
          </FormField>
          <FormField label="Shift" required>
            <OptionField
              aria-label="Attendance shift"
              value={rShift}
              onChange={(e) => setRShift(e.target.value)}
              options={shiftRows.map((s) => ({ value: s.id, label: s.name }))}
            />
          </FormField>
          <FormField label="Status" required>
            <OptionField
              aria-label="Attendance status"
              value={rStatus}
              onChange={(e) => setRStatus(e.target.value as AttendanceStatus)}
              options={[
                { value: 'present', label: 'Present' },
                { value: 'half_day', label: 'Half day' },
                { value: 'absent', label: 'Absent' },
              ]}
            />
          </FormField>
          {rStatus !== 'absent' && (
            <FormField label="Overtime hours">
              <Input
                aria-label="Overtime hours"
                inputMode="decimal"
                value={rOvertime}
                onChange={(e) => setROvertime(e.target.value)}
              />
            </FormField>
          )}
        </div>
      </Modal>

      <Modal
        open={genOpen}
        onClose={() => setGenOpen(false)}
        title="Generate muster roll"
        footer={
          <>
            <Button onClick={() => setGenOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !gOrder || !gShift}
              onClick={() =>
                void run(
                  () =>
                    generateMuster({ work_order_id: gOrder, work_date: gDate, shift_id: gShift }),
                  'Muster roll generated',
                  () => {
                    setGenOpen(false)
                    setTab('muster')
                  },
                )
              }
            >
              Generate
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {problem && <Problem>{problem}</Problem>}
          <FormField label="Work order" required>
            <OptionField
              aria-label="Muster work order"
              value={gOrder}
              onChange={(e) => setGOrder(e.target.value)}
              options={orderRows.map((o) => ({ value: o.id, label: o.work_order_no }))}
            />
          </FormField>
          <FormField label="Date" required>
            <Input
              aria-label="Muster date"
              type="date"
              value={gDate}
              max={todayIso()}
              onChange={(e) => setGDate(e.target.value)}
            />
          </FormField>
          <FormField label="Shift" required>
            <OptionField
              aria-label="Muster shift"
              value={gShift}
              onChange={(e) => setGShift(e.target.value)}
              options={shiftRows.map((s) => ({ value: s.id, label: s.name }))}
            />
          </FormField>
        </div>
      </Modal>

      <Modal
        open={detailId !== null}
        onClose={() => setDetailId(null)}
        title="Muster roll"
        footer={<Button onClick={() => setDetailId(null)}>Close</Button>}
      >
        {detail.data ? (
          <div className="flex flex-col gap-3">
            <Text variant="caption" tone="muted">
              {fmtDayYear(detail.data.work_date)} ·{' '}
              {detail.data.work_order_id ? (orderNo.get(detail.data.work_order_id) ?? '') : ''} ·{' '}
              {MUSTER_LABEL[detail.data.status]}
            </Text>
            <ul className="divide-y divide-line rounded-control border border-line">
              {(detail.data.lines ?? []).map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <div>
                    <Text variant="body">
                      {l.worker_code} · {l.worker_name}
                    </Text>
                    <Text variant="caption" tone="muted">
                      {l.trade_name ?? ''} · {STATUS_LABEL[l.status]} · OT{' '}
                      {Number(l.overtime_hours)} hrs
                    </Text>
                  </div>
                  <Text variant="body">
                    {l.total_amount === null ? '—' : inr(Number(l.total_amount))}
                  </Text>
                </li>
              ))}
            </ul>
            {detail.data.total_wage !== null && (
              <Text variant="cardTitle">Total {inr(Number(detail.data.total_wage))}</Text>
            )}
          </div>
        ) : (
          <PanelShimmer label="Loading muster details" lines={5} bordered={false} />
        )}
      </Modal>

      <Modal
        open={returning !== null}
        onClose={() => setReturning(null)}
        title="Return muster roll"
        footer={
          <>
            <Button onClick={() => setReturning(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || reason.trim().length < 3}
              onClick={() =>
                returning &&
                void run(
                  () => returnMuster(returning.id, reason.trim()),
                  'Muster roll returned to the site',
                  () => setReturning(null),
                )
              }
            >
              Return to site
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {problem && <Problem>{problem}</Problem>}
          <FormField label="Reason" required>
            <Input
              aria-label="Return reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>
    </div>
  )
}
