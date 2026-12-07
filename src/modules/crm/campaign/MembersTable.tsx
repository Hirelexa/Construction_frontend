import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ListPlus } from 'lucide-react'
import { addMembers, loadMembers, type MemberRow } from '@shared/api/audiences'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  useToast,
  type BadgeTone,
  type Column,
} from '@shared/components'
import { fmtDay, inrShort } from '@shared/utils/format'
import AudienceFilterBar from './AudienceFilterBar'
import { sortMembers, type MemberSort } from './audienceFilters'
import ListFormDrawer from './ListFormDrawer'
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
        <Link to={`/crm/sales/leads/${r.id}`} className="hover:text-brand hover:underline">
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
  const navigate = useNavigate()
  const canEdit = useCan('marketing:campaign')
  const [text, setText] = useState('')
  const [sourceKind, setSourceKind] = useState('')
  const [labelText, setLabelText] = useState('')
  const [sort, setSort] = useState<MemberSort>('newest')
  const [savingList, setSavingList] = useState(false)
  const q = useDebounced(text.trim(), 300)
  const label = useDebounced(labelText.trim(), 300)
  const key = `members:${projectId}:${listId ?? ''}:${segmentId ?? ''}:${campaignId ?? ''}:${sourceKind}:${label}:${q}:${rev}`
  const first = useAsync(key, () =>
    loadMembers(projectId, {
      listId,
      segmentId,
      campaignId,
      ...(sourceKind ? { sourceKind: [sourceKind] } : {}),
      ...(label ? { labels: [label] } : {}),
      q,
    }),
  )
  const [more, setMore] = useState<{
    key: string
    items: MemberRow[]
    next: string | null
  } | null>(null)
  const [busy, setBusy] = useState(false)
  const extra = more?.key === key ? more : null
  const firstItems = first.data?.items
  const extraItems = extra?.items
  const rows = useMemo(
    () => sortMembers([...(firstItems ?? []), ...(extraItems ?? [])], sort),
    [firstItems, extraItems, sort],
  )
  const next = extra ? extra.next : (first.data?.nextCursor ?? null)
  const filtered = Boolean(q || sourceKind || label)

  const loadMore = async () => {
    if (!next) return
    setBusy(true)
    try {
      const page = await loadMembers(projectId, {
        listId,
        segmentId,
        campaignId,
        ...(sourceKind ? { sourceKind: [sourceKind] } : {}),
        ...(label ? { labels: [label] } : {}),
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <AudienceFilterBar
            search={text}
            onSearchChange={setText}
            searchLabel="Search leads"
            searchPlaceholder="Search by name, phone or email"
            sourceKind={sourceKind}
            onSourceKindChange={setSourceKind}
            labelQuery={labelText}
            onLabelQueryChange={setLabelText}
            sort={sort}
            onSortChange={setSort}
          />
        </div>
        {canEdit && rows.length > 0 && (
          <Button variant="outline" onClick={() => setSavingList(true)}>
            <ListPlus size={14} className="mr-1.5" /> Save filtered to new list
          </Button>
        )}
      </div>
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
          emptyMessage={filtered ? 'No lead matches the filter.' : emptyMessage}
        />
      )}
      {next && (
        <Button className="self-center" disabled={busy} onClick={() => void loadMore()}>
          {busy ? 'Loading…' : 'Load more'}
        </Button>
      )}
      {savingList && (
        <ListFormDrawer
          projectId={projectId}
          onClose={() => setSavingList(false)}
          onSaved={async (created) => {
            const targetIds = selected && selected.size > 0 ? [...selected] : rows.map((r) => r.id)
            try {
              const res = await addMembers(projectId, created.id, targetIds)
              toast(`Saved ${res.added} leads into "${created.name}"`)
            } catch (e) {
              toast(errorMessage(e))
            }
            setSavingList(false)
            navigate(`/crm/campaign/lists/${created.id}`)
          }}
        />
      )}
    </section>
  )
}
