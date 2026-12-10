import { useState, type FormEvent } from 'react'
import { Navigate, NavLink, Route, Routes, useSearchParams } from 'react-router-dom'
import { useAsync } from '@shared/api/useAsync'
import { errorMessage } from '@shared/api/client'
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  FormField,
  Input,
  PageHeader,
  Textarea,
  useToast,
  type Column,
} from '@shared/components'
import { fmtDay, fmtDayYear } from '@shared/utils/format'
import {
  createContractorDispute,
  contractorDisplayName,
  loadContractorAttendance,
  loadContractorDisputes,
  loadContractorProfiles,
  loadContractorTrades,
  loadContractorWorkers,
  registerContractorWorker,
  updateContractorProfile,
  type ContractorWorker,
} from './api'
import ContractorDocumentsPage from './ContractorDocumentsPage'
import ContractorInvoicesPage from './ContractorInvoicesPage'
import ContractorMustersPage from './ContractorMustersPage'
import ContractorOverview from './ContractorOverview'
import ContractorReplacementsPage from './ContractorReplacementsPage'
import ContractorSafetyPage from './ContractorSafetyPage'
import ContractorWagePage from './ContractorWagePage'
import ContractorWorkPage from './ContractorWorkPage'

const links = [
  { to: 'home', label: 'Dashboard' },
  { to: 'workers', label: 'My workers' },
  { to: 'documents', label: 'Documents' },
  { to: 'work', label: 'Work orders' },
  { to: 'replacements', label: 'Replacements' },
  { to: 'attendance', label: 'Attendance' },
  { to: 'musters', label: 'Muster rolls' },
  { to: 'disputes', label: 'Disputes' },
  { to: 'wages', label: 'Wage register' },
  { to: 'invoices', label: 'Invoices' },
  { to: 'safety', label: 'Safety & contacts' },
  { to: 'profile', label: 'Profile' },
]

const CUSTOM_TRADE = '__custom_trade__'
const SKILL_LEVELS = [
  { value: 'skilled', label: 'Skilled' },
  { value: 'semi-skilled', label: 'Semi-skilled' },
  { value: 'unskilled', label: 'Unskilled' },
]

const skillLevelLabel = (value: string | null) =>
  SKILL_LEVELS.find((option) => option.value === value)?.label ?? value ?? '—'

const workerColumns: Column<ContractorWorker>[] = [
  { id: 'name', header: 'Worker', render: (worker) => worker.full_name },
  { id: 'code', header: 'Worker code', render: (worker) => worker.worker_code },
  {
    id: 'trade',
    header: 'Trade',
    render: (worker) =>
      worker.custom_trade_name || !worker.trade_id ? (
        <span className="inline-flex items-center gap-2">
          <span>{worker.custom_trade_name ?? worker.trade_name}</span>
          <Badge tone="info">Custom</Badge>
        </span>
      ) : (
        worker.trade_name
      ),
  },
  {
    id: 'skill',
    header: 'Skill level',
    render: (worker) => skillLevelLabel(worker.skill_level),
  },
  { id: 'mobile', header: 'Mobile', render: (worker) => worker.mobile ?? '—' },
  {
    id: 'status',
    header: 'Status',
    render: (worker) => (
      <Badge
        tone={
          worker.status === 'active'
            ? 'success'
            : worker.status === 'pending_verification'
              ? 'warning'
              : 'neutral'
        }
      >
        {worker.status.replaceAll('_', ' ')}
      </Badge>
    ),
  },
]

