import type { ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card } from '@shared/components'
import { cn } from '@shared/utils/cn'
import type { FoundationSummary } from '@modules/admin/foundation/foundationApi'
import { number } from '@modules/admin/foundation/registers'

type Fact = { key: string; tone: 'ok' | 'warn' | 'info'; text: ReactNode }

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

/**
 * What the Project foundation says that this page should agree with: the land, the building
 * approvals and the split of the flats between landowner and developer. Notes only: nothing here
 * stops anyone from working.
 */
function factsOf(summary: FoundationSummary, projectId: string): Fact[] {
  const { land, area } = summary
  const base = `/admin/projects/${projectId}`
  const link = (path: string, label: string) => (
    <Link to={`${base}/${path}`} className="font-semibold text-brand">
      {label}
    </Link>
  )
  const landArea = Number(area.land_area_sqm)
  const facts: Fact[] = []

  if (land.parcels === 0) {
    facts.push({
      key: 'land',
      tone: 'warn',
      text: <>No land is recorded yet. Add the parcels in {link('land', 'Land & Ownership')}.</>,
    })
  } else {
    facts.push({
      key: 'land',
      tone: 'info',
      text: (
        <>
          {link('land', 'Land & Ownership')} records {number(area.land_area_sqm)} sq m in{' '}
          {plural(land.parcels, 'parcel', 'parcels')}.
        </>
      ),
    })
    if (area.gross_plot_sqm !== null && Number(area.gross_plot_sqm) !== landArea) {
      facts.push({
        key: 'gross',
        tone: 'warn',
        text: (
          <>
            The area statement’s Gross plot area ({number(area.gross_plot_sqm)} sq m) is not the
            land recorded ({number(area.land_area_sqm)} sq m).
          </>
        ),
      })
    }
  }

  if (area.floor_rows > 0 && landArea > 0) {
    const ratio = Number(area.built_up_sqm) / landArea
    facts.push({
      key: 'ratio',
      tone: 'info',
      text: (
        <>The built-up area is {ratio.toFixed(2)} times the land area (from Floor configuration).</>
      ),
    })
  }

  if (area.building_approvals === 0) {
    facts.push({
      key: 'approvals',
      tone: 'warn',
      text: (
        <>
          No building approval is required or recorded yet in{' '}
          {link('approvals', 'Liaisoning & Approvals')}.
        </>
      ),
    })
  } else {
    const all = area.building_approvals_approved === area.building_approvals
    facts.push({
      key: 'approvals',
      tone: all ? 'ok' : 'warn',
      text: (
        <>
          {area.building_approvals_approved} of {area.building_approvals} building{' '}
          {area.building_approvals === 1 ? 'approval is' : 'approvals are'} approved in{' '}
          {link('approvals', 'Liaisoning & Approvals')}.
        </>
      ),
    })
  }

  if (land.landowner_units !== null && land.developer_units !== null) {
    facts.push({
      key: 'split',
      tone: 'info',
      text: (
        <>
          Of the {plural(land.total_units, 'flat', 'flats')}, {land.landowner_units}{' '}
          {land.landowner_units === 1 ? 'is' : 'are'} the landowner’s and {land.developer_units} the
          developer’s (landowner share {land.landowner_share_percent}%).
        </>
      ),
    })
  } else if (land.total_units > 0) {
    facts.push({
      key: 'split',
      tone: 'info',
      text: <>Set the landowner share in {link('land', 'Land & Ownership')} to split the flats.</>,
    })
  }
  return facts
}

const ICON = { ok: CheckCircle2, warn: AlertTriangle, info: Info } as const
const COLOUR = { ok: 'text-success', warn: 'text-warning', info: 'text-info' } as const

type LinkedFactsProps = { projectId: string; summary: FoundationSummary }

export default function LinkedFacts({ projectId, summary }: LinkedFactsProps) {
  const facts = factsOf(summary, projectId)
  return (
    <Card className="flex flex-col gap-2">
      <h3 className="text-subheading">Linked to the project foundation</h3>
      <ul aria-label="Linked to the project foundation" className="flex flex-col gap-1">
        {facts.map(({ key, tone, text }) => {
          const Icon = ICON[tone]
          return (
            <li key={key} className="flex items-start gap-2 text-body text-foreground-body">
              <Icon
                size={16}
                aria-hidden="true"
                className={cn('mt-[3px] shrink-0', COLOUR[tone])}
              />
              <span data-tone={tone}>{text}</span>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
