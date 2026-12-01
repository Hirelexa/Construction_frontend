import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button, Card, Tabs } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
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
}: {
  projectId: string
  unit: { id: string; number: string }
}) {
  const canEdit = useCan('inventory:open')
  const [tab, setTab] = useState<Tab>('drawing')
  const [rev, setRev] = useState(0)
  const [adding, setAdding] = useState(false)
  const drawings = useAsync(`flat-drawings:${projectId}:${unit.id}:${rev}`, () =>
    listMedia(projectId, 'drawing', unit.id),
  )
  const sites = useAsync(`site-layouts:${projectId}:${rev}`, () =>
    listMedia(projectId, 'site_layout'),
  )
  const others = useAsync(`other-media:${projectId}:${rev}`, () =>
    listMedia(projectId, 'media_other'),
  )
  const current = tab === 'drawing' ? drawings : tab === 'site_layout' ? sites : others
  // The list of another flat stays until the new one arrives; it is not shown as this flat's.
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
            count: sites.loading ? undefined : (sites.data?.length ?? 0),
          },
          {
            id: 'media_other',
            label: 'Other',
            count: others.loading ? undefined : (others.data?.length ?? 0),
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
        <MediaFiles
          projectId={projectId}
          items={items}
          canEdit={canEdit}
          onChanged={() => setRev((n) => n + 1)}
        />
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
          setRev((n) => n + 1)
        }}
      />
    </Card>
  )
}
