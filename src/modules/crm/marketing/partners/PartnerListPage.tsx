import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { BarChart3, ChevronDown, Download, MoreHorizontal, Plus, Search, Users } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useSession } from '@shared/auth/session'
import { useCan } from '@shared/auth/useCan'
import {
  Avatar,
  Badge,
  Button,
  DataTable,
  EmptyState,
  MenuItem,
  MultiSelect,
  PageHeader,
  Pagination,
  Popover,
  useToast,
  type Column,
} from '@shared/components'
import {
  ROWS_PER_PAGE,
  exportPartners,
  filterQuery,
  getPartner,
  listPartners,
  listPeople,
  loadFacets,
  type BulkActionName,
  type BulkResult,
  type Partner,
  type PartnerFilter,
  type PartnerRow,
  type PartnerStatus,
  type StatusAction,
} from './api'
import { BulkActionModal, StatusActionModal } from './actions'
import {
  ACTION_LABEL,
  BULK_LABEL,
  NEXT_ACTIONS,
  STATUSES,
  STATUS_LABEL,
  STATUS_TONE,
  phoneText,
} from './format'
import PartnerFormDrawer from './PartnerFormDrawer'

const LIST_KEYS = ['label', 'manager', 'locality', 'pincode'] as const
type ListKey = (typeof LIST_KEYS)[number]

function readFilter(params: URLSearchParams): PartnerFilter {
  return {
    q: params.get('q') ?? '',
    status: params
      .getAll('status')
      .filter((s): s is PartnerStatus => STATUSES.includes(s as PartnerStatus)),
    label: params.getAll('label'),
    manager: params.getAll('manager'),
    locality: params.getAll('locality'),
    pincode: params.getAll('pincode'),
  }
}

const BULK_ACTIONS: readonly { id: BulkActionName; needs: 'manage' | 'approve' }[] = [
  { id: 'add_label', needs: 'manage' },
  { id: 'remove_label', needs: 'manage' },
  { id: 'assign_source_manager', needs: 'manage' },
  { id: 'suspend', needs: 'approve' },
  { id: 'reactivate', needs: 'approve' },
]

/** A filter button with a searchable checklist, as on the Sales lists. */
function FilterMenu({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: readonly string[]
  value: readonly string[]
  onChange: (next: string[]) => void
}) {
  return (
    <Popover
      className="w-[260px]"
      trigger={({ toggle }) => (
        <Button onClick={toggle} aria-label={`Filter by ${label.toLowerCase()}`}>
          {label}
          {value.length > 0 && (
            <Badge tone="dark" className="ml-2">
              {value.length}
            </Badge>
          )}
          <ChevronDown size={14} className="ml-2 text-foreground-muted" aria-hidden="true" />
        </Button>
      )}
    >
      {() =>
        options.length ? (
          <MultiSelect
            options={options}
            value={value}
            onChange={onChange}
            searchPlaceholder={`Search ${label.toLowerCase()}`}
          />
        ) : (
          <p className="px-2 py-3 text-caption text-foreground-muted">Nothing to filter by yet</p>
        )
      }
    </Popover>
  )
}

