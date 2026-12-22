import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Badge } from '@shared/components'
import { AREA_STATUS, labelOf, toneOf } from '@modules/admin/foundation/registers'
import { loadSpecCoverage } from './designChecks'
import TypeTable from './TypeTable'
import { TableShimmer } from '@shared/components/LoadingShimmer'

/**
 * What the specifications still lack, and the package each flat type is built to. Worked out by
 * the server from the groups, specifications, BOQ mappings and unit configurations.
 */
export default function SpecCoverage({
  projectId,
  version,
}: {
  projectId: string
  version: number
}) {
  const report = useAsync(`mgmt-spec-coverage:${projectId}:${version}`, () =>
    loadSpecCoverage(projectId),
  )
  if (report.error !== undefined && !report.data) {
    return (
      <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
        Could not load the coverage. {errorMessage(report.error)}
      </p>
    )
  }
  if (!report.data) {
    return <TableShimmer label="Loading specification coverage" columns={4} />
  }
  const r = report.data
  const gaps: string[] = []
  if (r.groups_without_items.length > 0)
    gaps.push(
      `${r.groups_without_items.length === 1 ? 'One group has' : `${r.groups_without_items.length} groups have`} no specification yet: ${r.groups_without_items.join(', ')}.`,
    )
  if (r.items_without_mapping > 0)
    gaps.push(
      `${r.items_without_mapping} ${r.items_without_mapping === 1 ? 'specification has' : 'specifications have'} no BOQ mapping${
        r.unmapped_items.length > 0
          ? `: ${r.unmapped_items
              .slice(0, 5)
              .map((i) => i.code)
              .join(', ')}${r.items_without_mapping > 5 ? ' …' : ''}`
          : ''
      }.`,
    )
  if (r.mappings_without_grade > 0)
    gaps.push(
      `${r.mappings_without_grade} BOQ ${r.mappings_without_grade === 1 ? 'mapping has' : 'mappings have'} no approved grade.`,
    )
  if (r.flats_without_package > 0)
    gaps.push(
      `${r.flats_without_package} ${r.flats_without_package === 1 ? 'flat is' : 'flats are'} of a type with no specification package (set it on the unit configuration).`,
    )
  return (
    <div className="flex flex-col gap-3">
      <div>
        <h3 className="text-subheading">Coverage</h3>
        <p className="text-caption text-foreground-muted">
          What the specifications still lack, and the package each flat type is built to.
        </p>
      </div>
      {gaps.length > 0 ? (
        <ul
          aria-label="Specifications to complete"
          className="list-disc rounded-control bg-peach/40 py-2 pr-3 pl-7 text-caption text-foreground-ink"
        >
          {gaps.map((g) => (
            <li key={g}>{g}</li>
          ))}
        </ul>
      ) : (
        <p className="rounded-control bg-success-soft px-3 py-2 text-caption text-foreground-ink">
          {r.items === 0
            ? 'No specifications have been added yet.'
            : 'Every group has specifications, every specification is mapped to the BOQ with an approved grade, and every flat type has a package.'}
        </p>
      )}
      <TypeTable
        head={['Flat type', 'Flats', 'Specification package', 'Configuration']}
        empty="Add the flats of the project under Area & Building Configuration."
        rows={r.packages.map((p) => [
          p.name,
          p.flats,
          p.specification_package ?? '—',
          p.configuration_status ? (
            <Badge key="s" tone={toneOf(p.configuration_status)}>
              {labelOf(AREA_STATUS, p.configuration_status)}
            </Badge>
          ) : (
            <span key="s" className="text-caption text-foreground-muted">
              No configuration
            </span>
          ),
        ])}
      />
    </div>
  )
}
