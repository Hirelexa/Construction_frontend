import { useState } from 'react'
import { useCan } from '@shared/auth/useCan'
import { Tabs } from '@shared/components'
import FoundationFrame from '@modules/admin/foundation/FoundationFrame'
import NextStep from './NextStep'
import type { FoundationSummary } from '@modules/admin/foundation/foundationApi'
import RegisterTable from '@modules/admin/foundation/RegisterTable'
import { AREA_STATEMENT, number } from '@modules/admin/foundation/registers'
import FloorConfiguration from './FloorConfiguration'
import LinkedFacts from './LinkedFacts'
import ParkingSetup from './ParkingSetup'
import StructureSetup from './StructureSetup'
import TowerConfiguration from './TowerConfiguration'
import TowerViewer from './TowerViewer'

type AreaBuildingPageProps = {
  projectId: string
  summary: FoundationSummary | undefined
  onChanged: () => void
}

/** Phases, towers, floors and area baselines, and the structure of flats and parking. */
export default function AreaBuildingPage({
  projectId,
  summary,
  onChanged: onChangedAbove,
}: AreaBuildingPageProps) {
  const canStructure = useCan('inventory:manage')
  // Bumped when the buildings change, so the 3D view follows.
  const [rev, setRev] = useState(0)
  // A building clicked in the 3D view: its design opens under Tower configuration.
  const [opening, setOpening] = useState<string | null>(null)
  const onChanged = () => {
    setRev((r) => r + 1)
    onChangedAbove()
  }
  const canStatement = useCan('roles:manage')
  const tabs = [
    ...(canStructure ? [{ id: 'towers', label: 'Tower configuration' }] : []),
    ...(canStatement ? [{ id: 'statement', label: 'Area statement' }] : []),
    ...(canStatement && canStructure ? [{ id: 'floors', label: 'Floor configuration' }] : []),
    ...(canStructure
      ? [
          { id: 'structure', label: 'Structure & flats' },
          { id: 'parking', label: 'Parking' },
        ]
      : []),
  ]
  const [tab, setTab] = useState(tabs[0]?.id ?? '')
  const active = tabs.find((t) => t.id === tab)?.id ?? tabs[0]?.id
  const area = summary?.area

  return (
    <FoundationFrame
      title="Area & Building Configuration"
      description="Phases, towers, floors & area baselines"
      status={area?.status}
      figures={
        area && [
          { label: 'Towers', value: String(area.towers), note: `${area.approved_towers} approved` },
          {
            label: 'Flats',
            value: String(area.flats),
            note:
              area.towers > 0
                ? `Across ${area.towers} ${area.towers === 1 ? 'tower' : 'towers'}`
                : 'In the structure',
          },
          { label: 'Floors', value: String(area.floors), note: 'Across towers' },
          {
            label: 'Residential floors',
            value: String(area.residential_floors),
            note: 'Less podium, commercial, service and refuge',
          },
          {
            label: 'Land area',
            value: number(area.land_area_sqm),
            note: 'sq m, from Land & Ownership',
          },
          {
            label: 'Built-up area',
            value: area.floor_rows > 0 ? number(area.built_up_sqm) : '—',
            note:
              area.floor_rows > 0 ? 'sq m, from Floor configuration' : 'Add the floors to see it',
          },
        ]
      }
      note="The towers, floors, flats and parking set up here are what Inventory shows and Sales books. Change the structure here; the CRM only views and books it."
    >
      <NextStep step={1} />
      {summary && summary.design.approved_freezes > 0 && (
        <p
          role="note"
          className="rounded-control bg-peach/40 px-3 py-2 text-caption text-foreground-ink"
        >
          A design freeze is approved. Changes to towers, floors and flats now need an impact
          assessment under Design &amp; Product Planning.
        </p>
      )}
      {summary && <LinkedFacts projectId={projectId} summary={summary} />}
      {canStructure && (
        <TowerViewer
          projectId={projectId}
          rev={rev}
          canMeasure={canStatement}
          canOrganize={canStructure}
          onOrganized={onChanged}
          onOpen={(id) => {
            setTab('towers')
            setOpening(id)
          }}
        />
      )}
      <Tabs
        variant="line"
        label="Area & Building sections"
        items={tabs}
        active={active ?? ''}
        onChange={setTab}
      />
      {active === 'towers' && (
        <TowerConfiguration
          projectId={projectId}
          onChanged={onChanged}
          open={opening}
          onOpened={() => setOpening(null)}
        />
      )}
      {active === 'statement' && (
        <RegisterTable
          projectId={projectId}
          spec={AREA_STATEMENT}
          ctx={{ parcels: [], approvals: [] }}
          onChanged={onChanged}
        />
      )}
      {active === 'floors' && <FloorConfiguration projectId={projectId} onChanged={onChanged} />}
      {active === 'structure' && <StructureSetup projectId={projectId} onChanged={onChanged} />}
      {active === 'parking' && <ParkingSetup projectId={projectId} onChanged={onChanged} />}
    </FoundationFrame>
  )
}
