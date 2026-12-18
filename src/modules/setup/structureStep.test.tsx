import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AppProviders from '../../app/AppProviders'
import { startSession } from '../../shared/auth/session'
import { apiError, bodyOf, deferred, mockApi, type Call } from '../../test/mockApi'
import StructureStep from './StructureStep'

const P = '/projects/pid'
const STRUCTURE = `${P}/structure`
const GENERATE = `${P}/structure/generate`
const TYPES = `${P}/unit-types`

const type = (id: string, name: string, bedrooms: number | null = null) => ({
  id,
  name,
  bedrooms,
  sort_order: 0,
})
const structure = (
  towers: { id: string; name: string; floors: number }[] = [],
  types = [type('k1', '2 BHK', 2)],
) => ({
  body: {
    towers: towers.map((t) => ({ ...t, sort_order: 0 })),
    unit_types: types,
    parking_areas: [],
  },
})

const signInWith = (permissions: string[]) =>
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions,
    },
    'test-access-token',
    900,
  )

const renderStep = (onDone?: () => void) =>
  render(
    <AppProviders>
      <StructureStep projectId="pid" onDone={onDone} />
    </AppProviders>,
  )

const tower = (n: number) => screen.getByRole('group', { name: `Tower ${n}` })
const fill = (n: number, values: Record<string, string>) => {
  for (const [label, value] of Object.entries(values)) {
    fireEvent.change(within(tower(n)).getByLabelText(label), { target: { value } })
  }
}
/** A complete, valid row. Tower A: 10 floors x 4 flats. */
const GOOD = {
  Floors: '10',
  'Flats per floor': '4',
  'Carpet area (sq ft)': '800',
  'Saleable area (sq ft)': '1000',
  'Rate per sq ft (₹)': '5000',
}
const generates = (calls: Call[]) => calls.filter((c) => c.url.endsWith('/structure/generate'))
const create = () => screen.getByRole('button', { name: 'Create towers and flats' })

beforeEach(() => signInWith(['inventory:view', 'inventory:manage']))

