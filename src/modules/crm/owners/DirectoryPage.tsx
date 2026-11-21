import { useCallback, useMemo, useState } from 'react'
import { Download, Mail, Phone, Plus, Search, Send } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import {
  Avatar,
  Badge,
  Button,
  Card,
  Chip,
  Drawer,
  EmptyState,
  PageHeader,
  Segmented,
  useToast,
} from '@shared/components'
import { useCan } from '@shared/auth/useCan'
import { cn } from '@shared/utils/cn'
import { downloadBlob } from '@shared/utils/download'
import {
  customerStats,
  errorMessage,
  exportCustomers,
  listCustomers,
  PERM,
  type Customer,
  type CustomerFilters,
  type CustomerListItem,
  type KycStatus,
} from './api'
import { LoadError, Loading, OptionSelect, type Option } from './controls'
import CustomerForm from './CustomerForm'
import { useDebounced, useKeyset, useLoad, useTowers } from './hooks'
import { KYC_LABEL, KYC_STATUSES, KYC_TONE } from './labels'
import OwnerDetail from './OwnerDetail'
import SendUpdateModal from './SendUpdateModal'

/** What SendUpdateModal (messaging owners, not connected yet) reads about each owner. */
export type OwnerView = {
  id: string
  name: string
  kyc: string
  nri: boolean
  bookings: { unit?: { tower: string } }[]
}

const PAGE_SIZE = 30
const ALL = ''
const KYC_OPTIONS: Option[] = [
  { id: ALL, label: 'Any KYC' },
  ...KYC_STATUSES.map((s) => ({ id: s, label: KYC_LABEL[s] })),
]

type Props = { projectId: string; projectName: string }

