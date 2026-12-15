import { useMemo, useState } from 'react'
import { Columns3, Download, Plus, Search, Tag, Upload } from 'lucide-react'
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
  Pagination,
  Popover,
  useToast,
  type BadgeTone,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { UNIT_STATUSES, UNIT_STATUS_LABEL } from '@shared/data/selectors'
import type { UnitStatus } from '@shared/data/types'
import { downloadBlob } from '@shared/utils/download'
import { inr } from '@shared/utils/format'
import { OptionSelect } from '../owners/controls'
import AddStructureModal from './AddStructureModal'
import ImportFlatsModal from './ImportFlatsModal'
import {
  bulkLabels,
  exportFlats,
  flatTotals,
  listFlats,
  loadStructure,
  saveFlatDetails,
  type FlatFilters,
  type FlatRow,
} from './extension'

const TONE: Record<UnitStatus, BadgeTone> = {
  open: 'success',
  not_released: 'neutral',
  hold: 'warning',
  booked: 'info',
  registered: 'outline',
}

const NONE: FlatFilters = {
  q: '',
  towerId: '',
  floor: '',
  facing: '',
  typeIds: [],
  areaMin: '',
  areaMax: '',
  status: '',
  label: '',
  mortgaged: '',
}

const FACINGS = [
  'North',
  'South',
  'East',
  'West',
  'North-East',
  'North-West',
  'South-East',
  'South-West',
]

const yes = (v: boolean) => (v ? 'Yes' : 'No')
const rupees = (v: string | null) => (v === null ? '—' : inr(Number(v)))

type Column = { id: string; label: string; render: (f: FlatRow) => React.ReactNode }

const COLUMNS: Column[] = [
  { id: 'floor', label: 'Floor no', render: (f) => f.floor },
  { id: 'bhk', label: 'BHK', render: (f) => (f.bedrooms ? `${f.bedrooms} BHK` : f.unit_type_name) },
  { id: 'facing', label: 'Facing', render: (f) => f.facing },
  {
    id: 'area',
    label: 'Total area (sq.ft)',
    render: (f) => `${Number(f.saleable_area).toLocaleString('en-IN')} sq ft`,
  },
  {
    id: 'status',
    label: 'Status',
    render: (f) => <Badge tone={TONE[f.status]}>{UNIT_STATUS_LABEL[f.status]}</Badge>,
  },
  {
    id: 'labels',
    label: 'Labels',
    render: (f) =>
      f.labels.length ? (
        <span className="flex flex-wrap gap-1">
          {f.labels.map((l) => (
            <Badge key={l} tone="outline">
              {l}
            </Badge>
          ))}
        </span>
      ) : (
        '—'
      ),
  },
  { id: 'corpus', label: 'Corpus fund', render: (f) => rupees(f.corpus_fund) },
  { id: 'maintenance', label: 'Maintenance deposit', render: (f) => rupees(f.maintenance_deposit) },
  { id: 'north', label: 'North', render: (f) => f.north ?? '—' },
  { id: 'south', label: 'South', render: (f) => f.south ?? '—' },
  { id: 'east', label: 'East', render: (f) => f.east ?? '—' },
  { id: 'west', label: 'West', render: (f) => f.west ?? '—' },
  { id: 'ready', label: 'Ready to move in', render: (f) => yes(f.ready_to_move_in) },
  { id: 'corner', label: 'Corner', render: (f) => yes(f.is_corner) },
  { id: 'mortgaged', label: 'Mortgaged', render: (f) => yes(f.is_mortgaged) },
  { id: 'associate', label: 'Associate', render: (f) => f.associate_name ?? '—' },
]

const HIDDEN_AT_FIRST = ['ready', 'corner', 'mortgaged', 'associate', 'north', 'south']

/**
 * The Inventory list: every flat of the project in a table with the filters, the column picker,
 * the export and the bulk label actions of the reference, and a form for each flat's facts.
 */
