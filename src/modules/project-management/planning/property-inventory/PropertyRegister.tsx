import { useState, type FormEvent } from 'react'
import { Download } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import {
  Badge,
  Button,
  Drawer,
  FormField,
  Input,
  PageLink,
  SearchField,
  Select,
  useToast,
  type BadgeTone,
} from '@shared/components'
import {
  ALLOCATION,
  CONSTRUCTION,
  MORTGAGE,
  SALES,
  labelOf,
  loadUnits,
  unitCode,
  updateUnit,
  type Option,
  type Unit,
  type UnitEdit,
  type UnitFilters,
} from './inventoryApi'
import { PAGE, csvCell, downloadCsv } from './inventoryLogic'
import PagedTable, { TwoLines, type Col } from './PagedTable'
import { InlineShimmer } from '@shared/components/LoadingShimmer'

const TONE: Record<string, BadgeTone> = {
  available: 'success',
  booked: 'info',
  reserved: 'warning',
  blocked: 'danger',
  clear: 'success',
  mortgaged: 'warning',
  release_pending: 'warning',
  complete: 'success',
  in_progress: 'info',
  not_started: 'neutral',
}

const pill = (options: readonly Option[], value: string) => (
  <Badge tone={TONE[value] ?? 'neutral'}>{labelOf(options, value)}</Badge>
)

const area = (text: string): string =>
  Number(text).toLocaleString('en-IN', { maximumFractionDigits: 2 })

const towerFloor = (u: Unit): string => `${u.tower_name} / ${String(u.floor).padStart(2, '0')}`

const COLUMNS: readonly Col<Unit>[] = [
  {
    label: 'Unit / ID',
    render: (u) => <TwoLines strong main={u.number} sub={unitCode(u.inventory_number)} />,
  },
  { label: 'Tower / floor', render: towerFloor },
  { label: 'Configuration', render: (u) => u.unit_type_name },
  { label: 'Ownership', render: (u) => labelOf(ALLOCATION, u.allocation) },
  { label: 'Mortgage', render: (u) => pill(MORTGAGE, u.mortgage_state) },
  { label: 'Construction', render: (u) => pill(CONSTRUCTION, u.construction_status) },
  { label: 'Sales', render: (u) => pill(SALES, u.sales_state) },
]

const CSV: readonly [string, (u: Unit) => string][] = [
  ['Unit', (u) => u.number],
  ['ID', (u) => unitCode(u.inventory_number)],
  ['Tower / floor', towerFloor],
  ['Configuration', (u) => u.unit_type_name],
  ['Ownership', (u) => labelOf(ALLOCATION, u.allocation)],
  ['Mortgage', (u) => labelOf(MORTGAGE, u.mortgage_state)],
  ['Construction', (u) => labelOf(CONSTRUCTION, u.construction_status)],
  ['Sales', (u) => labelOf(SALES, u.sales_state)],
]

const FILTERS: readonly { key: keyof UnitFilters; label: string; options: readonly Option[] }[] = [
  { key: 'sales_state', label: 'Sales', options: SALES },
  { key: 'allocation', label: 'Ownership', options: ALLOCATION },
  { key: 'mortgage_state', label: 'Mortgage', options: MORTGAGE },
  { key: 'construction_status', label: 'Construction', options: CONSTRUCTION },
]

type PropertyRegisterProps = {
  projectId: string
  /** A unit number to search for at first (from the matrix). */
  initialSearch?: string
  onChanged: () => void
}