export default function DirectoryPage({ projectId, projectName }: Props) {
  const toast = useToast()
  const canEdit = useCan(PERM.edit)
  const canNotify = useCan(PERM.notify)
  const towers = useTowers(projectId)
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(() => params.get('q') ?? '')
  const q = useDebounced(search)
  const [scope, setScope] = useState<'project' | 'all'>('project')
  const [kyc, setKyc] = useState(ALL)
  const [tower, setTower] = useState(ALL)
  const [nri, setNri] = useState(false)
  const [multi, setMulti] = useState(false)
  const [archived, setArchived] = useState(false)
  const [view, setView] = useState<'cards' | 'table'>('cards')
  const [adding, setAdding] = useState(false)
  const [send, setSend] = useState(false)
  const [exporting, setExporting] = useState(false)

  const filters = useMemo<CustomerFilters>(
    () => ({
      projectId: scope === 'project' ? projectId : undefined,
      towerId: tower || undefined,
      kyc: kyc ? [kyc as KycStatus] : undefined,
      nri: nri || undefined,
      minUnits: multi ? 2 : undefined,
      q,
      includeArchived: archived,
    }),
    [scope, projectId, tower, kyc, nri, multi, q, archived],
  )
  const filtered = Boolean(q.trim() || tower || kyc || nri || multi || archived)

  const list = useKeyset(
    useCallback((cursor: string | null) => listCustomers(filters, cursor, PAGE_SIZE), [filters]),
  )
  const stats = useLoad(useCallback(() => customerStats(filters), [filters]))
  const items = list.state.status === 'ready' ? list.state.data.items : []
  const selectedId = params.get('owner') ?? items[0]?.id
  const select = (id: string) => setParams({ owner: id }, { replace: true })

  const onCustomer = (c: Customer) => {
    // Write responses do not count units (`units_owned` is 0 there), so keep the listed count.
    list.patch((all) =>
      all.map((x) => (x.id === c.id ? { ...x, ...c, units_owned: x.units_owned } : x)),
    )
    stats.reload()
  }

  const exportCsv = async () => {
    setExporting(true)
    try {
      downloadBlob('owners.csv', await exportCustomers(filters))
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setExporting(false)
    }
  }

  const s = stats.state.status === 'ready' ? stats.state.data : null
  const forUpdates: OwnerView[] = items.map((c) => ({
    id: c.id,
    name: c.full_name,
    kyc: c.kyc_status === 'verified' ? 'KYC complete' : KYC_LABEL[c.kyc_status],
    nri: c.is_nri,
    bookings: [],
  }))

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Owners"
        title="Owner directory"
        subtitle={
          scope === 'project'
            ? `People who own units in ${projectName}.`
            : 'Every owner in the organization, across projects.'
        }
        actions={
          <>
            <Button disabled={exporting} onClick={() => void exportCsv()}>
              <Download size={13} className="mr-2" /> Export
            </Button>
            {canEdit && (
              <Button onClick={() => setAdding(true)}>
                <Plus size={13} className="mr-2" /> Add owner
              </Button>
            )}
            {canNotify && (
              <Button variant="primary" onClick={() => setSend(true)}>
                <Send size={13} className="mr-2" /> Send update to owners
              </Button>
            )}
          </>
        }
      />

      {s && (
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-body text-foreground-muted">
          <span>
            <strong className="text-foreground-ink">{s.total}</strong> owners
          </span>
          <span>
            <strong className="text-foreground-ink">{s.kyc_pending}</strong> KYC pending
          </span>
          <span>
            <strong className="text-foreground-ink">{s.kyc_submitted}</strong> awaiting verification
          </span>
          <span>
            <strong className="text-foreground-ink">{s.nri}</strong> NRI
          </span>
          <span>
            <strong className="text-foreground-ink">{s.multi_unit}</strong> own 2+ units
          </span>
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative">
          <Search size={14} className="absolute top-[12px] left-3 text-foreground-muted" />
          <input
            aria-label="Search owners"
            placeholder="Name, phone or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-[38px] w-[240px] rounded-control border border-line-input bg-surface pr-3 pl-8 text-input outline-none focus:border-brand"
          />
        </label>
        <div className="w-[160px]">
          <OptionSelect
            label="KYC"
            className="rounded-full"
            value={kyc}
            onChange={setKyc}
            options={KYC_OPTIONS}
          />
        </div>
        {towers.length > 0 && (
          <div className="w-[140px]">
            <OptionSelect
              label="Tower"
              className="rounded-full"
              value={tower}
              onChange={setTower}
              options={[
                { id: ALL, label: 'All towers' },
                ...towers.map((t) => ({ id: t.id, label: `Tower ${t.name}` })),
              ]}
            />
          </div>
        )}
        <Chip active={nri} onClick={() => setNri((v) => !v)}>
          NRI
        </Chip>
        <Chip active={multi} onClick={() => setMulti((v) => !v)}>
          2+ units
        </Chip>
        <Chip active={archived} onClick={() => setArchived((v) => !v)}>
          Include archived
        </Chip>
        <div className="ml-auto flex flex-wrap gap-2">
          <Segmented
            label="Owners shown"
            value={scope}
            onChange={setScope}
            options={[
              { id: 'project', label: `In ${projectName}` },
              { id: 'all', label: 'All owners' },
            ]}
          />
          <Segmented
            label="Directory view"
            value={view}
            onChange={setView}
            options={[
              { id: 'cards', label: 'Cards' },
              { id: 'table', label: 'Table' },
            ]}
          />
        </div>
      </div>

      {list.state.status === 'loading' && <Loading>Loading owners…</Loading>}
      {list.state.status === 'error' && (
        <LoadError title="Could not load the owners" message={list.state.message} />
      )}
      {list.state.status === 'ready' && (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div>
            {items.length === 0 ? (
              filtered ? (
                <Card className="py-10 text-center text-body text-foreground-muted">
                  No owners match
                </Card>
              ) : (
                <EmptyState
                  title={scope === 'project' ? `No owners in ${projectName} yet` : 'No owners yet'}
                  description="Buyers appear here once they are on a booking. Add an owner to record their details and KYC first."
                />
              )
            ) : view === 'cards' ? (
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Owners">
                {items.map((o) => (
                  <li key={o.id}>
                    <OwnerCard owner={o} selected={o.id === selectedId} onSelect={select} />
                  </li>
                ))}
              </ul>
            ) : (
              <OwnerTable owners={items} selectedId={selectedId} onSelect={select} />
            )}
            {items.length > 0 && (
              <div className="mt-3 flex items-center justify-between gap-3 text-caption text-foreground-muted">
                <span>
                  {items.length}
                  {s ? ` of ${s.total}` : ''} owners
                </span>
                {list.state.data.next_cursor && (
                  <Button
                    disabled={list.busy}
                    onClick={() => void list.more().catch((e) => toast(errorMessage(e)))}
                  >
                    {list.busy ? 'Loading…' : 'Load more'}
                  </Button>
                )}
              </div>
            )}
          </div>
          {selectedId && (
            <OwnerDetail
              key={selectedId}
              customerId={selectedId}
              projectId={projectId}
              onCustomer={onCustomer}
            />
          )}
        </div>
      )}

      {adding && (
        <Drawer
          open
          onClose={() => setAdding(false)}
          title="Add owner"
          subtitle="Record a buyer's details and KYC. They are added to a booking from the booking itself."
          className="max-w-[560px]"
        >
          <CustomerForm
            mode={{ kind: 'create' }}
            onCancel={() => setAdding(false)}
            onPick={(id) => {
              setAdding(false)
              select(id)
            }}
            onSaved={(c) => {
              setAdding(false)
              list.reload()
              stats.reload()
              select(c.id)
            }}
          />
        </Drawer>
      )}
      {canNotify && (
        <SendUpdateModal open={send} onClose={() => setSend(false)} owners={forUpdates} />
      )}
    </div>
  )
}

type CardProps = {
  owner: CustomerListItem
  selected: boolean
  onSelect: (id: string) => void
}

function OwnerCard({ owner: o, selected, onSelect }: CardProps) {
  return (
    <Card
      className={cn('cursor-pointer', selected && 'border-brand')}
      onClick={() => onSelect(o.id)}
      role="button"
      tabIndex={0}
      aria-label={`Open ${o.full_name}`}
      onKeyDown={(e) => e.key === 'Enter' && onSelect(o.id)}
    >
      <div className="flex items-center gap-3">
        <Avatar name={o.full_name} size={38} className="bg-pale text-brand" />
        <div className="min-w-0">
          <div className="truncate text-subheading">{o.full_name}</div>
          <div className="truncate text-caption text-foreground-muted">
            {o.phone ?? o.email ?? '—'}
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1">
        {o.unit_numbers.map((u) => (
          <Badge key={u} tone="info">
            {u}
          </Badge>
        ))}
        <Badge tone={KYC_TONE[o.kyc_status]}>{KYC_LABEL[o.kyc_status]}</Badge>
        {o.is_nri && <Badge tone="outline">NRI</Badge>}
        {o.archived && <Badge tone="dark">Archived</Badge>}
      </div>
      <div className="mt-2 text-caption text-foreground-muted">
        {o.units_owned} unit{o.units_owned === 1 ? '' : 's'} · {o.document_count} document
        {o.document_count === 1 ? '' : 's'}
      </div>
      <div className="mt-3 flex gap-2">
        {o.phone && (
          <a
            href={`tel:${o.phone}`}
            onClick={(e) => e.stopPropagation()}
            className="flex h-[32px] flex-1 items-center justify-center gap-2 rounded-control border border-line-button text-caption font-medium"
          >
            <Phone size={12} /> Call
          </a>
        )}
        {o.email && (
          <a
            href={`mailto:${o.email}`}
            onClick={(e) => e.stopPropagation()}
            className="flex h-[32px] flex-1 items-center justify-center gap-2 rounded-control border border-line-button text-caption font-medium"
          >
            <Mail size={12} /> Email
          </a>
        )}
      </div>
    </Card>
  )
}

type TableProps = {
  owners: readonly CustomerListItem[]
  selectedId: string | undefined
  onSelect: (id: string) => void
}

function OwnerTable({ owners, selectedId, onSelect }: TableProps) {
  return (
    <Card padded={false} className="overflow-hidden">
      <div className="thin-scroll overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-body">
          <thead>
            <tr className="text-label uppercase text-foreground-muted">
              {['Owner', 'Phone', 'Email', 'Units', 'KYC', 'Documents'].map((h) => (
                <th key={h} className="border-b border-line px-4 py-2 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {owners.map((o) => (
              <tr
                key={o.id}
                onClick={() => onSelect(o.id)}
                className={cn(
                  'cursor-pointer border-b border-line hover:bg-hover',
                  o.id === selectedId && 'bg-pale',
                )}
              >
                <td className="px-4 py-3 font-semibold">
                  {o.full_name}
                  {o.is_nri && <span className="ml-2 text-caption text-foreground-muted">NRI</span>}
                </td>
                <td className="px-4 py-3">{o.phone ?? '—'}</td>
                <td className="px-4 py-3">{o.email ?? '—'}</td>
                <td className="px-4 py-3">{o.unit_numbers.join(', ') || '—'}</td>
                <td className="px-4 py-3">
                  <Badge tone={KYC_TONE[o.kyc_status]}>{KYC_LABEL[o.kyc_status]}</Badge>
                </td>
                <td className="px-4 py-3">{o.document_count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
