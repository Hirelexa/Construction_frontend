import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '@shared/api/client'
import { Button, FormField, Input, Select, Textarea } from '@shared/components'
import {
  createProject,
  updateProject,
  type ProjectDetail,
  type ProjectInput,
  type ProjectStatus,
} from '@shared/projects/projectsApi'

type FormStatus = Exclude<ProjectStatus, 'archived'>

const STATUS_LABEL: Record<FormStatus, string> = {
  planning: 'Planning',
  active: 'Active',
  completed: 'Completed',
}
const STATUS_OPTIONS = Object.values(STATUS_LABEL)
const statusFromLabel = (label: string): FormStatus =>
  (Object.keys(STATUS_LABEL) as FormStatus[]).find((k) => STATUS_LABEL[k] === label) ?? 'planning'

type Values = {
  name: string
  city: string
  status: FormStatus
  address: string
  rera_number: string
  launch_date: string
  possession_date: string
  /** The booking form's terms, one per paragraph (a blank line between terms). */
  booking_terms: string
  aos_cancellation_charge: string
}

const termsText = (terms: string[] | null | undefined) => (terms ?? []).join('\n\n')
const termsList = (text: string) =>
  text
    .split(/\n\s*\n/)
    .map((t) => t.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean)

const valuesOf = (project?: ProjectDetail): Values => ({
  name: project?.name ?? '',
  city: project?.city ?? '',
  status: project && project.status !== 'archived' ? project.status : 'planning',
  address: project?.address ?? '',
  rera_number: project?.rera_number ?? '',
  launch_date: project?.launch_date ?? '',
  possession_date: project?.possession_date ?? '',
  booking_terms: termsText(project?.booking_terms),
  aos_cancellation_charge: project?.aos_cancellation_charge
    ? String(Number(project.aos_cancellation_charge))
    : '',
})

type Errors = Partial<
  Record<'name' | 'possession_date' | 'booking_terms' | 'aos_cancellation_charge', string>
>

function validate(v: Values): Errors {
  const errors: Errors = {}
  if (!v.name.trim()) errors.name = 'Enter a project name.'
  if (v.launch_date && v.possession_date && v.possession_date < v.launch_date) {
    errors.possession_date = 'The possession date cannot be before the launch date.'
  }
  const terms = termsList(v.booking_terms)
  if (terms.length > 30) errors.booking_terms = 'Keep the terms to 30 or fewer.'
  else if (terms.some((t) => t.length > 2000)) {
    errors.booking_terms = 'Keep each term to 2,000 characters or fewer.'
  }
  const charge = v.aos_cancellation_charge.trim()
  if (charge && !/^\d+(\.\d{1,2})?$/.test(charge)) {
    errors.aos_cancellation_charge = 'Enter an amount in rupees.'
  }
  return errors
}

/** The server's reason, in plain words, for a refused save. */
function serverMessage(error: unknown): string[] {
  if (error instanceof ApiError) {
    if (error.status === 403)
      return ['Only the head of the organization can add or change projects.']
    if (error.status === 422 && error.details.length > 0) return error.details
    return [error.message]
  }
  return [errorMessage(error)]
}

type ProjectFormProps = {
  /** The project being edited. Without it the form adds a new project. */
  initial?: ProjectDetail
  submitLabel?: string
  onSaved: (project: ProjectDetail) => void
  onCancel?: () => void
}

/**
 * Add or edit a project. The code is made by the server from the name and cannot be changed, so the
 * form never asks for it. Editing sends only the fields that changed.
 */
