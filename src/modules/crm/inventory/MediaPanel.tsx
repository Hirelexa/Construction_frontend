import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button, Card, Tabs } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { forgetAsync, useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import MediaFiles from './MediaFiles'
import { AddMediaDrawer } from './MediaParts'
import { listMedia } from './mediaApi'

type Tab = 'drawing' | 'site_layout' | 'media_other'

/**
 * The selected flat's media: its own drawings, and the site layouts and other described pictures,
 * which are the same for every flat. The parking layout is on the Car parking card. Adding and deleting need the Open for
 * booking permission; looking needs only Inventory.
 */
export default function MediaPanel({
  projectId,
  unit,
  settled = true,
}: {
  projectId: string
  unit: { id: string; number: string }
  /** False while the flat is only swept over: show what is cached, request nothing yet. */
  settled?: boolean
}) {
  const canEdit = useCan('inventory:open')
  const [tab, setTab] = useState<Tab>('drawing')
  const [rev, setRev] = useState(0)
  const [adding, setAdding] = useState(false)
  // After an add or a delete: ask again here, and drop what the flat panel keeps of these lists.
  const changed = () => {
    for (const list of ['flat-drawings', 'site-layouts', 'other-media']) {
      forgetAsync(`${list}:${projectId}:`)
    }
    setRev((n) => n + 1)
  }
  // The keys change after every edit (rev), so an answer from the last minute is still right.
  const enabled = { enabled: settled, freshFor: 60_000 }
  const fetched = useAsync(
    `flat-drawings:${projectId}:${unit.id}:${rev}`,
    () => listMedia(projectId, 'drawing', unit.id),
    enabled,
  )
  const sites = useAsync(
    `site-layouts:${projectId}:${rev}`,
    () => listMedia(projectId, 'site_layout'),
    enabled,
  )
  const others = useAsync(
    `other-media:${projectId}:${rev}`,
    () => listMedia(projectId, 'media_other'),
    enabled,
  )
  // A list this flat (or the project) answered before shows at once while it is asked again. The
  // panel is mounted afresh for every flat, so another flat's list never shows here.
  const shown = <T,>(a: { data?: T; loading: boolean; error?: unknown }) =>
    a.data !== undefined ? { ...a, loading: false } : a
  const drawings = shown(fetched)
  const current =
    tab === 'drawing' ? drawings : tab === 'site_layout' ? shown(sites) : shown(others)
  const items = current.loading ? [] : (current.data ?? [])

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-eyebrow uppercase text-foreground-muted">Media</div>
          <h2 className="text-subheading">{unit.number} · drawings and layouts</h2>
        </div>
        <Button
          disabled={!canEdit}
          title={canEdit ? undefined : 'You need the Open for booking permission'}
          onClick={() => setAdding(true)}
        >
          <Plus size={14} className="mr-1" /> Add
        </Button>
      </div>

      <Tabs
        label="Media types"
        active={tab}
        onChange={(id) => setTab(id as Tab)}
        items={[
          {
            id: 'drawing',
            label: 'Drawings',
            count: drawings.loading ? undefined : (drawings.data?.length ?? 0),
          },
          {
            id: 'site_layout',
            label: 'Site layouts',
            count: shown(sites).loading ? undefined : (sites.data?.length ?? 0),
          },
          {
            id: 'media_other',
            label: 'Other',
            count: shown(others).loading ? undefined : (others.data?.length ?? 0),
          },
        ]}
      />

      {current.error ? (
        <p role="alert" className="text-caption text-danger">
          Could not load the media: {errorMessage(current.error)}
        </p>
      ) : current.loading ? (
        <p role="status" className="text-body text-foreground-muted">
          Loading…
        </p>
      ) : items.length === 0 ? (
        <p role="status" className="text-body text-foreground-muted">
          No data available
        </p>
      ) : (
        <MediaFiles projectId={projectId} items={items} canEdit={canEdit} onChanged={changed} />
      )}

      <AddMediaDrawer
        key={unit.id}
        open={adding}
        projectId={projectId}
        unit={unit}
        kinds={['drawing', 'site_layout', 'media_other']}
        onClose={() => setAdding(false)}
        onSaved={(kind) => {
          setTab(kind as Tab)
          changed()
        }}
      />
    </Card>
  )
}
