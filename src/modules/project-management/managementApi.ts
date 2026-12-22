import { authedFetch } from '@shared/auth/authedFetch'

export type DesignStatus = 'draft' | 'approved'
export type StructuralSystem = 'rcc' | 'steel' | 'other'

/** A building of the project as the structure lists it: its inventory facts and its design. */
export type Tower = {
  id: string
  name: string
  floors: number
  kind: 'tower' | 'clubhouse' | 'other'
  /** Basement levels B1 .. Bn; changed with the parking, not here. */
  parking_levels: number
  sort_order: number
  phase: string | null
  podium_levels: number
  commercial_floors: number
  service_floors: number
  refuge_floors: number
  floor_height_m: string | null
  building_height_m: string | null
  structural_system: StructuralSystem | null
  lift_configuration: string | null
  construction_sequence: number | null
  design_status: DesignStatus
  /** Where the building stands on the site plan (metres from the middle of the site), if placed. */
  site_x_m: string | null
  site_y_m: string | null
  /** Degrees clockwise: 0, 90, 180 or 270. */
  site_rotation: number
}

export const loadTowers = async (projectId: string): Promise<Tower[]> =>
  (await authedFetch<{ towers: Tower[] }>(`/projects/${projectId}/structure`)).towers

/** How many flats there are, in all and by tower or by flat type (the inventory's own counts). */
export type FlatCount = { key: string; label: string; count: number }

export const loadFlatCounts = async (
  projectId: string,
  by: 'tower' | 'unit_type',
): Promise<{ total: number; rows: FlatCount[] }> =>
  authedFetch<{ total: number; rows: FlatCount[] }>(
    `/projects/${projectId}/units/stats?group_by=${by}`,
  )

export const addTower = (projectId: string, body: Record<string, unknown>): Promise<Tower> =>
  authedFetch<Tower>(`/projects/${projectId}/towers`, { method: 'POST', body })

export const changeTower = (
  projectId: string,
  towerId: string,
  body: Record<string, unknown>,
): Promise<Tower> =>
  authedFetch<Tower>(`/projects/${projectId}/towers/${towerId}`, { method: 'PATCH', body })

/** Where the buildings stand on the site plan, saved together. A building sent with no x and y goes
 * back to the automatic placement. */
export const saveSiteLayout = (
  projectId: string,
  body: {
    towers: { tower_id: string; x_m?: string; y_m?: string; rotation?: number }[]
    /** Left out to keep the roads as they are; a list replaces them all. */
    roads?: {
      name: string
      x1_m: string
      y1_m: string
      x2_m: string
      y2_m: string
      width_m: string
    }[]
    /** Left out to keep the boundary and the amenities as they are; a list replaces them all. */
    shapes?: {
      kind: 'boundary' | 'amenity'
      category: string
      name: string
      points: [string, string][]
    }[]
  },
): Promise<Tower[]> =>
  authedFetch<Tower[]>(`/projects/${projectId}/towers/layout`, { method: 'PUT', body })
