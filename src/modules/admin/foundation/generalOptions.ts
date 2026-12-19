/** The choices on the General Information page: the value the server stores and the words shown. */

export const PROJECT_TYPES = [
  ['residential_apartments', 'Residential – Apartments'],
  ['residential_villas', 'Residential – Villas'],
  ['plotted_development', 'Plotted development'],
  ['office_buildings', 'Office buildings'],
  ['retail', 'Retail'],
  ['industrial', 'Industrial'],
  ['infrastructure', 'Infrastructure'],
  ['institutional', 'Institutional'],
  ['mixed_use', 'Mixed-use'],
] as const

export const DEVELOPMENT_MODELS = [
  ['joint_development', 'Joint development'],
  ['owned_development', 'Owned development'],
  ['lease', 'Lease'],
  ['contract_development', 'Contract development'],
] as const

export const MEASUREMENT_SYSTEMS = [
  ['metric', 'Metric'],
  ['imperial', 'Imperial'],
] as const

export const STATUSES = [
  ['planning', 'Planning'],
  ['active', 'Active'],
  ['completed', 'Completed'],
] as const

type Pairs = readonly (readonly [string, string])[]

export const labelOf = (pairs: Pairs, value: string | null | undefined): string =>
  pairs.find(([v]) => v === value)?.[1] ?? ''

export const valueOf = (pairs: Pairs, label: string): string =>
  pairs.find(([, l]) => l === label)?.[0] ?? ''

export const labelsOf = (pairs: Pairs): string[] => pairs.map(([, label]) => label)

/** The fields a page marks with *, in the words of its labels (for "still to fill in"). */
export const FIELD_LABELS: Record<string, string> = {
  name: 'Project name',
  legal_name: 'Legal project name',
  company: 'Company',
  project_type: 'Project type',
  development_model: 'Development model',
  country: 'Country',
  state: 'State',
  district: 'District',
  city: 'City',
  locality: 'Locality',
  address: 'Site address',
  planned_start_date: 'Planned start date',
  planned_completion_date: 'Planned completion date',
  measurement_system: 'Measurement system',
  financial_year: 'Financial year',
}

/** Financial years to choose from: a few before and after this one, and the saved one if outside. */
export function financialYears(saved: string | null, today = new Date()): string[] {
  const start = today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1
  const years = new Set<string>()
  for (let y = start - 3; y <= start + 6; y += 1) {
    years.add(`${y}-${String((y + 1) % 100).padStart(2, '0')}`)
  }
  if (saved) years.add(saved)
  return [...years].sort()
}
