import { useState } from 'react'
import { Layers, Map as MapIcon, Ruler, Users } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Button, Card, FormField, Input, Tabs, useToast } from '@shared/components'
import FoundationFrame from './FoundationFrame'
import {
  loadAllRows,
  loadAllocation,
  saveAllocation,
  type FoundationSummary,
} from './foundationApi'
import RegisterTable from './RegisterTable'
import { LAND_DOCS, OWNERS, PARCELS, number, type Register } from './registers'

const TABS: readonly { id: string; label: string; spec: Register }[] = [
  { id: 'parcels', label: 'Land parcels', spec: PARCELS },
  { id: 'owners', label: 'Ownership', spec: OWNERS },
  { id: 'documents', label: 'Land documents', spec: LAND_DOCS },
]

type LandPageProps = {
  projectId: string
  summary: FoundationSummary | undefined
  onChanged: () => void
  /** Show the land only; it is changed in Project management. */
  readOnly?: boolean
}

/** Land parcels, who owns them, their documents, and how the flats are shared with the owners. */
export default function LandPage({
  projectId,
  summary,
  onChanged,
  readOnly = false,
}: LandPageProps) {
  const [tab, setTab] = useState('parcels')
  const [version, setVersion] = useState(0)
  const parcels = useAsync(`foundation-parcels:${projectId}:${version}`, () =>
    loadAllRows(projectId, PARCELS.path),
  )
  const land = summary?.land
  const active = TABS.find((t) => t.id === tab) ?? TABS[0]

  return (
    <FoundationFrame
      look="setup"
      icon={MapIcon}
      tone="green"
      title="Land & Ownership"
      description="Land parcels, ownership & developer allocation"
      status={land?.status}
      figures={
        land && [
          {
            icon: MapIcon,
            label: 'Land parcels',
            value: String(land.parcels),
            note: `${number(land.total_area_sqm)} sq m`,
          },
          {
            icon: Users,
            label: 'Legal owners',
            value: String(land.owners),
            note: `${land.ownership_groups} ownership ${land.ownership_groups === 1 ? 'group' : 'groups'}`,
          },
          {
            icon: Ruler,
            label: 'Developable area',
            value: number(land.developable_sqm),
            note: 'sq m net land',
          },
          {
            icon: Layers,
            label: 'Land allocation',
            value:
              land.landowner_share_percent === null
                ? '—'
                : `${number(land.landowner_share_percent)}%`,
            note: 'Landowner share',
          },
        ]
      }
      note="Ownership shares must add up to 100% on each parcel. Landowner flats cannot be released into developer sales on their own."
    >
      <Allocation
        projectId={projectId}
        summary={summary}
        onChanged={onChanged}
        readOnly={readOnly}
      />
      <RegisterTable
        look="setup"
        icon={MapIcon}
        tone="green"
        tabs={
          <Tabs
            variant="line"
            label="Land & Ownership sections"
            items={TABS.map(({ id, label }) => ({ id, label }))}
            active={active.id}
            onChange={setTab}
          />
        }
        key={active.id}
        readOnly={readOnly}
        projectId={projectId}
        spec={active.spec}
        ctx={{ parcels: parcels.data ?? [], approvals: [] }}
        onChanged={() => {
          setVersion((v) => v + 1)
          onChanged()
        }}
      />
    </FoundationFrame>
  )
}

/** The landowners' share of the flats, set here and shown as a split of the project's flats. */
function Allocation({
  projectId,
  summary,
  onChanged,
  readOnly,
}: {
  projectId: string
  summary: FoundationSummary | undefined
  onChanged: () => void
  readOnly: boolean
}) {
  const toast = useToast()
  const saved = useAsync(`foundation-allocation:${projectId}`, () => loadAllocation(projectId))
  const [draft, setDraft] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const land = summary?.land
  const share =
    draft ?? (land?.landowner_share_percent ? String(Number(land.landowner_share_percent)) : '')
  const shown = Number(share)
  const valid = share.trim() !== '' && Number.isFinite(shown) && shown >= 0 && shown <= 100

  const save = async () => {
    if (!valid) {
      setProblem('Enter a share between 0 and 100.')
      return
    }
    setBusy(true)
    setProblem('')
    try {
      await saveAllocation(projectId, share.trim())
      setDraft(null)
      onChanged()
      toast('Landowner share saved')
    } catch (e) {
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const units =
    land && land.landowner_units !== null && land.developer_units !== null
      ? `${land.landowner_units} landowner flats · ${land.developer_units} developer flats of ${land.total_units}`
      : land && land.total_units === 0
        ? 'The flats are counted once the structure is set up in Inventory.'
        : null

  return (
    <Card className="flex flex-col gap-3">
      <div>
        <h3 className="text-subheading">Landowner &amp; developer allocation</h3>
        <p className="text-caption text-foreground-muted">
          The share of the project&apos;s flats that goes to the landowners
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-[180px]">
          <FormField label="Landowner share (%)">
            <Input
              inputMode="decimal"
              value={share}
              onChange={(e) => setDraft(e.target.value)}
              disabled={readOnly || (saved.loading && !saved.data)}
            />
          </FormField>
        </div>
        {!readOnly && (
          <Button variant="primary" disabled={busy || draft === null} onClick={() => void save()}>
            {busy ? 'Saving…' : 'Save share'}
          </Button>
        )}
      </div>
      {valid && (
        <div
          role="img"
          aria-label={`Landowner ${shown}%, developer ${100 - shown}%`}
          className="flex h-[34px] overflow-hidden rounded-control text-caption font-semibold text-white"
        >
          <div
            className="flex items-center justify-center bg-[#875ad9]"
            style={{ width: `${shown}%` }}
          >
            {shown >= 10 && `${shown}%`}
          </div>
          <div className="flex flex-1 items-center justify-center bg-brand">
            {100 - shown >= 10 && `${100 - shown}%`}
          </div>
        </div>
      )}
      {units && <p className="text-caption text-foreground-muted">{units}</p>}
      {problem && (
        <p
          role="alert"
          className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
        >
          {problem}
        </p>
      )}
    </Card>
  )
}
