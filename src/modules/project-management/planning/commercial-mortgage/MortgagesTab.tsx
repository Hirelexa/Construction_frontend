import { useState, type FormEvent } from 'react'
import { errorMessage } from '@shared/api/client'
import type { Async } from '@shared/api/useAsync'
import {
  Button,
  Checkbox,
  Drawer,
  FormField,
  Input,
  Modal,
  SearchField,
  Select,
  useToast,
  type BadgeTone,
} from '@shared/components'
import { addRow, removeRow, replaceRow, type Row } from '@modules/admin/foundation/foundationApi'
import { labelOf, type Option } from '@modules/admin/foundation/registers'
import ClientTable, { type TableColumn } from './ClientTable'
import { DrawerFooter, Problem } from './CommercialRulesTab'
import { releaseMortgage, rupees, unitScope, type GridUnit, type Tower } from './commercialApi'

const MORTGAGE_STATUS: readonly Option[] = [
  ['draft', 'Draft'],
  ['active', 'Active'],
  ['release_pending', 'Release pending'],
  ['released', 'Released'],
]

/** An active mortgage blocks sales, so it reads as a restriction. */
const TONE: Record<string, BadgeTone> = {
  draft: 'neutral',
  active: 'danger',
  release_pending: 'warning',
  released: 'success',
}

const str = (row: Row, key: string): string => {
  const value = row[key]
  return value === null || value === undefined ? '' : String(value)
}
const idsOf = (row: Row): string[] => (Array.isArray(row.unit_ids) ? row.unit_ids.map(String) : [])
const today = (): string => new Date().toISOString().slice(0, 10)

type MortgagesTabProps = {
  projectId: string
  mortgages: Async<Row[]>
  units: readonly GridUnit[]
  towers: readonly Tower[]
  onChanged: () => void
}

/** The mortgages on the project's flats: who lent, which flats, and when they are released. */
export default function MortgagesTab({
  projectId,
  mortgages,
  units,
  towers,
  onChanged,
}: MortgagesTabProps) {
  const [editing, setEditing] = useState<Row | 'new' | null>(null)
  const [releasing, setReleasing] = useState<Row | null>(null)
  const unitMap = new Map(units.map((u) => [u.id, u]))
  const towerMap = new Map(towers.map((t) => [t.id, t.name]))

  const columns: readonly TableColumn<Row>[] = [
    { label: 'Mortgage reference', text: (r) => str(r, 'code'), sub: (r) => str(r, 'purpose') },
    {
      label: 'Lender',
      text: (r) => str(r, 'lender'),
      sub: (r) => (str(r, 'mortgaged_value') ? rupees(str(r, 'mortgaged_value')) : ''),
    },
    {
      label: 'Unit scope',
      text: (r) =>
        r.status === 'released' && idsOf(r).length === 0
          ? 'All units released'
          : unitScope(idsOf(r), unitMap, towerMap),
    },
    { label: 'Release condition', text: (r) => str(r, 'release_condition') || '—' },
    {
      label: 'Status',
      text: (r) => labelOf(MORTGAGE_STATUS, str(r, 'status')),
      tone: (r) => TONE[str(r, 'status')] ?? 'neutral',
    },
  ]

  return (
    <>
      <ClientTable
        title="Mortgage register"
        add="Add mortgage"
        onAdd={() => setEditing('new')}
        rows={mortgages.data}
        error={mortgages.error}
        keyOf={(r) => r.id}
        columns={columns}
        statuses={MORTGAGE_STATUS}
        statusOf={(r) => str(r, 'status')}
        actions={(r) => (
          <>
            <Button
              size="sm"
              aria-label={`View or edit mortgage ${str(r, 'code')}`}
              onClick={() => setEditing(r)}
            >
              View / edit
            </Button>
            {(r.status === 'active' || r.status === 'release_pending') && idsOf(r).length > 0 && (
              <Button
                size="sm"
                aria-label={`Release units of ${str(r, 'code')}`}
                onClick={() => setReleasing(r)}
              >
                Release units
              </Button>
            )}
          </>
        )}
      />
      {editing !== null && (
        <MortgageDrawer
          projectId={projectId}
          row={editing === 'new' ? null : editing}
          units={units}
          towers={towers}
          onClose={() => setEditing(null)}
          onSaved={onChanged}
        />
      )}
      {releasing && (
        <ReleaseDialog
          projectId={projectId}
          row={releasing}
          units={unitMap}
          onClose={() => setReleasing(null)}
          onSaved={onChanged}
        />
      )}
    </>
  )
}

