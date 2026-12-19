import { useEffect, useState } from 'react'
import { CalendarClock, Pencil, Plus, ShieldAlert, ShieldCheck } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  DataTable,
  EmptyState,
  FormField,
  Input,
  MenuItem,
  Modal,
  PageHeader,
  Tabs,
  Text,
  Textarea,
  useToast,
  type BadgeTone,
  type Column,
} from '@shared/components'
import type { ProjectDetail } from '@shared/projects/projectsApi'
import { fmtDayYear } from '@shared/utils/format'
import {
  capitalizeStatus,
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
import RowActionMenu from './RowActionMenu'
import SearchSelect, { type SearchOption } from './SearchSelect'
import { TableShimmer } from './TableShimmer'
import { loadEmployees, type EmployeeRow } from './api'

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

  const [tab, setTab] = useState<ShiftsTab>('shifts')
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
  const [editingShift, setEditingShift] = useState<Shift | null>(null)
  const [sName, setSName] = useState('')
  const [sStart, setSStart] = useState('08:00')
  const [sEnd, setSEnd] = useState('17:00')
  const [sBreak, setSBreak] = useState('60')
  const [sOtThreshold, setSOtThreshold] = useState('8.00')
  const [sNight, setSNight] = useState(false)

  const [rosterModal, setRosterModal] = useState(false)
  const [editingRoster, setEditingRoster] = useState<Roster | null>(null)
  const [rProject, setRProject] = useState('')
  const [rShift, setRShift] = useState('')
  const [rEmployee, setREmployee] = useState<EmployeeRow | null>(null)
  const [empQuery, setEmpQuery] = useState('')
  const [empMatches, setEmpMatches] = useState<EmployeeRow[]>([])
  const [rRole, setRRole] = useState('')
  const [rSupervisor, setRSupervisor] = useState('')
  const [rAlloc, setRAlloc] = useState('100')
  const [rFrom, setRFrom] = useState(todayIso)
  const [rTo, setRTo] = useState(todayIso)
  const [rNotes, setRNotes] = useState('')

  useEffect(() => {
    if (!rosterModal || editingRoster || !canManage) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      loadEmployees(
        { q: empQuery.trim(), status: 'active', department_id: '', worker_kind: '' },
        20,
        0,
      )
        .then((page) => {
          if (!cancelled) setEmpMatches(page.items)
        })
        .catch(() => {
          if (!cancelled) setEmpMatches([])
        })
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [rosterModal, editingRoster, canManage, empQuery])

  const employeeOptions: SearchOption[] = [
    ...(rEmployee && !empMatches.some((e) => e.id === rEmployee.id) ? [rEmployee] : []),
    ...empMatches,
  ].map((e) => ({
    value: e.id,
    label: e.full_name,
    badge: e.employee_code,
    hint: [e.designation, e.department_name].filter(Boolean).join(' · ') || undefined,
  }))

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

  const openNewShiftModal = () => {
    setEditingShift(null)
    setSName('')
    setSStart('08:00')
    setSEnd('17:00')
    setSBreak('60')
    setSOtThreshold('8.00')
    setSNight(false)
    setShiftModal(true)
  }

  const openEditShiftModal = (s: Shift) => {
    setEditingShift(s)
    setSName(s.name)
    setSStart(s.start_time)
    setSEnd(s.end_time)
    setSBreak(String(s.break_minutes))
    setSOtThreshold(String(s.overtime_threshold_hours))
    setSNight(s.is_night_shift)
    setShiftModal(true)
  }

  const openRosterModal = () => {
    setEditingRoster(null)
    setRProject(projectId || projects[0]?.id || '')
    setRShift(activeShifts[0]?.id ?? '')
    setREmployee(null)
    setEmpQuery('')
    setRRole('')
    setRSupervisor('')
    setRAlloc('100')
    setRFrom(todayIso())
    setRTo(todayIso())
    setRNotes('')
    setRosterModal(true)
  }

  const openEditRosterModal = (r: Roster) => {
    setEditingRoster(r)
    setRProject(r.project_id)
    setRShift(r.shift_id)
    setREmployee(null)
    setEmpQuery('')
    setRRole(r.role_title ?? '')
    setRSupervisor(r.supervisor_name ?? '')
    setRAlloc(String(r.allocation_pct ?? 100))
    setRFrom(r.start_date)
    setRTo(r.end_date)
    setRNotes(r.notes ?? '')
    setRosterModal(true)
  }

  const submitShift = async () => {
    setBusy(true)
    const payload = {
      name: sName.trim(),
      start_time: sStart,
      end_time: sEnd,
      break_minutes: Number(sBreak || '0'),
      overtime_threshold_hours: sOtThreshold || '8.00',
      is_night_shift: sNight,
    }
    try {
      if (editingShift) {
        await updateShift(editingShift.id, payload)
        toast('Shift template updated')
      } else {
        await createShift(payload)
        toast('Shift template created')
      }
      setShiftModal(false)
      setEditingShift(null)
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
      if (editingRoster) {
        await updateRoster(editingRoster.id, {
          project_id: rProject,
          shift_id: rShift,
          role_title: rRole || null,
          supervisor_name: rSupervisor || null,
          allocation_pct: Number(rAlloc || '100'),
          start_date: rFrom,
          end_date: rTo,
          notes: rNotes || null,
        })
        toast('Roster assignment updated')
      } else {
        if (!rEmployee) return
        await createRoster({
          project_id: rProject,
          shift_id: rShift,
          employee_id: rEmployee.id,
          employee_code: rEmployee.employee_code,
          employee_name: rEmployee.full_name,
          role_title: rRole || null,
          supervisor_name: rSupervisor || null,
          allocation_pct: Number(rAlloc || '100'),
          start_date: rFrom,
          end_date: rTo,
          notes: rNotes || null,
        })
        toast('Roster assignment created')
      }
      setRosterModal(false)
      setEditingRoster(null)
      setREmployee(null)
      setEmpQuery('')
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

  const shiftColumns: Column<Shift>[] = [
    {
      id: 'name',
      header: 'Shift',
      width: 190,
      render: (s) => <span className="font-medium text-foreground-ink">{s.name}</span>,
    },
    {
      id: 'timing',
      header: 'Timing',
      width: 140,
      render: (s) => `${s.start_time} – ${s.end_time}`,
    },
    {
      id: 'break',
      header: 'Break',
      width: 90,
      render: (s) => `${s.break_minutes} min`,
    },
    {
      id: 'ot',
      header: 'OT threshold',
      width: 115,
      render: (s) => `${s.overtime_threshold_hours} hrs`,
    },
    {
      id: 'type',
      header: 'Type',
      width: 110,
      render: (s) => (
        <Badge tone={s.is_night_shift ? 'info' : 'neutral'}>
          {s.is_night_shift ? 'Night shift' : 'Day shift'}
        </Badge>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      width: 100,
      render: (s) => (
        <Badge tone={s.status === 'active' ? 'success' : 'neutral'}>
          {capitalizeStatus(s.status)}
        </Badge>
      ),
    },
    ...(canManage
      ? [
          {
            id: 'actions',
            header: 'Actions',
            width: 72,
            render: (s: Shift) => (
              <RowActionMenu ariaLabel={`Actions for ${s.name}`}>
                {(close) => (
                  <>
                    <MenuItem
                      onClick={() => {
                        close()
                        openEditShiftModal(s)
                      }}
                    >
                      <Pencil size={14} aria-hidden="true" />
                      Edit
                    </MenuItem>
                    <MenuItem
                      onClick={() => {
                        close()
                        void toggleShiftStatus(s)
                      }}
                    >
                      {s.status === 'active' ? 'Deactivate' : 'Activate'}
                    </MenuItem>
                  </>
                )}
              </RowActionMenu>
            ),
          },
        ]
      : []),
  ]

  const rosterColumns: Column<Roster>[] = [
    {
      id: 'employee',
      header: 'Employee',
      width: 165,
      render: (r) => (
        <span>
          <span className="block font-medium text-foreground-ink">{r.employee_name}</span>
          <span className="block text-caption text-foreground-muted">{r.employee_code}</span>
        </span>
      ),
    },
    {
      id: 'site_shift',
      header: 'Site & shift',
      width: 185,
      render: (r) => {
        const shift = shiftById.get(r.shift_id)
        return (
          <span>
            <span className="block font-medium text-foreground-ink">
              {projectNames.get(r.project_id) ?? 'Site'}
            </span>
            <span className="block text-caption text-foreground-muted">
              {shift ? `${shift.name} (${shift.start_time}–${shift.end_time})` : 'Shift'}
            </span>
          </span>
        )
      },
    },
    {
      id: 'role',
      header: 'Role / supervisor',
      width: 160,
      render: (r) =>
        r.role_title || r.supervisor_name ? (
          <span>
            <span className="block">{r.role_title ? `Role: ${r.role_title}` : '—'}</span>
            {r.supervisor_name && (
              <span className="block text-caption text-foreground-muted">
                Sup: {r.supervisor_name}
              </span>
            )}
          </span>
        ) : (
          '—'
        ),
    },
    {
      id: 'alloc',
      header: 'Allocation',
      width: 90,
      render: (r) => `${r.allocation_pct ?? 100}% alloc`,
    },
    {
      id: 'dates',
      header: 'Dates',
      width: 175,
      render: (r) => `${fmtDayYear(r.start_date)} → ${fmtDayYear(r.end_date)}`,
    },
    {
      id: 'status',
      header: 'Status',
      width: 96,
      render: (r) => <Badge tone={ROSTER_TONE[r.status]}>{capitalizeStatus(r.status)}</Badge>,
    },
    ...(canManage
      ? [
          {
            id: 'actions',
            header: 'Actions',
            width: 72,
            render: (r: Roster) =>
              r.status === 'scheduled' || r.status === 'active' ? (
                <RowActionMenu ariaLabel={`Actions for ${r.employee_name} roster`}>
                  {(close) => (
                    <>
                      <MenuItem
                        onClick={() => {
                          close()
                          openEditRosterModal(r)
                        }}
                      >
                        <Pencil size={14} aria-hidden="true" />
                        Edit
                      </MenuItem>
                      {r.status === 'scheduled' && (
                        <MenuItem
                          onClick={() => {
                            close()
                            void setRosterStatus(r.id, 'active')
                          }}
                        >
                          Activate
                        </MenuItem>
                      )}
                      <MenuItem
                        onClick={() => {
                          close()
                          void setRosterStatus(r.id, 'completed')
                        }}
                      >
                        Complete
                      </MenuItem>
                      <MenuItem
                        danger
                        onClick={() => {
                          close()
                          void setRosterStatus(r.id, 'cancelled')
                        }}
                      >
                        Cancel
                      </MenuItem>
                    </>
                  )}
                </RowActionMenu>
              ) : (
                '—'
              ),
          },
        ]
      : []),
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Shifts & rosters"
        title="Shifts & rosters"
        hideTitle
        subtitle="Define site shift timings, break rules, and overlap-checked employee roster schedules."
        actions={
          <>
            {canManage && (
              <>
                <Button onClick={openNewShiftModal}>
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
            info: 'Active definitions',
          },
          { label: 'Total rosters', value: String(rosters.length), info: 'Site allocations' },
          {
            label: 'Active / scheduled',
            value: String(openRosters.length),
            info: 'Current shift plans',
          },
        ]}
      />

      <Tabs
        variant="line"
        label="Shifts and rosters sections"
        items={[
          { id: 'shifts', label: 'Shift templates' },
          { id: 'rosters', label: 'Site rosters' },
        ]}
        active={tab}
        onChange={(id) => setTab(id as ShiftsTab)}
      />

      {tab === 'rosters' && (
        <div className="flex justify-end">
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
      )}

      {error && (
        <Card role="alert" className="border-danger/40 bg-danger-soft/40">
          <Text variant="body" tone="danger">
            {error}
          </Text>
        </Card>
      )}

      {loading ? (
        <TableShimmer
          label="Loading shifts and rosters"
          rows={4}
          columns={
            tab === 'shifts'
              ? [
                  { id: 'name', header: 'Shift', width: 190 },
                  { id: 'timing', header: 'Timing', width: 140 },
                  { id: 'break', header: 'Break', width: 90 },
                  { id: 'ot', header: 'OT threshold', width: 115 },
                  { id: 'type', header: 'Type', width: 110, variant: 'pill' },
                  { id: 'status', header: 'Status', width: 100, variant: 'pill' },
                  ...(canManage
                    ? [{ id: 'actions', header: 'Actions', width: 72, variant: 'icon' as const }]
                    : []),
                ]
              : [
                  { id: 'employee', header: 'Employee', width: 165, variant: 'double' },
                  { id: 'site_shift', header: 'Site & shift', width: 185, variant: 'double' },
                  { id: 'role', header: 'Role / supervisor', width: 160, variant: 'double' },
                  { id: 'alloc', header: 'Allocation', width: 90 },
                  { id: 'dates', header: 'Dates', width: 175 },
                  { id: 'status', header: 'Status', width: 96, variant: 'pill' },
                  ...(canManage
                    ? [{ id: 'actions', header: 'Actions', width: 72, variant: 'icon' as const }]
                    : []),
                ]
          }
        />
      ) : tab === 'rosters' ? (
        rosters.length === 0 ? (
          <EmptyState
            icon={<CalendarClock size={28} />}
            title="No roster assignments yet"
            description="Create an active shift template and assign site workers to scheduled dates."
          />
        ) : (
          <Card padded={false}>
            <DataTable columns={rosterColumns} rows={rosters} rowKey={(r) => r.id} />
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
          <DataTable columns={shiftColumns} rows={shifts} rowKey={(s) => s.id} />
        </Card>
      )}

      <Modal
        open={shiftModal}
        onClose={() => {
          setShiftModal(false)
          setEditingShift(null)
        }}
        title={editingShift ? 'Edit shift template' : 'New shift template'}
        footer={
          <>
            <Button
              onClick={() => {
                setShiftModal(false)
                setEditingShift(null)
              }}
            >
              Cancel
            </Button>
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
        onClose={() => {
          setRosterModal(false)
          setEditingRoster(null)
        }}
        title={editingRoster ? 'Edit site roster' : 'Assign site roster'}
        footer={
          <>
            <Button
              onClick={() => {
                setRosterModal(false)
                setEditingRoster(null)
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={busy || !rProject || !rShift || (!editingRoster && !rEmployee)}
              onClick={() => void submitRoster()}
            >
              {editingRoster ? 'Save changes' : 'Create roster'}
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
          {editingRoster ? (
            <FormField label="Employee">
              <Input
                aria-label="Employee"
                value={`${editingRoster.employee_name} (${editingRoster.employee_code})`}
                disabled
                readOnly
              />
            </FormField>
          ) : (
            <FormField label="Employee" required>
              <SearchSelect
                ariaLabel="Roster employee"
                options={employeeOptions}
                value={rEmployee?.id ?? ''}
                placeholder="Search by employee name or code…"
                emptyText="No active employee matches"
                onQueryChange={setEmpQuery}
                onChange={(id) => {
                  const picked = empMatches.find((e) => e.id === id) ?? null
                  setREmployee(picked)
                }}
              />
            </FormField>
          )}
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
      {tab === 'rosters' && !loading && (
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
      )}
    </div>
  )
}
