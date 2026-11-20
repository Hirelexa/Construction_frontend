import { useState } from 'react'
import { Filter, Settings2 } from 'lucide-react'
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
  const [selected, setSelected] = useState(defs[0].id)
  const [q, setQ] = useState('')
  const [tabName, setTabName] = useState<string | null>(null)

  const def = defs.find((d) => d.id === selected) ?? defs[0]
  const cur: FilterValue = draft[def.id] ?? { condition: 'Is', values: [] }
  const set = (patch: Partial<FilterValue>) =>
    setDraft({ ...draft, [def.id]: { ...cur, ...patch } })
  const shown = defs.filter((d) => d.label.toLowerCase().includes(q.toLowerCase()))
  const countOf = (id: string) => draft[id]?.values.filter((v) => v !== '').length ?? 0
  const hasAny = activeFilters(draft).length > 0

  return (
    <Modal
      open={open}
      title="Filters"
      onClose={onClose}
      className="max-w-[760px]"
      footer={
        <>
          <button
            type="button"
            onClick={onManage}
            className="mr-auto flex items-center gap-1 text-body text-brand"
          >
            <Settings2 size={14} /> Manage filters
          </button>
          {tabName === null ? (
            <Button disabled={!hasAny} onClick={() => setTabName('')}>
              Create tab
            </Button>
          ) : (
            <>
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
          <Button variant="primary" onClick={() => onApply(draft)}>
            Apply
          </Button>
        </>
      }
    >
      <div className="grid min-h-[320px] grid-cols-1 gap-4 sm:grid-cols-[220px_1fr]">
        <div className="flex flex-col gap-2">
          <span className="text-eyebrow text-foreground-muted">FILTER BY</span>
          <Input
            placeholder="Search filters"
            aria-label="Search filters"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <ul className="thin-scroll flex max-h-[300px] flex-col overflow-y-auto">
            {shown.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  aria-current={d.id === def.id}
                  onClick={() => setSelected(d.id)}
                  className={`flex w-full items-center justify-between rounded-control px-2 py-[6px] text-left text-body ${d.id === def.id ? 'bg-hover font-semibold' : ''}`}
                >
                  {d.label}
                  {countOf(d.id) > 0 && <Badge tone="dark">{countOf(d.id)}</Badge>}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-3">
          <h3 className="flex items-center gap-2 text-subheading">
            <Filter size={14} /> {def.label}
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
              options={def.options ?? []}
              value={cur.values}
              onChange={(values) => set({ values })}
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
      </div>
    </Modal>
  )
}
