import { useMemo, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, Filter } from 'lucide-react'
import {
  Badge,
  Button,
  DataTable,
  MenuItem,
  Modal,
  Pagination,
  Popover,
  Tabs,
  Text,
  useToast,
  type Column,
} from '@shared/components'
import { downloadCsv, downloadXlsx } from '../spreadsheet'
import type { CustomTab, FilterState } from '../types'
import BulkActionModal from './BulkActionModal'
import ColumnChooser from './ColumnChooser'
import FiltersModal from './FiltersModal'
import { activeFilters, applyFilters, withData } from './filtering'
import type { BulkAction, ColumnDef, FilterDef, TabDef } from './listTypes'
import { usePersistentState } from './usePersistentState'

type DataListPageProps<T> = {
  entity: 'lead' | 'opportunity'
  title: string
  rows: readonly T[]
  rowKey: (row: T) => string
  tabs: readonly TabDef<T>[]
  defaultTab: string
  columns: readonly ColumnDef<T>[]
  filters: readonly FilterDef<T>[]
  bulkActions: readonly BulkAction[]
  headerActions?: ReactNode
  /** replaces the table + pagination (e.g. kanban board) */
  board?: (rows: T[]) => ReactNode
  /** The list sits inside another page: its title is a section heading, not the page's h1. */
  embedded?: boolean
  /** Where the chosen columns and tabs are remembered; defaults to the entity (one list per entity). */
  storageKey?: string
  /** When set, `rows` is already the current server page and `serverTotal` is the full count. */
  serverTotal?: number
}

/** Words that were renamed. A tab or link saved before then still holds the old one. */
const RENAMED: readonly (readonly [string, string])[] = [
  ['"Site visits done"', '"Converted to Opportunity"'],
  ['"Won"', '"Booked"'],
]
const readFilters = (raw: string): FilterState =>
  JSON.parse(RENAMED.reduce((text, [was, is]) => text.replaceAll(was, is), raw)) as FilterState

function parseFilters(raw: string | null): FilterState {
  try {
    return raw ? readFilters(raw) : {}
  } catch {
    return {}
  }
}

