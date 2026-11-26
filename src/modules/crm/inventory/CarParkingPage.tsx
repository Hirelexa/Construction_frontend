import { useRef, useState } from 'react'
import { Upload } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  Modal,
  PageHeader,
  Pagination,
  useToast,
  type BadgeTone,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { OptionSelect } from '../owners/controls'
import {
  allotBay,
  importParking,
  listBays,
  listFlatNumbers,
  type Bay,
  type BayFilters,
  type ImportReport,
} from './extension'

const STATUS_LABEL: Record<Bay['status'], string> = {
  free: 'Free',
  allotted: 'Allotted',
  separate_sale: 'For sale',
}
const STATUS_TONE: Record<Bay['status'], BadgeTone> = {
  free: 'success',
  allotted: 'info',
  separate_sale: 'warning',
}

/** Car parking: the bays with their vehicle type, level and status, allotment and import. */
export default function CarParkingPage({ projectId }: { projectId: string }) {
  const toast = useToast()
  const canManage = useCan('inventory:manage')
  const canMove = useCan('inventory:manage')
  const [filters, setFilters] = useState<BayFilters>({ vehicleType: '', floor: '', status: '' })
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState(20)
  const [rev, setRev] = useState(0)
  const [allotting, setAllotting] = useState(false)
  const [importing, setImporting] = useState(false)

  const key = JSON.stringify(filters)
  const [pagedFor, setPagedFor] = useState(key)
  if (pagedFor !== key) {
    setPagedFor(key)
    setPage(1)
  }
  const list = useAsync(`bays:${projectId}:${key}:${page}:${rows}:${rev}`, () =>
    listBays(projectId, filters, page, rows),
  )
  const data = list.data
  const floors = [
    ...new Set((data?.items ?? []).flatMap((b) => (b.floor === null ? [] : [b.floor]))),
  ].sort((a, b) => a - b)
  const set = (name: keyof BayFilters, value: string) =>
    setFilters((f) => ({ ...f, [name]: value }))
  const refresh = () => setRev((r) => r + 1)
  const filtered = Boolean(filters.vehicleType || filters.floor || filters.status)

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Inventory"
        title="Parking"
        subtitle="Select a parking to view details and book"
        actions={
          <>
            <Button disabled={!canManage} onClick={() => setImporting(true)}>
              <Upload size={14} className="mr-2" /> Bulk import
            </Button>
            <Button
              variant="primary"
              disabled={!canMove}
              title={canMove ? undefined : 'You need the Manage inventory permission'}
              onClick={() => setAllotting(true)}
            >
              Allot parking
            </Button>
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-[150px]">
          <OptionSelect
            label="Vehicle type"
            className="rounded-full"
            value={filters.vehicleType}
            onChange={(v) => set('vehicleType', v)}
            options={[
              { id: '', label: 'Vehicle type' },
              { id: 'car', label: 'Car' },
              { id: 'bike', label: 'Bike' },
            ]}
          />
        </div>
        <div className="w-[130px]">
          <OptionSelect
            label="Floors"
            className="rounded-full"
            value={filters.floor}
            onChange={(v) => set('floor', v)}
            options={[
              { id: '', label: 'Floors' },
              ...floors.map((n) => ({ id: String(n), label: `Floor ${n}` })),
              ...(filters.floor && !floors.includes(Number(filters.floor))
                ? [{ id: filters.floor, label: `Floor ${filters.floor}` }]
                : []),
            ]}
          />
        </div>
        <div className="w-[130px]">
          <OptionSelect
            label="Status"
            className="rounded-full"
            value={filters.status}
            onChange={(v) => set('status', v)}
            options={[
              { id: '', label: 'Status' },
              { id: 'free', label: 'Free' },
              { id: 'allotted', label: 'Allotted' },
              { id: 'separate_sale', label: 'For sale' },
            ]}
          />
        </div>
      </div>

      {!!list.error && (
        <EmptyState title="Could not load the parking" description={errorMessage(list.error)} />
      )}
      {!data && !list.error && (
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading the parking…
          </p>
        </Card>
      )}
      {data && data.items.length === 0 && (
        <EmptyState
          title="No parkings available"
          description={
            filtered
              ? 'No bay matches these filters.'
              : 'Add the parking lots of this tower name with Bulk import.'
          }
        />
      )}
      {data && data.items.length > 0 && (
        <Card padded={false}>
          <div className="thin-scroll overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-body">
              <thead>
                <tr className="text-label uppercase text-foreground-muted">
                  {['Parking area', 'Bay', 'Vehicle type', 'Floor', 'Status', 'Flat'].map((h) => (
                    <th key={h} className="border-b border-line px-3 py-3 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.items.map((b) => (
                  <tr key={b.id} className="border-b border-line">
                    <td className="px-3 py-3 font-semibold">{b.area_name}</td>
                    <td className="px-3 py-3">{b.bay_number}</td>
                    <td className="px-3 py-3">{b.vehicle_type === 'bike' ? 'Bike' : 'Car'}</td>
                    <td className="px-3 py-3">{b.floor ?? '—'}</td>
                    <td className="px-3 py-3">
                      <Badge tone={STATUS_TONE[b.status]}>{STATUS_LABEL[b.status]}</Badge>
                    </td>
                    <td className="px-3 py-3">{b.unit_number ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-3 py-3">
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

      <AllotModal
        open={allotting}
        projectId={projectId}
        onClose={() => setAllotting(false)}
        onDone={() => {
          setAllotting(false)
          refresh()
          toast('Parking allotted.')
        }}
      />
      <ImportModal
        open={importing}
        projectId={projectId}
        onClose={() => setImporting(false)}
        onDone={() => {
          setImporting(false)
          refresh()
        }}
      />
    </div>
  )
}

function AllotModal({
  open,
  projectId,
  onClose,
  onDone,
}: {
  open: boolean
  projectId: string
  onClose: () => void
  onDone: () => void
}) {
  const toast = useToast()
  const free = useAsync(open ? `free-bays:${projectId}` : 'free-bays:closed', () =>
    open
      ? listBays(projectId, { vehicleType: '', floor: '', status: 'free' }, 1, 100)
      : Promise.resolve(null),
  )
  const flats = useAsync(open ? `flat-numbers:${projectId}` : 'flat-numbers:closed', () =>
    open ? listFlatNumbers(projectId) : Promise.resolve(null),
  )
  const [bayId, setBayId] = useState('')
  const [unitId, setUnitId] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async () => {
    const bay = free.data?.items.find((b) => b.id === bayId)
    if (!bay) return
    setBusy(true)
    try {
      await allotBay(projectId, bay, unitId)
      setBayId('')
      setUnitId('')
      onDone()
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title="Allot parking"
      subtitle="Give a free bay to a flat."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={busy || !bayId || !unitId}
            onClick={() => void save()}
          >
            {busy ? 'Saving…' : 'Allot'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField label="Free bay">
          <OptionSelect
            label="Free bay"
            value={bayId}
            onChange={setBayId}
            options={[
              { id: '', label: 'Choose a bay' },
              ...(free.data?.items ?? []).map((b) => ({
                id: b.id,
                label: `${b.area_name} · bay ${b.bay_number} · ${b.vehicle_type === 'bike' ? 'Bike' : 'Car'}`,
              })),
            ]}
          />
        </FormField>
        <FormField label="Flat">
          <OptionSelect
            label="Flat"
            value={unitId}
            onChange={setUnitId}
            options={[
              { id: '', label: 'Choose a flat' },
              ...(flats.data ?? []).map((u) => ({ id: u.id, label: u.number })),
            ]}
          />
        </FormField>
      </div>
    </Modal>
  )
}

function ImportModal({
  open,
  projectId,
  onClose,
  onDone,
}: {
  open: boolean
  projectId: string
  onClose: () => void
  onDone: () => void
}) {
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [report, setReport] = useState<ImportReport | null>(null)
  const [busy, setBusy] = useState(false)

  const check = async (chosen: File) => {
    setFile(chosen)
    setReport(null)
    setBusy(true)
    try {
      setReport(await importParking(projectId, chosen, true))
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  const run = async () => {
    if (!file) return
    setBusy(true)
    try {
      const done = await importParking(projectId, file, false)
      toast(`${done.created} bays added, ${done.updated} updated.`)
      setFile(null)
      setReport(null)
      onDone()
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title="Bulk import parking"
      subtitle="Choose a CSV of bays. Every row is checked first; nothing is written until you import."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" disabled={busy || !report?.ok} onClick={() => void run()}>
            {busy ? 'Working…' : 'Import'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <input
          ref={input}
          type="file"
          accept=".csv,text/csv"
          aria-label="Parking CSV file"
          onChange={(e) => e.target.files?.[0] && void check(e.target.files[0])}
        />
        {report && (
          <div className="rounded-card border border-line px-3 py-3 text-body">
            <p>
              {report.created} to add, {report.updated} to update, {report.unchanged} unchanged.
            </p>
            {report.errors.length > 0 && (
              <ul role="alert" className="mt-2 list-disc pl-5 text-danger">
                {report.errors.slice(0, 8).map((e) => (
                  <li key={`${e.row}-${e.message}`}>
                    Row {e.row}: {e.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
