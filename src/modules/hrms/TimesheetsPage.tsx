import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Clock, Plus } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useCan, useCanAny } from '@shared/auth/useCan'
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
  Text,
  Textarea,
  useToast,
  type BadgeTone,
} from '@shared/components'
import type { ProjectDetail } from '@shared/projects/projectsApi'
import { fmtDayYear } from '@shared/utils/format'
import {
  createTimesheet,
  listTimesheets,
  updateTimesheetStatus,
  type Timesheet,
  type TimesheetStatus,
} from './hrmsApi'
import OptionField from './OptionField'
import { TeamScopeNote } from './ui'

const TS_TONE: Record<TimesheetStatus, BadgeTone> = {
  draft: 'neutral',
  submitted: 'warning',
  approved: 'success',
  rejected: 'danger',
}

const todayIso = () => new Date().toISOString().slice(0, 10)

export default function TimesheetsPage({
  projects,
  projectId,
  onProjectChange,
}: {
  projects: readonly ProjectDetail[]
  projectId: string
  onProjectChange: (nextId: string) => void
}) {
  // hrms:view sees every timesheet, hrms:team only their reports' (the server narrows them).
  const canView = useCanAny('hrms:view', 'hrms:team')
  const canManage = useCan('hrms:shifts')
  const toast = useToast()

  const [statusFilter, setStatusFilter] = useState('')
  const [timesheets, setTimesheets] = useState<Timesheet[]>([])
  const [rev, setRev] = useState(0)
  const loadKey = `${projectId}:${statusFilter}:${rev}`
  const [settledKey, setSettledKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [modal, setModal] = useState(false)
  const [tProject, setTProject] = useState('')
  const [tCode, setTCode] = useState('')
  const [tEmpName, setTEmpName] = useState('')
  const [tDate, setTDate] = useState(todayIso)
  const [tTask, setTTask] = useState('Structural concrete')
  const [tRegular, setTRegular] = useState('8.00')
  const [tOt, setTOt] = useState('0.00')
  const [tNotes, setTNotes] = useState('')
  const [tSubmit, setTSubmit] = useState(true)

  useEffect(() => {
    if (!canView) return
    let cancelled = false
    listTimesheets(
      projectId || undefined,
      (statusFilter || undefined) as TimesheetStatus | undefined,
    )
      .then((res) => {
        if (cancelled) return
        setTimesheets(res.items)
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
  }, [canView, projectId, statusFilter, loadKey])

  const loading = canView && settledKey !== loadKey
  const reload = () => setRev((n) => n + 1)

  if (!canView) {
    return (
      <EmptyState
        icon={<Clock size={28} />}
        title="You do not have access to timesheets"
        description="Ask an org admin for an HRMS role that includes timesheets."
      />
    )
  }

  const projectNames = new Map(projects.map((p) => [p.id, p.name]))
  const pendingCount = timesheets.filter((t) => t.status === 'submitted').length
  const approvedOvertime = timesheets
    .filter((t) => t.status === 'approved')
    .reduce((acc, t) => acc + Number(t.overtime_hours), 0)

  const openModal = () => {
    setTProject(projectId || projects[0]?.id || '')
    setModal(true)
  }

  const submitEntry = async () => {
    setBusy(true)
    try {
      await createTimesheet({
        project_id: tProject,
        employee_code: tCode,
        employee_name: tEmpName,
        work_date: tDate,
        task_category: tTask,
        regular_hours: tRegular || '0',
        overtime_hours: tOt || '0',
        notes: tNotes || null,
        submit: tSubmit,
      })
      toast('Timesheet recorded')
      setModal(false)
      setTCode('')
      setTEmpName('')
      setTNotes('')
      reload()
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const setStatus = async (id: string, status: 'submitted' | 'approved' | 'rejected') => {
    try {
      await updateTimesheetStatus(id, { status })
      toast(`Timesheet marked ${status}`)
      reload()
    } catch (err) {
      toast(errorMessage(err))
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="HRMS · Timesheets"
        title="Timesheets"
        hideTitle
        subtitle="Track daily site hours by task category and feed approved overtime into monthly payroll."
        actions={
          <>
            <Link to="/hrms">
              <Button>
                <ArrowLeft size={15} className="mr-1.5" />
                HRMS overview
              </Button>
            </Link>
            {canManage && (
              <Button variant="primary" disabled={projects.length === 0} onClick={openModal}>
                <Plus size={15} className="mr-1.5" />
                Log timesheet
              </Button>
            )}
          </>
        }
        kpis={[
          { label: 'Entries logged', value: String(timesheets.length), note: 'Daily site logs' },
          { label: 'Pending approval', value: String(pendingCount), note: 'Submitted for review' },
          {
            label: 'Approved OT hrs',
            value: approvedOvertime.toFixed(2),
            note: 'Eligible for payroll run',
          },
        ]}
      />

      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="w-[180px]">
          <OptionField
            aria-label="Filter timesheet status"
            value={statusFilter}
            placeholder="All statuses"
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'draft', label: 'Draft' },
              { value: 'submitted', label: 'Submitted' },
              { value: 'approved', label: 'Approved' },
              { value: 'rejected', label: 'Rejected' },
            ]}
          />
        </div>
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

      <TeamScopeNote />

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
            Loading timesheets…
          </Text>
        </Card>
      ) : timesheets.length === 0 ? (
        <EmptyState
          icon={<Clock size={28} />}
          title="No timesheets logged yet"
          description="Log daily regular and overtime hours per project site and approve entries for payroll."
        />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {timesheets.map((ts) => (
              <li
                key={ts.id}
                className="flex flex-col justify-between gap-3 p-card sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Text variant="cardTitle">{ts.employee_name}</Text>
                    <Badge tone="neutral">{ts.employee_code}</Badge>
                    <Badge tone={TS_TONE[ts.status]}>{ts.status}</Badge>
                  </div>
                  <Text variant="caption" tone="muted">
                    {fmtDayYear(ts.work_date)} · {projectNames.get(ts.project_id) ?? 'Site'} ·{' '}
                    {ts.task_category} · {ts.regular_hours} reg hrs + {ts.overtime_hours} OT hrs
                    {ts.notes ? ` · ${ts.notes}` : ''}
                  </Text>
                </div>
                {canManage && (ts.status === 'draft' || ts.status === 'submitted') && (
                  <div className="flex shrink-0 gap-2">
                    {ts.status === 'draft' && (
                      <Button size="sm" onClick={() => void setStatus(ts.id, 'submitted')}>
                        Submit
                      </Button>
                    )}
                    <Button size="sm" onClick={() => void setStatus(ts.id, 'approved')}>
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => void setStatus(ts.id, 'rejected')}
                    >
                      Reject
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Modal
        open={modal}
        onClose={() => setModal(false)}
        title="Log daily timesheet"
        footer={
          <>
            <Button onClick={() => setModal(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !tProject || !tCode.trim() || !tEmpName.trim() || !tTask.trim()}
              onClick={() => void submitEntry()}
            >
              Save entry
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Project site" required>
              <OptionField
                aria-label="Timesheet project"
                value={tProject}
                onChange={(e) => setTProject(e.target.value)}
                options={projects.map((p) => ({ value: p.id, label: p.name }))}
              />
            </FormField>
            <FormField label="Work date" required>
              <Input
                aria-label="Work date"
                type="date"
                value={tDate}
                onChange={(e) => setTDate(e.target.value)}
              />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Employee code" required>
              <Input
                aria-label="Timesheet employee code"
                placeholder="e.g. EMP-101"
                value={tCode}
                onChange={(e) => setTCode(e.target.value)}
              />
            </FormField>
            <FormField label="Employee name" required>
              <Input
                aria-label="Timesheet employee name"
                placeholder="Full name"
                value={tEmpName}
                onChange={(e) => setTEmpName(e.target.value)}
              />
            </FormField>
          </div>
          <FormField label="Task category" required>
            <Input
              aria-label="Task category"
              value={tTask}
              onChange={(e) => setTTask(e.target.value)}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Regular hours" required>
              <Input
                aria-label="Regular hours"
                value={tRegular}
                onChange={(e) => setTRegular(e.target.value)}
              />
            </FormField>
            <FormField label="Overtime hours">
              <Input
                aria-label="Overtime hours"
                value={tOt}
                onChange={(e) => setTOt(e.target.value)}
              />
            </FormField>
          </div>
          <FormField label="Work notes">
            <Textarea
              aria-label="Timesheet notes"
              value={tNotes}
              onChange={(e) => setTNotes(e.target.value)}
            />
          </FormField>
          <Checkbox
            label="Submit immediately for approval"
            checked={tSubmit}
            onChange={(e) => setTSubmit(e.target.checked)}
          />
        </div>
      </Modal>
    </div>
  )
}
