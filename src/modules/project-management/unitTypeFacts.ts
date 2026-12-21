import type { Row } from '@modules/admin/foundation/foundationApi'
import type { ProductMix, ProductMixRow } from './productMix'

export type TypeFacts = {
  id: string
  name: string
  bedrooms: number | null
  flats: number
  open: number
  minSqft: number | null
  maxSqft: number | null
  avgSqft: number | null
  totalSqft: number
  avgCarpet: number | null
  avgBalcony: number | null
  avgCommon: number | null
  corner: number
  ready: number
  mortgaged: number
  landowner: number
  developer: number
  /** What the design planned for the type; null where no configuration says. */
  plannedUnits: number | null
  plannedSqft: number | null
  /** The flats there are, less the flats planned. */
  variance: number | null
  configurationStatus: ProductMixRow['configuration_status']
  targetSegment: string | null
  specificationPackage: string | null
}

const num = (value: string | null): number | null => {
  const n = Number(value)
  return value === null || value === '' || !Number.isFinite(n) ? null : n
}

/** The flat types of the project with the flats of each, as the server counted and measured them. */
export function typeFacts(mix: ProductMix): TypeFacts[] {
  return mix.rows.map((r) => ({
    id: r.unit_type_id,
    name: r.name,
    bedrooms: r.bedrooms,
    flats: r.flats,
    open: r.open_flats,
    minSqft: num(r.min_saleable_sqft),
    maxSqft: num(r.max_saleable_sqft),
    avgSqft: num(r.avg_saleable_sqft),
    totalSqft: num(r.total_saleable_sqft) ?? 0,
    avgCarpet: num(r.avg_carpet_sqft),
    avgBalcony: num(r.avg_balcony_sqft),
    avgCommon: num(r.avg_common_sqft),
    corner: r.corner_flats,
    ready: r.ready_flats,
    mortgaged: r.mortgaged_flats,
    landowner: r.landowner_flats,
    developer: r.developer_flats,
    plannedUnits: r.planned_units,
    plannedSqft: num(r.planned_saleable_sqft),
    variance: r.variance_units,
    configurationStatus: r.configuration_status,
    targetSegment: r.target_segment,
    specificationPackage: r.specification_package,
  }))
}

/** The flat types as the drop-downs of a register want them. */
export const typeRows = (facts: readonly TypeFacts[]): Row[] =>
  facts.map((t) => ({
    id: t.id,
    name: t.name,
    carpet: t.avgCarpet === null ? null : `${round(t.avgCarpet)} sq ft`,
    saleable: t.avgSqft === null ? null : `${round(t.avgSqft)} sq ft`,
  }))

const round = (n: number): string => Math.round(n).toLocaleString('en-IN')

/** `1,150 – 1,320`, or one figure when they are equal, or a dash with none. */
export function areaRange(t: TypeFacts): string {
  if (t.minSqft === null || t.maxSqft === null) return '—'
  return round(t.minSqft) === round(t.maxSqft)
    ? round(t.minSqft)
    : `${round(t.minSqft)} – ${round(t.maxSqft)}`
}

export const sqft = (value: number | null): string => (value === null ? '—' : round(value))
export const avgArea = (t: TypeFacts): string => sqft(t.avgSqft)
