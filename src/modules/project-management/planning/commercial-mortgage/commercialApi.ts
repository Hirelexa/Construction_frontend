/**
 * The Commercial & Mortgage page's own data: the price configurations and their charges
 * (`/commercial-rules`), the mortgage release action, and the flats and towers the KPIs and the
 * mortgage unit picker read. The ownership allocations and the mortgages are plain registers,
 * loaded with the foundation register kit.
 */
import { authedFetch } from '@shared/auth/authedFetch'
import { number } from '@modules/admin/foundation/registers'

// --- Commercial rules (a price configuration and its charges) ----------------------------------

export type CalcType = 'flat' | 'per_sqft' | 'floor_slab' | 'facing' | 'percent'

/** One charge of a price configuration, as the server returns it. */
export type Component = {
  id: string
  number: number | null
  code: string
  label: string
  calc_type: CalcType
  condition: Record<string, unknown>
  /** A decimal, sent by the server as text. */
  rate_or_amount: string
  taxable: boolean
  sort_order: number
  applies_to: string | null
  effective_from: string | null
  tax_applicability: string | null
  approval_reference: string | null
  remarks: string | null
  status: string
}

/** What a save sends for one charge (no id: the server writes the charges again). */
export type ComponentInput = Omit<Component, 'id'>

export type PriceConfig = {
  id: string
  tower_id: string | null
  version: number
  effective_from: string
  is_active: boolean
  base_rate_per_sqft: string
  gst_percent: string
  components: Component[]
}

export type PriceConfigInput = Omit<PriceConfig, 'id' | 'components'> & {
  components: ComponentInput[]
}

type Page<T> = { items: T[]; total: number; limit: number; offset: number }

export async function loadConfigs(projectId: string): Promise<PriceConfig[]> {
  const configs: PriceConfig[] = []
  for (let offset = 0; ; offset += 100) {
    const page = await authedFetch<Page<PriceConfig>>(
      `/projects/${projectId}/commercial-rules?limit=100&offset=${offset}`,
    )
    configs.push(...page.items)
    if (configs.length >= page.total || page.items.length === 0) return configs
  }
}

export const addConfig = (projectId: string, body: PriceConfigInput): Promise<PriceConfig> =>
  authedFetch<PriceConfig>(`/projects/${projectId}/commercial-rules`, { method: 'POST', body })

export const replaceConfig = (
  projectId: string,
  id: string,
  body: PriceConfigInput,
): Promise<PriceConfig> =>
  authedFetch<PriceConfig>(`/projects/${projectId}/commercial-rules/${id}`, {
    method: 'PUT',
    body,
  })

export const removeConfig = (projectId: string, id: string): Promise<void> =>
  authedFetch<void>(`/projects/${projectId}/commercial-rules/${id}`, { method: 'DELETE' })

/** A configuration as a save sends it, its charges kept as they are. */
export function configInput(config: PriceConfig): PriceConfigInput {
  return {
    tower_id: config.tower_id,
    version: config.version,
    effective_from: config.effective_from,
    is_active: config.is_active,
    base_rate_per_sqft: config.base_rate_per_sqft,
    gst_percent: config.gst_percent,
    components: config.components.map(componentInput),
  }
}

export function componentInput(component: Component): ComponentInput {
  const rest: Partial<Component> = { ...component }
  delete rest.id
  return rest as ComponentInput
}

/** How many charges (the base price left out) the configurations in force carry. */
export const chargeTypes = (configs: readonly PriceConfig[]): number =>
  configs.filter((c) => c.is_active).reduce((sum, c) => sum + c.components.length, 0)

// --- Mortgages -----------------------------------------------------------------------------

export type ReleaseInput = {
  release_date: string
  release_document: string | null
  /** Left out to release every unit still on the mortgage. */
  unit_ids?: string[]
}

export const releaseMortgage = (
  projectId: string,
  mortgageId: string,
  body: ReleaseInput,
): Promise<unknown> =>
  authedFetch(`/projects/${projectId}/mortgages/${mortgageId}/release`, { method: 'POST', body })

// --- Flats and towers ----------------------------------------------------------------------

/** A flat as the compact grid view returns it. */
export type GridUnit = {
  id: string
  number: string
  tower_id: string
  floor: number
  status: string
  allocation: string | null
  is_mortgaged: boolean
}

export type Tower = { id: string; name: string; sort_order: number }

/** Every flat of the project (the grid view allows 1000 a page). */
export async function loadUnits(projectId: string): Promise<GridUnit[]> {
  const units: GridUnit[] = []
  for (let offset = 0; ; offset += 1000) {
    const page = await authedFetch<Page<GridUnit>>(
      `/projects/${projectId}/units?view=grid&limit=1000&offset=${offset}`,
    )
    units.push(...page.items)
    if (units.length >= page.total || page.items.length === 0) return units
  }
}

export const loadTowers = async (projectId: string): Promise<Tower[]> =>
  (await authedFetch<{ towers: Tower[] }>(`/projects/${projectId}/structure`)).towers

// --- Labels --------------------------------------------------------------------------------

export const rupees = (text: string): string => `₹${number(text)}`

/** `₹7,500 / sq ft`, `₹3,00,000` or `5%`, the way the pricing type reads it. */
export function rateText(calc: string, amount: string): string {
  if (calc === 'percent') return `${number(amount)}%`
  if (calc === 'per_sqft') return `${rupees(amount)} / sq ft`
  return rupees(amount)
}

/** `Tower A • 10 units`, or `Tower A, Tower B • 25 units` when the flats span towers. */
export function unitScope(
  unitIds: readonly string[],
  units: ReadonlyMap<string, GridUnit>,
  towers: ReadonlyMap<string, string>,
): string {
  if (unitIds.length === 0) return 'No units'
  const names: string[] = []
  for (const id of unitIds) {
    const tower = units.get(id)?.tower_id
    const name = tower ? (towers.get(tower) ?? 'Tower') : null
    if (name && !names.includes(name)) names.push(name)
  }
  const count = `${unitIds.length} ${unitIds.length === 1 ? 'unit' : 'units'}`
  if (names.length === 0) return count
  const where = names.length > 2 ? `${names.length} towers` : names.join(', ')
  return `${where} • ${count}`
}