describe('Towers and flats step: the form', () => {
  it('starts with a suggested tower name and previews the flats', async () => {
    mockApi({ [STRUCTURE]: structure() })
    renderStep()
    await screen.findByRole('heading', { name: 'Towers' })
    expect(within(tower(1)).getByLabelText('Tower name')).toHaveValue('A')
    expect(screen.getByText(/Fill in the name, floors and flats per floor/)).toBeInTheDocument()

    fill(1, { Floors: '10', 'Flats per floor': '4' })
    expect(
      screen.getByText('Tower A: 10 floors × 4 flats = 40 flats, first flat A-0101, last A-1004'),
    ).toBeInTheDocument()
    expect(screen.getByText('40 flats in 1 tower')).toBeInTheDocument()
  })

  it('adds a second tower named B and totals the flats', async () => {
    mockApi({ [STRUCTURE]: structure() })
    renderStep()
    await screen.findByRole('heading', { name: 'Towers' })
    fill(1, { Floors: '10', 'Flats per floor': '4' })
    fireEvent.click(screen.getByRole('button', { name: 'Add another tower' }))
    expect(within(tower(2)).getByLabelText('Tower name')).toHaveValue('B')
    fill(2, { Floors: '14', 'Flats per floor': '4' })
    expect(screen.getByText('96 flats in 2 towers')).toBeInTheDocument()
    expect(
      screen.getByText('Tower B: 14 floors × 4 flats = 56 flats, first flat B-0101, last B-1404'),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Remove tower 2' }))
    expect(screen.queryByRole('group', { name: 'Tower 2' })).not.toBeInTheDocument()
    expect(screen.getByText('40 flats in 1 tower')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Remove tower/ })).not.toBeInTheDocument()
  })

  it('stops at 20 towers', async () => {
    mockApi({ [STRUCTURE]: structure() })
    renderStep()
    await screen.findByRole('heading', { name: 'Towers' })
    const add = screen.getByRole('button', { name: 'Add another tower' })
    for (let i = 0; i < 19; i++) fireEvent.click(add)
    expect(screen.getAllByRole('group', { name: /^Tower \d+$/ })).toHaveLength(20)
    expect(add).toBeDisabled()
  })

  it('shows what is wrong, and sends nothing, when the form is incomplete', async () => {
    const { calls } = mockApi({ [STRUCTURE]: structure() })
    renderStep()
    await screen.findByRole('heading', { name: 'Towers' })
    expect(screen.queryByText(/Enter a whole number/)).not.toBeInTheDocument() // not before a try
    fireEvent.click(create())
    expect(within(tower(1)).getByText('Enter a whole number from 1 to 100.')).toBeInTheDocument()
    expect(within(tower(1)).getByText('Enter a whole number from 1 to 20.')).toBeInTheDocument()
    expect(within(tower(1)).getByText(/Enter the carpet area/)).toBeInTheDocument()
    expect(within(tower(1)).getByText(/Enter the saleable area/)).toBeInTheDocument()
    expect(within(tower(1)).getByText(/Enter the rate per sq ft/)).toBeInTheDocument()
    expect(within(tower(1)).getByLabelText('Floors')).toHaveAttribute('aria-invalid', 'true')
    expect(generates(calls)).toHaveLength(0)
  })

  it('checks each limit before sending', async () => {
    const { calls } = mockApi({ [STRUCTURE]: structure() })
    renderStep()
    await screen.findByRole('heading', { name: 'Towers' })
    fill(1, { ...GOOD, Floors: '101', 'Flats per floor': '21' })
    fireEvent.click(create())
    expect(within(tower(1)).getByText('Enter a whole number from 1 to 100.')).toBeInTheDocument()
    expect(within(tower(1)).getByText('Enter a whole number from 1 to 20.')).toBeInTheDocument()

    fill(1, { Floors: '100', 'Flats per floor': '20', 'Saleable area (sq ft)': '700' })
    expect(within(tower(1)).getByText(/cannot be smaller than the carpet/)).toBeInTheDocument()

    fill(1, { 'Saleable area (sq ft)': '1000', 'Rate per sq ft (₹)': '12.345' })
    expect(within(tower(1)).getByText(/Enter the rate per sq ft/)).toBeInTheDocument()
    expect(generates(calls)).toHaveLength(0)
  })

  it('refuses more than 3,000 flats in one call', async () => {
    const { calls } = mockApi({ [STRUCTURE]: structure() })
    renderStep()
    await screen.findByRole('heading', { name: 'Towers' })
    fill(1, { ...GOOD, Floors: '100', 'Flats per floor': '20' })
    fireEvent.click(screen.getByRole('button', { name: 'Add another tower' }))
    fill(2, { ...GOOD, Floors: '51', 'Flats per floor': '20' })
    expect(screen.getByText(/3,020 flats\. You can create at most 3,000/)).toBeInTheDocument()
    fireEvent.click(create())
    expect(generates(calls)).toHaveLength(0)
  })

  it('does not accept two towers with the same name, or a name already in the project', async () => {
    const { calls } = mockApi({
      [STRUCTURE]: structure([{ id: 't1', name: 'A', floors: 5 }]),
    })
    renderStep()
    await screen.findByRole('heading', { name: 'Towers' })
    // "A" is taken, so the suggestion is B.
    expect(within(tower(1)).getByLabelText('Tower name')).toHaveValue('B')
    fill(1, { ...GOOD, 'Tower name': 'a' })
    fireEvent.click(create())
    expect(within(tower(1)).getByText('Tower a already exists.')).toBeInTheDocument()

    fill(1, { 'Tower name': 'B' })
    fireEvent.click(screen.getByRole('button', { name: 'Add another tower' }))
    fill(2, { ...GOOD, 'Tower name': 'B' })
    expect(within(tower(1)).getByText('Two towers cannot share a name.')).toBeInTheDocument()
    expect(within(tower(2)).getByText('Two towers cannot share a name.')).toBeInTheDocument()
    expect(generates(calls)).toHaveLength(0)
  })
})