export default function ProjectForm({ initial, submitLabel, onSaved, onCancel }: ProjectFormProps) {
  const [values, setValues] = useState<Values>(() => valuesOf(initial))
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [problems, setProblems] = useState<string[]>([])
  const errors = submitted ? validate(values) : {}
  const archived = initial?.status === 'archived'

  const set = <K extends keyof Values>(key: K, value: Values[K]) =>
    setValues((v) => ({ ...v, [key]: value }))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    setProblems([])
    if (Object.keys(validate(values)).length > 0) return

    let input: ProjectInput
    if (initial) {
      const before = valuesOf(initial)
      input = {}
      if (values.name.trim() !== before.name) input.name = values.name
      if (values.city.trim() !== before.city) input.city = values.city
      if (!archived && values.status !== before.status) input.status = values.status
      if (values.address.trim() !== before.address) input.address = values.address
      if (values.rera_number.trim() !== before.rera_number) input.rera_number = values.rera_number
      if (values.launch_date !== before.launch_date) input.launch_date = values.launch_date
      if (values.possession_date !== before.possession_date) {
        input.possession_date = values.possession_date
      }
      if (
        termsList(values.booking_terms).join('\n') !== termsList(before.booking_terms).join('\n')
      ) {
        input.booking_terms = termsList(values.booking_terms)
      }
      if (values.aos_cancellation_charge.trim() !== before.aos_cancellation_charge) {
        input.aos_cancellation_charge = values.aos_cancellation_charge
      }
      if (Object.keys(input).length === 0) {
        setProblems(['You have not changed anything.'])
        return
      }
    } else {
      // A new project sends what was filled in; the rest is left to the server's defaults.
      input = { name: values.name, status: values.status }
      if (values.city.trim()) input.city = values.city
      if (values.address.trim()) input.address = values.address
      if (values.rera_number.trim()) input.rera_number = values.rera_number
      if (values.launch_date) input.launch_date = values.launch_date
      if (values.possession_date) input.possession_date = values.possession_date
      if (termsList(values.booking_terms).length > 0) {
        input.booking_terms = termsList(values.booking_terms)
      }
      if (values.aos_cancellation_charge.trim()) {
        input.aos_cancellation_charge = values.aos_cancellation_charge
      }
    }

    setSaving(true)
    try {
      const saved = initial ? await updateProject(initial.id, input) : await createProject(input)
      onSaved(saved)
    } catch (error) {
      setProblems(serverMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-3">
      <FormField label="Project name" required error={errors.name}>
        <Input autoFocus value={values.name} onChange={(e) => set('name', e.target.value)} />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="City">
          <Input value={values.city} onChange={(e) => set('city', e.target.value)} />
        </FormField>
        {!archived && (
          <FormField label="Status">
            <Select
              options={STATUS_OPTIONS}
              value={STATUS_LABEL[values.status]}
              onChange={(e) => set('status', statusFromLabel(e.target.value))}
            />
          </FormField>
        )}
      </div>
      <FormField label="Address">
        <Input
          maxLength={300}
          value={values.address}
          onChange={(e) => set('address', e.target.value)}
        />
      </FormField>
      <FormField label="RERA registration number">
        <Input
          maxLength={60}
          value={values.rera_number}
          onChange={(e) => set('rera_number', e.target.value)}
        />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Launch date">
          <Input
            type="date"
            value={values.launch_date}
            onChange={(e) => set('launch_date', e.target.value)}
          />
        </FormField>
        <FormField label="Possession date" error={errors.possession_date}>
          <Input
            type="date"
            value={values.possession_date}
            onChange={(e) => set('possession_date', e.target.value)}
          />
        </FormField>
      </div>
      <FormField label="Booking form terms & conditions" error={errors.booking_terms}>
        <Textarea
          rows={8}
          value={values.booking_terms}
          onChange={(e) => set('booking_terms', e.target.value)}
        />
      </FormField>
      <p className="-mt-2 text-caption text-foreground-muted">
        One term per paragraph, with a blank line between terms. Leave empty to use the default
        terms.
      </p>
      <FormField label="AOS cancellation charge (₹)" error={errors.aos_cancellation_charge}>
        <Input
          inputMode="decimal"
          value={values.aos_cancellation_charge}
          onChange={(e) => set('aos_cancellation_charge', e.target.value)}
        />
      </FormField>
      <p className="-mt-2 text-caption text-foreground-muted">
        Levied when a booking misses its Agreement of Sale. Leave empty for the default (₹2,00,000).
      </p>
      {problems.length > 0 && (
        <div
          role="alert"
          className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
        >
          {problems.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
      )}
      <div className="flex justify-end gap-2">
        {onCancel && <Button onClick={onCancel}>Cancel</Button>}
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? 'Saving…' : (submitLabel ?? (initial ? 'Save changes' : 'Add project'))}
        </Button>
      </div>
    </form>
  )
}