export default function InventoryListPage({ projectId }: { projectId: string }) {
  const toast = useToast()
  const canManage = useCan('inventory:manage')
  const [filters, setFilters] = useState<FlatFilters>(NONE)
  const [bhk, setBhk] = useState('')
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState(20)
  const [rev, setRev] = useState(0)
  const [hidden, setHidden] = useState<Set<string>>(new Set(HIDDEN_AT_FIRST))
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [editing, setEditing] = useState<FlatRow | null>(null)
  const [labelling, setLabelling] = useState<'add' | 'remove' | null>(null)
  const [importing, setImporting] = useState(false)
  const [addStructure, setAddStructure] = useState(false)
  const [exporting, setExporting] = useState(false)

  const structure = useAsync(`structure:${projectId}`, () => loadStructure(projectId))
  const typeIds = useMemo(
    () =>
      bhk
        ? (structure.data?.unit_types ?? [])
            .filter((t) => String(t.bedrooms) === bhk)
            .map((t) => t.id)
        : [],
    [bhk, structure.data],
  )
  const active: FlatFilters = useMemo(() => ({ ...filters, typeIds }), [filters, typeIds])
  const key = JSON.stringify(active)
  // Another filter starts again at the first page.
  const [pagedFor, setPagedFor] = useState(key)
  if (pagedFor !== key) {
    setPagedFor(key)
    setPage(1)
    setSelected(new Set())
  }

  const list = useAsync(`flats:${projectId}:${key}:${page}:${rows}:${rev}`, () =>
    listFlats(projectId, active, page, rows),
  )
  const totals = useAsync(`flat-totals:${projectId}:${key}:${rev}`, () =>
    flatTotals(projectId, active),
  )
  const set = <K extends keyof FlatFilters>(name: K, value: FlatFilters[K]) =>
    setFilters((f) => ({ ...f, [name]: value }))

  const data = list.data
  const bedrooms = [
    ...new Set((structure.data?.unit_types ?? []).flatMap((t) => (t.bedrooms ? [t.bedrooms] : []))),
  ].sort((a, b) => a - b)
  const floors = Array.from(
    { length: Math.max(0, ...(structure.data?.towers ?? []).map((t) => t.floors)) + 1 },
    (_, i) => i,
  )
  const labelsSeen = [...new Set((data?.items ?? []).flatMap((f) => f.labels))].sort()
  const shown = COLUMNS.filter((c) => !hidden.has(c.id))

  const refresh = () => setRev((r) => r + 1)
  const exportFile = async () => {
    setExporting(true)
    try {
      downloadBlob('inventory.csv', await exportFlats(projectId, active))
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setExporting(false)
    }
  }
  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s)
      if (!next.delete(id)) next.add(id)
      return next
    })

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Inventory"
        title="Inventory"
        subtitle="Access and manage all inventory"
        actions={
          <>
            {canManage && (
              <>
                <Button onClick={() => setAddStructure(true)}>
                  <Plus size={14} className="mr-2" /> Add towers &amp; flats
                </Button>
                <Button onClick={() => setImporting(true)}>
                  <Upload size={14} className="mr-2" /> Import
                </Button>
              </>
            )}
            <Button disabled={exporting} onClick={() => void exportFile()}>
              <Download size={14} className="mr-2" /> Export
            </Button>
            <Popover
              align="right"
              trigger={({ toggle: open }) => (
                <Button onClick={open}>
                  <Columns3 size={14} className="mr-2" /> Columns
                  {hidden.size > 0 && (
                    <span className="ml-2 text-caption text-foreground-muted">
                      {hidden.size} hidden
                    </span>
                  )}
                </Button>
              )}
            >
              {() => (
                <div className="flex max-h-[320px] w-[220px] flex-col gap-2 overflow-y-auto p-2">
                  {COLUMNS.map((c) => (
                    <Checkbox
                      key={c.id}
                      checked={!hidden.has(c.id)}
                      onChange={() =>
                        setHidden((h) => {
                          const next = new Set(h)
                          if (!next.delete(c.id)) next.add(c.id)
                          return next
                        })
                      }
                      label={c.label}
                    />
                  ))}
                </div>
              )}
            </Popover>
            <Popover
              align="right"
              trigger={({ toggle: open }) => (
                <Button disabled={!canManage || selected.size === 0} onClick={open}>
                  <Tag size={14} className="mr-2" /> Bulk actions
                </Button>
              )}
            >
              {(close) => (
                <div className="flex w-[200px] flex-col p-1">
                  <button
                    type="button"
                    className="rounded-control px-3 py-2 text-left text-body hover:bg-hover"
                    onClick={() => (close(), setLabelling('add'))}
                  >
                    Add a label
                  </button>
                  <button
                    type="button"
                    className="rounded-control px-3 py-2 text-left text-body hover:bg-hover"
                    onClick={() => (close(), setLabelling('remove'))}
                  >
                    Remove a label
                  </button>
                </div>
              )}
            </Popover>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <label className="relative">
          <Search size={14} className="absolute top-[12px] left-3 text-foreground-muted" />
          <input
            aria-label="Search by flat number"
            placeholder="Flat no"
            value={filters.q}
            onChange={(e) => set('q', e.target.value)}
            className="h-[38px] w-[170px] rounded-control border border-line-input bg-surface pr-3 pl-8 text-input outline-none focus:border-brand"
          />
        </label>
        <div className="w-[140px]">
          <OptionSelect
            label="Tower name"
            className="rounded-full"
            value={filters.towerId}
            onChange={(v) => set('towerId', v)}
            options={[
              { id: '', label: 'Tower name' },
              ...(structure.data?.towers ?? []).map((t) => ({ id: t.id, label: t.name })),
            ]}
          />
        </div>
        <div className="w-[120px]">
          <OptionSelect
            label="Floor no"
            className="rounded-full"
            value={filters.floor}
            onChange={(v) => set('floor', v)}
            options={[
              { id: '', label: 'Floor no' },
              ...floors.map((n) => ({ id: String(n), label: `Floor ${n}` })),
            ]}
          />
        </div>
        <div className="w-[120px]">
          <OptionSelect
            label="Facing"
            className="rounded-full"
            value={filters.facing}
            onChange={(v) => set('facing', v)}
            options={[{ id: '', label: 'Facing' }, ...FACINGS.map((f) => ({ id: f, label: f }))]}
          />
        </div>
        <div className="w-[100px]">
          <OptionSelect
            label="BHK"
            className="rounded-full"
            value={bhk}
            onChange={setBhk}
            options={[
              { id: '', label: 'BHK' },
              ...bedrooms.map((n) => ({ id: String(n), label: `${n} BHK` })),
            ]}
          />
        </div>
        <label className="flex items-center gap-1 text-caption text-foreground-muted">
          Total area
          <input
            aria-label="Minimum total area"
            placeholder="Min"
            inputMode="decimal"
            value={filters.areaMin}
            onChange={(e) => set('areaMin', e.target.value)}
            className="h-[38px] w-[80px] rounded-control border border-line-input bg-surface px-2 text-input"
          />
          –
          <input
            aria-label="Maximum total area"
            placeholder="Max"
            inputMode="decimal"
            value={filters.areaMax}
            onChange={(e) => set('areaMax', e.target.value)}
            className="h-[38px] w-[80px] rounded-control border border-line-input bg-surface px-2 text-input"
          />
        </label>
        <div className="w-[130px]">
          <OptionSelect
            label="Status"
            className="rounded-full"
            value={filters.status}
            onChange={(v) => set('status', v)}
            options={[
              { id: '', label: 'Status' },
              ...UNIT_STATUSES.map((s) => ({ id: s, label: UNIT_STATUS_LABEL[s] })),
            ]}
          />
        </div>
        <div className="w-[120px]">
          <OptionSelect
            label="Label"
            className="rounded-full"
            value={filters.label}
            onChange={(v) => set('label', v)}
            options={[
              { id: '', label: 'Label' },
              ...(filters.label && !labelsSeen.includes(filters.label)
                ? [{ id: filters.label, label: filters.label }]
                : []),
              ...labelsSeen.map((l) => ({ id: l, label: l })),
            ]}
          />
        </div>
        <div className="w-[130px]">
          <OptionSelect
            label="Mortgaged"
            className="rounded-full"
            value={filters.mortgaged}
            onChange={(v) => set('mortgaged', v as FlatFilters['mortgaged'])}
            options={[
              { id: '', label: 'Mortgaged' },
              { id: 'yes', label: 'Mortgaged: yes' },
              { id: 'no', label: 'Mortgaged: no' },
            ]}
          />
        </div>
      </div>

      {!!list.error && (
        <EmptyState title="Could not load the inventory" description={errorMessage(list.error)} />
      )}
      {!data && !list.error && (
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading the inventory…
          </p>
        </Card>
      )}
      {data && data.items.length === 0 && (
        <EmptyState title="No flats match" description="Change the filters to see more flats." />
      )}
      {data && data.items.length > 0 && (
        <Card padded={false}>
          <div className="thin-scroll overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-body">
              <thead>
                <tr className="text-label uppercase text-foreground-muted">
                  <th className="border-b border-line px-3 py-3">
                    <Checkbox
                      checked={data.items.every((f) => selected.has(f.id))}
                      onChange={() =>
                        setSelected(
                          data.items.every((f) => selected.has(f.id))
                            ? new Set()
                            : new Set(data.items.map((f) => f.id)),
                        )
                      }
                      label={<span className="sr-only">Select all flats on this page</span>}
                    />
                  </th>
                  <th className="border-b border-line px-3 py-3 font-medium">Flat no</th>
                  {shown.map((c) => (
                    <th key={c.id} className="border-b border-line px-3 py-3 font-medium">
                      {c.label}
                    </th>
                  ))}
                  {canManage && <th className="border-b border-line px-3 py-3" />}
                </tr>
              </thead>
              <tbody>
                {data.items.map((f) => (
                  <tr key={f.id} className="border-b border-line">
                    <td className="px-3 py-3">
                      <Checkbox
                        checked={selected.has(f.id)}
                        onChange={() => toggle(f.id)}
                        label={<span className="sr-only">Select flat {f.number}</span>}
                      />
                    </td>
                    <td className="px-3 py-3 font-semibold">
                      {f.number}
                      <span className="ml-2 text-caption font-normal text-foreground-muted">
                        {f.tower_name}
                      </span>
                    </td>
                    {shown.map((c) => (
                      <td key={c.id} className="px-3 py-3">
                        {c.render(f)}
                      </td>
                    ))}
                    {canManage && (
                      <td className="px-3 py-3">
                        <Button onClick={() => setEditing(f)}>Edit details</Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-3 text-caption text-foreground-muted">
            <span>
              Showing {(page - 1) * rows + 1} to {(page - 1) * rows + data.items.length} of{' '}
              {data.total} results
            </span>
            <span>
              Total saleable area:{' '}
              <strong className="text-foreground-ink">
                {totals.data ? Number(totals.data.saleable_area).toLocaleString('en-IN') : '…'}{' '}
                Sq.Ft
              </strong>
            </span>
            <Pagination
              page={page}
              rows={rows}
              total={data.total}
              onPage={setPage}
              onRows={(n) => (setRows(n), setPage(1))}
              rowOptions={[20, 50, 100]}
            />
          </div>
        </Card>
      )}

      {importing && (
        <ImportFlatsModal
          projectId={projectId}
          onClose={() => setImporting(false)}
          onImported={refresh}
        />
      )}
      <AddStructureModal
        open={addStructure}
        onClose={() => setAddStructure(false)}
        projectId={projectId}
        onDone={refresh}
      />
      <DetailsModal
        flat={editing}
        projectId={projectId}
        onClose={() => setEditing(null)}
        onSaved={() => (setEditing(null), refresh())}
      />
      <LabelModal
        mode={labelling}
        count={selected.size}
        onClose={() => setLabelling(null)}
        onDone={async (label) => {
          const ids = [...selected]
          try {
            const result = await bulkLabels(
              projectId,
              ids,
              labelling === 'add' ? [label] : [],
              labelling === 'remove' ? [label] : [],
            )
            toast(`${result.changed} flats changed.`)
            setLabelling(null)
            setSelected(new Set())
            refresh()
          } catch (error) {
            toast(errorMessage(error))
          }
        }}
      />
    </div>
  )
}

function LabelModal({
  mode,
  count,
  onClose,
  onDone,
}: {
  mode: 'add' | 'remove' | null
  count: number
  onClose: () => void
  onDone: (label: string) => Promise<void>
}) {
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <Modal
      open={mode !== null}
      title={mode === 'remove' ? 'Remove a label' : 'Add a label'}
      subtitle={`${count} selected flats`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={busy || !label.trim() || label.includes(',')}
            onClick={async () => {
              setBusy(true)
              await onDone(label.trim())
              setBusy(false)
              setLabel('')
            }}
          >
            {mode === 'remove' ? 'Remove' : 'Add'}
          </Button>
        </>
      }
    >
      <FormField label="Label">
        <Input
          aria-label="Label"
          maxLength={40}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
      </FormField>
    </Modal>
  )
}

function DetailsModal({
  flat,
  projectId,
  onClose,
  onSaved,
}: {
  flat: FlatRow | null
  projectId: string
  onClose: () => void
  onSaved: () => void
}) {
  // Keyed by the flat so the form starts from that flat's values each time.
  if (!flat) return null
  return (
    <DetailsForm
      key={flat.id}
      flat={flat}
      projectId={projectId}
      onClose={onClose}
      onSaved={onSaved}
    />
  )
}

/** The Agreement of Sale's area statement, kept on the flat. */
const AREA_FIELDS = [
  ['balcony_area', 'Balcony area (sq ft)'],
  ['walls_area', 'Walls area (sq ft)'],
  ['common_area', 'Common area (sq ft)'],
  ['land_share', 'Undivided land share (sq yds)'],
] as const

function DetailsForm({
  flat,
  projectId,
  onClose,
  onSaved,
}: {
  flat: FlatRow
  projectId: string
  onClose: () => void
  onSaved: () => void
}) {
  const toast = useToast()
  const [labels, setLabels] = useState(flat.labels.join(', '))
  const [mortgaged, setMortgaged] = useState(flat.is_mortgaged)
  const [corner, setCorner] = useState(flat.is_corner)
  const [ready, setReady] = useState(flat.ready_to_move_in)
  const [corpus, setCorpus] = useState(flat.corpus_fund ?? '')
  const [maintenance, setMaintenance] = useState(flat.maintenance_deposit ?? '')
  const [allocation, setAllocation] = useState<string>(flat.allocation ?? '')
  // The area statement the Agreement of Sale prints.
  const [areas, setAreas] = useState({
    balcony_area: flat.balcony_area ?? '',
    walls_area: flat.walls_area ?? '',
    common_area: flat.common_area ?? '',
    land_share: flat.land_share ?? '',
  })
  const [sides, setSides] = useState({
    north: flat.north ?? '',
    south: flat.south ?? '',
    east: flat.east ?? '',
    west: flat.west ?? '',
  })
  const [busy, setBusy] = useState(false)
  const orNull = (v: string) => v.trim() || null

  const save = async () => {
    setBusy(true)
    try {
      await saveFlatDetails(projectId, flat.id, {
        labels: labels
          .split(',')
          .map((l) => l.trim())
          .filter(Boolean),
        is_mortgaged: mortgaged,
        is_corner: corner,
        ready_to_move_in: ready,
        corpus_fund: orNull(corpus),
        maintenance_deposit: orNull(maintenance),
        allocation: allocation === '' ? null : (allocation as 'landowner' | 'developer'),
        balcony_area: orNull(areas.balcony_area),
        walls_area: orNull(areas.walls_area),
        common_area: orNull(areas.common_area),
        land_share: orNull(areas.land_share),
        north: orNull(sides.north),
        south: orNull(sides.south),
        east: orNull(sides.east),
        west: orNull(sides.west),
      })
      toast(`Flat ${flat.number} saved.`)
      onSaved()
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title={`Flat ${flat.number}`}
      subtitle="Labels, flags, deposits, the area statement and the dimensions of each side."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" disabled={busy} onClick={() => void save()}>
            {busy ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField label="Labels (separated by commas)">
          <Input aria-label="Labels" value={labels} onChange={(e) => setLabels(e.target.value)} />
        </FormField>
        <div className="flex flex-wrap gap-4">
          <Checkbox
            checked={mortgaged}
            onChange={() => setMortgaged(!mortgaged)}
            label="Mortgaged"
          />
          <Checkbox checked={corner} onChange={() => setCorner(!corner)} label="Corner" />
          <Checkbox checked={ready} onChange={() => setReady(!ready)} label="Ready to move in" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Corpus fund">
            <Input
              aria-label="Corpus fund"
              inputMode="decimal"
              value={corpus}
              onChange={(e) => setCorpus(e.target.value)}
            />
          </FormField>
          <FormField label="Maintenance deposit">
            <Input
              aria-label="Maintenance deposit"
              inputMode="decimal"
              value={maintenance}
              onChange={(e) => setMaintenance(e.target.value)}
            />
          </FormField>
          <FormField label="Owner share">
            <select
              aria-label="Owner share"
              className="h-[38px] w-full rounded-control border border-line-input bg-surface px-3 text-input"
              value={allocation}
              onChange={(e) => setAllocation(e.target.value)}
            >
              <option value="">Not set</option>
              <option value="landowner">Landowners' share</option>
              <option value="developer">Developer's share</option>
            </select>
          </FormField>
          {AREA_FIELDS.map(([key, label]) => (
            <FormField key={key} label={label}>
              <Input
                aria-label={label}
                inputMode="decimal"
                value={areas[key]}
                onChange={(e) => setAreas({ ...areas, [key]: e.target.value })}
              />
            </FormField>
          ))}
          {(['north', 'south', 'east', 'west'] as const).map((side) => (
            <FormField key={side} label={side[0].toUpperCase() + side.slice(1)}>
              <Input
                aria-label={side[0].toUpperCase() + side.slice(1)}
                maxLength={60}
                value={sides[side]}
                onChange={(e) => setSides({ ...sides, [side]: e.target.value })}
              />
            </FormField>
          ))}
        </div>
      </div>
    </Modal>
  )
}