// --- The drawer ----------------------------------------------------------------------------

const AMOUNT = /^\d+(\.\d{1,2})?$/

const TEXT_FIELDS = [
  ['purpose', 'Purpose', 120, true],
  ['lender', 'Lender', 120, true],
  ['agreement_number', 'Agreement number', 60, false],
  ['release_condition', 'Release condition', 200, true],
  ['release_document', 'NOC / release document', 200, false],
  ['approver', 'Approver', 120, false],
] as const

type MortgageDrawerProps = {
  projectId: string
  row: Row | null
  units: readonly GridUnit[]
  towers: readonly Tower[]
  onClose: () => void
  onSaved: () => void
}

/** A mortgage and the flats it covers. The server marks the flats mortgaged on save. */
function MortgageDrawer({ projectId, row, units, towers, onClose, onSaved }: MortgageDrawerProps) {
  const toast = useToast()
  const [values, setValues] = useState<Record<string, string>>(() => ({
    purpose: row ? str(row, 'purpose') : '',
    lender: row ? str(row, 'lender') : '',
    agreement_number: row ? str(row, 'agreement_number') : '',
    mortgaged_value: row?.mortgaged_value ? String(Number(row.mortgaged_value)) : '',
    mortgage_date: row ? str(row, 'mortgage_date') : '',
    release_date: row ? str(row, 'release_date') : '',
    release_condition: row ? str(row, 'release_condition') : '',
    release_document: row ? str(row, 'release_document') : '',
    approver: row ? str(row, 'approver') : '',
    status: row ? str(row, 'status') : 'draft',
  }))
  const [initial] = useState<string[]>(() => (row ? idsOf(row) : []))
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(initial))
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [confirming, setConfirming] = useState(false)
  const adding = row === null
  const set = (key: string, value: string) => setValues((v) => ({ ...v, [key]: value }))

  const errors: Record<string, string> = {}
  for (const [key, label, , required] of TEXT_FIELDS) {
    if (required && !values[key].trim()) errors[key] = `Enter ${label.toLowerCase()}.`
  }
  if (values.mortgaged_value.trim() && !AMOUNT.test(values.mortgaged_value.trim()))
    errors.mortgaged_value = 'Enter a number, with up to two decimals.'
  if (values.mortgage_date && values.release_date && values.release_date < values.mortgage_date)
    errors.release_date = 'Release date cannot be before the mortgage date.'
  if (chosen.size === 0) errors.units = 'Select at least one unit.'
  const shown = submitted ? errors : {}

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    setProblem('')
    if (Object.keys(errors).length > 0) return
    const body: Record<string, unknown> = {
      ...Object.fromEntries(
        Object.entries(values).map(([key, value]) => [
          key,
          value.trim() === '' ? null : value.trim(),
        ]),
      ),
      status: values.status,
      unit_ids: [...chosen],
      // Kept as they are: the register links a mortgage to an investment or a legal risk elsewhere.
      investment_id: row?.investment_id ?? null,
      legal_risk_id: row?.legal_risk_id ?? null,
    }
    setBusy(true)
    try {
      if (row) await replaceRow(projectId, 'mortgages', row.id, body)
      else await addRow(projectId, 'mortgages', body)
      toast(adding ? 'Mortgage added' : 'Mortgage saved')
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
      await removeRow(projectId, 'mortgages', row.id)
      toast('Mortgage removed')
      onSaved()
      onClose()
    } catch (e) {
      setConfirming(false)
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Drawer
      open
      title={adding ? 'Add mortgage' : 'Edit mortgage'}
      subtitle={row ? str(row, 'code') : undefined}
      onClose={onClose}
      closeOnBackdrop={!busy}
      className="max-w-[560px]"
      footer={
        <DrawerFooter
          adding={adding}
          busy={busy}
          confirming={confirming}
          setConfirming={setConfirming}
          onRemove={() => void remove()}
          onClose={onClose}
          form="mortgage-form"
          saveLabel={adding ? 'Save mortgage' : 'Save changes'}
        />
      }
    >
      <form id="mortgage-form" noValidate onSubmit={save} className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          {TEXT_FIELDS.map(([key, label, max, required]) => (
            <FormField key={key} label={label} required={required} error={shown[key]}>
              <Input
                maxLength={max}
                value={values[key]}
                onChange={(e) => set(key, e.target.value)}
              />
            </FormField>
          ))}
          <FormField label="Mortgaged value (₹)" error={shown.mortgaged_value}>
            <Input
              inputMode="decimal"
              value={values.mortgaged_value}
              onChange={(e) => set('mortgaged_value', e.target.value)}
            />
          </FormField>
          <FormField label="Status" required>
            <Select
              options={MORTGAGE_STATUS.map(([, label]) => label)}
              value={labelOf(MORTGAGE_STATUS, values.status)}
              onChange={(e) =>
                set('status', MORTGAGE_STATUS.find(([, l]) => l === e.target.value)?.[0] ?? 'draft')
              }
            />
          </FormField>
          <FormField label="Mortgage date">
            <Input
              type="date"
              value={values.mortgage_date}
              onChange={(e) => set('mortgage_date', e.target.value)}
            />
          </FormField>
          <FormField label="Release date" error={shown.release_date}>
            <Input
              type="date"
              value={values.release_date}
              onChange={(e) => set('release_date', e.target.value)}
            />
          </FormField>
        </div>
        <UnitPicker
          units={units}
          towers={towers}
          chosen={chosen}
          own={initial}
          onChange={setChosen}
          error={shown.units}
        />
        {problem && <Problem text={problem} />}
      </form>
    </Drawer>
  )
}

