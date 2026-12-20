import { authedFetch } from '@shared/auth/authedFetch'

/** One flat type as the server counts it: its flats, set against what the design planned. */
export type ProductMixRow = {
  unit_type_id: string
  name: string
  bedrooms: number | null
  flats: number
  open_flats: number
  /** Areas are sq ft, sent as text so nothing is rounded on the wire. */
  min_saleable_sqft: string | null
  max_saleable_sqft: string | null
  avg_saleable_sqft: string | null
  total_saleable_sqft: string
  avg_carpet_sqft: string | null
  avg_balcony_sqft: string | null
  avg_common_sqft: string | null
  corner_flats: number
  ready_flats: number
  mortgaged_flats: number
  landowner_flats: number
  developer_flats: number
  planned_units: number | null
  planned_saleable_sqft: string | null
  /** The flats there are, less the flats planned; null with no plan. */
  variance_units: number | null
  configuration_id: string | null
  configuration_code: string | null
  configuration_status: 'draft' | 'under_review' | 'approved' | null
  target_segment: string | null
  specification_package: string | null
}

export type ProductMix = {
  rows: ProductMixRow[]
  total_flats: number
  total_open_flats: number
  total_saleable_sqft: string
  total_planned_units: number | null
}

export const loadProductMix = (projectId: string): Promise<ProductMix> =>
  authedFetch<ProductMix>(`/projects/${projectId}/product-mix`)
