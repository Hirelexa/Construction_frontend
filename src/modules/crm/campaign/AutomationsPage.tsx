import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Workflow } from 'lucide-react'
import { listAutomations, type Automation } from '@shared/api/automations'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { Button, Card, EmptyState, PageHeader, SearchField, useToast } from '@shared/components'
import { relativeTime } from '@shared/notifications/relativeTime'
import AutomationDrawer from './AutomationDrawer'
import { ActiveBadge, ActiveSwitch } from './AutomationParts'
import { actionsSummary, runsText, triggerText } from './automationText'
import { useDebounced } from './useDebounced'
import { useAutomationChoices } from './useLookups'

type Props = { projectId: string; projectName: string }

/** The project's automations, each with its switch: what sets it off, what it does, how often. */
export default function AutomationsPage({ projectId, projectName }: Props) {
  const canEdit = useCan('marketing:campaign')
  const toast = useToast()
  const choices = useAutomationChoices(projectId)
  const [creating, setCreating] = useState(false)
  const [text, setText] = useState('')
  const q = useDebounced(text.trim(), 300)
  const [rev, setRev] = useState(0)
  const key = `automations:${projectId}:${q}:${rev}`
  const first = useAsync(key, () => listAutomations(projectId, { q }))
  const [more, setMore] = useState<{ key: string; items: Automation[] } | null>(null)
  // Switched on or off here: shown until a newer version arrives from the server.
  const [changed, setChanged] = useState<Record<string, Automation>>({})
  const [busy, setBusy] = useState(false)
  const loaded = [...(first.data?.items ?? []), ...(more?.key === key ? more.items : [])]
  const items = loaded.map((a) => {
    const mine = changed[a.id]
    return mine && mine.version >= a.version ? mine : a
  })
  const total = first.data?.total ?? 0
  const refresh = () => setRev((r) => r + 1)

  const loadMore = async () => {
    setBusy(true)
    try {
      const page = await listAutomations(projectId, { q, offset: loaded.length })
      setMore({ key, items: [...(more?.key === key ? more.items : []), ...page.items] })
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const create = canEdit ? (
    <Button variant="primary" size="lg" onClick={() => setCreating(true)}>
      <Plus size={14} className="mr-2" /> New automation
    </Button>
  ) : undefined

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow={`Campaign · ${projectName}`}
        title="Automations"
        subtitle="Create campaign automations (e.g. Diwali offer) for selected lists or segments using AI calling, WhatsApp, and Email."
        actions={first.data && (q || total > 0) ? create : undefined}
      />
      {first.error ? (
        <EmptyState
          title="Could not load the automations"
          description={errorMessage(first.error)}
        />
      ) : !first.data ? (
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading automations…
          </p>
        </Card>
      ) : !q && total === 0 && !first.loading ? (
        <EmptyState
          icon={<Workflow size={28} aria-hidden="true" />}
          title="No automations yet"
          description="For example, welcome new leads on WhatsApp or call when nobody has answered in a day."
          action={create}
        />
      ) : (
        <>
          <SearchField
            aria-label="Search automations"
            placeholder="Search automations"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="max-w-[360px]"
          />
          <section aria-label="Automations" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((a) => (
              <AutomationCard
                key={a.id}
                automation={a}
                segments={choices.segments}
                toggle={
                  canEdit ? (
                    <ActiveSwitch
                      projectId={projectId}
                      automation={a}
                      onChanged={(next) => setChanged((all) => ({ ...all, [next.id]: next }))}
                      onConflict={refresh}
                    />
                  ) : (
                    <ActiveBadge active={a.active} />
                  )
                }
              />
            ))}
          </section>
          {items.length === 0 && !first.loading && (
            <p className="text-body text-foreground-muted">No automation matches “{q}”.</p>
          )}
          {loaded.length < total && (
            <Button className="self-center" disabled={busy} onClick={() => void loadMore()}>
              {busy ? 'Loading…' : 'Load more'}
            </Button>
          )}
        </>
      )}
      {creating && (
        <AutomationDrawer
          projectId={projectId}
          onClose={() => setCreating(false)}
          onSaved={(a) => {
            toast(`Automation "${a.name}" created. Switch it on when it is ready.`)
            setCreating(false)
            refresh()
          }}
        />
      )}
    </div>
  )
}

function AutomationCard({
  automation: a,
  segments,
  toggle,
}: {
  automation: Automation
  segments: Parameters<typeof triggerText>[2]
  toggle: ReactNode
}) {
  return (
    <Card className="relative flex flex-col gap-2 transition-colors focus-within:border-brand hover:border-brand">
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 truncate text-subheading">
          {/* The whole card is the click target: the link's ::after covers it. */}
          <Link
            to={`/campaign/automations/${a.id}`}
            className="outline-none after:absolute after:inset-0 after:rounded-card"
          >
            {a.name}
          </Link>
        </h3>
        {toggle}
      </div>
      <p className="text-body text-foreground-ink">
        {triggerText(a.triggerType, a.triggerConfig, segments)}
      </p>
      <p className="text-caption text-foreground-body">{actionsSummary(a.actions)}</p>
      <p className="mt-auto text-caption text-foreground-muted">
        Last run: {a.lastRunAt ? relativeTime(a.lastRunAt) : 'never'} · {runsText(a.runsLast7Days)}
      </p>
    </Card>
  )
}