describe('Towers and flats step: creating', () => {
  it('sends the exact body, shows the result and calls onDone', async () => {
    const onDone = vi.fn()
    const { calls } = mockApi({
      [STRUCTURE]: structure(),
      [GENERATE]: { status: 201, body: { towers: 2, flats: 96 } },
    })
    renderStep(onDone)
    await screen.findByRole('heading', { name: 'Towers' })
    fill(1, { ...GOOD, 'Carpet area (sq ft)': '800', 'Saleable area (sq ft)': '1,000.5' })
    fireEvent.click(screen.getByRole('button', { name: 'Add another tower' }))
    fill(2, { ...GOOD, Floors: '14', 'Rate per sq ft (₹)': '5250.5' })

    fireEvent.click(create())
    expect(await screen.findByText('Created 2 towers and 96 flats')).toBeInTheDocument()

    expect(generates(calls)).toHaveLength(1)
    const call = generates(calls)[0]
    expect(call.init.method).toBe('POST')
    expect(bodyOf(call)).toEqual({
      towers: [
        {
          name: 'A',
          floors: 10,
          flats_per_floor: 4,
          unit_type_id: 'k1',
          carpet_area: '800.00',
          saleable_area: '1000.50',
          base_rate: '5000.00',
        },
        {
          name: 'B',
          floors: 14,
          flats_per_floor: 4,
          unit_type_id: 'k1',
          carpet_area: '800.00',
          saleable_area: '1000.00',
          base_rate: '5250.50',
        },
      ],
    })
    expect(onDone).toHaveBeenCalledTimes(1)
    // The form starts again for more towers, and the structure was read again.
    expect(within(tower(1)).getByLabelText('Floors')).toHaveValue('')
    await waitFor(() => expect(calls.filter((c) => c.url.endsWith('/structure'))).toHaveLength(2))
  })

  it('uses the flat type that was chosen when there are several', async () => {
    const { calls } = mockApi({
      [STRUCTURE]: structure([], [type('k1', '2 BHK', 2), type('k2', '3 BHK', 3)]),
      [GENERATE]: { status: 201, body: { towers: 1, flats: 40 } },
    })
    renderStep()
    await screen.findByRole('heading', { name: 'Towers' })
    fill(1, GOOD)
    fireEvent.click(create())
    expect(within(tower(1)).getByText('Choose a flat type.')).toBeInTheDocument()
    expect(generates(calls)).toHaveLength(0)

    fireEvent.change(within(tower(1)).getByLabelText('Flat type'), { target: { value: 'k2' } })
    fireEvent.click(create())
    expect(await screen.findByText('Created 1 tower and 40 flats')).toBeInTheDocument()
    expect(
      (bodyOf(generates(calls)[0]) as { towers: { unit_type_id: string }[] }).towers[0]
        .unit_type_id,
    ).toBe('k2')
  })

  it('disables the button and says so while it works', async () => {
    const pending = deferred<{ status: number; body: unknown }>()
    mockApi({ [STRUCTURE]: structure(), [GENERATE]: () => pending.promise })
    renderStep()
    await screen.findByRole('heading', { name: 'Towers' })
    fill(1, GOOD)
    fireEvent.click(create())
    const busy = await screen.findByRole('button', { name: 'Creating…' })
    expect(busy).toBeDisabled()
    pending.resolve({ status: 201, body: { towers: 1, flats: 40 } })
    expect(await screen.findByText('Created 1 tower and 40 flats')).toBeInTheDocument()
    expect(create()).toBeEnabled()
  })

  it.each([
    [409, 'conflict', 'Tower A already exists.', /A tower with one of these names already exists/],
    [
      422,
      'validation_error',
      'At most 3000 flats per call.',
      /could not be created.*At most 3000 flats per call\./,
    ],
    [403, 'forbidden', 'Missing permission.', /do not have permission to create towers and flats/],
  ])('explains a %i from the server in plain words', async (status, code, message, expected) => {
    const onDone = vi.fn()
    mockApi({
      [STRUCTURE]: structure(),
      [GENERATE]: { status, body: apiError(code, message) },
    })
    renderStep(onDone)
    await screen.findByRole('heading', { name: 'Towers' })
    fill(1, GOOD)
    fireEvent.click(create())
    expect(await screen.findByRole('alert')).toHaveTextContent(expected)
    expect(onDone).not.toHaveBeenCalled()
    // The numbers stay, and the person can try again.
    expect(within(tower(1)).getByLabelText('Floors')).toHaveValue('10')
    expect(create()).toBeEnabled()
  })
})

