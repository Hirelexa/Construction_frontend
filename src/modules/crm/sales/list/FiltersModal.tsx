import { useState } from 'react'
import { Filter, Settings2, X } from 'lucide-react'
import { Badge, Button, Input, Modal, MultiSelect, Select } from '@shared/components'
import type { FilterState, FilterValue } from '../types'
import { activeFilters } from './filtering'
import type { FilterDef } from './listTypes'

type FiltersModalProps<T> = {
  open: boolean
  defs: readonly FilterDef<T>[]
  value: FilterState
  onClose: () => void
  onApply: (next: FilterState) => void
  onCreateTab: (label: string, next: FilterState) => void
  onManage: () => void
}

const NONE: FilterValue = { condition: 'Is', values: [] }

/** A filter state in a form that is equal when nothing real differs. */
const canon = (state: FilterState): string =>
  JSON.stringify(
    Object.entries(state)
      .map(([id, f]) => [id, f.condition, f.values.some((v) => v !== '') ? f.values : []] as const)
      .filter(([, condition, values]) => values.length > 0 || condition !== 'Is')
      .sort(([a], [b]) => a.localeCompare(b)),
  )

/**
 * Two panes: the fields on the left, the condition and values of the chosen field on the right.
 * Everything chosen here is a draft until Apply; Discard (or closing) throws it away.
 */
export default function FiltersModal<T>({
  open,
  defs,
  value,
  onClose,
  onApply,
  onCreateTab,
  onManage,
}: FiltersModalProps<T>) {
  const [draft, setDraft] = useState<FilterState>(value)
  const [selected, setSelected] = useState(defs[0]?.id ?? '')
  const [q, setQ] = useState('')
  const [tabName, setTabName] = useState<string | null>(null)

  const def = defs.find((d) => d.id === selected) ?? defs[0]
  const cur: FilterValue = (def && draft[def.id]) || NONE
  const set = (patch: Partial<FilterValue>) => {
    if (def) setDraft({ ...draft, [def.id]: { ...cur, ...patch } })
  }
  const shown = defs.filter((d) => d.label.toLowerCase().includes(q.trim().toLowerCase()))
  const countOf = (id: string) => draft[id]?.values.filter((v) => v !== '').length ?? 0
  const hasAny = activeFilters(draft).length > 0
  const changed = canon(draft) !== canon(value)

  return (
    <Modal
      open={open}
      title="Filters"
      onClose={onClose}
      className="max-w-[860px]"
      footer={
        <>
          <button
            type="button"
            disabled={!hasAny}
            onClick={() => {
              setDraft({})
              setTabName(null)
            }}
            className="flex items-center gap-1 text-body text-foreground-muted enabled:text-foreground-ink disabled:opacity-50"
          >
            <X size={14} aria-hidden="true" /> Clear
          </button>
          <button
            type="button"
            onClick={onManage}
            className="mr-auto ml-3 flex items-center gap-1 text-body text-brand"
          >
            <Settings2 size={14} aria-hidden="true" /> Manage filters
          </button>
          {tabName === null ? (
            <Button disabled={!hasAny} onClick={() => setTabName('')}>
              Create tab
            </Button>
          ) : (
            <>
              <span className="text-caption text-foreground-muted">Saved on this device only</span>
              <Input
                aria-label="Tab name"
                placeholder="Tab name"
                className="w-[160px]"
                value={tabName}
                onChange={(e) => setTabName(e.target.value)}
              />
              <Button
                disabled={!tabName.trim()}
                onClick={() => {
                  onCreateTab(tabName.trim(), draft)
                  setTabName(null)
                }}
              >
                Save tab
              </Button>
            </>
          )}
          {changed && (
            <span className="text-caption font-semibold text-warning">Unapplied changes</span>
          )}
          <Button onClick={onClose}>Discard</Button>
          <Button variant="primary" disabled={!changed} onClick={() => onApply(draft)}>
            Apply changes
          </Button>
        </>
      }
    >
      <div className="grid min-h-[340px] grid-cols-1 gap-0 sm:grid-cols-[230px_1fr]">
        <div className="flex flex-col gap-2 sm:border-r sm:border-line sm:pr-4">
          <span className="text-eyebrow text-foreground-muted">FILTER BY</span>
          <Input
            placeholder="Search filters"
            aria-label="Search filters"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <ul
            aria-label="Filter fields"
            className="thin-scroll flex max-h-[300px] flex-col overflow-y-auto"
          >
            {shown.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  aria-current={d.id === def?.id}
                  onClick={() => setSelected(d.id)}
                  className={`flex w-full items-center justify-between rounded-control px-2 py-[6px] text-left text-body ${d.id === def?.id ? 'bg-hover font-semibold' : 'hover:bg-hover'}`}
                >
                  {d.label}
                  {countOf(d.id) > 0 && <Badge tone="dark">{countOf(d.id)}</Badge>}
                </button>
              </li>
            ))}
            {shown.length === 0 && (
              <li className="px-2 py-2 text-caption text-foreground-muted">No filters match.</li>
            )}
          </ul>
        </div>
        {def ? (
          <div className="flex flex-col gap-3 pt-3 sm:pt-0 sm:pl-5">
            <h3 className="flex items-center gap-2 text-subheading">
              <Filter size={14} aria-hidden="true" /> {def.label}
            </h3>
            <label className="flex flex-col gap-1 text-label text-foreground-muted">
              Condition
              <Select
                aria-label="Condition"
                options={['Is', 'Is not']}
                value={cur.condition}
                onChange={(e) => set({ condition: e.target.value as 'Is' | 'Is not' })}
              />
            </label>
            {def.type === 'enum' && (
              <MultiSelect
                // a fresh search box for each field
                key={def.id}
                options={def.options ?? []}
                value={cur.values}
                onChange={(values) => set({ values })}
                searchPlaceholder="Search..."
              />
            )}
            {def.type === 'text' && (
              <Input
                aria-label={def.label}
                placeholder={`Enter ${def.label.toLowerCase()}`}
                value={cur.values[0] ?? ''}
                onChange={(e) => set({ values: [e.target.value] })}
              />
            )}
            {def.type === 'number' && (
              <Input
                aria-label={def.label}
                type="number"
                min={0}
                placeholder="Days"
                value={cur.values[0] ?? ''}
                onChange={(e) => set({ values: [e.target.value] })}
              />
            )}
            {def.type === 'date' && (
              <div className="flex gap-2">
                <Input
                  aria-label="From date"
                  type="date"
                  value={cur.values[0] ?? ''}
                  onChange={(e) => set({ values: [e.target.value, cur.values[1] ?? ''] })}
                />
                <Input
                  aria-label="To date"
                  type="date"
                  value={cur.values[1] ?? ''}
                  onChange={(e) => set({ values: [cur.values[0] ?? '', e.target.value] })}
                />
              </div>
            )}
          </div>
        ) : (
          <p className="pt-3 text-body text-foreground-muted sm:pl-5">
            There is nothing to filter by yet: none of these rows has a value to filter on.
          </p>
        )}
      </div>
    </Modal>
  )
}
