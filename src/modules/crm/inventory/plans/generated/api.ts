import { ApiError } from '@shared/api/client'
import { authedFetch } from '@shared/auth/authedFetch'

export type RoomKind =
  | 'living'
  | 'dining'
  | 'kitchen'
  | 'utility'
  | 'foyer'
  | 'balcony'
  | 'study'
  | 'bedroom'
  | 'bathroom'

export type PlanRoom = { name: string; kind: RoomKind; sqft: number }

export type FloorPlanData = {
  /** "flat": the parameter file has this flat's own rooms; "unit_type": its type's are used. */
  source: 'flat' | 'unit_type'
  carpet: number
  totalSqft: number
  rooms: PlanRoom[]
}

type ApiFloorPlan = {
  source: 'flat' | 'unit_type'
  carpet_area: string
  total_sqft: number
  rooms: PlanRoom[]
}

/**
 * The rooms of one flat, from the backend's floor plan parameter file. Null when the file has no
 * rooms for the flat or its type, so the page can show the standard plan instead.
 */
export async function loadFloorPlan(
  projectId: string,
  unitId: string,
): Promise<FloorPlanData | null> {
  try {
    const plan = await authedFetch<ApiFloorPlan>(
      `/projects/${projectId}/units/${unitId}/floor-plan`,
    )
    return {
      source: plan.source,
      carpet: Number(plan.carpet_area),
      totalSqft: plan.total_sqft,
      rooms: plan.rooms,
    }
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}