describe('Towers and flats step: what is already there', () => {
  it('lists the existing towers and points to Inventory', async () => {
    mockApi({
      [STRUCTURE]: structure([
        { id: 't1', name: 'A', floors: 10 },
        { id: 't2', name: 'B', floors: 1 },
      ]),
    })
    renderStep()
    expect(await screen.findByText('This project already has 2 towers')).toBeInTheDocument()
    expect(screen.getByText('Tower A · 10 floors')).toBeInTheDocument()
    expect(screen.getByText('Tower B · 1 floor')).toBeInTheDocument()
    expect(screen.getByText(/You can add more towers below/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Inventory' })).toHaveAttribute(
      'href',
      '/crm/inventory',
    )
    expect(within(tower(1)).getByLabelText('Tower name')).toHaveValue('C')
  })

  it('shows no existing-towers box for a project without towers', async () => {
    mockApi({ [STRUCTURE]: structure() })
    renderStep()
    await screen.findByRole('heading', { name: 'Towers' })
    expect(screen.queryByText(/already has/)).not.toBeInTheDocument()
  })

  it('is read-only without inventory:manage', async () => {
    signInWith(['inventory:view'])
    mockApi({ [STRUCTURE]: structure([{ id: 't1', name: 'A', floors: 10 }]) })
    renderStep()
    expect(await screen.findByRole('note')).toHaveTextContent(/only people who manage inventory/)
    expect(screen.getByText('Tower A · 10 floors')).toBeInTheDocument()
    expect(screen.getByText('2 BHK · 2 bedrooms')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Create towers and flats' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add flat type' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Tower name')).not.toBeInTheDocument()
  })

  it('says when the structure cannot be loaded, and tries again', async () => {
    let fail = true
    mockApi({
      [STRUCTURE]: () =>
        fail ? { status: 500, body: apiError('boom', 'The server is busy.') } : structure(),
    })
    renderStep()
    expect(await screen.findByText('The server is busy.')).toBeInTheDocument()
    fail = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Towers' })).toBeInTheDocument()
  })
})

describe('Towers and flats step: flat types', () => {
  it('asks for a flat type first when the project has none', async () => {
    mockApi({ [STRUCTURE]: structure([], []) })
    renderStep()
    expect(await screen.findByText('No flat types yet.')).toBeInTheDocument()
    expect(screen.getByText(/Add at least one flat type above/)).toBeInTheDocument()
    expect(within(tower(1)).getByLabelText('Flat type')).toBeDisabled()
  })

  it('adds a flat type and then uses it', async () => {
    const { calls } = mockApi({
      [STRUCTURE]: structure([], []),
      [TYPES]: { status: 201, body: type('k9', '2 BHK', 2) },
      [GENERATE]: { status: 201, body: { towers: 1, flats: 40 } },
    })
    renderStep()
    await screen.findByText('No flat types yet.')

    fireEvent.click(screen.getByRole('button', { name: 'Add flat type' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Give the flat type a name')

    fireEvent.change(screen.getByLabelText('Flat type name'), { target: { value: '  2 BHK ' } })
    fireEvent.change(screen.getByLabelText('Bedrooms (optional)'), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add flat type' }))
    expect(await screen.findByText('Added flat type 2 BHK.')).toBeInTheDocument()

    const post = calls.find((c) => c.url.endsWith('/unit-types'))!
    expect(post.init.method).toBe('POST')
    expect(bodyOf(post)).toEqual({ name: '2 BHK', bedrooms: 2 })
    expect(screen.getByRole('list', { name: 'Flat types' })).toHaveTextContent('2 BHK · 2 bedrooms')
    expect(screen.getByLabelText('Flat type name')).toHaveValue('')

    // It is the only type, so the tower already uses it.
    const select = within(tower(1)).getByLabelText('Flat type')
    expect(select).toBeEnabled()
    expect(select).toHaveValue('k9')
    fill(1, GOOD)
    fireEvent.click(create())
    await screen.findByText('Created 1 tower and 40 flats')
    expect(
      (bodyOf(generates(calls)[0]) as { towers: { unit_type_id: string }[] }).towers[0]
        .unit_type_id,
    ).toBe('k9')
  })

  it('lets the person pick the new type when there are already others', async () => {
    mockApi({
      [STRUCTURE]: structure(),
      [TYPES]: { status: 201, body: type('k2', '3 BHK') },
    })
    renderStep()
    await screen.findByRole('heading', { name: 'Towers' })
    fireEvent.change(screen.getByLabelText('Flat type name'), { target: { value: '3 BHK' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add flat type' }))
    await screen.findByText('Added flat type 3 BHK.')

    const select = within(tower(1)).getByLabelText('Flat type')
    expect(within(select).getByRole('option', { name: '3 BHK' })).toBeInTheDocument()
    fireEvent.change(select, { target: { value: 'k2' } })
    expect(select).toHaveValue('k2')
  })

  it('sends no bedrooms when the field is empty, and checks them when it is not', async () => {
    const { calls } = mockApi({
      [STRUCTURE]: structure(),
      [TYPES]: { status: 201, body: type('k2', 'Studio') },
    })
    renderStep()
    await screen.findByRole('heading', { name: 'Towers' })
    fireEvent.change(screen.getByLabelText('Flat type name'), { target: { value: 'Studio' } })
    fireEvent.change(screen.getByLabelText('Bedrooms (optional)'), { target: { value: '21' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add flat type' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('use 0 to 20')
    fireEvent.change(screen.getByLabelText('Bedrooms (optional)'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add flat type' }))
    await screen.findByText('Added flat type Studio.')
    expect(bodyOf(calls.find((c) => c.url.endsWith('/unit-types'))!)).toEqual({ name: 'Studio' })
  })

  it('explains a duplicate flat type', async () => {
    mockApi({
      [STRUCTURE]: structure(),
      [TYPES]: { status: 409, body: apiError('conflict', 'exists') },
    })
    renderStep()
    await screen.findByRole('heading', { name: 'Towers' })
    fireEvent.change(screen.getByLabelText('Flat type name'), { target: { value: '2 BHK' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add flat type' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A flat type with this name already exists.',
    )
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add flat type' })).toBeEnabled())
  })
})

describe('Towers and flats step: mixed flat types and clubhouse', () => {
  const TWO = [type('k1', '2 BHK', 2), type('k2', '3 BHK', 3)]

  it('lets a tower mix flat types by floor, each with its own areas, and sends the pattern', async () => {
    const { calls } = mockApi({
      [STRUCTURE]: structure([], TWO),
      [GENERATE]: { status: 201, body: { towers: 1, flats: 6 } },
    })
    renderStep()
    await screen.findByRole('heading', { name: 'Towers' })
    fill(1, { Floors: '3' })
    fireEvent.click(within(tower(1)).getByLabelText(/mixes flat types/))
    // Fields the mix replaces are gone.
    expect(within(tower(1)).queryByLabelText('Flats per floor')).not.toBeInTheDocument()
    expect(within(tower(1)).queryByLabelText('Flat type')).not.toBeInTheDocument()

    const group = within(tower(1)).getByRole('group', { name: 'Floor group 1' })
    fireEvent.change(within(group).getByLabelText('Group 1 last floor'), { target: { value: '2' } })
    fireEvent.change(within(group).getByLabelText('Group 1 flat 1'), { target: { value: 'k2' } })
    fireEvent.change(within(group).getByLabelText('Group 1 flat 2'), { target: { value: 'k1' } })
    fireEvent.click(within(tower(1)).getByRole('button', { name: 'Add more floors' }))
    const second = within(tower(1)).getByRole('group', { name: 'Floor group 2' })
    expect(within(second).getByLabelText('Group 2 first floor')).toHaveValue('3')
    expect(within(second).getByLabelText('Group 2 last floor')).toHaveValue('3')
    fireEvent.click(
      within(tower(1)).getByRole('button', { name: 'Remove the last flat of group 2' }),
    )
    fireEvent.change(within(second).getByLabelText('Group 2 flat 1'), { target: { value: 'k2' } })

    expect(
      within(tower(1)).getByText(/Tower A: 5 flats in all, first flat A-0101, last A-0301/),
    ).toBeInTheDocument()
    for (const [name, areas] of [
      ['3 BHK', ['1200', '1500', '6500']],
      ['2 BHK', ['800', '1000', '6000']],
    ] as const) {
      fireEvent.change(within(tower(1)).getByLabelText(`${name} carpet area (sq ft)`), {
        target: { value: areas[0] },
      })
      fireEvent.change(within(tower(1)).getByLabelText(`${name} saleable area (sq ft)`), {
        target: { value: areas[1] },
      })
      fireEvent.change(within(tower(1)).getByLabelText(`${name} rate per sq ft (₹)`), {
        target: { value: areas[2] },
      })
    }
    fireEvent.click(create())
    await waitFor(() => expect(generates(calls)).toHaveLength(1))
    const sent = (bodyOf(generates(calls)[0]) as { towers: unknown[] }).towers[0] as {
      floor_groups: {
        from_floor: number
        to_floor: number
        flats: { unit_type_id: string; carpet_area: string }[]
      }[]
    }
    expect(sent).not.toHaveProperty('flats_per_floor')
    expect(sent.floor_groups.map((g) => [g.from_floor, g.to_floor])).toEqual([
      [1, 2],
      [3, 3],
    ])
    expect(sent.floor_groups[0].flats.map((f) => [f.unit_type_id, f.carpet_area])).toEqual([
      ['k2', '1200.00'],
      ['k1', '800.00'],
    ])
    expect(sent.floor_groups[1].flats.map((f) => f.unit_type_id)).toEqual(['k2'])
  })

  it('says which floor is missing and sends nothing', async () => {
    const { calls } = mockApi({ [STRUCTURE]: structure([], TWO) })
    renderStep()
    await screen.findByRole('heading', { name: 'Towers' })
    fill(1, { Floors: '3' })
    fireEvent.click(within(tower(1)).getByLabelText(/mixes flat types/))
    fireEvent.change(within(tower(1)).getByLabelText('Group 1 last floor'), {
      target: { value: '2' },
    })
    for (const n of [1, 2])
      fireEvent.change(within(tower(1)).getByLabelText(`Group 1 flat ${n}`), {
        target: { value: 'k1' },
      })
    fireEvent.click(create())
    expect(await within(tower(1)).findByText(/Floor 3 is not in any group/)).toBeInTheDocument()
    expect(generates(calls)).toHaveLength(0)
  })

  it('adds a clubhouse that needs only a name and floors', async () => {
    const { calls } = mockApi({
      [STRUCTURE]: structure(),
      [GENERATE]: { status: 201, body: { towers: 1, flats: 0 } },
    })
    renderStep()
    await screen.findByRole('heading', { name: 'Towers' })
    fireEvent.change(within(tower(1)).getByLabelText('Building'), {
      target: { value: 'clubhouse' },
    })
    expect(within(tower(1)).getByLabelText('Name')).toHaveValue('Clubhouse')
    expect(within(tower(1)).queryByLabelText('Flats per floor')).not.toBeInTheDocument()
    expect(within(tower(1)).queryByLabelText('Parking levels (B1 to Bn)')).not.toBeInTheDocument()
    fill(1, { Floors: '2' })
    expect(within(tower(1)).getByText(/Clubhouse: 2 floors, no flats for sale/)).toBeInTheDocument()
    fireEvent.click(create())
    await waitFor(() => expect(generates(calls)).toHaveLength(1))
    expect(bodyOf(generates(calls)[0])).toEqual({
      towers: [{ name: 'Clubhouse', floors: 2, kind: 'clubhouse' }],
    })
  })
})

describe('Towers and flats step: naming clubhouse floors', () => {
  it('lists the floors of a clubhouse from the top down and sends the names', async () => {
    const { calls } = mockApi({
      [STRUCTURE]: structure(),
      [GENERATE]: { status: 201, body: { towers: 1, flats: 0 } },
    })
    renderStep()
    await screen.findByRole('heading', { name: 'Towers' })
    fireEvent.change(within(tower(1)).getByLabelText('Building'), {
      target: { value: 'clubhouse' },
    })
    expect(within(tower(1)).queryByLabelText('Floor 1 name')).not.toBeInTheDocument()
    fill(1, { Floors: '2' })
    const names = within(tower(1)).getAllByLabelText(/^Floor \d name$/)
    expect(names.map((n) => n.getAttribute('aria-label'))).toEqual(['Floor 2 name', 'Floor 1 name'])
    fireEvent.change(within(tower(1)).getByLabelText('Floor 1 name'), {
      target: { value: 'Swimming pool' },
    })
    fireEvent.change(within(tower(1)).getByLabelText('Floor 1 type'), {
      target: { value: 'swimming_pool' },
    })
    fireEvent.click(create())
    await waitFor(() => expect(generates(calls)).toHaveLength(1))
    expect(bodyOf(generates(calls)[0])).toEqual({
      towers: [
        {
          name: 'Clubhouse',
          floors: 2,
          kind: 'clubhouse',
          facilities: [{ floor: 1, name: 'Swimming pool', kind: 'swimming_pool' }],
        },
      ],
    })
  })

  it('has no floor names for a tower of flats', async () => {
    mockApi({ [STRUCTURE]: structure() })
    renderStep()
    await screen.findByRole('heading', { name: 'Towers' })
    fill(1, { Floors: '2' })
    expect(within(tower(1)).queryByLabelText('Floor 1 name')).not.toBeInTheDocument()
  })
})
