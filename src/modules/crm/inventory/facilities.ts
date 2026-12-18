/** What a floor of a clubhouse or other building can be, as the server names them. */
export const FACILITY_KINDS = [
  { id: 'swimming_pool', label: 'Swimming pool' },
  { id: 'gym', label: 'Gym' },
  { id: 'party_hall', label: 'Party hall' },
  { id: 'indoor_games', label: 'Indoor games' },
  { id: 'coworking', label: 'Co-working' },
  { id: 'kids_play', label: 'Kids play area' },
  { id: 'other', label: 'Other' },
] as const

export type FacilityKind = (typeof FACILITY_KINDS)[number]['id']

export const facilityLabel = (kind: string): string =>
  FACILITY_KINDS.find((k) => k.id === kind)?.label ?? 'Other'