/** The units of the project, one row each, with their separate attributes. */
export default function PropertyRegister({
  projectId,
  initialSearch = '',
  onChanged,
}: PropertyRegisterProps) {
  const toast = useToast()
  const [text, setText] = useState(initialSearch)
  const [filters, setFilters] = useState<UnitFilters>({})
  const [page, setPage] = useState(0)
  const [version, setVersion] = useState(0)
  const [editing, setEditing] = useState<Unit | null>(null)
  const query: UnitFilters = { ...filters, q: text.trim() }
  const loaded = useAsync(
    `planning-inventory-units:${projectId}:${JSON.stringify(query)}:${page}:${version}`,
    () => loadUnits(projectId, query, PAGE, page * PAGE),
  )
  const total = loaded.data?.total ?? 0
  const filtered = Object.values(query).some(Boolean)

  const exportCsv = async () => {
    try {
      const rows: Unit[] = []
      for (let offset = 0; ; offset += 100) {
        const next = await loadUnits(projectId, query, 100, offset)
        rows.push(...next.items)
        if (rows.length >= next.total || next.items.length === 0) break
      }
      const lines = rows.map((u) => CSV.map(([, get]) => csvCell(get(u))).join(','))
      downloadCsv(
        'Property register.csv',
        [CSV.map(([h]) => csvCell(h)).join(','), ...lines].join('\n'),
      )
      toast('CSV exported')
    } catch (e) {
      toast(errorMessage(e))
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-subheading">Property register</h3>
          <p className="text-caption text-foreground-muted">
            {loaded.data ? (
              `${total} ${total === 1 ? 'unit' : 'units'}`
            ) : loaded.error === undefined ? (
              <InlineShimmer label="Loading unit count" className="h-3 w-16" />
            ) : null}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => void exportCsv()}>
            <Download size={14} className="mr-1" /> Export CSV
          </Button>
          <PageLink to="/crm/inventory">Add unit</PageLink>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          className="max-w-[220px] flex-1"
          placeholder="Search units..."
          aria-label="Search property register"
          maxLength={30}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setPage(0)
          }}
          onClear={() => {
            setText('')
            setPage(0)
          }}
        />
        {FILTERS.map((f) => {
          const all = `All ${f.label.toLowerCase()}`
          return (
            <Select
              key={f.key}
              className="max-w-[170px]"
              aria-label={`Filter by ${f.label.toLowerCase()}`}
              options={[all, ...f.options.map(([, label]) => label)]}
              value={filters[f.key] ? labelOf(f.options, filters[f.key]) : all}
              onChange={(e) => {
                const value = f.options.find(([, l]) => l === e.target.value)?.[0]
                setFilters((current) => ({ ...current, [f.key]: value }))
                setPage(0)
              }}
            />
          )
        })}
        <Button
          size="sm"
          disabled={!filtered}
          onClick={() => {
            setText('')
            setFilters({})
            setPage(0)
          }}
        >
          Clear filters
        </Button>
      </div>

      <PagedTable
        title="Property register"
        columns={COLUMNS}
        data={loaded.data}
        error={loaded.error}
        page={page}
        onPage={setPage}
        filtered={filtered}
        emptyTitle="No units yet"
        emptyHint="Use “Add unit” to set up the towers and their units in Inventory."
        openLabel={(u) => `View or edit unit ${u.number}`}
        onOpen={setEditing}
      />

      {editing && (
        <UnitDrawer
          projectId={projectId}
          unit={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setVersion((v) => v + 1)
            onChanged()
          }}
        />
      )}
    </div>
  )
}

const AREA = /^\d+(\.\d{1,2})?$/

type Draft = {
  allocation: string
  plan_reference: string
  carpet_area: string
  saleable_area: string
}

const draftOf = (u: Unit): Draft => ({
  allocation: u.allocation ?? '',
  plan_reference: u.plan_reference ?? '',
  carpet_area: String(Number(u.carpet_area)),
  saleable_area: String(Number(u.saleable_area)),
})

function problems(d: Draft): Partial<Record<keyof Draft, string>> {
  const errors: Partial<Record<keyof Draft, string>> = {}
  for (const key of ['carpet_area', 'saleable_area'] as const) {
    if (!AREA.test(d[key].trim()) || Number(d[key]) <= 0)
      errors[key] = 'Enter an area above zero, with up to two decimals.'
  }
  if (
    !errors.carpet_area &&
    !errors.saleable_area &&
    Number(d.saleable_area) < Number(d.carpet_area)
  )
    errors.saleable_area = 'Saleable area cannot be smaller than carpet area.'
  return errors
}

