import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Filter, ListPlus, Plus } from 'lucide-react'
import { categoryLabel, listListsPage, type LeadList } from '@shared/api/audiences'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  SearchField,
  useToast,
} from '@shared/components'
import { fmtDay } from '@shared/utils/format'
import ListFormDrawer from './ListFormDrawer'
import { count } from './rules'
import SegmentBuilder from './SegmentBuilder'
import { useDebounced } from './useDebounced'
import { useLookups } from './useLookups'

type Props = { projectId: string; projectName: string }

export default function ListsPage({ projectId, projectName }: Props) {
  const canEdit = useCan('marketing:campaign')
  const toast = useToast()
  const navigate = useNavigate()
  const lookups = useLookups(projectId)
  const [creating, setCreating] = useState(false)
  const [combining, setCombining] = useState(false)
  const [text, setText] = useState('')
  const q = useDebounced(text.trim(), 300)
  const key = `lists:${projectId}:${q}`
  const loaded = useAsync(key, () => listListsPage(projectId, { q }))
  const [more, setMore] = useState<{ key: string; items: LeadList[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const shown = [...(loaded.data?.items ?? []), ...(more?.key === key ? more.items : [])]
  const total = loaded.data?.total ?? 0
  const filtered = !!q
  const hasLists = filtered || total > 0

  const loadMore = async () => {
    setBusy(true)
    try {
      const page = await listListsPage(projectId, { q, offset: shown.length })
      setMore({ key, items: [...(more?.key === key ? more.items : []), ...page.items] })
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const create = canEdit ? (
    <Button variant="primary" size="lg" onClick={() => setCreating(true)}>
      <Plus size={14} className="mr-2" /> Create list
    </Button>
  ) : undefined

  const actions =
    loaded.data && hasLists && canEdit ? (
      <>
        {(filtered || total > 1) && (
          <Button variant="outline" size="lg" onClick={() => setCombining(true)}>
            <Filter size={14} className="mr-2" /> Combine into segment
          </Button>
        )}
        {create}
      </>
    ) : loaded.data && hasLists ? (
      create
    ) : undefined

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow={`Campaign · ${projectName}`}
        title="Lists"
        subtitle="Groups of leads you pick by hand, such as everyone from an expo. A lead can be in many lists and is never copied."
        actions={actions}
      />
      {loaded.error ? (
        <EmptyState title="Could not load the lists" description={errorMessage(loaded.error)} />
      ) : !loaded.data ? (
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading lists…
          </p>
        </Card>
      ) : !filtered && total === 0 && !loaded.loading ? (
        <EmptyState
          icon={<ListPlus size={28} aria-hidden="true" />}
          title="No lists yet"
          description="Create a list, then add leads to it from here or from Sales → Leads."
          action={create}
        />
      ) : (
        <>
          <SearchField
            aria-label="Search lists"
            placeholder="Search lists"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="max-w-[360px]"
          />
          <section aria-label="Lists" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((list) => (
              <ListCard key={list.id} list={list} />
            ))}
          </section>
          {shown.length === 0 && !loaded.loading && (
            <p className="text-body text-foreground-muted">No list matches “{q}”.</p>
          )}
          {shown.length < total && (
            <Button className="self-center" disabled={busy} onClick={() => void loadMore()}>
              {busy ? 'Loading…' : 'Load more'}
            </Button>
          )}
        </>
      )}
      {creating && (
        <ListFormDrawer
          projectId={projectId}
          onClose={() => setCreating(false)}
          onSaved={(list) => {
            toast(`List "${list.name}" created`)
            navigate(`/crm/campaign/lists/${list.id}`)
          }}
        />
      )}
      {combining && (
        <SegmentBuilder
          projectId={projectId}
          lookups={lookups}
          onClose={() => setCombining(false)}
          onSaved={(segment) => {
            toast(`Segment "${segment.name}" created`)
            setCombining(false)
            navigate(`/crm/campaign/segments/${segment.id}`)
          }}
        />
      )}
    </div>
  )
}

function ListCard({ list }: { list: LeadList }) {
  return (
    <Card className="relative flex flex-col gap-2 transition-colors focus-within:border-brand hover:border-brand">
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 truncate text-subheading">
          {/* The whole card is the click target: the link's ::after covers it. */}
          <Link
            to={`/crm/campaign/lists/${list.id}`}
            className="outline-none after:absolute after:inset-0 after:rounded-card"
          >
            {list.name}
          </Link>
        </h3>
        <Badge tone="info">{categoryLabel(list.category)}</Badge>
      </div>
      <div>
        <span className="text-[28px] leading-[32px] font-semibold">{count(list.memberCount)}</span>{' '}
        <span className="text-caption text-foreground-muted">
          {list.memberCount === 1 ? 'lead' : 'leads'}
        </span>
      </div>
      {list.description && (
        <p className="line-clamp-2 text-caption text-foreground-body">{list.description}</p>
      )}
      <p className="mt-auto text-caption text-foreground-muted">Updated {fmtDay(list.updatedAt)}</p>
    </Card>
  )
}
