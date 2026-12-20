import { useState } from 'react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import FoundationFrame from '@modules/admin/foundation/FoundationFrame'
import { Tabs } from '@shared/components'
import BatchRegister from './BatchRegister'
import { loadStructure, loadSummaryStatus } from './inventoryApi'
import { fmt, loadFigures, pct } from './inventoryLogic'
import PropertyRegister from './PropertyRegister'
import UnitMatrix from './UnitMatrix'

const NOTE =
  'One property inventory should serve Project Setup and CRM. Ownership, mortgage restrictions, construction progress and sales status are separate attributes with distinct owning modules.'

const TABS = [
  { id: 'register', label: 'Property register' },
  { id: 'generation', label: 'Generation & validation' },
] as const

/** Project Setup → Planning & Commercial → Property Inventory. */
export default function PropertyInventoryPage({ projectId }: { projectId: string }) {
  const [tab, setTab] = useState<string>('register')
  const [version, setVersion] = useState(0)
  const [focus, setFocus] = useState<{ number: string; at: number } | null>(null)
  const structure = useAsync(`planning-inventory-structure:${projectId}`, () =>
    loadStructure(projectId),
  )
  const towers = (structure.data?.towers ?? [])
    .filter((t) => t.kind === 'tower')
    .sort((a, b) => a.sort_order - b.sort_order)
  const figures = useAsync(
    `planning-inventory-figures:${projectId}:${towers.map((t) => t.id).join(',')}:${version}`,
    () => loadFigures(projectId, towers),
    { enabled: structure.data !== undefined },
  )
  const status = useAsync(`planning-inventory-status:${projectId}:${version}`, () =>
    loadSummaryStatus(projectId),
  )
  const changed = () => setVersion((v) => v + 1)
  const f = figures.data

  return (
    <FoundationFrame
      tips
      title="Property Inventory"
      description="Physical units, allocation & validation"
      status={status.data}
      figures={
        f && [
          { label: 'Physical units', value: fmt(f.units), note: 'Approved configurations' },
          { label: 'Developer allocation', value: fmt(f.developer), note: pct(f.developerPercent) },
          { label: 'Landowner allocation', value: fmt(f.landowner), note: pct(f.landownerPercent) },
          { label: 'Mortgaged', value: fmt(f.mortgaged), note: 'Sales restrictions' },
        ]
      }
      note={NOTE}
    >
      {structure.error !== undefined && !structure.data && (
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
          Could not load the project structure. {errorMessage(structure.error)}
        </p>
      )}

      {structure.data && (
        <UnitMatrix
          projectId={projectId}
          towers={towers}
          version={version}
          onOpenInRegister={(number) => {
            setTab('register')
            setFocus({ number, at: Date.now() })
          }}
        />
      )}

      <Tabs
        variant="line"
        label="Property Inventory sections"
        items={TABS}
        active={tab}
        onChange={setTab}
      />
      {tab === 'register' ? (
        <PropertyRegister
          key={focus?.at ?? 0}
          projectId={projectId}
          initialSearch={focus?.number}
          onChanged={changed}
        />
      ) : (
        <BatchRegister projectId={projectId} towers={towers} onChanged={changed} />
      )}
    </FoundationFrame>
  )
}
