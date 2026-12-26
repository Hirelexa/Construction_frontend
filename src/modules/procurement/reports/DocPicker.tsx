import { useState } from 'react'
import type { rc5 } from '@shared/api/planning'
import { FormField, Input } from '@shared/components'
import { NamedSelect } from '@shared/planning'
import { docs, KIND_LABEL, STATUS_LABEL, useAccess, useP5Query, type Kind } from '../core'

export const ALL_KINDS = Object.keys(KIND_LABEL) as Kind[]
export const kindOptions = (kinds: readonly Kind[] = ALL_KINDS) => kinds.map((k) => ({ id: k, label: KIND_LABEL[k] ?? k }))

/**
 * Picks one document as an Rc5Ref through rc5ListDocuments: family, then a server search by reference or description. The
 * person sees references and labels only; the id and version stay internal and are those the server listed.
 */
export function DocPicker({
  value,
  onChange,
  kinds = ALL_KINDS,
  defaultKind,
  label = 'Document',
  required,
  error,
}: {
  value: rc5.Rc5Ref | null
  onChange: (ref: rc5.Rc5Ref | null) => void
  kinds?: readonly Kind[]
  defaultKind?: Kind
  label?: string
  required?: boolean
  error?: string
}) {
  const { projectId } = useAccess()
  const [kind, setKind] = useState<Kind>(value?.kind ?? defaultKind ?? kinds[0])
  const [search, setSearch] = useState('')
  const q = useP5Query(`pick:${projectId}:${kind}:${search}`, (signal) =>
    docs.list(projectId, { kind, search: search || undefined, limit: 50 }, { signal }),
  )
  const items = q.data?.items ?? []
  const unavailable = q.status === 'unavailable' || q.status === 'denied' || q.status === 'error' || q.status === 'pending'
  const chosen = value && value.kind === kind ? value.id : ''
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-label font-medium text-foreground-body">
        {label}
        {required && <span className="text-danger"> *</span>}
      </legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {kinds.length > 1 && (
          <FormField label="Kind">
            <NamedSelect
              options={kindOptions(kinds)}
              value={kind}
              onChange={(k) => {
                setKind(k as Kind)
                onChange(null)
              }}
            />
          </FormField>
        )}
        <FormField label="Search">
          <Input value={search} placeholder="Reference or description" onChange={(e) => setSearch(e.target.value)} />
        </FormField>
      </div>
      <NamedSelect
        label={label}
        options={items.map((s) => ({ id: s.id, label: `${s.reference} · ${s.label} · ${STATUS_LABEL[s.status]} · v${s.version}` }))}
        placeholder={unavailable ? 'Documents are not available to you' : q.status === 'loading' && !q.data ? 'Loading…' : 'Choose…'}
        disabled={unavailable}
        value={chosen}
        onChange={(id) => {
          const s = items.find((i) => i.id === id)
          onChange(s ? { kind: s.kind, id: s.id, version: s.version } : null)
        }}
      />
      {q.data?.next_cursor && <p className="text-caption text-foreground-muted">More match; refine the search to narrow the list.</p>}
      {error && (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      )}
    </fieldset>
  )
}
