import type { ApiUnitType } from '../api'
import plan2bhk from './2bhk.jpg'
import plan2bhk3d from './2bhk-3d.jpg'
import plan3bhk from './3bhk.jpg'
import plan3bhk3d from './3bhk-3d.jpg'
import parkingLot from './parking-lot.jpg'

/** The covered parking photo shown in the customer brochure. */
export const PARKING_LOT_IMAGE = parkingLot

export type PlanId = '2bhk' | '3bhk'

/** The floor plan shown for each flat configuration, keyed by its URL segment. */
export const PLANS: Record<
  PlanId,
  { label: string; image: string; image3d: string; rooms: string }
> = {
  '2bhk': {
    label: '2 BHK',
    image: plan2bhk,
    image3d: plan2bhk3d,
    rooms: 'Master bedroom, bedroom 2, two bathrooms, living room, dining and kitchen',
  },
  '3bhk': {
    label: '3 BHK',
    image: plan3bhk,
    image3d: plan3bhk3d,
    rooms:
      'Master bedroom, bedrooms 2 and 3, three bathrooms, living room, dining, kitchen and balcony',
  },
}

export const isPlanId = (s: string | undefined): s is PlanId => s === '2bhk' || s === '3bhk'

/** The plan for a unit type: from its bedroom count, or its name ("3 BHK") when that is unset. */
export function planOf(
  type: (Pick<ApiUnitType, 'name'> & { bedrooms?: number | null }) | undefined,
): PlanId | null {
  if (!type) return null
  const bedrooms = type.bedrooms ?? Number(/(\d+)\s*BHK/i.exec(type.name)?.[1])
  return bedrooms === 2 ? '2bhk' : bedrooms === 3 ? '3bhk' : null
}

export const planPath = (plan: PlanId, unitNumber: string) =>
  `/crm/inventory/plans/${plan}?unit=${encodeURIComponent(unitNumber)}`