/** Generic list page: tabs + toolbar + filters + columns + bulk actions + table + pagination. */
export default function DataListPage<T>({
  entity,
  title,
  rows,
  rowKey,
  tabs,
  defaultTab,
  columns,
  filters,
  bulkActions,
  headerActions,
  board,
  embedded = false,
  storageKey,
  serverTotal,
}: DataListPageProps<T>) {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') ?? defaultTab
  const page = Math.max(1, Number(params.get('page')) || 1)
  const pageRows = Number(params.get('rows')) || 20
  const filterState = useMemo(() => parseFilters(params.get('filters')), [params])

  const defaultCols = columns.filter((c) => c.defaultVisible !== false).map((c) => c.id)
  const scope = storageKey ?? entity
  const [visible, setVisible] = usePersistentState<string[]>(`sales:cols:${scope}`, defaultCols)
  const [customTabs, setCustomTabs] = usePersistentState<CustomTab[]>(
    `sales:customTabs:${scope}`,
    [],
  )
  const [hiddenTabs, setHiddenTabs] = usePersistentState<string[]>(`sales:hiddenTabs:${scope}`, [])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [manageOpen, setManageOpen] = useState(false)
  const [manageDraft, setManageDraft] = useState<string[]>([])
  const [bulk, setBulk] = useState<BulkAction | null>(null)

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v === null ? next.delete(k) : next.set(k, v)))
    setParams(next, { replace: true })
  }

  const systemTabs = tabs.filter((t) => t.locked || !hiddenTabs.includes(t.id))
  const customDefs = customTabs
    .filter((t) => t.entity === entity)
    .map((t) => {
      const saved = readFilters(JSON.stringify(t.filters))
      return {
        id: t.id,
        label: t.label,
        predicate: (r: T) => applyFilters([r], filters, saved).length === 1,
      }
    })
  const allTabs = [...systemTabs, ...customDefs]
  const tabCounts = useMemo(
    () => new Map(allTabs.map((t) => [t.id, rows.filter(t.predicate).length])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, hiddenTabs, customTabs],
  )
  const activeTab = allTabs.find((t) => t.id === tab) ?? allTabs[0]

  const filtered = useMemo(
    () => applyFilters(rows.filter(activeTab.predicate), filters, filterState),
    [rows, activeTab, filters, filterState],
  )
  const shown =
    serverTotal !== undefined ? filtered : filtered.slice((page - 1) * pageRows, page * pageRows)
  const filterCount = activeFilters(filterState).length

  const cols = visible.map((id) => columns.find((c) => c.id === id)!).filter(Boolean)
  const tableCols: Column<T>[] = cols.map((c) => ({
    id: c.id,
    header: c.header,
    width: c.width,
    render: c.render,
  }))

  const headers = cols.map((c) => c.header)
  const lines = () => filtered.map((r) => cols.map((c) => c.text(r)))
  const selectedRows = selected.size
  const pageAllSelected = shown.length > 0 && shown.every((r) => selected.has(rowKey(r)))

  const runBulk = (action: BulkAction, value: string[]) => {
    const message = action.apply([...selected], value)
    setBulk(null)
    setSelected(new Set())
    if (typeof message === 'string') toast(message)
    else void message.then(toast)
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Text as={embedded ? 'h2' : 'h1'} variant={embedded ? 'heading' : 'title'}>
          {title}
        </Text>
        <div className="flex items-center gap-2">{headerActions}</div>
      </header>

      <Tabs
        label={`${title} tabs`}
        active={activeTab.id}
        onChange={(id) => {
          setSelected(new Set())
          update({ tab: id, page: null })
        }}
        items={allTabs.map((t) => ({ id: t.id, label: t.label, count: tabCounts.get(t.id) }))}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button onClick={() => setFiltersOpen(true)}>
          <Filter size={14} className="mr-2" /> Filters
          {filterCount > 0 && (
            <Badge tone="dark" className="ml-2">
              {filterCount}
            </Badge>
          )}
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Popover
            align="right"
            trigger={({ toggle }) => (
              <Button onClick={toggle}>
                <Download size={14} className="mr-2" /> Export
              </Button>
            )}
          >
            {(close) => (
              <>
                <MenuItem
                  onClick={() => {
                    close()
                    downloadCsv(`${entity}s.csv`, headers, lines())
                  }}
                >
                  CSV (.csv)
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    close()
                    void downloadXlsx(`${entity}s.xlsx`, headers, lines())
                  }}
                >
                  Excel (.xlsx)
                </MenuItem>
              </>
            )}
          </Popover>
          <ColumnChooser all={columns} visible={visible} onChange={setVisible} />
          <BulkMenu actions={bulkActions} count={selectedRows} onPick={setBulk} />
        </div>
      </div>

      {board ? (
        board(filtered)
      ) : (
        <>
          {pageAllSelected && (
            <div className="rounded-control bg-info-soft px-3 py-2 text-body text-info">
              All {shown.length} on this page are selected.{' '}
              {selectedRows < filtered.length && (
                <button
                  type="button"
                  className="font-semibold underline"
                  onClick={() => setSelected(new Set(filtered.map(rowKey)))}
                >
                  Select all {filtered.length}
                </button>
              )}
            </div>
          )}
          <DataTable
            columns={tableCols}
            rows={shown}
            rowKey={rowKey}
            selected={selected}
            onSelectedChange={setSelected}
          />
          <div className="flex flex-col gap-2">
            {selectedRows > 0 && (
              <span className="text-body text-foreground-muted">{selectedRows} rows selected</span>
            )}
            <Pagination
              page={page}
              rows={pageRows}
              total={serverTotal ?? filtered.length}
              onPage={(p) => update({ page: String(p) })}
              onRows={(r) => update({ rows: String(r), page: null })}
            />
          </div>
        </>
      )}

      {filtersOpen && (
        <FiltersModal
          open
          defs={withData(filters, rows)}
          value={filterState}
          onClose={() => setFiltersOpen(false)}
          onApply={(next) => {
            update({
              filters: activeFilters(next).length ? JSON.stringify(next) : null,
              page: null,
            })
            setFiltersOpen(false)
          }}
          onCreateTab={(label, next) => {
            const id = `custom-${Date.now()}`
            setCustomTabs([...customTabs, { id, entity, label, filters: next }])
            update({ tab: id, filters: null, page: null })
            setFiltersOpen(false)
            toast(`Tab "${label}" created`)
          }}
          onManage={() => {
            setFiltersOpen(false)
            setManageDraft(hiddenTabs)
            setManageOpen(true)
          }}
        />
      )}

      <Modal
        open={manageOpen}
        title="Manage filters"
        subtitle="Show or remove filters on the listing page. Saved on this device only."
        onClose={() => setManageOpen(false)}
        footer={
          <>
            <Button onClick={() => setManageOpen(false)}>Close</Button>
            <Button
              variant="primary"
              onClick={() => {
                setHiddenTabs(manageDraft)
                setManageOpen(false)
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <h3 className="mb-2 text-eyebrow text-foreground-muted">SYSTEM FILTERS</h3>
        <ul className="flex flex-col gap-2">
          {tabs.map((t) => (
            <li key={t.id} className="flex items-center justify-between text-body">
              {t.label}
              <input
                type="checkbox"
                role="switch"
                aria-label={t.label}
                disabled={t.locked}
                className="h-4 w-4 accent-brand"
                checked={t.locked || !manageDraft.includes(t.id)}
                onChange={(e) =>
                  setManageDraft(
                    e.target.checked
                      ? manageDraft.filter((x) => x !== t.id)
                      : [...manageDraft, t.id],
                  )
                }
              />
            </li>
          ))}
        </ul>
      </Modal>

      <BulkActionModal
        action={bulk}
        count={selectedRows}
        onClose={() => setBulk(null)}
        onApply={runBulk}
      />
    </div>
  )
}

function BulkMenu({
  actions,
  count,
  onPick,
}: {
  actions: readonly BulkAction[]
  count: number
  onPick: (a: BulkAction) => void
}) {
  return (
    <Popover
      align="right"
      className="w-[260px]"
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
        actions.map((a) => (
          <MenuItem
            key={a.id}
            danger={a.danger}
            onClick={() => {
              close()
              onPick(a)
            }}
          >
            {a.danger ? `${a.label} (${count})` : a.label}
          </MenuItem>
        ))
      }
    </Popover>
  )
}
