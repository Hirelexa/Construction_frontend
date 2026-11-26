/**
 * The setup screens' connection to the backend (`/projects/{id}/...`).
 *
 * - `GET /setup` says which setup steps are done.
 * - `GET /structure` (the Inventory page's call) lists the towers and the flat types. There is no
 *   separate "list flat types" endpoint, so `listUnitTypes` reads them from the structure.
 * - `POST /unit-types` adds a flat type, `POST /structure/generate` creates towers and all their
 *   flats in one transaction.
 *
 * Money and areas travel as strings with two decimals, so nothing is rounded on the wire.
 */
import { authedFetch } from '@shared/auth/authedFetch'

export type SetupStepId =
  'project' | 'structure' | 'units' | 'parking' | 'bank_account' | 'payment_plan'

export type SetupStep = {
  id: SetupStepId
  label: string
  required: boolean
  done: boolean
  /** The facts when done ("2 towers"), or what is missing ("No towers yet"). */
  detail: string | null
}

export type SetupStatus = {
  project_id: string
  /** True when every required step is done. */
  complete: boolean
  steps: SetupStep[]
}

export type UnitType = { id: string; name: string; bedrooms: number | null; sort_order: number }
export type SetupTower = { id: string; name: string; floors: number; sort_order: number }

export type Structure = { towers: SetupTower[]; unitTypes: UnitType[] }

/** One tower to generate. The areas and the rate are strings with two decimals ("800.00"). */
export type GenerateTower = {
  name: string
  floors: number
  flats_per_floor: number
  unit_type_id: string
  carpet_area: string
  saleable_area: string
  base_rate: string
}

export type GenerateResult = { towers: number; flats: number }

export type NewUnitType = { name: string; bedrooms?: number | null }

/** The limits the server enforces on one call; the form checks them first. */
export const LIMITS = {
  towers: 20,
  floors: 100,
  flatsPerFloor: 20,
  flats: 3000,
  nameLength: 40,
} as const

export const getSetupStatus = (projectId: string): Promise<SetupStatus> =>
  authedFetch<SetupStatus>(`/projects/${projectId}/setup`)

export async function getStructure(projectId: string): Promise<Structure> {
  const data = await authedFetch<{ towers: SetupTower[]; unit_types: UnitType[] }>(
    `/projects/${projectId}/structure`,
  )
  return { towers: data.towers, unitTypes: data.unit_types }
}

export async function listUnitTypes(projectId: string): Promise<UnitType[]> {
  return (await getStructure(projectId)).unitTypes
}

export const createUnitType = (projectId: string, input: NewUnitType): Promise<UnitType> =>
  authedFetch<UnitType>(`/projects/${projectId}/unit-types`, {
    method: 'POST',
    body:
      input.bedrooms === undefined || input.bedrooms === null
        ? { name: input.name }
        : { name: input.name, bedrooms: input.bedrooms },
  })

export const generateStructure = (
  projectId: string,
  towers: GenerateTower[],
): Promise<GenerateResult> =>
  authedFetch<GenerateResult>(`/projects/${projectId}/structure/generate`, {
    method: 'POST',
    body: { towers },
  })