/** The Partner List: every channel partner of the organization, filtered and paged by the server. */
export default function PartnerListPage() {
  const toast = useToast()
  const navigate = useNavigate()
  const me = useSession()
  const canManage = useCan('partners:manage')
  const canApprove = useCan('partners:approve')
  const canListUsers = useCan('users:manage')

  const [params, setParams] = useSearchParams()
  const filter = useMemo(() => readFilter(params), [params])
  const filterKey = filterQuery(filter).toString()
  const page = Math.max(1, Number(params.get('page')) || 1)
  const rowsParam = Number(params.get('rows'))
  const rows = (ROWS_PER_PAGE as readonly number[]).includes(rowsParam) ? rowsParam : 20

  const [version, setVersion] = useState(0)
  const reload = () => setVersion((v) => v + 1)
  const list = useAsync(`list|${filterKey}|${page}|${rows}|${version}`, () =>
    listPartners(filter, page, rows),
  )
  const facets = useAsync(`facets|${version}`, loadFacets)

  const [search, setSearch] = useState(filter.q)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [allMatching, setAllMatching] = useState(false)
  const [bulk, setBulk] = useState<BulkActionName | null>(null)
  const [statusAction, setStatusAction] = useState<{
    row: PartnerRow
    action: StatusAction
  } | null>(null)
  const [editing, setEditing] = useState<Partner | null>(null)
  const [adding, setAdding] = useState(false)
  // Marketing's "Add channel partner" comes here with ?highlight=add: the Add partner button is
  // pointed out, and the person opens the form themselves.
  const [nudge, setNudge] = useState(() => canManage && params.get('highlight') === 'add')
  const addButton = useRef<HTMLSpanElement>(null)
  const [downloading, setDownloading] = useState(false)
  // The people who can be a source manager: the signed-in person, those already set on a partner,
  // and (with permission) every active user. They fill the Source manager filter and the bulk action.
  const people = useAsync(`people|${version}`, () =>
    listPeople({ id: me?.id ?? '', name: me?.name ?? 'Me' }, canListUsers),
  )

  /** Change the URL state. A filter change starts again at page 1 with nothing selected. */
  const update = (patch: Record<string, string | string[] | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      next.delete(k)
      if (Array.isArray(v)) v.forEach((x) => next.append(k, x))
      else if (v !== null) next.set(k, v)
    }
    if (!('page' in patch)) next.delete('page')
    if (!('page' in patch) && !('rows' in patch)) {
      setSelected(new Set())
      setAllMatching(false)
    }
    setParams(next, { replace: true })
  }

  // The link's ?highlight=add is dropped once used, so a refresh or Back does not point it out again.
  useEffect(() => {
    if (!params.has('highlight')) return
    const next = new URLSearchParams(params)
    next.delete('highlight')
    setParams(next, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The button is brought into view, and the pointing stops after a few seconds or at the first
  // click anywhere. Using the button stops it too (a keyboard press fires no pointer event).
  useEffect(() => {
    if (!nudge) return
    addButton.current?.scrollIntoView?.({ block: 'nearest' })
    const stop = () => setNudge(false)
    const timer = setTimeout(stop, 8000)
    document.addEventListener('pointerdown', stop)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('pointerdown', stop)
    }
  }, [nudge])

  // The search box waits for a pause in typing before it asks the server.
  useEffect(() => {
    if (search.trim() === filter.q.trim()) return
    const timer = setTimeout(() => update({ q: search.trim() || null }), 300)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const managerNames = people.data ?? facets.data?.managers ?? []
  const listOptions: Record<ListKey, string[]> = {
    label: facets.data?.labels ?? [],
    manager: managerNames.map((m) => m.name),
    locality: facets.data?.localities ?? [],
    pincode: facets.data?.pincodes ?? [],
  }
  /** The manager filter holds ids in the URL; the checklist shows names. */
  const shownValue = (key: ListKey): string[] =>
    key === 'manager'
      ? managerNames.filter((m) => filter.manager.includes(m.id)).map((m) => m.name)
      : filter[key]
  const setList = (key: ListKey, names: string[]) =>
    update({
      [key]:
        key === 'manager'
          ? managerNames.filter((m) => names.includes(m.name)).map((m) => m.id)
          : names,
    })

  const filtered =
    filter.q.trim() !== '' ||
    filter.status.length > 0 ||
    LIST_KEYS.some((k) => filter[k].length > 0)
  const clearAll = () => {
    setSearch('')
    update({ q: null, status: null, label: null, manager: null, locality: null, pincode: null })
  }
  // The Status menu lists the statuses by their names and the address keeps their keys.
  const setStatuses = (names: string[]) => {
    const keys = STATUSES.filter((s) => names.includes(STATUS_LABEL[s]))
    update({ status: keys.length ? keys : null })
  }

  const items = list.data?.items ?? []
  const total = list.data?.total ?? 0
  const pageAllSelected = items.length > 0 && items.every((r) => selected.has(r.id))
  const count = allMatching ? total : selected.size
  const bulkChoices = BULK_ACTIONS.filter((a) => (a.needs === 'manage' ? canManage : canApprove))

  const download = async () => {
    setDownloading(true)
    try {
      await exportPartners(filter)
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setDownloading(false)
    }
  }

  const openEdit = (row: PartnerRow) =>
    getPartner(row.id).then(setEditing, (e: unknown) => toast(errorMessage(e)))

  const rowMenu = (row: PartnerRow) => {
    const actions = canApprove ? NEXT_ACTIONS[row.status] : []
    const digits = row.phone?.replace(/\D/g, '')
    return (
      <Popover
        placement="beside"
        trigger={({ toggle }) => (
          <button
            type="button"
            aria-label={`Actions for ${row.name}`}
            title="Actions"
            onClick={toggle}
            className="flex h-[30px] w-[30px] items-center justify-center rounded-control text-foreground-muted hover:bg-hover"
          >
            <MoreHorizontal size={16} />
          </button>
        )}
      >
        {(close) => (
          <>
            <MenuItem onClick={() => (close(), navigate(`/crm/marketing/partners/${row.id}`))}>
              View profile
            </MenuItem>
            {canManage && row.status !== 'terminated' && (
              <MenuItem onClick={() => (close(), void openEdit(row))}>Edit</MenuItem>
            )}
            {digits && (
              <>
                <MenuItem onClick={() => (close(), window.open(`tel:+${digits}`, '_self'))}>
                  Call
                </MenuItem>
                <MenuItem
                  onClick={() => (
                    close(),
                    window.open(`https://wa.me/${digits}`, '_blank', 'noopener')
                  )}
                >
                  Message on WhatsApp
                </MenuItem>
              </>
            )}
            {actions.map((a) => (
              <MenuItem
                key={a}
                danger={a === 'terminate' || a === 'suspend'}
                onClick={() => (close(), setStatusAction({ row, action: a }))}
              >
                {ACTION_LABEL[a]}
              </MenuItem>
            ))}
          </>
        )}
      </Popover>
    )
  }

  const columns: Column<PartnerRow>[] = [
    {
      id: 'name',
      header: 'Name',
      width: 220,
      render: (r) => (
        <Link to={`/crm/marketing/partners/${r.id}`} className="flex items-center gap-2">
          <Avatar name={r.name} size={28} />
          <span className="font-semibold text-foreground-ink hover:text-brand">{r.name}</span>
        </Link>
      ),
    },
    { id: 'code', header: 'Partner code', width: 120, render: (r) => r.code },
    {
      id: 'status',
      header: 'Status',
      width: 110,
      render: (r) => <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>,
    },
    { id: 'company', header: 'Company or firm', width: 180, render: (r) => r.company ?? '—' },
    { id: 'email', header: 'Email', width: 200, render: (r) => r.email ?? '—' },
    {
      id: 'mobile',
      header: 'Mobile',
      width: 150,
      render: (r) =>
        r.phone ? (
          <a href={`tel:${r.phone}`} className="whitespace-nowrap hover:text-brand">
            {phoneText(r.phone)}
          </a>
        ) : (
          '—'
        ),
    },
    { id: 'actions', header: '', width: 56, render: rowMenu },
  ]

  const afterBulk = (r: BulkResult) => {
    toast(`${r.changed} changed${r.skipped ? `, ${r.skipped} skipped` : ''}`)
    setSelected(new Set())
    setAllMatching(false)
    reload()
  }

  const noPartnersYet = !list.loading && !list.error && total === 0 && !filtered

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Partners"
        title="Partner list"
        subtitle="Channel partners and brokers who bring buyers. Partners belong to the organization and are empanelled per project."
        actions={
          <>
            <Button onClick={() => navigate('/crm/marketing/partners/reports')}>
              <BarChart3 size={14} className="mr-2" /> View reports
            </Button>
            <Button disabled={downloading || total === 0} onClick={() => void download()}>
              <Download size={14} className="mr-2" /> {downloading ? 'Downloading…' : 'Download'}
            </Button>
            {canManage && (
              <span ref={addButton} className="relative inline-flex">
                <Button
                  variant="primary"
                  className={nudge ? 'nudge-ring' : undefined}
                  onClick={() => (setNudge(false), setAdding(true))}
                >
                  <Plus size={14} className="mr-2" /> Add partner
                </Button>
                {nudge && (
                  <span
                    role="status"
                    className="anim-pop absolute top-full right-0 z-10 mt-2 whitespace-nowrap rounded-control bg-foreground-ink px-3 py-1.5 text-caption text-white shadow-lg"
                  >
                    Click here to add a partner
                  </span>
                )}
              </span>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative">
          <Search size={14} className="absolute top-[12px] left-3 text-foreground-muted" />
          <input
            aria-label="Search partners"
            placeholder="Name, company or partner code"
            maxLength={100}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-[38px] w-[260px] rounded-control border border-line-input bg-surface pr-3 pl-8 text-input outline-none focus:border-brand"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <FilterMenu
            label="Status"
            options={STATUSES.map((s) => STATUS_LABEL[s])}
            value={filter.status.map((s) => STATUS_LABEL[s])}
            onChange={setStatuses}
          />
          <FilterMenu
            label="Label"
            options={listOptions.label}
            value={shownValue('label')}
            onChange={(v) => setList('label', v)}
          />
          <FilterMenu
            label="Source manager"
            options={listOptions.manager}
            value={shownValue('manager')}
            onChange={(v) => setList('manager', v)}
          />
          <FilterMenu
            label="Locality"
            options={listOptions.locality}
            value={shownValue('locality')}
            onChange={(v) => setList('locality', v)}
          />
          <FilterMenu
            label="Pincode"
            options={listOptions.pincode}
            value={shownValue('pincode')}
            onChange={(v) => setList('pincode', v)}
          />
          {filtered && (
            <button
              type="button"
              onClick={clearAll}
              className="px-2 text-body font-semibold text-brand"
            >
              Clear filters
            </button>
          )}
        </div>
        {bulkChoices.length > 0 && (
          <Popover
            align="right"
            className="w-[240px]"
            trigger={({ toggle }) => (
              <Button disabled={count === 0} onClick={toggle}>
                Bulk actions
                {count > 0 && (
                  <Badge tone="dark" className="ml-2">
                    {count}
                  </Badge>
                )}
              </Button>
            )}
          >
            {(close) =>
              bulkChoices.map((a) => (
                <MenuItem
                  key={a.id}
                  danger={a.id === 'suspend'}
                  onClick={() => (close(), setBulk(a.id))}
                >
                  {BULK_LABEL[a.id]}
                </MenuItem>
              ))
            }
          </Popover>
        )}
      </div>

      {list.error ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-control bg-danger-soft px-3 py-2 text-body text-danger"
        >
          <span>Could not load partners. {errorMessage(list.error)}</span>
          <Button onClick={reload}>Try again</Button>
        </div>
      ) : null}

      {noPartnersYet ? (
        <EmptyState
          icon={<Users size={28} />}
          title="No partners yet"
          description="Add the channel partners and brokers who bring buyers. Each one gets a partner code and starts as pending until approved."
          action={
            canManage ? (
              <Button variant="primary" onClick={() => setAdding(true)}>
                <Plus size={14} className="mr-2" /> Add partner
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {pageAllSelected && bulkChoices.length > 0 && (
            <div className="rounded-control bg-info-soft px-3 py-2 text-body text-info">
              {allMatching ? (
                <>
                  All {total} matching partners are selected.{' '}
                  <button
                    type="button"
                    className="font-semibold underline"
                    onClick={() => (setAllMatching(false), setSelected(new Set()))}
                  >
                    Clear selection
                  </button>
                </>
              ) : (
                <>
                  All {items.length} on this page are selected.{' '}
                  {total > items.length && (
                    <button
                      type="button"
                      className="font-semibold underline"
                      onClick={() => setAllMatching(true)}
                    >
                      Select all {total} matching
                    </button>
                  )}
                </>
              )}
            </div>
          )}
          <DataTable
            columns={columns}
            rows={items}
            rowKey={(r) => r.id}
            selected={bulkChoices.length > 0 ? selected : undefined}
            onSelectedChange={
              bulkChoices.length > 0
                ? (next) => {
                    setAllMatching(false)
                    setSelected(next)
                  }
                : undefined
            }
            emptyMessage={list.loading ? 'Loading partners…' : 'No partners match these filters'}
          />
          <div className="flex flex-col gap-2">
            {count > 0 && (
              <span className="text-body text-foreground-muted">
                {count} partner{count === 1 ? '' : 's'} selected
              </span>
            )}
            <Pagination
              page={page}
              rows={rows}
              total={total}
              rowOptions={ROWS_PER_PAGE}
              onPage={(p) => update({ page: String(p) })}
              onRows={(r) => update({ rows: String(r), page: null })}
            />
          </div>
        </>
      )}

      <BulkActionModal
        action={bulk}
        ids={allMatching ? null : [...selected]}
        count={count}
        filter={filter}
        labels={facets.data?.labels ?? []}
        people={people.data ?? []}
        onClose={() => setBulk(null)}
        onDone={afterBulk}
      />
      {statusAction && (
        <StatusActionModal
          partner={statusAction.row}
          action={statusAction.action}
          onClose={() => setStatusAction(null)}
          onDone={(p) => {
            setStatusAction(null)
            toast(`${p.code} is now ${STATUS_LABEL[p.status].toLowerCase()}`)
            reload()
          }}
        />
      )}
      <PartnerFormDrawer
        open={adding || editing !== null}
        partner={editing}
        onClose={() => (setAdding(false), setEditing(null))}
        onSaved={(p) => {
          setAdding(false)
          setEditing(null)
          toast(editing ? `${p.code} saved` : `${p.name} added as ${p.code}`)
          if (!editing) navigate(`/crm/marketing/partners/${p.id}`)
          else reload()
        }}
      />
    </div>
  )
}
