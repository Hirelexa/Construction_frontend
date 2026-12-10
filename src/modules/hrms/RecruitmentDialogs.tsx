import { useState } from 'react'
import { Button, Checkbox, Drawer, FormField, Input, Modal, Textarea, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import {
  createCandidate,
  createPosition,
  EMPLOYMENT_LABEL,
  hireCandidate,
  JOB_BOARD_LABEL,
  KIND_LABEL,
  moveCandidate,
  updateCandidate,
  updatePosition,
  type Candidate,
  type EmploymentType,
  type JobBoard,
  type Position,
  type PositionStatus,
  type WorkerKind,
} from './api'
import { IdSelect, MultiIdSelect, Problem } from './ui'
import { blank, todayIso, useDepartmentOptions, useProjectOptions } from './helpers'

const PHONE = /^[0-9+\-\s()]{5,20}$/
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/** Open a position, or change one: its openings, whether it is open, on hold or closed. */
export function PositionDrawer({
  position,
  onClose,
  onDone,
}: {
  position: Position | null
  onClose: () => void
  onDone: () => void
}) {
  const toast = useToast()
  const departments = useDepartmentOptions()
  const projects = useProjectOptions()
  const [title, setTitle] = useState(position?.title ?? '')
  const [departmentId, setDepartmentId] = useState(position?.department_id ?? '')
  const [openings, setOpenings] = useState(String(position?.openings ?? 1))
  const [type, setType] = useState<EmploymentType>(position?.employment_type ?? 'full_time')
  const [projectIds, setProjectIds] = useState<string[]>(position?.projects.map((p) => p.id) ?? [])
  const [description, setDescription] = useState(position?.description ?? '')
  const [status, setStatus] = useState<PositionStatus>(position?.status ?? 'open')
  const [jobBoards, setJobBoards] = useState<JobBoard[]>(
    (position?.job_boards as JobBoard[] | undefined) ?? [],
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()

  const count = Number(openings)
  const valid =
    title.trim() !== '' &&
    departmentId !== '' &&
    Number.isInteger(count) &&
    count >= 1 &&
    count <= 500

  const save = async () => {
    setSaving(true)
    setError(undefined)
    try {
      const body = {
        title: title.trim(),
        openings: count,
        employment_type: type,
        project_ids: projectIds,
        description: blank(description),
        ...(jobBoards.length > 0 || position ? { job_boards: jobBoards } : {}),
      }
      if (position) await updatePosition(position.id, { ...body, status })
      else await createPosition({ ...body, department_id: departmentId })
      toast(position ? 'Position saved' : 'Position opened')
      onDone()
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={position ? `Edit ${position.title}` : 'Open a position'}
      closeOnBackdrop={!saving}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!valid || saving} onClick={save}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error && <Problem>{error}</Problem>}
        <FormField label="Title" required>
          <Input value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} />
        </FormField>
        <FormField label="Department" required>
          <IdSelect
            label="Department"
            value={departmentId}
            onChange={setDepartmentId}
            options={departments}
            empty="Choose a department"
            disabled={position !== null}
          />
        </FormField>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            label="Openings"
            required
            error={
              !Number.isInteger(count) || count < 1 || count > 500 ? 'From 1 to 500' : undefined
            }
          >
            <Input
              inputMode="numeric"
              value={openings}
              onChange={(e) => setOpenings(e.target.value)}
            />
          </FormField>
          <FormField label="Employment type">
            <IdSelect
              label="Employment type"
              value={type}
              onChange={(v) => setType(v as EmploymentType)}
              options={(Object.keys(EMPLOYMENT_LABEL) as EmploymentType[]).map((k) => ({
                id: k,
                label: EMPLOYMENT_LABEL[k],
              }))}
            />
          </FormField>
        </div>
        <MultiIdSelect
          label="For projects (sites)"
          value={projectIds}
          onChange={setProjectIds}
          options={projects}
          empty="There are no projects yet"
        />
        {position && (
          <FormField label="Status">
            <IdSelect
              label="Status"
              value={status}
              onChange={(v) => setStatus(v as PositionStatus)}
              options={[
                { id: 'open', label: 'Open' },
                { id: 'on_hold', label: 'On hold' },
                { id: 'closed', label: 'Closed' },
              ]}
            />
          </FormField>
        )}
        <FormField label="Description">
          <Textarea
            value={description}
            maxLength={2000}
            onChange={(e) => setDescription(e.target.value)}
          />
        </FormField>
        <div className="rounded-control border border-line bg-canvas p-3">
          <p className="text-caption font-medium text-foreground-ink">
            External job boards (API-ready)
          </p>
          <p className="mt-0.5 text-caption text-foreground-muted">
            Select boards to queue this opening for posting once Indeed / Naukri API keys are
            connected.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-4">
            {(Object.keys(JOB_BOARD_LABEL) as JobBoard[]).map((board) => (
              <Checkbox
                key={board}
                label={JOB_BOARD_LABEL[board]}
                checked={jobBoards.includes(board)}
                onChange={(e) => {
                  const checked = e.target.checked
                  setJobBoards((prev) =>
                    checked ? [...prev, board] : prev.filter((b) => b !== board),
                  )
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </Drawer>
  )
}

/** Add a candidate to a position, or correct one's details. */
export function CandidateDrawer({
  positionId,
  candidate,
  onClose,
  onDone,
}: {
  positionId: string
  candidate: Candidate | null
  onClose: () => void
  onDone: () => void
}) {
  const toast = useToast()
  const [name, setName] = useState(candidate?.full_name ?? '')
  const [phone, setPhone] = useState(candidate?.phone ?? '')
  const [email, setEmail] = useState(candidate?.email ?? '')
  const [source, setSource] = useState(candidate?.source ?? '')
  const [notes, setNotes] = useState(candidate?.notes ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()

  const phoneBad = phone.trim() !== '' && !PHONE.test(phone.trim())
  const emailBad = email.trim() !== '' && !EMAIL.test(email.trim())
  const valid = name.trim() !== '' && !phoneBad && !emailBad

  const save = async () => {
    setSaving(true)
    setError(undefined)
    try {
      const body = {
        full_name: name.trim(),
        phone: blank(phone),
        email: blank(email),
        source: blank(source),
        notes: blank(notes),
      }
      if (candidate) await updateCandidate(candidate.id, body)
      else await createCandidate({ ...body, position_id: positionId })
      toast(candidate ? 'Candidate saved' : 'Candidate added')
      onDone()
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={candidate ? `Edit ${candidate.full_name}` : 'Add a candidate'}
      closeOnBackdrop={!saving}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!valid || saving} onClick={save}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error && <Problem>{error}</Problem>}
        <FormField label="Full name" required>
          <Input value={name} maxLength={160} onChange={(e) => setName(e.target.value)} />
        </FormField>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Phone" error={phoneBad ? 'Use digits, +, - and spaces' : undefined}>
            <Input value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} />
          </FormField>
          <FormField label="Email" error={emailBad ? 'Not a valid email' : undefined}>
            <Input value={email} maxLength={254} onChange={(e) => setEmail(e.target.value)} />
          </FormField>
        </div>
        <FormField label="Where they came from">
          <Input
            value={source}
            maxLength={80}
            placeholder="Referral, job portal, walk-in…"
            onChange={(e) => setSource(e.target.value)}
          />
        </FormField>
        <FormField label="Notes">
          <Textarea value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
        </FormField>
      </div>
    </Drawer>
  )
}

/** Turn a candidate who has been made an offer into an employee. */
export function HireDialog({
  candidate,
  title,
  onClose,
  onDone,
}: {
  candidate: Candidate
  title: string
  onClose: () => void
  onDone: () => void
}) {
  const toast = useToast()
  const [joinedOn, setJoinedOn] = useState(todayIso())
  const [designation, setDesignation] = useState(title)
  const [kind, setKind] = useState<WorkerKind>('office')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()

  const hire = async () => {
    setSaving(true)
    setError(undefined)
    try {
      await hireCandidate(candidate.id, {
        joined_on: joinedOn,
        designation: blank(designation) ?? undefined,
        worker_kind: kind,
      })
      toast(`${candidate.full_name} is now an employee`)
      onDone()
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Hire ${candidate.full_name}`}
      subtitle="This adds them to the employee directory."
      closeOnBackdrop={!saving}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={joinedOn === '' || saving} onClick={hire}>
            {saving ? 'Hiring…' : 'Hire'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error && <Problem>{error}</Problem>}
        <FormField label="Joins on" required>
          <Input type="date" value={joinedOn} onChange={(e) => setJoinedOn(e.target.value)} />
        </FormField>
        <FormField label="Designation">
          <Input
            value={designation}
            maxLength={200}
            onChange={(e) => setDesignation(e.target.value)}
          />
        </FormField>
        <FormField label="Kind of work">
          <IdSelect
            label="Kind of work"
            value={kind}
            onChange={(v) => setKind(v as WorkerKind)}
            options={(Object.keys(KIND_LABEL) as WorkerKind[]).map((k) => ({
              id: k,
              label: KIND_LABEL[k],
            }))}
          />
        </FormField>
      </div>
    </Modal>
  )
}

/** Say why a candidate is not going ahead. */
export function RejectDialog({
  candidate,
  onClose,
  onDone,
}: {
  candidate: Candidate
  onClose: () => void
  onDone: () => void
}) {
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()

  const reject = async () => {
    setSaving(true)
    setError(undefined)
    try {
      await moveCandidate(candidate.id, 'rejected', reason.trim())
      toast(`${candidate.full_name} rejected`)
      onDone()
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Reject ${candidate.full_name}`}
      closeOnBackdrop={!saving}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="danger" disabled={reason.trim() === '' || saving} onClick={reject}>
            {saving ? 'Saving…' : 'Reject'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error && <Problem>{error}</Problem>}
        <FormField label="Reason" required>
          <Textarea value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
        </FormField>
      </div>
    </Modal>
  )
}
