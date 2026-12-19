import { useState } from 'react'
import { Plus } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Badge, Button, Card, EmptyState } from '@shared/components'
import { loadFlatCounts, loadTowers, type Tower } from './managementApi'
import TowerDrawer from './TowerDrawer'

const KIND = { tower: 'Tower', clubhouse: 'Clubhouse', other: 'Other building' } as const

type TowerConfigurationProps = {
  projectId: string
  /** Called after a tower was added or changed, so the figures and the dot can follow. */
  onChanged: () => void
  /** A building to open straight away, chosen elsewhere on the page (the 3D view). */
  open?: string | null
  onOpened?: () => void
}

/** The buildings of the project and how each is designed. */
export default function TowerConfiguration({
  projectId,
  onChanged,
  open = null,
  onOpened,
}: TowerConfigurationProps) {
  const [version, setVersion] = useState(0)
  const [editing, setEditing] = useState<Tower | 'new' | null>(null)
  const loaded = useAsync(`mgmt-towers:${projectId}:${version}`, () => loadTowers(projectId))
  const towers = loaded.data
  // The flats are the inventory's own count. If it cannot be read, the table still shows.
  const byTower = useAsync(`mgmt-flats-tower:${projectId}:${version}`, () =>
    loadFlatCounts(projectId, 'tower'),
  ).data
  const byType = useAsync(`mgmt-flats-type:${projectId}:${version}`, () =>
    loadFlatCounts(projectId, 'unit_type'),
  ).data
  const flatsOf = (id: string) =>
    byTower ? String(byTower.rows.find((r) => r.key === id)?.count ?? 0) : '—'

  // The building asked for elsewhere on the page opens once its tower has loaded.
  const asked = open ? towers?.find((t) => t.id === open) : undefined
  const shown = editing ?? asked ?? null
  const close = () => {
    setEditing(null)
    onOpened?.()
  }

  const changed = () => {
    setVersion((v) => v + 1)
    onChanged()
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-subheading">Tower configuration</h3>
          <p className="text-caption text-foreground-muted">
            {towers
              ? `${towers.length} ${towers.length === 1 ? 'building' : 'buildings'}`
              : 'Loading…'}
          </p>
        </div>
        <Button size="sm" variant="primary" onClick={() => setEditing('new')}>
          <Plus size={14} className="mr-1" /> Add tower
        </Button>
      </div>

      {loaded.error !== undefined && !towers ? (
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
          Could not load the towers. {errorMessage(loaded.error)}
        </p>
      ) : !towers ? (
        <p role="status" className="px-1 py-6 text-center text-body text-foreground-muted">
          Loading…
        </p>
      ) : towers.length === 0 ? (
        <EmptyState
          title="No towers yet"
          description="Use “Add tower” for one building, or add towers and flats together in Structure & flats."
        />
      ) : (
        <Card padded={false} className="overflow-hidden">
          <div className="thin-scroll overflow-x-auto">
            <table
              aria-label="Tower configuration"
              className="w-full min-w-[720px] text-left text-body"
            >
              <thead>
                <tr className="text-label uppercase text-foreground-muted">
                  {[
                    'Tower / code',
                    'Phase',
                    'Basements',
                    'Floors',
                    'Flats',
                    'Status',
                    'Action',
                  ].map((h) => (
                    <th key={h} className="border-b border-line px-4 py-2 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {towers.map((t) => (
                  <tr key={t.id} className="border-b border-line">
                    <td className="px-4 py-3">
                      <div className="text-subheading">{t.name}</div>
                      <div className="text-caption text-foreground-muted">{KIND[t.kind]}</div>
                    </td>
                    <td className="px-4 py-3">{t.phase ?? '—'}</td>
                    <td className="px-4 py-3">{t.parking_levels}</td>
                    <td className="px-4 py-3">{t.floors}</td>
                    <td className="px-4 py-3">{flatsOf(t.id)}</td>
                    <td className="px-4 py-3">
                      <Badge tone={t.design_status === 'approved' ? 'success' : 'neutral'}>
                        {t.design_status === 'approved' ? 'Approved' : 'Draft'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Button
                        size="sm"
                        aria-label={`View or edit ${t.name}`}
                        onClick={() => setEditing(t)}
                      >
                        View / edit
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
              {byTower && (
                <tfoot>
                  <tr className="bg-canvas">
                    <th scope="row" className="px-4 py-3 text-subheading">
                      Total flats
                    </th>
                    <td colSpan={3} className="px-4 py-3 text-caption text-foreground-muted">
                      {towers.length} {towers.length === 1 ? 'building' : 'buildings'}
                    </td>
                    <td className="px-4 py-3 text-subheading">{byTower.total}</td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </Card>
      )}

      {byType && byType.rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" aria-label="Flats by type">
          <span className="text-caption text-foreground-muted">Flats by type</span>
          {byType.rows.map((r) => (
            <Badge key={r.key} tone="neutral">
              {r.label} · {r.count}
            </Badge>
          ))}
        </div>
      )}

      {shown !== null && (
        <TowerDrawer
          projectId={projectId}
          tower={shown === 'new' ? null : shown}
          onClose={close}
          onSaved={changed}
        />
      )}
    </div>
  )
}
