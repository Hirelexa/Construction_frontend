import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Megaphone, Plus } from 'lucide-react'
import {
  CAMPAIGN_STATUSES,
  channelLabel,
  kindLabel,
  listCampaigns,
  statusLabel,
  type Campaign,
  type CampaignStatus,
} from '@shared/api/campaigns'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  PageHeader,
  SearchField,
  useToast,
} from '@shared/components'
import CampaignFormDrawer from './CampaignFormDrawer'
import { STATUS_TONE, datesText, sizeUnit } from './campaignText'
import { count } from './rules'
import { useDebounced } from './useDebounced'

type Props = { projectId: string; projectName: string }

export default function CampaignsPage({ projectId, projectName }: Props) {
  const canEdit = useCan('marketing:campaign')
  const toast = useToast()
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const [text, setText] = useState('')
  const q = useDebounced(text.trim(), 300)
  const [status, setStatus] = useState<CampaignStatus | null>(null)
  const key = `campaigns:${projectId}:${status ?? ''}:${q}`
  const first = useAsync(key, () => listCampaigns(projectId, { q, status }))
  const [more, setMore] = useState<{ key: string; items: Campaign[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const items = [...(first.data?.items ?? []), ...(more?.key === key ? more.items : [])]
  const total = first.data?.total ?? 0
  const filtered = !!q || status !== null

  const loadMore = async () => {
    setBusy(true)
    try {
      const page = await listCampaigns(projectId, { q, status, offset: items.length })
      setMore({ key, items: [...(more?.key === key ? more.items : []), ...page.items] })
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const create = canEdit ? (
    <Button variant="primary" size="lg" onClick={() => setCreating(true)}>
      <Plus size={14} className="mr-2" /> Create campaign
    </Button>
  ) : undefined

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow={`Campaign · ${projectName}`}
        title="Campaigns"
        subtitle="Plan a campaign, choose who it is for and track what it brings. Send it from here once it runs, or run it in your own tools."
        actions={first.data && (filtered || total > 0) ? create : undefined}
      />
      {first.error ? (
        <EmptyState title="Could not load the campaigns" description={errorMessage(first.error)} />
      ) : !first.data ? (
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading campaigns…
          </p>
        </Card>
      ) : !filtered && total === 0 && !first.loading ? (
        <EmptyState
          icon={<Megaphone size={28} aria-hidden="true" />}
          title="No campaigns yet"
          description="Plan one to reach leads you already have, or to bring in new ones."
          action={create}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <SearchField
              aria-label="Search campaigns"
              placeholder="Search campaigns"
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="max-w-[360px]"
            />
            <div role="group" aria-label="Status" className="flex flex-wrap gap-2">
              <Chip active={status === null} onClick={() => setStatus(null)}>
                All
              </Chip>
              {CAMPAIGN_STATUSES.map((s) => (
                <Chip key={s.id} active={status === s.id} onClick={() => setStatus(s.id)}>
                  {s.label}
                </Chip>
              ))}
            </div>
          </div>
          <section aria-label="Campaigns" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((campaign) => (
              <CampaignCard key={campaign.id} campaign={campaign} />
            ))}
          </section>
          {items.length === 0 && !first.loading && (
            <p className="text-body text-foreground-muted">
              {q ? `No campaign matches “${q}”.` : 'No campaign has this status.'}
            </p>
          )}
          {items.length < total && (
            <Button className="self-center" disabled={busy} onClick={() => void loadMore()}>
              {busy ? 'Loading…' : 'Load more'}
            </Button>
          )}
        </>
      )}
      {creating && (
        <CampaignFormDrawer
          projectId={projectId}
          onClose={() => setCreating(false)}
          onSaved={(campaign) => {
            toast(`Campaign "${campaign.name}" created`)
            navigate(`/crm/campaign/campaigns/${campaign.id}`)
          }}
        />
      )}
    </div>
  )
}

function CampaignCard({ campaign: c }: { campaign: Campaign }) {
  return (
    <Card className="relative flex flex-col gap-2 transition-colors focus-within:border-brand hover:border-brand">
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 truncate text-subheading">
          {/* The whole card is the click target: the link's ::after covers it. */}
          <Link
            to={`/crm/campaign/campaigns/${c.id}`}
            className="outline-none after:absolute after:inset-0 after:rounded-card"
          >
            {c.name}
          </Link>
        </h3>
        <Badge tone={STATUS_TONE[c.status]}>{statusLabel(c.status)}</Badge>
      </div>
      <p className="text-caption text-foreground-muted">
        {kindLabel(c.kind)} · {c.channels.map(channelLabel).join(', ')}
      </p>
      <div>
        <span className="text-[28px] leading-[32px] font-semibold">{count(c.audienceSize)}</span>{' '}
        <span className="text-caption text-foreground-muted">{sizeUnit(c)}</span>
      </div>
      <p className="mt-auto text-caption text-foreground-muted">
        {datesText(c.startDate, c.endDate)}
      </p>
    </Card>
  )
}
