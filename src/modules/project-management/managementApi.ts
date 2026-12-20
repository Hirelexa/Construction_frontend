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
