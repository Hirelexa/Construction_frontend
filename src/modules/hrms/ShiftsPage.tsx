import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CalendarClock, Plus, ShieldAlert, ShieldCheck } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  Tabs,
  Text,
  Textarea,
  useToast,
  type BadgeTone,
} from '@shared/components'
import type { ProjectDetail } from '@shared/projects/projectsApi'
import { fmtDayYear } from '@shared/utils/format'
import {
  createRoster,
  createShift,
  listGhostSignals,
  listRosters,
  listShifts,
  updateRoster,
  updateShift,
  type GhostSignal,
  type Roster,
  type RosterStatus,
  type Shift,
} from './hrmsApi'
import OptionField from './OptionField'

type ShiftsTab = 'rosters' | 'shifts'

const ROSTER_TONE: Record<RosterStatus, BadgeTone> = {
  scheduled: 'info',
  active: 'success',
  completed: 'neutral',
  cancelled: 'danger',
}

const todayIso = () => new Date().toISOString().slice(0, 10)

export default function ShiftsPage({
  projects,
  projectId,
  onProjectChange,
}: {
  projects: readonly ProjectDetail[]
  projectId: string
  onProjectChange: (nextId: string) => void
}) {
  const canView = useCan('hrms:view')
  const canManage = useCan('hrms:shifts')
  const toast = useToast()

  const [tab, setTab] = useState<ShiftsTab>('rosters')
  const [shifts, setShifts] = useState<Shift[]>([])
  const [rosters, setRosters] = useState<Roster[]>([])
  const [signals, setSignals] = useState<GhostSignal[]>([])
  const [advisoryNote, setAdvisoryNote] = useState(
    'Ghost-labor verification signals are advisory — they require human investigation, never automatic action.',
  )
  const [rev, setRev] = useState(0)
  const loadKey = `${projectId}:${rev}`
  const [settledKey, setSettledKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [shiftModal, setShiftModal] = useState(false)
  const [sName, setSName] = useState('')
  const [sStart, setSStart] = useState('08:00')
  const [sEnd, setSEnd] = useState('17:00')
  const [sBreak, setSBreak] = useState('60')
  const [sOtThreshold, setSOtThreshold] = useState('8.00')
  const [sNight, setSNight] = useState(false)

  const [rosterModal, setRosterModal] = useState(false)
  const [rProject, setRProject] = useState('')
  const [rShift, setRShift] = useState('')
  const [rCode, setRCode] = useState('')
  const [rEmpName, setREmpName] = useState('')
  const [rRole, setRRole] = useState('')
  const [rSupervisor, setRSupervisor] = useState('')
  const [rAlloc, setRAlloc] = useState('100')
  const [rFrom, setRFrom] = useState(todayIso)
  const [rTo, setRTo] = useState(todayIso)
  const [rNotes, setRNotes] = useState('')

  useEffect(() => {
    if (!canView) return
    let cancelled = false
    const filterProject = projectId || undefined
    Promise.all([
      listShifts(),
      listRosters(filterProject),
      listGhostSignals(filterProject).catch(() => ({
        items: [] as GhostSignal[],
        advisory_note:
          'Ghost-labor verification signals are advisory — they require human investigation, never automatic action.',
      })),
    ])
      .then(([sRes, rRes, gRes]) => {
        if (cancelled) return
        setShifts(sRes.items)
        setRosters(rRes.items)
        setSignals(gRes.items)
        setAdvisoryNote(gRes.advisory_note)
        setError(null)
        setSettledKey(loadKey)
      })
      .catch((err) => {
        if (cancelled) return
        setError(errorMessage(err))
        setSettledKey(loadKey)
      })
    return () => {
      cancelled = true
    }
  }, [canView, projectId, loadKey])

  const loading = canView && settledKey !== loadKey
  const reload = () => setRev((n) => n + 1)

  if (!canView) {
    return (
      <EmptyState
        icon={<CalendarClock size={28} />}
        title="You do not have access to shifts & rosters"
        description="Ask an administrator for the View HRMS permission."
      />
    )
  }

  const projectNames = new Map(projects.map((p) => [p.id, p.name]))
  const shiftById = new Map(shifts.map((s) => [s.id, s]))
  const activeShifts = shifts.filter((s) => s.status === 'active')
  const openRosters = rosters.filter((r) => r.status === 'scheduled' || r.status === 'active')

  const openRosterModal = () => {
    setRProject(projectId || projects[0]?.id || '')
    setRShift(activeShifts[0]?.id ?? '')
    setRosterModal(true)
  }

  const submitShift = async () => {
    setBusy(true)
    try {
      await createShift({
        name: sName,
        start_time: sStart,
        end_time: sEnd,
        break_minutes: Number(sBreak || '0'),
        overtime_threshold_hours: sOtThreshold || '8.00',
        is_night_shift: sNight,
      })
      toast('Shift template created')
      setShiftModal(false)
      setSName('')
      setSNight(false)
      reload()
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const submitRoster = async () => {
    setBusy(true)
    try {
      await createRoster({
        project_id: rProject,
        shift_id: rShift,
        employee_code: rCode,
        employee_name: rEmpName,
        role_title: rRole || null,
        supervisor_name: rSupervisor || null,
        allocation_pct: Number(rAlloc || '100'),
        start_date: rFrom,
        end_date: rTo,
        notes: rNotes || null,
      })
      toast('Roster assignment created')
      setRosterModal(false)
      setRCode('')
      setREmpName('')
      setRRole('')
      setRSupervisor('')
      setRAlloc('100')
      setRNotes('')
      reload()
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const setRosterStatus = async (id: string, status: RosterStatus) => {
    try {
      await updateRoster(id, { status })
      toast(`Roster marked ${status}`)
      reload()
    } catch (err) {
      toast(errorMessage(err))
    }
  }

  const toggleShiftStatus = async (s: Shift) => {
    const next = s.status === 'active' ? 'inactive' : 'active'
    try {
      await updateShift(s.id, { status: next })
      toast(`Shift marked ${next}`)
      reload()
    } catch (err) {
      toast(errorMessage(err))
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="HRMS · Shifts & rosters"
        title="Shifts & rosters"
        hideTitle
        subtitle="Define site shift timings, break rules, and overlap-checked employee roster schedules."
        actions={
          <>
            <Link to="/hrms">
              <Button>
                <ArrowLeft size={15} className="mr-1.5" />
                HRMS overview
              </Button>
            </Link>
            {canManage && (
              <>
                <Button onClick={() => setShiftModal(true)}>
                  <Plus size={15} className="mr-1.5" />
                  New shift
                </Button>
                <Button
                  variant="primary"
                  disabled={activeShifts.length === 0 || projects.length === 0}
                  onClick={openRosterModal}
                >
                  <Plus size={15} className="mr-1.5" />
                  Assign roster
                </Button>
              </>
            )}
          </>
        }
        kpis={[
          {
            label: 'Shift templates',
            value: String(activeShifts.length),
            note: 'Active definitions',
          },
          { label: 'Total rosters', value: String(rosters.length), note: 'Site allocations' },
          {
            label: 'Active / scheduled',
            value: String(openRosters.length),
            note: 'Current shift plans',
          },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          items={[
            { id: 'rosters', label: 'Site rosters', count: rosters.length },
            { id: 'shifts', label: 'Shift templates', count: shifts.length },
          ]}
          active={tab}
          onChange={(id) => setTab(id as ShiftsTab)}
        />
        <div className="w-[220px]">
          <OptionField
            aria-label="Filter by site"
            value={projectId}
            placeholder="All sites"
            onChange={(e) => onProjectChange(e.target.value)}
            options={projects.map((p) => ({ value: p.id, label: p.name }))}
          />
        </div>
      </div>

      {error && (
        <Card role="alert" className="border-danger/40 bg-danger-soft/40">
          <Text variant="body" tone="danger">
            {error}
          </Text>
        </Card>
      )}

      {loading ? (
        <Card>
          <Text variant="body" tone="muted">
            Loading shifts and rosters…
          </Text>
        </Card>
      ) : tab === 'rosters' ? (
        rosters.length === 0 ? (
          <EmptyState
            icon={<CalendarClock size={28} />}
            title="No roster assignments yet"
            description="Create an active shift template and assign site workers to scheduled dates."
          />
        ) : (
          <Card padded={false}>
            <ul className="divide-y divide-line">
              {rosters.map((r) => {
                const shift = shiftById.get(r.shift_id)
                return (
                  <li
                    key={r.id}
                    className="flex flex-col justify-between gap-3 p-card sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Text variant="cardTitle">{r.employee_name}</Text>
                        <Badge tone="neutral">{r.employee_code}</Badge>
                        <Badge tone="info">{r.allocation_pct ?? 100}% alloc</Badge>
                        <Badge tone={ROSTER_TONE[r.status]}>{r.status}</Badge>
                      </div>
                      <Text variant="caption" tone="muted">
                        {projectNames.get(r.project_id) ?? 'Site'} ·{' '}
                        {shift ? `${shift.name} (${shift.start_time}–${shift.end_time})` : 'Shift'}
                        {r.role_title ? ` · Role: ${r.role_title}` : ''}
                        {r.supervisor_name ? ` · Sup: ${r.supervisor_name}` : ''} ·{' '}
                        {fmtDayYear(r.start_date)} → {fmtDayYear(r.end_date)}
                        {r.notes ? ` · ${r.notes}` : ''}
                      </Text>
                    </div>
                    {canManage && (r.status === 'scheduled' || r.status === 'active') && (
                      <div className="flex shrink-0 gap-2">
                        {r.status === 'scheduled' && (
                          <Button size="sm" onClick={() => void setRosterStatus(r.id, 'active')}>
                            Activate
                          </Button>
                        )}
                        <Button size="sm" onClick={() => void setRosterStatus(r.id, 'completed')}>
                          Complete
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => void setRosterStatus(r.id, 'cancelled')}
                        >
                          Cancel
                        </Button>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          </Card>
        )
      ) : shifts.length === 0 ? (
        <EmptyState
          icon={<CalendarClock size={28} />}
          title="No shift templates yet"
          description="Create day, night, or split shift definitions with break durations and OT thresholds."
        />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {shifts.map((s) => (
              <li
                key={s.id}
                className="flex flex-col justify-between gap-3 p-card sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Text variant="cardTitle">{s.name}</Text>
                    {s.is_night_shift && <Badge tone="info">Night shift</Badge>}
                    <Badge tone={s.status === 'active' ? 'success' : 'neutral'}>{s.status}</Badge>
                  </div>
                  <Text variant="caption" tone="muted">
                    {s.start_time} – {s.end_time} · Break {s.break_minutes}m · OT after{' '}
                    {s.overtime_threshold_hours} hrs
                  </Text>
                </div>
                {canManage && (
                  <Button size="sm" onClick={() => void toggleShiftStatus(s)}>
                    {s.status === 'active' ? 'Deactivate' : 'Activate'}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Modal
        open={shiftModal}
        onClose={() => setShiftModal(false)}
        title="New shift template"
        footer={
          <>
            <Button onClick={() => setShiftModal(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !sName.trim()}
              onClick={() => void submitShift()}
            >
              Save shift
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <FormField label="Shift name" required>
            <Input
              aria-label="Shift name"
              placeholder="e.g. Day Shift A"
              value={sName}
              onChange={(e) => setSName(e.target.value)}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Start time (HH:MM)" required>
              <Input
                aria-label="Start time"
                type="time"
                value={sStart}
                onChange={(e) => setSStart(e.target.value)}
              />
            </FormField>
            <FormField label="End time (HH:MM)" required>
              <Input
                aria-label="End time"
                type="time"
                value={sEnd}
                onChange={(e) => setSEnd(e.target.value)}
              />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Break minutes">
              <Input
                aria-label="Break minutes"
                type="number"
                value={sBreak}
                onChange={(e) => setSBreak(e.target.value)}
              />
            </FormField>
            <FormField label="OT threshold (hrs)">
              <Input
                aria-label="OT threshold"
                value={sOtThreshold}
                onChange={(e) => setSOtThreshold(e.target.value)}
              />
            </FormField>
          </div>
          <Checkbox
            label="Night shift differential"
            checked={sNight}
            onChange={(e) => setSNight(e.target.checked)}
          />
        </div>
      </Modal>

      <Modal
        open={rosterModal}
        onClose={() => setRosterModal(false)}
        title="Assign site roster"
        footer={
          <>
            <Button onClick={() => setRosterModal(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !rProject || !rShift || !rCode.trim() || !rEmpName.trim()}
              onClick={() => void submitRoster()}
            >
              Create roster
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <FormField label="Project site" required>
            <OptionField
              aria-label="Roster project"
              value={rProject}
              onChange={(e) => setRProject(e.target.value)}
              options={projects.map((p) => ({ value: p.id, label: p.name }))}
            />
          </FormField>
          <FormField label="Shift template" required>
            <OptionField
              aria-label="Roster shift"
              value={rShift}
              onChange={(e) => setRShift(e.target.value)}
              options={activeShifts.map((s) => ({
                value: s.id,
                label: `${s.name} (${s.start_time}–${s.end_time})`,
              }))}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Employee code" required>
              <Input
                aria-label="Employee code"
                placeholder="e.g. EMP-101"
                value={rCode}
                onChange={(e) => setRCode(e.target.value)}
              />
            </FormField>
            <FormField label="Employee name" required>
              <Input
                aria-label="Employee name"
                placeholder="Full name"
                value={rEmpName}
                onChange={(e) => setREmpName(e.target.value)}
              />
            </FormField>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <FormField label="Site role">
              <Input
                aria-label="Site role"
                placeholder="e.g. Structural Lead"
                value={rRole}
                onChange={(e) => setRRole(e.target.value)}
              />
            </FormField>
            <FormField label="Supervisor">
              <Input
                aria-label="Supervisor"
                placeholder="Supervisor name"
                value={rSupervisor}
                onChange={(e) => setRSupervisor(e.target.value)}
              />
            </FormField>
            <FormField label="Allocation (%)">
              <Input
                aria-label="Allocation pct"
                type="number"
                min={1}
                max={100}
                value={rAlloc}
                onChange={(e) => setRAlloc(e.target.value)}
              />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Start date" required>
              <Input
                aria-label="Roster start date"
                type="date"
                value={rFrom}
                onChange={(e) => setRFrom(e.target.value)}
              />
            </FormField>
            <FormField label="End date" required>
              <Input
                aria-label="Roster end date"
                type="date"
                value={rTo}
                onChange={(e) => setRTo(e.target.value)}
              />
            </FormField>
          </div>
          <FormField label="Notes">
            <Textarea
              aria-label="Roster notes"
              value={rNotes}
              onChange={(e) => setRNotes(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert size={16} className="text-warning" aria-hidden="true" />
            <Text variant="cardTitle">Ghost-labor Verification</Text>
            <Badge tone="warning">Advisory</Badge>
          </div>
          <Text variant="caption" tone="muted">
            {signals.length} signal(s) flagged
          </Text>
        </div>
        <Text variant="caption" tone="muted" className="mt-1">
          {advisoryNote}
        </Text>
        {signals.length === 0 ? (
          <div className="mt-4 flex flex-col items-center justify-center rounded-control border border-dashed border-line py-5 text-center">
            <ShieldCheck size={20} className="text-success" aria-hidden="true" />
            <Text variant="body" className="mt-1.5 font-medium">
              No verification anomalies detected
            </Text>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {signals.map((s) => (
              <li
                key={`${s.signal_type}:${s.employee_code}`}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div>
                  <Text variant="subheading">
                    {s.employee_name} ({s.employee_code})
                  </Text>
                  <Text variant="caption" tone="muted">
                    {s.detail}
                  </Text>
                </div>
                <Badge tone="warning">{s.signal_type.replace('_', ' ')}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
