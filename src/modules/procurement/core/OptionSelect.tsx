import { useState } from 'react'
import { Input } from '@shared/components'
import { NamedSelect } from '@shared/planning'
import { lookups, type LookupKind } from './api'
import { useAccess } from './context'
import { useP5Query } from './query'

/**
 * A named selector over rc5ListOptions: the person sees labels and codes, the form keeps the id. Only options the server returns
 * for this person are offered (scope applies to lookups too); inactive ones are listed but cannot be picked for new work. With
 * `parentId` the list narrows to a parent (a budget plan's lines, a category's items). Typing searches on the server.
 */
export function OptionSelect({
  kind,
  value,
  onChange,
  parentId,
  placeholder = 'Choose…',
  label,
  disabled,
  allowInactive,
  searchable = true,
}: {
  kind: LookupKind
  value: string
  onChange: (id: string) => void
  parentId?: string
  placeholder?: string
  label?: string
  disabled?: boolean
  allowInactive?: boolean
  searchable?: boolean
}) {
  const { projectId } = useAccess()
  const [search, setSearch] = useState('')
  const q = useP5Query(`opt:${projectId}:${kind}:${parentId ?? ''}:${search}`, (signal) =>
    lookups.list(projectId, { kind, parent_id: parentId, search: search || undefined, limit: 100 }, { signal }),
  )
  const items = q.status === 'ready' || q.status === 'loading' ? (q.data?.items ?? []) : []
  const options = items
    .filter((o) => allowInactive || o.active || o.id === value)
    .map((o) => ({ id: o.id, label: `${o.label}${o.code && o.code !== o.label ? ` (${o.code})` : ''}${o.active ? '' : ' — inactive'}` }))
  const unavailable = q.status === 'unavailable' || q.status === 'denied' || q.status === 'error' || q.status === 'pending'
  return (
    <div className="flex flex-col gap-1">
      {searchable && (items.length >= 20 || search) && (
        <Input
          aria-label={`Search ${label ?? kind.replace('_', ' ')}`}
          placeholder="Type to search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      )}
      <NamedSelect
        label={label}
        options={options}
        placeholder={unavailable ? 'Options are not available' : q.status === 'loading' && !q.data ? 'Loading…' : placeholder}
        value={value}
        disabled={disabled || unavailable}
        onChange={onChange}
      />
    </div>
  )
}

/** The label of one option id, for read-only display; "Not available to your role" when the lookup cannot name it. */
export function useOptionLabel(kind: LookupKind, parentId?: string) {
  const { projectId } = useAccess()
  const q = useP5Query(`opt:${projectId}:${kind}:${parentId ?? ''}:`, (signal) =>
    lookups.list(projectId, { kind, parent_id: parentId, limit: 100 }, { signal }),
  )
  const map = new Map((q.data?.items ?? []).map((o) => [o.id, o.label]))
  return (id: string | null | undefined): string =>
    !id ? '—' : (map.get(id) ?? (q.status === 'loading' ? '…' : 'Not available to your role'))
}
