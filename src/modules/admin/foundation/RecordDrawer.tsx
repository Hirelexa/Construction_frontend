import { useState, type FormEvent } from 'react'
import { errorMessage } from '@shared/api/client'
import { Button, Drawer, FormField, Input, Select, Textarea, useToast } from '@shared/components'
import { assignableEmployees } from './teamPeople'
import DocumentField from './DocumentField'
import {
  addRow,
  loadRecordDocument,
  removeRecordDocument,
  removeRow,
  replaceRow,
  uploadRecordDocument,
  type Row,
} from './foundationApi'
import { parcelLabel, type Context, type Field, type Register } from './registers'

type Values = Record<string, string>

const AMOUNT = /^\d+(\.\d{1,2})?$/

const valuesOf = (spec: Register, row: Row | null): Values => {
  const values: Values = {}
  for (const field of spec.fields) {
    if (field.type === 'document') continue
    const saved = row?.[field.key]
    values[field.key] =
      saved === null || saved === undefined
        ? row
          ? ''
          : (spec.defaults?.[field.key] ?? '')
        : String(saved)
  }
  return values
}

function problems(spec: Register, values: Values): Values {
  const errors: Values = {}
  for (const field of spec.fields) {
    if (field.type === 'document') continue
    const text = values[field.key].trim()
    if (!text) {
      if (field.required) {
        errors[field.key] =
          field.type === 'select' ||
          field.type === 'parcel' ||
          field.type === 'approval' ||
          field.type === 'tower' ||
          field.type === 'unitType' ||
          field.type === 'spec' ||
          field.type === 'specGroup' ||
          field.type === 'role' ||
          field.type === 'member' ||
          field.type === 'employee' ||
          field.type === 'workflow'
            ? `Select ${field.label.toLowerCase()}.`
            : `Enter ${field.label.toLowerCase()}.`
      }
    } else if (field.type === 'number' && !AMOUNT.test(text)) {
      errors[field.key] = 'Enter a number, with up to two decimals.'
    }
  }
  return errors
}

/** What is sent: a box left empty is sent as `null`, which clears the field. */
const bodyOf = (spec: Register, values: Values): Record<string, unknown> =>
  Object.fromEntries(
    spec.fields
      .filter((field) => field.type !== 'document')
      .map((field) => {
        const text = values[field.key].trim()
        return [field.key, text === '' ? null : text]
      }),
  )

type RecordDrawerProps = {
  projectId: string
  spec: Register
  ctx: Context
  /** The record being changed; null adds a new one. */
  row: Row | null
  onClose: () => void
  /** Called after a record was added, changed or removed. */
  onSaved: () => void
  /** Show the record only: the fields are locked and there is nothing to save or remove. */
  readOnly?: boolean
}

