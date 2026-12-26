import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Input } from '@shared/components'
import { NamedSelect } from '@shared/planning'
import type { rc5 } from '@shared/api/planning'
import { docs, docPath, localDate, qty, STATUS_LABEL, useAccess, useOptionLabel, useP5Query, useRecord, type Kind, type Status } from '../core'

/** One requisition line behind an invitation: item, quantity and need date, with its requisition. */
export function useNeed(ref: rc5.Rc5Ref | undefined) {
  const q = useRecord('requisition', ref?.id)
  const line = q.data?.data.lines.find((l) => l.key === ref?.line_key)
  return { q, line, record: q.data }
}

export function NeedLabel({ need, link = true }: { need: rc5.Rc5Ref; link?: boolean }) {
  const item = useOptionLabel('item')
  const { q, line, record } = useNeed(need)
  if (q.status === 'loading' || q.status === 'idle') return <span className="text-foreground-muted">Loading…</span>
  if (!record || !line) return <span className="text-foreground-muted">Requisition line not available to you</span>
  return (
    <span className="flex flex-col">
      <span className="font-medium">{item(line.item_id)}</span>
      <span className="text-caption text-foreground-muted">
        {qty(line.quantity)} needed by {localDate(line.needed_on)} ·{' '}
        {link ? (
          <Link className="text-brand hover:underline" to={docPath('requisition', record.id)}>
            {record.reference}
          </Link>
        ) : (
          record.reference
        )}
        {record.version !== need.version && ' (requisition changed since)'}
      </span>
    </span>
  )
}

/** One invitation line of an RFQ (a quote line's `invitation`), shown through its requisition line. */
export function InviteLabel({ invitation }: { invitation: rc5.Rc5Ref }) {
  const q = useRecord('rfq', invitation.id)
  const inv = q.data?.data.lines.find((l) => l.key === invitation.line_key)
  if (q.status === 'loading' || q.status === 'idle') return <span className="text-foreground-muted">Loading…</span>
  if (!inv) return <span className="text-foreground-muted">Invitation line not available to you</span>
  return (
    <span className="flex flex-col">
      <NeedLabel need={inv.need} />
      <span className="text-caption text-foreground-muted">Invited {qty(inv.quantity)}</span>
    </span>
  )
}

/** Choose one document of a family (by reference), optionally limited to statuses; searches on the server. */
export function DocPicker({
  kind,
  statuses,
  value,
  onChange,
  label,
  placeholder = 'Choose…',
  disabled,
}: {
  kind: Kind
  statuses: readonly Status[]
  value: string
  onChange: (id: string) => void
  label: string
  placeholder?: string
  disabled?: boolean
}) {
  const { projectId } = useAccess()
  const [search, setSearch] = useState('')
  const q = useP5Query(`pick:${projectId}:${kind}:${statuses.join(',')}:${search}`, (signal) =>
    Promise.all(statuses.map((status) => docs.list(projectId, { kind, status, search: search || undefined, limit: 50 }, { signal }))),
  )
  const items = (q.data ?? []).flatMap((p) => p.items)
  const options = items.map((s) => ({ id: s.id, label: `${s.reference} · ${s.label} (${STATUS_LABEL[s.status]})` }))
  if (value && !options.some((o) => o.id === value)) options.unshift({ id: value, label: 'The chosen document' })
  const more = (q.data ?? []).some((p) => p.next_cursor)
  const unavailable = q.status === 'unavailable' || q.status === 'denied' || q.status === 'error'
  return (
    <div className="flex flex-col gap-1">
      <Input aria-label={`Search ${label.toLowerCase()}`} placeholder="Search by reference" value={search} disabled={disabled} onChange={(e) => setSearch(e.target.value)} />
      <NamedSelect
        label={label}
        options={options}
        value={value}
        onChange={onChange}
        disabled={disabled || unavailable}
        placeholder={unavailable ? 'Not available' : q.status === 'loading' && !q.data ? 'Loading…' : placeholder}
      />
      {more && <span className="text-caption text-foreground-muted">More match; type to narrow.</span>}
    </div>
  )
}

/** A short line about confidentiality, shown wherever bids appear. */
export function BidNote() {
  return (
    <p className="text-caption text-foreground-muted">
      Competing bids are confidential. Only what the server releases to your role is shown; nothing is sent to suppliers from here.
    </p>
  )
}
