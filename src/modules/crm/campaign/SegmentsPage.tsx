import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Filter, Plus } from 'lucide-react'
import { listSegmentsPage, type Segment } from '@shared/api/audiences'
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
import SegmentBuilder from './SegmentBuilder'
import { count, describeRules, type Lookups } from './rules'
import { useDebounced } from './useDebounced'
import { useLookups } from './useLookups'

type Props = { projectId: string; projectName: string }

const SHOWN_RULES = 4

export default function SegmentsPage({ projectId, projectName }: Props) {
  const canEdit = useCan('marketing:campaign')
  const toast = useToast()
  const navigate = useNavigate()
  const lookups = useLookups(projectId)
  const [creating, setCreating] = useState(false)
  const [text, setText] = useState('')
  const q = useDebounced(text.trim(), 300)
  const key = `segments:${projectId}:${q}`
  const loaded = useAsync(key, () => listSegmentsPage(projectId, { q }))
  const [more, setMore] = useState<{ key: string; items: Segment[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const shown = [...(loaded.data?.items ?? []), ...(more?.key === key ? more.items : [])]
  const total = loaded.data?.total ?? 0
  const filtered = !!q

  const loadMore = async () => {
    setBusy(true)
    try {
      const page = await listSegmentsPage(projectId, { q, offset: shown.length })
      setMore({ key, items: [...(more?.key === key ? more.items : []), ...page.items] })
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const create = canEdit ? (
    <Button variant="primary" size="lg" onClick={() => setCreating(true)}>
      <Plus size={14} className="mr-2" /> Create segment
    </Button>
  ) : undefined

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow={`Campaign · ${projectName}`}
        title="Segments"
        subtitle="Groups built from rules, such as hot leads with no site visit yet. Leads join and leave on their own as they change."
        actions={loaded.data && (filtered || total > 0) ? create : undefined}
      />
      {loaded.error ? (
        <EmptyState title="Could not load the segments" description={errorMessage(loaded.error)} />
      ) : !loaded.data ? (
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading segments…
          </p>
        </Card>
      ) : !filtered && total === 0 && !loaded.loading ? (
        <EmptyState
          icon={<Filter size={28} aria-hidden="true" />}
          title="No segments yet"
          description="Create a segment by choosing conditions; it keeps itself up to date."
          action={create}
        />
      ) : (
        <>
          <SearchField
            aria-label="Search segments"
            placeholder="Search segments"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="max-w-[360px]"
          />
          <section aria-label="Segments" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((segment) => (
              <SegmentCard key={segment.id} segment={segment} lookups={lookups} />
            ))}
          </section>
          {shown.length === 0 && !loaded.loading && (
            <p className="text-body text-foreground-muted">No segment matches “{q}”.</p>
          )}
          {shown.length < total && (
            <Button className="self-center" disabled={busy} onClick={() => void loadMore()}>
              {busy ? 'Loading…' : 'Load more'}
            </Button>
          )}
        </>
      )}
      {creating && (
        <SegmentBuilder
          projectId={projectId}
          lookups={lookups}
          onClose={() => setCreating(false)}
          onSaved={(segment) => {
            toast(`Segment "${segment.name}" created`)
            navigate(`/crm/campaign/segments/${segment.id}`)
          }}
        />
      )}
    </div>
  )
}

function SegmentCard({ segment, lookups }: { segment: Segment; lookups: Lookups }) {
  const rules = describeRules(segment.rules, lookups)
  return (
    <Card className="relative flex min-w-0 flex-col gap-2 transition-colors focus-within:border-brand hover:border-brand">
      <h3 className="truncate text-subheading">
        {/* The whole card is the click target: the link's ::after covers it. */}
        <Link
          to={`/crm/campaign/segments/${segment.id}`}
          className="outline-none after:absolute after:inset-0 after:rounded-card"
        >
          {segment.name}
        </Link>
      </h3>
      <div>
        <span className="text-[28px] leading-[32px] font-semibold">
          {count(segment.memberCount)}
        </span>{' '}
        <span className="text-caption text-foreground-muted">
          {segment.memberCount === 1 ? 'lead matches' : 'leads match'}
        </span>
      </div>
      <ul aria-label="Conditions" className="flex min-w-0 flex-wrap gap-1">
        {rules.slice(0, SHOWN_RULES).map((rule) => (
          <li key={rule} className="min-w-0 max-w-full">
            <Badge tone="outline" title={rule} className="block max-w-full truncate">
              {rule}
            </Badge>
          </li>
        ))}
        {rules.length > SHOWN_RULES && (
          <li>
            <Badge>+{rules.length - SHOWN_RULES} more</Badge>
          </li>
        )}
      </ul>
      <p className="mt-auto text-caption text-foreground-muted">
        Updated {fmtDay(segment.updatedAt)}
      </p>
    </Card>
  )
}
