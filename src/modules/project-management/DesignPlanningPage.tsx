import { useState } from 'react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Tabs } from '@shared/components'
import { loadInventory } from '@modules/crm/inventory/api'
import FoundationFrame from '@modules/admin/foundation/FoundationFrame'
import type { FoundationSummary } from '@modules/admin/foundation/foundationApi'
import RegisterTable from '@modules/admin/foundation/RegisterTable'
import { DESIGN_DELIVERABLES, DESIGN_FREEZES } from '@modules/admin/foundation/registers'
import TypeTable from './TypeTable'
import { areaRange, avgArea, typeFacts } from './unitTypeFacts'

type DesignPlanningPageProps = {
  projectId: string
  summary: FoundationSummary | undefined
  onChanged: () => void
}

const TABS = [
  { id: 'deliverables', label: 'Design deliverables' },
  { id: 'mix', label: 'Product mix' },
  { id: 'freeze', label: 'Design freeze' },
]

const NO_CONTEXT = { parcels: [], approvals: [] }

/**
 * Design & Product Planning: the drawings and documents of each design discipline, the mix of flat
 * types the project is made of (counted from the flats in the inventory) and the design freeze
 * baselines.
 */
export default function DesignPlanningPage({
  projectId,
  summary,
  onChanged,
}: DesignPlanningPageProps) {
  const [tab, setTab] = useState('deliverables')
  const design = summary?.design
  return (
    <FoundationFrame
      title="Design & Product Planning"
      description="Design deliverables, product mix and design freeze"
      status={design?.status}
      figures={
        design && [
          {
            label: 'Deliverables',
            value: String(design.deliverables),
            note: `${design.approved_deliverables} approved`,
          },
          { label: 'Flat types', value: String(design.unit_types), note: 'In the product mix' },
          { label: 'Flats', value: String(design.flats), note: 'Across the flat types' },
          {
            label: 'Design freezes',
            value: `${design.approved_freezes} of ${design.freezes}`,
            note: design.freezes === 0 ? 'None added yet' : 'Approved',
          },
        ]
      }
      note="The product mix is counted from the flats set up under Area & Building Configuration. The deliverables and freeze baselines are tracked here."
    >
      <Tabs variant="line" label="Design sections" items={TABS} active={tab} onChange={setTab} />
      {tab === 'deliverables' && (
        <RegisterTable
          projectId={projectId}
          spec={DESIGN_DELIVERABLES}
          ctx={NO_CONTEXT}
          onChanged={onChanged}
        />
      )}
      {tab === 'mix' && <ProductMix projectId={projectId} />}
      {tab === 'freeze' && (
        <RegisterTable
          projectId={projectId}
          spec={DESIGN_FREEZES}
          ctx={NO_CONTEXT}
          onChanged={onChanged}
        />
      )}
    </FoundationFrame>
  )
}

function ProductMix({ projectId }: { projectId: string }) {
  const inventory = useAsync(`mgmt-mix:${projectId}`, () => loadInventory(projectId))
  if (inventory.error !== undefined && !inventory.data) {
    return (
      <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
        Could not load the product mix. {errorMessage(inventory.error)}
      </p>
    )
  }
  if (!inventory.data) {
    return (
      <p role="status" className="px-1 py-6 text-center text-body text-foreground-muted">
        Loading…
      </p>
    )
  }
  const facts = typeFacts(inventory.data)
  const total = facts.reduce((s, t) => s + t.flats, 0)
  return (
    <div className="flex flex-col gap-3">
      <div>
        <h3 className="text-subheading">Product mix</h3>
        <p className="text-caption text-foreground-muted">
          The flat types of the project, counted from its flats. To change the mix, change the flats
          under Structure &amp; flats.
        </p>
      </div>
      <TypeTable
        head={[
          'Configuration',
          'Flats',
          'Share',
          'Saleable area (sq ft)',
          'Average (sq ft)',
          'Open',
        ]}
        empty="Add the flats of the project under Area & Building Configuration."
        rows={facts.map((t) => [
          t.name,
          t.flats,
          total > 0 ? `${Math.round((t.flats / total) * 100)}%` : '—',
          areaRange(t),
          avgArea(t),
          t.open,
        ])}
      />
    </div>
  )
}