/** One unit: ownership, plan reference and areas can change here; the rest is owned elsewhere. */
function UnitDrawer({
  projectId,
  unit,
  onClose,
  onSaved,
}: {
  projectId: string
  unit: Unit
  onClose: () => void
  onSaved: () => void
}) {
  const toast = useToast()
  const [draft, setDraft] = useState<Draft>(() => draftOf(unit))
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const frozen = unit.status === 'booked' || unit.status === 'registered'
  const errors = submitted ? problems(draft) : {}
  const set = (key: keyof Draft, value: string) => setDraft((d) => ({ ...d, [key]: value }))

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    setProblem('')
    if (Object.keys(problems(draft)).length > 0) return
    const was = draftOf(unit)
    const body: UnitEdit = { version: unit.version }
    if (draft.allocation !== was.allocation)
      body.allocation = (draft.allocation || null) as UnitEdit['allocation']
    if (draft.plan_reference.trim() !== was.plan_reference)
      body.plan_reference = draft.plan_reference.trim() || null
    if (Number(draft.carpet_area) !== Number(was.carpet_area))
      body.carpet_area = draft.carpet_area.trim()
    if (Number(draft.saleable_area) !== Number(was.saleable_area))
      body.saleable_area = draft.saleable_area.trim()
    if (Object.keys(body).length === 1) {
      onClose()
      return
    }
    setBusy(true)
    try {
      await updateUnit(projectId, unit.id, body)
      toast('Unit saved')
      onSaved()
      onClose()
    } catch (e) {
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const readOnly: [string, string][] = [
    ['Tower / floor', towerFloor(unit)],
    ['Configuration', unit.unit_type_name],
    ['Mortgage', labelOf(MORTGAGE, unit.mortgage_state)],
    ['Construction', labelOf(CONSTRUCTION, unit.construction_status)],
    ['Sales', labelOf(SALES, unit.sales_state)],
    ['Parking allocation', unit.parking_label ?? '—'],
    ['Inventory baseline', unit.baseline_version ?? '—'],
  ]

  return (
    <Drawer
      open
      title={`Unit ${unit.number}`}
      subtitle={unitCode(unit.inventory_number)}
      onClose={onClose}
      closeOnBackdrop={!busy}
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="unit-form" variant="primary" disabled={busy || frozen}>
            {busy ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      }
    >
      <form id="unit-form" noValidate onSubmit={save} className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Ownership">
            <Select
              options={ALLOCATION.map(([, l]) => l)}
              placeholder="Not assigned"
              disabled={frozen}
              value={draft.allocation ? labelOf(ALLOCATION, draft.allocation) : ''}
              onChange={(e) =>
                set('allocation', ALLOCATION.find(([, l]) => l === e.target.value)?.[0] ?? '')
              }
            />
          </FormField>
          <FormField label="Plan reference">
            <Input
              maxLength={60}
              disabled={frozen}
              value={draft.plan_reference}
              onChange={(e) => set('plan_reference', e.target.value)}
            />
          </FormField>
          <FormField label="Carpet area (sq ft)" required error={errors.carpet_area}>
            <Input
              inputMode="decimal"
              disabled={frozen}
              value={draft.carpet_area}
              onChange={(e) => set('carpet_area', e.target.value)}
            />
          </FormField>
          <FormField label="Saleable area (sq ft)" required error={errors.saleable_area}>
            <Input
              inputMode="decimal"
              disabled={frozen}
              value={draft.saleable_area}
              onChange={(e) => set('saleable_area', e.target.value)}
            />
          </FormField>
        </div>
        <dl className="grid gap-3 sm:grid-cols-2">
          {readOnly.map(([label, value]) => (
            <div key={label} className="rounded-control border border-line px-3 py-2">
              <dt className="text-caption text-foreground-muted">{label}</dt>
              <dd className="text-body text-foreground-ink">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="rounded-control bg-info-soft px-3 py-2 text-caption text-info">
          {frozen
            ? 'This unit is booked, so its inventory data is frozen.'
            : `Saleable area today: ${area(unit.saleable_area)} sq ft. Mortgage is changed in the Mortgage register, sales status through CRM, construction from site progress and parking in the parking setup.`}
        </p>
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
