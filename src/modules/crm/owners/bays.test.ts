import { describe, expect, it } from 'vitest'
import type { UnitBay } from '../inventory/extension'
import { baysTotal } from './bays'
import { bookingRequest, emptyForm, PARKING_BAYS, validate } from './bookingForm'

const bay = (id: string, charge: string, for_sale = false): UnitBay => ({
  id,
  bay_number: 1,
  level_code: 'B1',
  floor: -1,
  vehicle_type: 'car',
  for_sale,
  charge,
})

describe('baysTotal', () => {
  it('adds what the chosen bays cost, and nothing for the others', () => {
    const bays = [bay('a', '100000.00'), bay('b', '25000.50', true), bay('c', '9.99')]
    expect(baysTotal(bays, ['a', 'b'])).toBe('125000.50')
    expect(baysTotal(bays, [])).toBe('0.00')
    expect(baysTotal(bays, ['zzz'])).toBe('0.00')
  })
})

describe('a booking with chosen bays', () => {
  const chosen = {
    ...emptyForm('p1'),
    unitId: 'u1',
    leadId: 'l1',
    unitCost: '5000000',
    parking: PARKING_BAYS,
    parkingBayIds: ['a', 'b'],
    parkingAmount: '125000.50',
  }

  it('sends the bay ids and no parking amount of its own', () => {
    const body = bookingRequest(chosen)
    expect(body.parking_slot_ids).toEqual(['a', 'b'])
    expect(body.cost?.parking).toBeUndefined()
    expect(body.cost?.parking_option_id).toBeUndefined()
  })

  it('needs at least one bay', () => {
    expect(validate({ ...chosen, parkingBayIds: [] }).cost.parkingAmount).toBe(
      'Choose at least one bay',
    )
    expect(validate(chosen).cost.parkingAmount).toBeUndefined()
  })
})
