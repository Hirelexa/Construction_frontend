import { useMemo, useState } from 'react'
import { useAsync } from '@shared/api/useAsync'
import { Tabs } from '@shared/components'
import FoundationFrame from '@modules/admin/foundation/FoundationFrame'
import NextStep from './NextStep'
import { loadAllRows, type FoundationSummary } from '@modules/admin/foundation/foundationApi'
import RegisterTable from '@modules/admin/foundation/RegisterTable'
import { BOQ_MAPPINGS, SPEC_GROUPS, SPEC_ITEMS } from '@modules/admin/foundation/registers'
import SpecCoverage from './SpecCoverage'

type TechnicalSpecsPageProps = {
  projectId: string
  summary: FoundationSummary | undefined
  onChanged: () => void
}

const TABS = [
  { id: 'items', label: 'Specification items' },
  { id: 'groups', label: 'Groups & templates' },
  { id: 'boq', label: 'BOQ mappings' },
  { id: 'coverage', label: 'Coverage' },
]

/**
 * Technical Specifications: the specification groups, each specification with its grade, standard
 * and BOQ reference, and the mapping of a specification to a BOQ item. The mapping only records the
 * link; nothing is calculated from the BOQ here.
 */
export default function TechnicalSpecsPage({
  projectId,
  summary,
  onChanged,
}: TechnicalSpecsPageProps) {
  const [tab, setTab] = useState('items')
  const [version, setVersion] = useState(0)
  const specs = useAsync(`mgmt-specs:${projectId}:${version}`, () =>
    loadAllRows(projectId, 'specification-items'),
  )
  const groups = useAsync(`mgmt-spec-groups:${projectId}:${version}`, () =>
    loadAllRows(projectId, 'specification-groups'),
  )
  const ctx = useMemo(
    () => ({ parcels: [], approvals: [], specs: specs.data ?? [], groups: groups.data ?? [] }),
    [specs.data, groups.data],
  )
  const changed = () => {
    setVersion((v) => v + 1)
    onChanged()
  }
  const spec = summary?.specifications
  return (
    <FoundationFrame
      title="Technical Specifications"
      description="Specification groups, standards and BOQ links"
      status={spec?.status}
      figures={
        spec && [
          { label: 'Spec groups', value: String(spec.groups) },
          {
            label: 'Specifications',
            value: String(spec.items),
            note: `${spec.approved_items} approved`,
          },
          { label: 'For review', value: String(spec.items_for_review), note: 'Under review' },
          {
            label: 'BOQ links',
            value: `${spec.linked_mappings} of ${spec.mappings}`,
            note: spec.mappings === 0 ? 'None added yet' : 'Linked',
          },
        ]
      }
      note="A specification is the reference the BOQ and procurement read. Here it is only recorded and linked; quantities and orders are not worked out from it."
    >
      <NextStep step={3} />
      <Tabs
        variant="line"
        label="Specification sections"
        items={TABS}
        active={tab}
        onChange={setTab}
      />
      {tab === 'items' && (
        <RegisterTable projectId={projectId} spec={SPEC_ITEMS} ctx={ctx} onChanged={changed} />
      )}
      {tab === 'groups' && (
        <RegisterTable projectId={projectId} spec={SPEC_GROUPS} ctx={ctx} onChanged={changed} />
      )}
      {tab === 'coverage' && <SpecCoverage projectId={projectId} version={version} />}
      {tab === 'boq' && (
        <RegisterTable projectId={projectId} spec={BOQ_MAPPINGS} ctx={ctx} onChanged={changed} />
      )}
    </FoundationFrame>
  )
}
