import { useState } from 'react'
import { Link } from 'react-router-dom'
import { loadMembers, type MemberRow } from '@shared/api/audiences'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  SearchField,
  useToast,
  type BadgeTone,
  type Column,
} from '@shared/components'
import { fmtDay, inrShort } from '@shared/utils/format'
import { useDebounced } from './useDebounced'

const RATING_TONE: Record<string, BadgeTone> = {
  Hot: 'danger',
  Warm: 'warning',
  Cold: 'info',
  Booked: 'success',
}

const COLUMNS: readonly Column<MemberRow>[] = [
  {
    id: 'lead',
    header: 'Lead',
    width: 200,
    render: (r) => (
      <span className="flex flex-col">
        <Link to={`/sales/leads/${r.id}`} className="hover:text-brand hover:underline">
          {r.name}
        </Link>
        <span className="text-caption font-normal text-foreground-muted">{r.number}</span>
      </span>
    ),
  },
  { id: 'phone', header: 'Phone', render: (r) => r.phone ?? r.email ?? '—' },
  { id: 'status', header: 'Status', render: (r) => <Badge>{r.status}</Badge> },
  {
    id: 'rating',
    header: 'Rating',
    width: 100,
    render: (r) =>
      r.rating ? <Badge tone={RATING_TONE[r.rating] ?? 'neutral'}>{r.rating}</Badge> : '—',
  },
  { id: 'budget', header: 'Budget', render: (r) => (r.budget ? inrShort(r.budget) : '—') },
  { id: 'source', header: 'Source', render: (r) => r.sourceName ?? '—' },
  { id: 'owner', header: 'Owner', render: (r) => r.ownerName ?? 'Unassigned' },
  { id: 'created', header: 'Added', width: 100, render: (r) => fmtDay(r.createdAt) },
]

type Props = {
  projectId: string
  listId?: string
  segmentId?: string
  campaignId?: string
  /** Bump to load again after a change. */
  rev: number
  selected?: ReadonlySet<string>
  onSelectedChange?: (next: Set<string>) => void
  emptyMessage: string
}

/** The leads of a list, segment or campaign, 25 at a time, with a search. */
export default function MembersTable({
  projectId,
  listId,
  segmentId,
  campaignId,
  rev,
  selected,
  onSelectedChange,
  emptyMessage,
}: Props) {
  const toast = useToast()
  const [text, setText] = useState('')
  const q = useDebounced(text.trim(), 300)
  const key = `members:${projectId}:${listId ?? ''}:${segmentId ?? ''}:${campaignId ?? ''}:${q}:${rev}`
  const first = useAsync(key, () => loadMembers(projectId, { listId, segmentId, campaignId, q }))
  const [more, setMore] = useState<{
    key: string
    items: MemberRow[]
    next: string | null
  } | null>(null)
  const [busy, setBusy] = useState(false)
  const extra = more?.key === key ? more : null
  const rows = [...(first.data?.items ?? []), ...(extra?.items ?? [])]
  const next = extra ? extra.next : (first.data?.nextCursor ?? null)

  const loadMore = async () => {
    if (!next) return
    setBusy(true)
    try {
      const page = await loadMembers(projectId, {
        listId,
        segmentId,
        campaignId,
        q,
        cursor: next,
      })
      setMore({ key, items: [...(extra?.items ?? []), ...page.items], next: page.nextCursor })
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Leads" className="flex flex-col gap-3">
      <SearchField
        aria-label="Search leads"
        placeholder="Search by name, phone or email"
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="max-w-[360px]"
      />
      {first.error ? (
        <EmptyState title="Could not load the leads" description={errorMessage(first.error)} />
      ) : first.loading && !first.data ? (
        <p role="status" className="text-body text-foreground-muted">
          Loading leads…
        </p>
      ) : (
        <DataTable
          columns={COLUMNS}
          rows={rows}
          rowKey={(r) => r.id}
          selected={selected}
          onSelectedChange={onSelectedChange}
          emptyMessage={q ? 'No lead matches the search.' : emptyMessage}
        />
      )}
      {next && (
        <Button className="self-center" disabled={busy} onClick={() => void loadMore()}>
          {busy ? 'Loading…' : 'Load more'}
        </Button>
      )}
    </section>
  )
}