export default function ContractorPortal() {
  return (
    <div className="flex flex-col gap-4">
      <nav
        aria-label="Contractor portal"
        className="no-scroll -mx-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:overflow-visible sm:px-0"
      >
        <div className="flex w-max gap-2 sm:w-auto sm:flex-wrap">
          {links.map((item) => (
            <NavLink
              key={item.to}
              to={`/hrms/contractor/${item.to}`}
              className={({ isActive }) =>
                `flex min-h-10 shrink-0 items-center rounded-full border px-3 text-caption font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                  isActive
                    ? 'border-brand bg-brand text-white shadow-sm'
                    : 'border-line bg-surface text-foreground-body hover:border-brand/40 hover:text-foreground-ink'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </div>
      </nav>
      <Routes>
        <Route index element={<ContractorOverview />} />
        <Route path="home" element={<ContractorOverview />} />
        <Route path="workers" element={<ContractorWorkers />} />
        <Route path="documents" element={<ContractorDocumentsPage />} />
        <Route path="work" element={<ContractorWorkPage />} />
        <Route path="replacements" element={<ContractorReplacementsPage />} />
        <Route path="attendance" element={<ContractorAttendancePage />} />
        <Route path="musters" element={<ContractorMustersPage />} />
        <Route path="disputes" element={<ContractorDisputes />} />
        <Route path="wages" element={<ContractorWagePage />} />
        <Route path="invoices" element={<ContractorInvoicesPage />} />
        <Route path="safety" element={<ContractorSafetyPage />} />
        <Route path="profile" element={<ContractorProfilePage />} />
        <Route path="*" element={<Navigate to="home" replace />} />
      </Routes>
    </div>
  )
}

function ContractorWorkers() {
  const toast = useToast()
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [contractorId, setContractorId] = useState('')
  const [fullName, setFullName] = useState('')
  const [tradeId, setTradeId] = useState('')
  const [customTradeName, setCustomTradeName] = useState('')
  const [skillLevel, setSkillLevel] = useState('skilled')
  const [mobile, setMobile] = useState('')
  const profiles = useAsync('hrms:contractor:profiles', loadContractorProfiles)
  const trades = useAsync('hrms:contractor:trades', loadContractorTrades)
  const activeContractorId = contractorId || profiles.data?.[0]?.id || ''
  const isCustomTrade = tradeId === CUSTOM_TRADE
  const workers = useAsync(`hrms:contractor:workers:${revision}:${activeContractorId}`, () =>
    loadContractorWorkers(activeContractorId || undefined),
  )

  if (profiles.error !== undefined) return <ErrorState error={profiles.error} />
  if (trades.error !== undefined) return <ErrorState error={trades.error} />
  if (workers.error !== undefined) return <ErrorState error={workers.error} />
  if (!profiles.data || !trades.data || !workers.data) {
    return <p className="text-body text-foreground-muted">Loading workers…</p>
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    try {
      await registerContractorWorker({
        contractor_id: activeContractorId,
        full_name: fullName,
        trade_id: isCustomTrade ? null : tradeId,
        custom_trade_name: isCustomTrade ? customTradeName.trim() : null,
        skill_level: skillLevel,
        mobile: mobile || null,
      })
      setFullName('')
      setMobile('')
      setRevision((value) => value + 1)
      toast('Worker submitted for verification.')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader eyebrow="Contractor workforce" title="My workers" />
      <Card>
        <form className="grid gap-3 md:grid-cols-2" onSubmit={submit}>
          <FormField label="Contractor">
            <select
              className="input"
              value={activeContractorId}
              onChange={(event) => setContractorId(event.target.value)}
              required
            >
              {profiles.data.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {contractorDisplayName(profile)}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Worker name">
            <Input
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              required
              maxLength={150}
            />
          </FormField>
          <FormField label="Trade">
            <select
              className="input"
              value={tradeId}
              onChange={(event) => {
                setTradeId(event.target.value)
                setCustomTradeName('')
              }}
              required
            >
              <option value="">Select a trade</option>
              {trades.data.map((trade) => (
                <option key={trade.id} value={trade.id}>
                  {trade.name}
                </option>
              ))}
              <option value={CUSTOM_TRADE}>Custom</option>
            </select>
          </FormField>
          {isCustomTrade && (
            <div className="flex flex-col gap-[6px]">
              <FormField label="Custom trade" required>
                <Input
                  value={customTradeName}
                  onChange={(event) => setCustomTradeName(event.target.value)}
                  required
                  maxLength={100}
                />
              </FormField>
              <p className="text-caption text-foreground-muted">
                HR will review this trade before it becomes available to select.
              </p>
            </div>
          )}
          <FormField label="Skill level" required>
            <select
              className="input"
              value={skillLevel}
              onChange={(event) => setSkillLevel(event.target.value)}
              required
            >
              {SKILL_LEVELS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Mobile">
            <Input
              value={mobile}
              onChange={(event) => setMobile(event.target.value)}
              maxLength={20}
            />
          </FormField>
          <Button
            type="submit"
            disabled={
              busy ||
              !activeContractorId ||
              !tradeId ||
              (isCustomTrade && !customTradeName.trim())
            }
          >
            {busy ? 'Submitting…' : 'Register worker'}
          </Button>
        </form>
      </Card>
      {workers.data.items.length === 0 ? (
        <EmptyState title="No workers registered" />
      ) : (
        <Card padded={false}>
          <DataTable
            columns={workerColumns}
            rows={workers.data.items}
            rowKey={(worker) => worker.id}
          />
        </Card>
      )}
    </div>
  )
}

function ContractorAttendancePage() {
  const result = useAsync('hrms:contractor:attendance', loadContractorAttendance)
  if (result.error !== undefined) return <ErrorState error={result.error} />
  if (!result.data) return <p className="text-body text-foreground-muted">Loading attendance…</p>
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Contractor workforce"
        title="Submitted attendance"
        subtitle="Read-only records for your linked contractor(s)."
      />
      {result.data.items.length === 0 ? (
        <EmptyState title="No submitted attendance" />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {result.data.items.map((record) => (
              <li
                key={record.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <span>
                  {fmtDayYear(record.work_date)} · {record.attendance_code}
                </span>
                <span>
                  {record.status} · {record.regular_hours} regular / {record.overtime_hours} OT
                  hours
                </span>
                <Badge tone={record.state === 'locked' ? 'success' : 'info'}>
                  {record.state.replaceAll('_', ' ')}
                </Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

function ContractorDisputes() {
  const toast = useToast()
  const [revision, setRevision] = useState(0)
  const [params] = useSearchParams()
  // A muster line's Dispute link opens this page with the day already chosen.
  const [attendanceId, setAttendanceId] = useState(params.get('attendance') ?? '')
  const [timestamp, setTimestamp] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const attendance = useAsync('hrms:contractor:attendance', loadContractorAttendance)
  const disputes = useAsync(`hrms:contractor:disputes:${revision}`, loadContractorDisputes)
  if (attendance.error !== undefined) return <ErrorState error={attendance.error} />
  if (disputes.error !== undefined) return <ErrorState error={disputes.error} />
  if (!attendance.data || !disputes.data) {
    return <p className="text-body text-foreground-muted">Loading disputes…</p>
  }
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    try {
      await createContractorDispute({
        target_attendance_id: attendanceId,
        proposed_changes: { check_in_at: new Date(timestamp).toISOString() },
        reason,
      })
      setReason('')
      setRevision((value) => value + 1)
      toast('Dispute submitted to HR.')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <PageHeader eyebrow="Contractor workforce" title="Attendance disputes" />
      <Card>
        <form className="grid gap-3 md:grid-cols-2" onSubmit={submit}>
          <FormField label="Attendance record">
            <select
              className="input"
              value={attendanceId}
              onChange={(event) => setAttendanceId(event.target.value)}
              required
            >
              <option value="">Select a submitted record</option>
              {attendanceId && !attendance.data.items.some((r) => r.id === attendanceId) && (
                <option value={attendanceId}>Day chosen from the muster roll</option>
              )}
              {attendance.data.items.map((record) => (
                <option key={record.id} value={record.id}>
                  {fmtDay(record.work_date)} · {record.attendance_code}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Correct check-in time">
            <Input
              type="datetime-local"
              value={timestamp}
              onChange={(event) => setTimestamp(event.target.value)}
              required
            />
          </FormField>
          <FormField label="Reason">
            <Textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              required
              maxLength={500}
            />
          </FormField>
          <Button type="submit" disabled={busy || !attendanceId}>
            {busy ? 'Submitting…' : 'Raise dispute'}
          </Button>
        </form>
      </Card>
      <Card padded={false}>
        <ul className="divide-y divide-line">
          {disputes.data.items.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <span>{item.reason}</span>
              <Badge
                tone={
                  item.status === 'approved'
                    ? 'success'
                    : item.status === 'pending'
                      ? 'warning'
                      : 'neutral'
                }
              >
                {item.status}
              </Badge>
            </li>
          ))}
          {disputes.data.items.length === 0 && (
            <li className="px-4 py-6 text-foreground-muted">No disputes submitted.</li>
          )}
        </ul>
      </Card>
    </div>
  )
}

function ContractorProfilePage() {
  const toast = useToast()
  const [revision, setRevision] = useState(0)
  const profiles = useAsync(`hrms:contractor:profiles:${revision}`, loadContractorProfiles)
  const [selectedContractorId, setSelectedContractorId] = useState('')
  const [edited, setEdited] = useState<{
    id: string
    contactPerson: string
    phone: string
  } | null>(null)
  const [busy, setBusy] = useState(false)
  if (profiles.error !== undefined) return <ErrorState error={profiles.error} />
  if (!profiles.data) return <p className="text-body text-foreground-muted">Loading profile…</p>
  const profile = profiles.data.find((item) => item.id === selectedContractorId) ?? profiles.data[0]
  const contractorId = profile?.id ?? ''
  const contactPerson =
    edited?.id === contractorId ? edited.contactPerson : (profile?.contact_person ?? '')
  const phone = edited?.id === contractorId ? edited.phone : (profile?.phone ?? '')
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    try {
      await updateContractorProfile({
        contractor_id: contractorId,
        contact_person: contactPerson,
        phone,
      })
      setEdited(null)
      setRevision((value) => value + 1)
      toast('Contact profile saved.')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <PageHeader eyebrow="Contractor account" title="Contact profile" />
      {profiles.data.length === 0 ? (
        <EmptyState title="No contractor account linked" />
      ) : (
        <Card>
          <form className="grid gap-3 md:grid-cols-2" onSubmit={save}>
            {profiles.data.length > 1 && (
              <FormField label="Contractor">
                <select
                  className="input"
                  value={contractorId}
                  onChange={(event) => {
                    setSelectedContractorId(event.target.value)
                    setEdited(null)
                  }}
                >
                  {profiles.data.map((profile) => (
                    <option key={profile.id} value={profile.id}>
                      {contractorDisplayName(profile)}
                    </option>
                  ))}
                </select>
              </FormField>
            )}
            <FormField label="Contact person">
              <Input
                value={contactPerson}
                onChange={(event) =>
                  setEdited({ id: contractorId, contactPerson: event.target.value, phone })
                }
                maxLength={120}
              />
            </FormField>
            <FormField label="Phone">
              <Input
                value={phone}
                onChange={(event) =>
                  setEdited({ id: contractorId, contactPerson, phone: event.target.value })
                }
                maxLength={20}
              />
            </FormField>
            <Button type="submit" disabled={busy || !contractorId}>
              {busy ? 'Saving…' : 'Save contact details'}
            </Button>
          </form>
        </Card>
      )}
    </div>
  )
}

function ErrorState({ error }: { error: unknown }) {
  return (
    <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger">
      {errorMessage(error)}
    </p>
  )
}
