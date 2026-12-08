import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { forgetAsync, useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import MediaFiles from './MediaFiles'
import { AddMediaDrawer } from './MediaParts'
import { listMedia } from './mediaApi'

/** The parking layout of the project: the drawing of the bays, to look at and to add. */
export default function ParkingLayout({ projectId }: { projectId: string }) {
  const canEdit = useCan('inventory:open')
  const [rev, setRev] = useState(0)
  // After an add or a delete: ask again here, and drop what the flat panel keeps of the layouts.
  const changed = () => {
    forgetAsync(`parking-layout:${projectId}:`)
    setRev((n) => n + 1)
  }
  const [adding, setAdding] = useState(false)
  const layouts = useAsync(`parking-layout:${projectId}:${rev}`, () =>
    listMedia(projectId, 'parking_layout'),
  )
  const items = layouts.data ?? []
  if (!layouts.error && !layouts.loading && items.length === 0 && !canEdit) return null

  return (
    <section aria-label="Parking layout" className="mb-3 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-subheading">Parking layout</h3>
        {canEdit && (
          <Button onClick={() => setAdding(true)}>
            <Plus size={14} className="mr-1" /> Add
          </Button>
        )}
      </div>
      {layouts.error ? (
        <p role="alert" className="text-caption text-danger">
          Could not load the parking layout: {errorMessage(layouts.error)}
        </p>
      ) : layouts.loading ? null : items.length === 0 ? (
        <p role="status" className="text-body text-foreground-muted">
          No data available
        </p>
      ) : (
        <MediaFiles projectId={projectId} items={items} canEdit={canEdit} onChanged={changed} />
      )}
      <AddMediaDrawer
        open={adding}
        projectId={projectId}
        kinds={['parking_layout']}
        onClose={() => setAdding(false)}
        onSaved={changed}
      />
    </section>
  )
}