type UnitPickerProps = {
  units: readonly GridUnit[]
  towers: readonly Tower[]
  chosen: ReadonlySet<string>
  /** The flats already on this mortgage: they stay choosable though they are mortgaged. */
  own: readonly string[]
  onChange: (next: Set<string>) => void
  error?: string
}

/** The flats, tower by tower, to tick the ones the mortgage covers. */
function UnitPicker({ units, towers, chosen, own, onChange, error }: UnitPickerProps) {
  const [text, setText] = useState('')
  const q = text.trim().toLowerCase()
  const free = (u: GridUnit) => !u.is_mortgaged || own.includes(u.id)
  const known = new Set(towers.map((t) => t.id))
  const groups = [
    ...[...towers]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((t) => ({ id: t.id, name: t.name })),
    ...(units.some((u) => !known.has(u.tower_id)) ? [{ id: '', name: 'Other units' }] : []),
  ]
    .map((g) => ({
      ...g,
      units: units
        .filter((u) => (g.id ? u.tower_id === g.id : !known.has(u.tower_id)))
        .filter((u) => !q || u.number.toLowerCase().includes(q))
        .sort((a, b) => a.floor - b.floor || a.number.localeCompare(b.number)),
    }))
    .filter((g) => g.units.length > 0)

  const toggle = (ids: readonly string[], on: boolean) => {
    const next = new Set(chosen)
    for (const id of ids) {
      if (on) next.add(id)
      else next.delete(id)
    }
    onChange(next)
  }

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-label font-medium text-foreground-body">
        Mortgaged units <span className="text-danger">*</span>
        <span className="ml-2 font-normal text-foreground-muted">{chosen.size} selected</span>
      </legend>
      <SearchField
        placeholder="Search unit number..."
        aria-label="Search units"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onClear={() => setText('')}
      />
      <div className="thin-scroll flex max-h-[280px] flex-col gap-3 overflow-y-auto rounded-control border border-line p-3">
        {units.length === 0 ? (
          <p className="text-caption text-foreground-muted">
            No units yet. Generate the inventory first.
          </p>
        ) : groups.length === 0 ? (
          <p className="text-caption text-foreground-muted">No units match.</p>
        ) : (
          groups.map((g) => {
            const open = g.units.filter(free).map((u) => u.id)
            const all = open.length > 0 && open.every((id) => chosen.has(id))
            return (
              <div key={g.id || 'other'} className="flex flex-col gap-1">
                <Checkbox
                  label={`${g.name} (${g.units.filter((u) => chosen.has(u.id)).length}/${g.units.length})`}
                  className="font-medium"
                  checked={all}
                  disabled={open.length === 0}
                  onChange={(e) => toggle(open, e.target.checked)}
                />
                <div className="grid grid-cols-3 gap-1 pl-6 sm:grid-cols-4">
                  {g.units.map((u) => (
                    <Checkbox
                      key={u.id}
                      label={free(u) ? u.number : `${u.number} (mortgaged)`}
                      className="text-caption"
                      checked={chosen.has(u.id)}
                      disabled={!free(u)}
                      onChange={(e) => toggle([u.id], e.target.checked)}
                    />
                  ))}
                </div>
              </div>
            )
          })
        )}
      </div>
      {error && (
        <span role="alert" className="text-caption text-danger">
          {error}
        </span>
      )}
    </fieldset>
  )
}