/** The form of one record, in a drawer at the right. The server checks every rule again. */
export default function RecordDrawer({
  projectId,
  spec,
  ctx,
  row,
  onClose,
  onSaved,
  readOnly = false,
}: RecordDrawerProps) {
  const toast = useToast()
  const [values, setValues] = useState<Values>(() => valuesOf(spec, row))
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [confirming, setConfirming] = useState(false)
  // The uploaded file: one chosen here (sent after the record is saved) or the saved one removed.
  const [chosen, setChosen] = useState<File | null>(null)
  const [removingFile, setRemovingFile] = useState(false)
  const errors = submitted ? problems(spec, values) : {}
  const adding = row === null

  const set = (key: string, value: string) => setValues((v) => ({ ...v, [key]: value }))

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    setProblem('')
    if (Object.keys(problems(spec, values)).length > 0) return
    setBusy(true)
    try {
      const body = bodyOf(spec, values)
      const saved = row
        ? await replaceRow(projectId, spec.path, row.id, body)
        : await addRow(projectId, spec.path, body)
      toast(adding ? `${cap(spec.noun)} added` : `${cap(spec.noun)} saved`)
      try {
        if (chosen) await uploadRecordDocument(projectId, spec.path, saved.id, chosen)
        else if (removingFile && row) await removeRecordDocument(projectId, spec.path, row.id)
      } catch (e) {
        // The record is saved already; saving again would add it twice, so close and say so.
        toast(`The ${spec.noun} was saved, but the file was not: ${errorMessage(e)}`)
      }
      onSaved()
      onClose()
    } catch (e) {
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!row) return
    setBusy(true)
    setProblem('')
    try {
      await removeRow(projectId, spec.path, row.id)
      toast(`${cap(spec.noun)} removed`)
      onSaved()
      onClose()
    } catch (e) {
      setConfirming(false)
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const control = (field: Field) => {
    if (field.type === 'document') {
      const name = row?.document_name
      return (
        <DocumentField
          saved={
            typeof name === 'string' && name
              ? {
                  name,
                  type: String(row?.document_type ?? ''),
                  size: typeof row?.document_size === 'number' ? row.document_size : null,
                }
              : null
          }
          chosen={chosen}
          removing={removingFile}
          loadSaved={() => loadRecordDocument(projectId, spec.path, String(row?.id))}
          onChoose={setChosen}
          onRemove={setRemovingFile}
          disabled={busy}
        />
      )
    }
    const value = values[field.key]
    const change = (e: { target: { value: string } }) => set(field.key, e.target.value)
    if (field.type === 'textarea') {
      return <Textarea rows={3} maxLength={field.max} value={value} onChange={change} />
    }
    if (field.type === 'select') {
      const options = (adding && field.addOptions) || field.options
      return (
        <Select
          options={(options ?? []).map(([, label]) => label)}
          placeholder={field.required ? 'Select…' : 'None'}
          value={options?.find(([v]) => v === value)?.[1] ?? ''}
          onChange={(e) =>
            set(field.key, options?.find(([, l]) => l === e.target.value)?.[0] ?? '')
          }
        />
      )
    }
    if (field.type === 'specGroup') {
      // A specification keeps the name of its group.
      const names = (ctx.groups ?? []).map((g) => String(g.name))
      return (
        <Select
          options={names}
          placeholder={field.required ? 'Select…' : 'None'}
          value={names.includes(value) ? value : ''}
          onChange={(e) => set(field.key, e.target.value)}
        />
      )
    }
    if (
      field.type === 'parcel' ||
      field.type === 'approval' ||
      field.type === 'tower' ||
      field.type === 'unitType' ||
      field.type === 'spec' ||
      field.type === 'role' ||
      field.type === 'member' ||
      field.type === 'employee' ||
      field.type === 'workflow'
    ) {
      const teamPick = spec.path === 'team-members' && field.key === 'employee_id'
      const rows = teamPick
        ? assignableEmployees(
            ctx.employees ?? [],
            ctx.members ?? [],
            ctx.roles ?? [],
            values.role_id ?? '',
            row?.id,
          )
        : pickRows(field, ctx, row)
      const label = (r: Row) => pickLabel(field, r)
      const labels = rows.map(label)
      return (
        <Select
          options={labels}
          placeholder={
            !field.required
              ? 'None'
              : teamPick && rows.length === 0
                ? 'Everyone is already on the team'
                : 'Select…'
          }
          value={labels[rows.findIndex((r) => r.id === value)] ?? ''}
          onChange={(e) => set(field.key, rows[labels.indexOf(e.target.value)]?.id ?? '')}
        />
      )
    }
    return (
      <Input
        type={field.type === 'date' ? 'date' : 'text'}
        inputMode={field.type === 'number' ? 'decimal' : undefined}
        maxLength={field.max}
        value={value}
        onChange={change}
      />
    )
  }

  return (
    <Drawer
      open
      title={readOnly ? cap(spec.noun) : adding ? spec.add : `Edit ${spec.noun}`}
      subtitle={adding ? undefined : String(row?.code ?? '')}
      onClose={onClose}
      closeOnBackdrop={!busy}
      footer={
        readOnly ? (
          <div className="flex w-full items-center justify-end">
            <Button onClick={onClose}>Close</Button>
          </div>
        ) : (
          <div className="flex w-full items-center gap-2">
            {!adding &&
              (confirming ? (
                <>
                  <Button disabled={busy} onClick={() => void remove()}>
                    Yes, remove
                  </Button>
                  <Button disabled={busy} onClick={() => setConfirming(false)}>
                    Keep
                  </Button>
                </>
              ) : (
                <Button disabled={busy} onClick={() => setConfirming(true)}>
                  Remove
                </Button>
              ))}
            <span className="flex-1" />
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" form="record-form" variant="primary" disabled={busy}>
              {busy ? 'Saving…' : adding ? `Save ${spec.noun}` : 'Save changes'}
            </Button>
          </div>
        )
      }
    >
      <form id="record-form" noValidate onSubmit={save} className="flex flex-col gap-3">
        {row && spec.info && (
          <dl className="grid gap-x-4 gap-y-1 rounded-control bg-neutral-soft px-3 py-2 sm:grid-cols-2">
            {spec.info(row).map(([label, value]) => (
              <div key={label}>
                <dt className="text-caption text-foreground-muted">{label}</dt>
                <dd className="text-body font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        <fieldset disabled={readOnly} className="grid min-w-0 gap-3 sm:grid-cols-2">
          {spec.fields.map((field) => (
            <div
              key={field.key}
              className={
                field.type === 'textarea' || field.type === 'document' ? 'sm:col-span-2' : undefined
              }
            >
              <FormField label={field.label} required={field.required} error={errors[field.key]}>
                {control(field)}
              </FormField>
              {(adding && field.addHelp ? field.addHelp : field.help) && !readOnly && (
                <p className="mt-1 text-caption text-foreground-muted">
                  {adding && field.addHelp ? field.addHelp : field.help}
                </p>
              )}
            </div>
          ))}
        </fieldset>
        {problem && (
          <p
            role="alert"
            className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
          >
            {problem}
          </p>
        )}
      </form>
    </Drawer>
  )
}

/** The records a drop-down offers: a person cannot report to themselves, so their own row is left out. */
function pickRows(field: Field, ctx: Context, editing: Row | null): Row[] {
  switch (field.type) {
    case 'parcel':
      return ctx.parcels
    case 'tower':
      return ctx.towers ?? []
    case 'unitType':
      return ctx.unitTypes ?? []
    case 'spec':
      return ctx.specs ?? []
    case 'role':
      return ctx.roles ?? []
    case 'employee':
      return ctx.employees ?? []
    case 'workflow':
      return ctx.workflows ?? []
    case 'member':
      return (ctx.members ?? []).filter((m) => m.id !== editing?.id)
    default:
      return ctx.approvals
  }
}

function pickLabel(field: Field, r: Row): string {
  switch (field.type) {
    case 'parcel':
      return parcelLabel(r)
    case 'tower':
    case 'unitType':
    case 'role':
      return String(r.name)
    case 'employee': {
      const department = typeof r.department_name === 'string' ? r.department_name : ''
      return `${String(r.employee_code)} • ${String(r.full_name)}${department ? ` · ${department}` : ''}`
    }
    case 'workflow':
      return `${String(r.code)} • ${String(r.name)}`
    case 'member':
      return `${String(r.employee_name ?? '—')} • ${String(r.role_name ?? '—')}`
    default:
      return `${String(r.code)} • ${String(r.name)}`
  }
}

const cap = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)