// --- Release -------------------------------------------------------------------------------

type ReleaseDialogProps = {
  projectId: string
  row: Row
  units: ReadonlyMap<string, GridUnit>
  onClose: () => void
  onSaved: () => void
}

/** Releases some or all of a mortgage's flats, which opens them to sales again. */
function ReleaseDialog({ projectId, row, units, onClose, onSaved }: ReleaseDialogProps) {
  const toast = useToast()
  const linked = idsOf(row)
  const [date, setDate] = useState(today())
  const [document, setDocument] = useState(str(row, 'release_document'))
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(linked))
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const mortgageDate = str(row, 'mortgage_date')
  const invalid = !date
    ? 'Enter the release date.'
    : mortgageDate && date < mortgageDate
      ? 'Release date cannot be before the mortgage date.'
      : chosen.size === 0
        ? 'Select at least one unit to release.'
        : ''

  const release = async () => {
    if (invalid) {
      setProblem(invalid)
      return
    }
    setBusy(true)
    setProblem('')
    try {
      await releaseMortgage(projectId, row.id, {
        release_date: date,
        release_document: document.trim() || null,
        ...(chosen.size === linked.length ? {} : { unit_ids: [...chosen] }),
      })
      toast(`${chosen.size} ${chosen.size === 1 ? 'unit' : 'units'} released`)
      onSaved()
      onClose()
    } catch (e) {
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title={`Release units of ${str(row, 'code')}`}
      subtitle={`${str(row, 'lender')} • ${str(row, 'release_condition')}`}
      onClose={onClose}
      closeOnBackdrop={!busy}
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy} onClick={() => void release()}>
            {busy ? 'Releasing…' : `Release ${chosen.size} ${chosen.size === 1 ? 'unit' : 'units'}`}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Release date" required>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </FormField>
          <FormField label="NOC / release document">
            <Input maxLength={200} value={document} onChange={(e) => setDocument(e.target.value)} />
          </FormField>
        </div>
        <Checkbox
          label={`All ${linked.length} units`}
          className="font-medium"
          checked={chosen.size === linked.length}
          onChange={(e) => setChosen(new Set(e.target.checked ? linked : []))}
        />
        <div className="thin-scroll grid max-h-[220px] grid-cols-3 gap-1 overflow-y-auto pl-6 sm:grid-cols-4">
          {linked.map((id) => (
            <Checkbox
              key={id}
              label={units.get(id)?.number ?? id.slice(0, 8)}
              className="text-caption"
              checked={chosen.has(id)}
              onChange={(e) => {
                const next = new Set(chosen)
                if (e.target.checked) next.add(id)
                else next.delete(id)
                setChosen(next)
              }}
            />
          ))}
        </div>
        <p className="text-caption text-foreground-muted">
          Released units are no longer blocked from sales.
        </p>
        {problem && <Problem text={problem} />}
      </div>
    </Modal>
  )
}
