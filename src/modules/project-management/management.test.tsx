import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { startSession } from '../../shared/auth/session'
import { apiError } from '../../test/mockApi'
import type { FoundationSummary } from '../admin/foundation/foundationApi'
import type { Tower } from './managementApi'
import { setupSteps } from './setupSteps'

const SUMMARY: FoundationSummary = {
  general: { status: 'complete', missing: [] },
  land: {
    status: 'not_started',
    parcels: 0,
    total_area_sqm: '0',
    developable_sqm: '0',
    owners: 0,
    ownership_groups: 0,
    landowner_share_percent: null,
    total_units: 0,
    landowner_units: null,
    developer_units: null,
    unreconciled_parcels: 0,
  },
  legal: {
    status: 'not_started',
    records: 0,
    verified: 0,
    under_review: 0,
    open_observations: 0,
    open_risks: 0,
  },
  approvals: {
    status: 'not_started',
    applicable: 0,
    approved: 0,
    under_review: 0,
    pending: 0,
    percent_complete: 0,
  },
  area: {
    status: 'in_progress',
    towers: 2,
    approved_towers: 1,
    floors: 20,
    flats: 0,
    land_area_sqm: '18500.00',
    statement_rows: 1,
    approved_rows: 0,
    residential_floors: 12,
    built_up_sqm: '3361.00',
    floor_rows: 2,
    approved_floor_rows: 1,
    gross_plot_sqm: '18500.00',
    building_approvals: 2,
    building_approvals_approved: 1,
  },
  design: {
    status: 'not_started',
    deliverables: 0,
    approved_deliverables: 0,
    open_deliverables: 0,
    streams: 0,
    freezes: 0,
    approved_freezes: 0,
    unit_types: 0,
    flats: 0,
  },
  specifications: {
    status: 'not_started',
    groups: 0,
    items: 0,
    approved_items: 0,
    items_for_review: 0,
    mappings: 0,
    linked_mappings: 0,
  },
  schedules: {
    status: 'not_started',
    unit_types: 0,
    unit_types_with_rooms: 0,
    rooms: 0,
    approved_rooms: 0,
    openings: 0,
    approved_openings: 0,
    configurations: 0,
    approved_configurations: 0,
    mapped_flats: 0,
    flats: 0,
  },
  team: {
    status: 'not_started',
    roles: 0,
    required_roles: 0,
    filled_roles: 0,
    vacant_roles: [],
    members: 0,
    active_members: 0,
    responsibilities: 0,
    pending_responsibilities: 0,
    over_allocated: 0,
  },
}

const tower = (over: Partial<Tower> = {}): Tower => ({
  id: 't1',
  name: 'Tower A',
  floors: 10,
  kind: 'tower',
  parking_levels: 2,
  sort_order: 0,
  phase: 'Phase 1',
  podium_levels: 1,
  commercial_floors: 1,
  service_floors: 1,
  refuge_floors: 1,
  floor_height_m: '3.15',
  building_height_m: '35.00',
  structural_system: 'rcc',
  lift_configuration: '2 passenger + 1 service',
  construction_sequence: 1,
  design_status: 'draft',
  site_x_m: null,
  site_y_m: null,
  site_rotation: 0,
  ...over,
})

/** A flat as the server lists it in the inventory grid. */
const flat = (n: number, floor: number, status: string, towerId = 't1') => ({
  id: `${towerId}-${floor}${n}`,
  number: `${floor}0${n}`,
  tower_id: towerId,
  unit_type_id: 'u1',
  floor,
  position: n,
  facing: 'east',
  status,
  saleable_area: '1000',
  price: '5000000',
})

// The 3D drawing needs WebGL, which the test browser has not. A stand-in lists the buildings it was
// given, so what reaches the model and what a click does can be checked.
vi.mock('./TowerScene3D', () => ({
  default: (props: {
    model: { buildings: { id: string; name: string }[]; measured: boolean }
    title: string
    by: string
    spin: boolean
    numbers: boolean
    command: { name: string; n: number } | null
    onHover: (at: { id: string; floor?: number; flat?: string } | null) => void
    flatText: string
    flats?: ReadonlyMap<string, readonly { id: string; number: string }[]>
    onSelect: (id: string) => void
  }) => (
    <div
      role="img"
      aria-label={props.title}
      data-by={props.by}
      data-spin={String(props.spin)}
      data-text={props.flatText}
      data-numbers={String(props.numbers)}
      data-command={props.command ? `${props.command.name}:${props.command.n}` : ''}
      data-measured={String(props.model.measured)}
      data-flats={String(
        props.flats ? [...props.flats.values()].reduce((n, r) => n + r.length, 0) : -1,
      )}
    >
      {props.model.buildings.map((b) => (
        <button
          key={b.id}
          type="button"
          onClick={() => props.onSelect(b.id)}
          onMouseEnter={() => props.onHover({ id: b.id, floor: 3 })}
          onMouseLeave={() => props.onHover(null)}
        >
          {`Building ${b.name}`}
        </button>
      ))}
      {[...(props.flats ?? [])].flatMap(([key, row]) =>
        row.map((f) => (
          <button
            key={f.id}
            type="button"
            onMouseEnter={() =>
              props.onHover({ id: key.split(':')[0], floor: Number(key.split(':')[1]), flat: f.id })
            }
          >
            {`Flat ${f.number}`}
          </button>
        )),
      )}
    </div>
  ),
}))

type Call = { method: string; path: string; body: unknown }

const REGISTERS_OF_DESIGN = [
  'design-deliverables',
  'design-freezes',
  'specification-groups',
  'specification-items',
  'boq-mappings',
  'room-schedules',
  'opening-schedules',
  'unit-configurations',
]

/** A server for Project management: the project, the structure and the area statement. */
function server(
  towers: Tower[],
  refuse?: { status: number; message: string },
  summary: FoundationSummary = SUMMARY,
  floorRows: Record<string, unknown>[] = [],
  gridUnits: Record<string, unknown>[] = [],
  more: {
    structure?: Record<string, unknown>
    slots?: Record<string, unknown>[]
    registers?: Record<string, Record<string, unknown>[]>
  } = {},
) {
  const calls: Call[] = []
  let held = false
  const lines: Record<string, unknown>[] = []
  const floors: Record<string, unknown>[] = [...floorRows]
  const send = (status: number, body: unknown) =>
    new Response(status === 204 ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  const page = (items: unknown[]) =>
    send(200, { items, total: items.length, limit: 100, offset: 0 })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = new URL(String(input))
      const method = init.method ?? 'GET'
      const path = url.pathname.replace('/api/v1', '')
      const body = init.body ? (JSON.parse(String(init.body)) as unknown) : undefined
      calls.push({ method, path, body })

      if (path === '/projects')
        return page([
          { id: 'p1', code: 'fernet', name: 'Fernet', city: 'Hyderabad', status: 'planning' },
        ])
      if (path === '/projects/p1/foundation-summary') return send(200, summary)
      if (path === '/projects/p1/structure')
        return send(200, { towers, unit_types: [], parking_areas: [], ...more.structure })
      if (path === '/projects/p1/units') return page(gridUnits)
      if (path === '/projects/p1/towers/layout' && method === 'PUT') return send(200, towers)
      if (path === '/projects/p1/design-settings' && method === 'PUT') {
        held = (body as { block_release: boolean }).block_release
      }
      if (path === '/projects/p1/sales-readiness' || path === '/projects/p1/design-settings') {
        return send(200, {
          ready: false,
          block_release: held,
          checks: [
            {
              key: 'configurations',
              label: 'Every flat type has an approved configuration',
              passed: false,
              detail: 'Not approved: 2 BHK.',
            },
            {
              key: 'freeze',
              label: 'The design freeze is approved',
              passed: false,
              detail: 'No design freeze baseline has been added.',
            },
            { key: 'flats', label: 'Flats are set up', passed: true, detail: '3 flats.' },
          ],
        })
      }
      if (/^\/projects\/p1\/design-deliverables\/[^/]+\/revisions$/.test(path)) {
        return send(200, [
          {
            id: 'v2',
            revision: 'R2',
            status: 'approved',
            changed_by_name: 'Asha',
            created_at: '2026-12-19T10:00:00Z',
          },
          {
            id: 'v1',
            revision: 'R1',
            status: 'draft',
            changed_by_name: 'Asha',
            created_at: '2026-12-18T10:00:00Z',
          },
        ])
      }
      if (path === '/projects/p1/specification-coverage') {
        // Groups with nothing in them, specifications no BOQ line points at, and the packages.
        const reg = more.registers ?? {}
        const groups = reg['specification-groups'] ?? []
        const items = reg['specification-items'] ?? []
        const mappings = reg['boq-mappings'] ?? []
        const unmapped = items.filter((i) => !mappings.some((m) => m.specification_id === i.id))
        return send(200, {
          groups: groups.length,
          groups_without_items: groups
            .filter((g) => !items.some((i) => i.spec_group === g.name))
            .map((g) => g.name),
          items: items.length,
          items_without_mapping: unmapped.length,
          unmapped_items: unmapped.map((i) => ({
            code: i.code,
            name: i.name,
            spec_group: i.spec_group,
          })),
          mappings_without_grade: mappings.filter((m) => !m.approved_grade).length,
          packages: [],
          flats_without_package: 0,
        })
      }
      if (path === '/projects/p1/schedule-check') {
        // Each flat type's rooms and openings, and the openings the project needs in all.
        const reg = more.registers ?? {}
        const types = (more.structure?.unit_types ?? []) as Record<string, unknown>[]
        const rooms = reg['room-schedules'] ?? []
        const openings = reg['opening-schedules'] ?? []
        const rows = types.map((t) => {
          const mine = rooms.filter((r) => r.unit_type_id === t.id)
          const sqm = mine.reduce((a, r) => a + Number(r.floor_area_sqm ?? 0), 0)
          const openingsOf = openings.filter((o) => !o.unit_type_id || o.unit_type_id === t.id)
          return {
            unit_type_id: t.id,
            name: t.name,
            flats: gridUnits.filter((u) => u.unit_type_id === t.id).length,
            planned_units: null,
            configuration_status: null,
            rooms: mine.length,
            rooms_sqft: mine.length ? (sqm * 10.7639).toFixed(2) : null,
            avg_carpet_sqft: '800.00',
            room_check: mine.length === 0 ? 'no_rooms' : sqm * 10.7639 > 840 ? 'over' : 'ok',
            openings: openingsOf.length,
            ready: mine.length > 0 && openingsOf.length > 0,
          }
        })
        const total = openings.reduce((a, o) => {
          const flats = o.unit_type_id
            ? gridUnits.filter((u) => u.unit_type_id === o.unit_type_id).length
            : gridUnits.length
          return a + Number(o.quantity_per_unit) * flats
        }, 0)
        return send(200, {
          rows,
          openings: openings.length
            ? [{ opening_type: 'door', kinds: openings.length, quantity: total }]
            : [],
          total_openings: total,
          flats_without_configuration: 0,
        })
      }
      if (path === '/projects/p1/product-mix') {
        // What the server works out: each flat type's flats, and the plan set against them.
        const types = (more.structure?.unit_types ?? []) as Record<string, unknown>[]
        const configs = more.registers?.['unit-configurations'] ?? []
        const rows = types.map((t) => {
          const mine = gridUnits.filter((u) => u.unit_type_id === t.id)
          const sizes = mine.map((u) => Number(u.saleable_area)).filter((n) => n > 0)
          const config = configs.find((c) => c.unit_type_id === t.id)
          const planned = (config?.planned_units as number | undefined) ?? null
          const text = (n: number | null) => (n === null ? null : n.toFixed(2))
          return {
            unit_type_id: t.id,
            name: t.name,
            bedrooms: t.bedrooms,
            flats: mine.length,
            open_flats: mine.filter((u) => u.status === 'open').length,
            min_saleable_sqft: text(sizes.length ? Math.min(...sizes) : null),
            max_saleable_sqft: text(sizes.length ? Math.max(...sizes) : null),
            avg_saleable_sqft: text(
              sizes.length ? sizes.reduce((a, b) => a + b, 0) / sizes.length : null,
            ),
            total_saleable_sqft: sizes.reduce((a, b) => a + b, 0).toFixed(2),
            avg_carpet_sqft: null,
            avg_balcony_sqft: null,
            avg_common_sqft: null,
            corner_flats: 0,
            ready_flats: 0,
            mortgaged_flats: 0,
            landowner_flats: 0,
            developer_flats: 0,
            planned_units: planned,
            planned_saleable_sqft: null,
            variance_units: planned === null ? null : mine.length - planned,
            configuration_id: (config?.id as string | undefined) ?? null,
            configuration_code: (config?.code as string | undefined) ?? null,
            configuration_status: (config?.status as string | undefined) ?? null,
            target_segment: (config?.target_segment as string | undefined) ?? null,
            specification_package: (config?.specification_package as string | undefined) ?? null,
          }
        })
        const planned = rows.filter((r) => r.planned_units !== null)
        return send(200, {
          rows,
          total_flats: gridUnits.length,
          total_open_flats: rows.reduce((a, r) => a + r.open_flats, 0),
          total_saleable_sqft: rows
            .reduce((a, r) => a + Number(r.total_saleable_sqft), 0)
            .toFixed(2),
          total_planned_units: planned.length
            ? planned.reduce((a, r) => a + (r.planned_units as number), 0)
            : null,
        })
      }
      if (path === '/projects/p1/parking-slots') return page(more.slots ?? [])
      if (path === '/projects/p1/units/stats') {
        // The flats: 60 in Tower A and 30 in the clubhouse's neighbour, by tower and by type.
        return url.searchParams.get('group_by') === 'tower'
          ? send(200, {
              group_by: 'tower',
              total: 90,
              rows: [
                { key: 't1', label: 'Tower A', count: 60 },
                { key: 't2', label: 'Club', count: 30 },
              ],
            })
          : send(200, {
              group_by: 'unit_type',
              total: 90,
              rows: [
                { key: 'u1', label: '2 BHK', count: 50 },
                { key: 'u2', label: '3 BHK', count: 40 },
              ],
            })
      }
      if (path === '/projects/p1/towers' && method === 'POST') {
        if (refuse) return send(refuse.status, apiError('unprocessable', refuse.message))
        return send(201, { ...tower({ id: 't9' }), ...(body as object) })
      }
      if (/^\/projects\/p1\/towers\/\w+$/.test(path) && method === 'PATCH') {
        if (refuse) return send(refuse.status, apiError('unprocessable', refuse.message))
        return send(200, { ...towers[0], ...(body as object) })
      }
      if (path === '/projects/p1/floor-configuration/generate' && method === 'POST') {
        const towerId = (body as { tower_id: string }).tower_id
        const made = Array.from({ length: towers[0].floors }, (_, i) => ({
          id: `g${i + 1}`,
          code: `FL-${String(i + 1).padStart(3, '0')}`,
          tower_id: towerId,
          name: `Floor ${i + 1}`,
          floor_type: 'residential',
          area_sqm: null,
          height_m: '3.15',
          unit_count: null,
          status: 'draft',
        }))
        floors.push(...made)
        return send(200, { created: made.length, skipped: 0, rows: made })
      }
      if (path === '/projects/p1/floor-configuration') {
        if (method === 'POST') {
          const row = { id: 'fl1', code: 'FL-001', ...(body as object) }
          floors.push(row)
          return send(201, row)
        }
        return page(floors)
      }
      if (path === '/projects/p1/area-statement') {
        if (method === 'POST') {
          const row = { id: 'ar1', code: 'AR-001', ...(body as object) }
          lines.push(row)
          return send(201, row)
        }
        return page(lines)
      }
      const register = /^\/projects\/p1\/([a-z-]+)$/.exec(path)?.[1]
      if (register && REGISTERS_OF_DESIGN.includes(register) && method === 'GET') {
        return page(more.registers?.[register] ?? [])
      }
      throw new Error(`Unexpected request: ${method} ${url.pathname}`)
    }),
  )
  return calls
}

const where = (calls: Call[], method: string, path: string) =>
  calls.filter((c) => c.method === method && c.path === path)

function signInWith(permissions: string[]) {
  startSession(
    {
      id: 'u1',
      name: 'Ada Admin',
      email: 'ada@acme.test',
      roleLabel: 'Administrator',
      organization: 'Acme',
      projects: 'All projects',
      permissions,
    },
    'admin-token',
    900,
  )
}

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

const BOTH = ['roles:manage', 'inventory:manage']

beforeEach(() => {
  signInWith(BOTH)
})

describe('Project management: the module', () => {
  it('opens in the app frame with its own sidebar, for the project chosen in the top bar', async () => {
    server([tower()])
    renderAt('/project-management/area')
    expect(
      await screen.findByRole('heading', { name: 'Area & Building Configuration' }),
    ).toBeInTheDocument()
    expect(window.location.pathname).toBe('/project-management/area')
    // The app frame: the sidebar of the module and the project switcher; no Workspace block.
    const nav = screen.getByRole('navigation', { name: 'Project setup navigation' })
    expect(
      within(nav).getByRole('link', { name: 'Area & Building Configuration' }),
    ).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByRole('navigation', { name: 'Workspace' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Project switcher' })).toHaveTextContent('Fernet')
    // It is not the settings frame.
    expect(screen.queryByRole('navigation', { name: 'Admin sections' })).toBeNull()
  })

  it('shows the page, the pages still to come, and keeps the address clean', async () => {
    server([tower()])
    renderAt('/project-management/setup/setup/setup')
    expect(await screen.findByRole('heading', { name: 'Setup progress' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/project-management/setup')

    const nav = screen.getByRole('navigation', { name: 'Project setup navigation' })
    fireEvent.click(within(nav).getByRole('link', { name: 'Area & Building Configuration' }))
    expect(
      await screen.findByRole('heading', { name: 'Area & Building Configuration' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('1 approved')).toBeInTheDocument()
    expect(screen.getByText('18,500')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/project-management/area')

    fireEvent.click(within(nav).getByRole('link', { name: 'Technical Specifications' }))
    expect(
      await screen.findByRole('heading', { name: 'Technical Specifications' }),
    ).toBeInTheDocument()
    expect(window.location.pathname).toBe('/project-management/technical-specifications')
  })

  it('is closed to people who manage neither projects nor inventory', async () => {
    signInWith(['audit:view'])
    const calls = server([])
    renderAt('/project-management/area')
    expect(
      await screen.findByText(/Only the people who manage projects or inventory/),
    ).toBeInTheDocument()
    expect(calls.filter((c) => c.path.includes('/p1/'))).toHaveLength(0)
  })

  it('shows only the tabs a person may use', async () => {
    signInWith(['inventory:manage'])
    server([tower()])
    renderAt('/project-management/area')
    await screen.findByRole('table', { name: 'Tower configuration' })
    expect(screen.getByRole('tab', { name: 'Structure & flats' })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Area statement' })).toBeNull()
  })
})

describe('Project management: tower configuration', () => {
  it('lists the buildings with their phase, basements, floors and status', async () => {
    server([
      tower(),
      tower({ id: 't2', name: 'Club', kind: 'clubhouse', phase: null, design_status: 'approved' }),
    ])
    renderAt('/project-management/area')
    const table = await screen.findByRole('table', { name: 'Tower configuration' })
    expect(within(table).getAllByRole('row')).toHaveLength(4) // the heading, two buildings, the total
    expect(within(table).getByText('Phase 1')).toBeInTheDocument()
    expect(within(table).getByText('Clubhouse')).toBeInTheDocument()
    expect(within(table).getByText('Approved')).toBeInTheDocument()
    expect(within(table).getByText('Draft')).toBeInTheDocument()
  })

  it('shows the flats in each tower, the total and the flats by type', async () => {
    server([tower(), tower({ id: 't2', name: 'Club', kind: 'clubhouse', floors: 2 })])
    renderAt('/project-management/area')
    const table = await screen.findByRole('table', { name: 'Tower configuration' })
    expect(within(table).getByRole('columnheader', { name: 'Flats' })).toBeInTheDocument()
    const a = within(table).getByRole('row', { name: /Tower A/ })
    await waitFor(() => expect(within(a).getAllByRole('cell')[4]).toHaveTextContent('60'))
    expect(
      within(within(table).getByRole('row', { name: /Club/ })).getAllByRole('cell')[4],
    ).toHaveTextContent('30')
    const total = within(table).getByRole('row', { name: /Total flats/ })
    expect(total).toHaveTextContent('90')
    expect(total).toHaveTextContent('2 buildings')
    const types = screen.getByLabelText('Flats by type')
    expect(within(types).getByText('2 BHK · 50')).toBeInTheDocument()
    expect(within(types).getByText('3 BHK · 40')).toBeInTheDocument()
  })

  it('changes a tower, sending only what changed', async () => {
    const calls = server([tower()])
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('button', { name: 'View or edit Tower A' }))
    expect(await screen.findByLabelText(/Phase/)).toHaveValue('Phase 1')
    save()
    expect(await screen.findByText('You have not changed anything.')).toBeInTheDocument()
    expect(where(calls, 'PATCH', '/projects/p1/towers/t1')).toHaveLength(0)

    fillIn(/Phase/, '')
    fillIn(/Design status/, 'Approved')
    fillIn(/Building height/, '36.5')
    save()
    expect(await screen.findByText('Tower saved')).toBeInTheDocument()
    expect(where(calls, 'PATCH', '/projects/p1/towers/t1')[0].body).toEqual({
      phase: null,
      design_status: 'approved',
      building_height_m: '36.5',
    })
  })

  it('checks the figures before asking the server', async () => {
    const calls = server([tower()])
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('button', { name: 'View or edit Tower A' }))
    await screen.findByLabelText(/Phase/)
    fillIn(/Floor-to-floor height/, '0')
    fillIn(/Service floors/, 'two')
    fillIn(/Podium levels/, '21')
    save()
    expect(
      await screen.findAllByText('Enter a number above 0, with up to two decimals.'),
    ).toHaveLength(1)
    expect(screen.getByText('Enter a whole number from 0 to 50.')).toBeInTheDocument()
    expect(screen.getByText('Enter a whole number from 0 to 20.')).toBeInTheDocument()
    expect(where(calls, 'PATCH', '/projects/p1/towers/t1')).toHaveLength(0)
  })

  it('does not accept more commercial, service and refuge floors than floors', async () => {
    const calls = server([tower({ floors: 3 })])
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('button', { name: 'View or edit Tower A' }))
    await screen.findByLabelText(/Phase/)
    fillIn(/Commercial floors/, '2')
    save()
    expect(await screen.findByRole('alert')).toHaveTextContent('cannot be more than the 3 floors')
    expect(where(calls, 'PATCH', '/projects/p1/towers/t1')).toHaveLength(0)
  })

  it("shows the server's reason when a save is refused", async () => {
    server([tower()], { status: 422, message: 'The design could not be saved.' })
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('button', { name: 'View or edit Tower A' }))
    await screen.findByLabelText(/Phase/)
    fillIn(/Phase/, 'Phase 2')
    save()
    expect(await screen.findByRole('alert')).toHaveTextContent('The design could not be saved.')
  })

  it('adds a tower with its name, floors and design', async () => {
    const calls = server([])
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('button', { name: /Add tower/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Save tower' }))
    expect(await screen.findByText('Enter tower name.')).toBeInTheDocument()
    expect(screen.getByText('Enter a number.')).toBeInTheDocument()
    expect(where(calls, 'POST', '/projects/p1/towers')).toHaveLength(0)

    fillIn(/Tower name/, ' Tower B ')
    fillIn(/^Floors/, '12')
    fillIn(/Structural system/, 'Steel')
    save('Save tower')
    expect(await screen.findByText('Tower added')).toBeInTheDocument()
    expect(where(calls, 'POST', '/projects/p1/towers')[0].body).toMatchObject({
      name: 'Tower B',
      floors: 12,
      structural_system: 'steel',
      podium_levels: 0,
      design_status: 'draft',
      phase: null,
    })
  })
})

// What the Project foundation holds, for the pages that follow it.
const FOUNDATION: FoundationSummary = {
  ...SUMMARY,
  land: {
    ...SUMMARY.land,
    status: 'complete',
    parcels: 3,
    total_area_sqm: '18500.00',
    landowner_share_percent: '40',
    total_units: 98,
    landowner_units: 39,
    developer_units: 59,
  },
  approvals: { ...SUMMARY.approvals, status: 'in_progress', applicable: 4, approved: 1 },
}

describe('Project management: the design and engineering pages', () => {
  const flat = (id: string, typeId: string, saleable: string) => ({
    id,
    number: id,
    tower_id: 't1',
    unit_type_id: typeId,
    floor: 1,
    position: 1,
    facing: 'east',
    status: 'open',
    saleable_area: saleable,
    price: '5000000',
  })

  it('shows the product mix counted from the flats of the project', async () => {
    server(
      [tower()],
      undefined,
      FOUNDATION,
      [],
      [flat('f1', 'u1', '1100'), flat('f2', 'u1', '1200'), flat('f3', 'u2', '1500')],
      {
        structure: {
          unit_types: [
            { id: 'u1', name: '2 BHK', bedrooms: 2, sort_order: 1 },
            { id: 'u2', name: '3 BHK', bedrooms: 3, sort_order: 2 },
          ],
        },
      },
    )
    renderAt('/project-management/design-planning')
    expect(
      await screen.findByRole('heading', { name: 'Design & Product Planning' }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Product mix' }))
    const row = (await screen.findByText('2 BHK')).closest('tr')!
    expect(within(row).getByText('67%')).toBeInTheDocument()
    expect(within(row).getByText('1,100 – 1,200')).toBeInTheDocument()
    expect(within(row).getByText('No configuration')).toBeInTheDocument()
  })

  it('says what stands between the plan and the release of the flats for sale', async () => {
    server([tower()])
    renderAt('/project-management/design-planning')
    const panel = await screen.findByRole('region', { name: 'Readiness for sales release' })
    expect(within(panel).getByText('2 open')).toBeInTheDocument()
    expect(within(panel).getByText(/No design freeze baseline has been added/)).toBeInTheDocument()
    expect(within(panel).queryByText('Flats are set up.')).not.toBeInTheDocument()
  })

  it('sends each open check to where it is put right', async () => {
    server([tower()])
    renderAt('/project-management/design-planning')
    const panel = await screen.findByRole('region', { name: 'Readiness for sales release' })
    expect(
      within(panel).getByRole('link', {
        name: 'Fix: Every flat type has an approved configuration',
      }),
    ).toHaveAttribute('href', '/project-management/unit-schedules')
    // A check that belongs to this page opens its tab.
    fireEvent.click(
      within(panel).getByRole('button', { name: 'Fix: The design freeze is approved' }),
    )
    expect(screen.getByRole('tab', { name: 'Design freeze' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })

  it('holds the sale of flats back until the design is ready, when asked', async () => {
    const calls = server([tower()])
    renderAt('/project-management/design-planning')
    const panel = await screen.findByRole('region', { name: 'Readiness for sales release' })
    const box = within(panel).getByRole('checkbox', {
      name: 'Hold back the sale of flats until every check passes',
    })
    expect(box).not.toBeChecked()
    expect(within(panel).getByText(/Off\. The checks inform the team/)).toBeInTheDocument()
    fireEvent.click(box)
    await waitFor(() => expect(where(calls, 'PUT', '/projects/p1/design-settings')).toHaveLength(1))
    expect(where(calls, 'PUT', '/projects/p1/design-settings')[0].body).toEqual({
      block_release: true,
    })
    expect(
      await within(panel).findByText(/Flats cannot be released for sale until/),
    ).toBeInTheDocument()
    expect(box).toBeChecked()
  })

  it('says which step of the design and engineering a page is, and where to go next', async () => {
    server([tower()])
    renderAt('/project-management/area')
    const steps = await screen.findByRole('navigation', { name: 'Design and engineering steps' })
    expect(within(steps).getByText('Step 1 of 4')).toBeInTheDocument()
    expect(
      within(steps).getByRole('link', { name: /Next: Design & Product Planning/ }),
    ).toHaveAttribute('href', '/project-management/design-planning')
  })

  it('points the last step at the design freeze and the sales readiness', async () => {
    server([tower()])
    renderAt('/project-management/unit-schedules')
    const steps = await screen.findByRole('navigation', { name: 'Design and engineering steps' })
    expect(within(steps).getByText('Step 4 of 4')).toBeInTheDocument()
    expect(
      within(steps).getByRole('link', { name: /design freeze and sales readiness/ }),
    ).toHaveAttribute('href', '/project-management/design-planning')
  })

  it('shows the revisions of a design deliverable', async () => {
    server([tower()], undefined, SUMMARY, [], [], {
      registers: {
        'design-deliverables': [
          {
            id: 'd1',
            code: 'DES-001',
            name: 'Facade set',
            discipline: 'Architectural',
            status: 'approved',
          },
        ],
      },
    })
    renderAt('/project-management/design-planning')
    const choose = await screen.findByLabelText('Deliverable')
    fireEvent.change(choose, { target: { value: 'DES-001 • Facade set' } })
    const row = (await screen.findByText('R2')).closest('tr')!
    expect(within(row).getByText('Approved')).toBeInTheDocument()
    expect(within(row).getByText('Asha')).toBeInTheDocument()
  })

  it('sets the flats of each type against the flats the design plans', async () => {
    server(
      [tower()],
      undefined,
      FOUNDATION,
      [],
      [flat('f1', 'u1', '1100'), flat('f2', 'u1', '1200'), flat('f3', 'u1', '1150')],
      {
        structure: { unit_types: [{ id: 'u1', name: '2 BHK', bedrooms: 2, sort_order: 1 }] },
        registers: {
          'unit-configurations': [
            { id: 'c1', code: 'UC-001', unit_type_id: 'u1', planned_units: 5, status: 'approved' },
          ],
        },
      },
    )
    renderAt('/project-management/design-planning')
    fireEvent.click(await screen.findByRole('tab', { name: 'Product mix' }))
    const row = (await screen.findByText('2 BHK')).closest('tr')!
    expect(within(row).getByText('5')).toBeInTheDocument()
    expect(within(row).getByText('-2')).toBeInTheDocument()
    expect(within(row).getByText('Approved')).toBeInTheDocument()
  })

  it('lists each flat type once, with what its flats carry and its configuration', async () => {
    server([tower()], undefined, FOUNDATION, [], [flat('f1', 'u1', '1100')], {
      structure: { unit_types: [{ id: 'u1', name: '2 BHK', bedrooms: 2, sort_order: 1 }] },
      registers: {
        'unit-configurations': [
          {
            id: 'c1',
            code: 'UC-001',
            unit_type_id: 'u1',
            built_up_sqft: '1080.00',
            bathrooms: 2,
            status: 'approved',
          },
        ],
      },
    })
    renderAt('/project-management/unit-schedules')
    expect(await screen.findByRole('heading', { name: 'Flat types' })).toBeInTheDocument()
    expect(screen.queryByText('In the inventory')).toBeNull()
    const row = (await screen.findByText('UC-001')).closest('tr')!
    expect(within(row).getByText('2 BHK')).toBeInTheDocument()
    expect(within(row).getByText('Approved')).toBeInTheDocument()
    // The rest of the plan is in the panel of the type.
    fireEvent.click(within(row).getByRole('button', { name: 'Configure 2 BHK' }))
    const panel = await screen.findByRole('region', { name: 'Configure 2 BHK' })
    expect(within(panel).getByText('built-up 1,080 sq ft')).toBeInTheDocument()
    expect(within(panel).getByText('2 bathrooms')).toBeInTheDocument()
  })

  it('shows a flat type that has no configuration yet, so it is not missed', async () => {
    server([tower()], undefined, FOUNDATION, [], [flat('f1', 'u1', '1100')], {
      structure: { unit_types: [{ id: 'u1', name: '2 BHK', bedrooms: 2, sort_order: 1 }] },
    })
    renderAt('/project-management/unit-schedules')
    const row = (await screen.findByText('No configuration yet')).closest('tr')!
    expect(within(row).getByText('2 BHK')).toBeInTheDocument()
    expect(within(row).getByText('Not set')).toBeInTheDocument()
    expect(within(row).getByText('Needs rooms')).toBeInTheDocument()
  })

  it('says which flat types are ready to approve and warns of rooms that exceed the carpet area', async () => {
    server([tower()], undefined, FOUNDATION, [], [flat('f1', 'u1', '1100')], {
      structure: { unit_types: [{ id: 'u1', name: '2 BHK', bedrooms: 2, sort_order: 1 }] },
      registers: {
        'room-schedules': [
          { id: 'r1', code: 'RM-001', unit_type_id: 'u1', name: 'Hall', floor_area_sqm: '90' },
        ],
      },
    })
    renderAt('/project-management/unit-schedules')
    const row = (await screen.findByText('Needs openings')).closest('tr')!
    expect(within(row).getByText('2 BHK')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Room schedules' }))
    expect(await screen.findByLabelText('Rooms against the carpet area')).toHaveTextContent(
      /2 BHK: the rooms add up to 969 sq ft, more than the 800 sq ft/,
    )
  })

  it('opens everything about one flat type in one panel, to change what is there', async () => {
    server([tower()], undefined, FOUNDATION, [], [flat('f1', 'u1', '1100')], {
      structure: { unit_types: [{ id: 'u1', name: '2 BHK', bedrooms: 2, sort_order: 1 }] },
      registers: {
        'room-schedules': [
          {
            id: 'r1',
            code: 'RM-001',
            unit_type_id: 'u1',
            name: 'Hall',
            length_m: '5',
            width_m: '4',
            floor_area_sqm: '20',
            status: 'draft',
          },
        ],
      },
    })
    renderAt('/project-management/unit-schedules')
    fireEvent.click(await screen.findByRole('button', { name: 'Configure 2 BHK' }))
    const panel = await screen.findByRole('region', { name: 'Configure 2 BHK' })
    expect(within(panel).getByText('Rooms (1)')).toBeInTheDocument()
    expect(within(panel).getByText('Hall')).toBeInTheDocument()
    expect(within(panel).getByText('5 × 4 m · 20 sq m')).toBeInTheDocument()
    expect(within(panel).getByText('Needs openings')).toBeInTheDocument()
    expect(within(panel).getByText(/No doors or windows yet/)).toBeInTheDocument()
    expect(within(panel).getByText(/No plan yet/)).toBeInTheDocument()

    // A room is changed in the form, with what was saved.
    fireEvent.click(within(panel).getByRole('button', { name: 'Edit the room Hall' }))
    const form = await screen.findByRole('dialog')
    expect(within(form).getByLabelText(/^Room/)).toHaveValue('Hall')
    fireEvent.keyDown(form, { key: 'Escape' })
  })

  it('adds a room, a door or the plan to the flat type that is open', async () => {
    server([tower()], undefined, FOUNDATION, [], [flat('f1', 'u1', '1100')], {
      structure: { unit_types: [{ id: 'u1', name: '2 BHK', bedrooms: 2, sort_order: 1 }] },
    })
    renderAt('/project-management/unit-schedules')
    fireEvent.click(await screen.findByRole('button', { name: 'Configure 2 BHK' }))
    const panel = await screen.findByRole('region', { name: 'Configure 2 BHK' })
    expect(within(panel).getByText(/No rooms yet/)).toBeInTheDocument()
    for (const name of ['Add a room', 'Add an opening', 'Set the plan of 2 BHK']) {
      fireEvent.click(within(panel).getByRole('button', { name }))
      const form = await screen.findByRole('dialog')
      // The flat type is already the one being configured.
      expect(within(form).getByLabelText(/Flat type/)).toHaveDisplayValue('2 BHK')
      fireEvent.keyDown(form, { key: 'Escape' })
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    }
    fireEvent.click(within(panel).getByRole('button', { name: 'Close 2 BHK' }))
    expect(screen.queryByRole('region', { name: 'Configure 2 BHK' })).toBeNull()
  })

  it('totals the openings the project needs, from the server', async () => {
    server(
      [tower()],
      undefined,
      FOUNDATION,
      [],
      [flat('f1', 'u1', '1100'), flat('f2', 'u1', '1200')],
      {
        structure: { unit_types: [{ id: 'u1', name: '2 BHK', bedrooms: 2, sort_order: 1 }] },
        registers: {
          'opening-schedules': [
            {
              id: 'o1',
              code: 'OP-001',
              unit_type_id: 'u1',
              name: 'D1',
              opening_type: 'door',
              quantity_per_unit: 3,
              width_mm: 900,
              height_mm: 2100,
            },
          ],
        },
      },
    )
    renderAt('/project-management/unit-schedules')
    fireEvent.click(await screen.findByRole('tab', { name: 'Opening quantities' }))
    expect(await screen.findByLabelText('Openings the project needs')).toHaveTextContent(
      'The project needs 6 doors (6 in all).',
    )
  })

  it('works out how many openings the project needs from the flats of each type', async () => {
    server(
      [tower()],
      undefined,
      FOUNDATION,
      [],
      [flat('f1', 'u1', '1100'), flat('f2', 'u1', '1200')],
      {
        structure: { unit_types: [{ id: 'u1', name: '2 BHK', bedrooms: 2, sort_order: 1 }] },
        registers: {
          'opening-schedules': [
            {
              id: 'o1',
              code: 'OP-001',
              unit_type_id: 'u1',
              name: 'D1',
              opening_type: 'door',
              quantity_per_unit: 3,
              width_mm: 900,
              height_mm: 2100,
              status: 'draft',
            },
          ],
        },
      },
    )
    renderAt('/project-management/unit-schedules')
    expect(
      await screen.findByRole('heading', { name: 'Unit & Opening Schedules' }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Opening quantities' }))
    const row = (await screen.findByText('D1')).closest('tr')!
    expect(within(row).getByText('900 × 2100')).toBeInTheDocument()
    expect(within(row).getByText('6')).toBeInTheDocument()
  })
})

describe('Project management: technical specifications', () => {
  it('lists what the specifications still lack', async () => {
    server([tower()], undefined, FOUNDATION, [], [], {
      registers: {
        'specification-groups': [
          { id: 'g1', code: 'SG-001', name: 'Masonry' },
          { id: 'g2', code: 'SG-002', name: 'Flooring' },
        ],
        'specification-items': [
          { id: 's1', code: 'SPC-001', name: 'Bricks', spec_group: 'Masonry' },
        ],
      },
    })
    renderAt('/project-management/technical-specifications')
    fireEvent.click(await screen.findByRole('tab', { name: 'Coverage' }))
    const list = await screen.findByLabelText('Specifications to complete')
    expect(list).toHaveTextContent('One group has no specification yet: Flooring.')
    expect(list).toHaveTextContent('1 specification has no BOQ mapping: SPC-001.')
  })
})

describe('Project management: the set-up overview', () => {
  it('is where Project management opens, and lists the steps in order with where each stands', async () => {
    server([tower()], undefined, FOUNDATION)
    renderAt('/project-management')
    expect(await screen.findByRole('heading', { name: 'Setup progress' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/project-management/setup')

    const foundation = await screen.findByRole('region', { name: 'Foundation' })
    const titles = within(foundation)
      .getAllByRole('listitem')
      .map((li) => li.querySelector('.text-subheading')?.textContent)
    expect(titles).toEqual([
      'General Information',
      'Land & Ownership',
      'Legal Documentation',
      'Liaisoning & Approvals',
    ])
    expect(within(foundation).getByText('3 parcels · 18,500 sq m.')).toBeInTheDocument()
    expect(within(foundation).getByText('1 of 4 approved · 0% complete.')).toBeInTheDocument()
    expect(within(foundation).getByText('Add the legal records.')).toBeInTheDocument()

    const design = screen.getByRole('region', { name: 'Design & engineering' })
    expect(within(design).getByText('Area & Building Configuration')).toBeInTheDocument()
    expect(within(design).getByText('Technical Specifications')).toBeInTheDocument()
    expect(within(design).queryByText('Coming next')).not.toBeInTheDocument()
    const planning = screen.getByRole('region', { name: 'Planning & commercial' })
    const planningTitles = within(planning)
      .getAllByRole('listitem')
      .map((li) => li.querySelector('.text-subheading')?.textContent)
    expect(planningTitles).toEqual([
      'Property Inventory',
      'Construction Planning & WBS',
      'Feasibility & Budget',
      'Cost Codes & Finance',
      'Commercial & Mortgage',
    ])
    // The four foundation steps, the four design steps, the five planning & commercial steps and
    // the three governance steps are counted.
    expect(screen.getByText('2 of 16 steps complete')).toBeInTheDocument()
    expect(screen.getByText('Every step is built.')).toBeInTheDocument()
  })

  it('points to the next step that is not finished and opens it', async () => {
    server([tower()], undefined, FOUNDATION)
    renderAt('/project-management/setup')
    const next = await screen.findByRole('link', { name: /Continue with Legal Documentation/ })
    expect(next.closest('a')).toHaveAttribute('href', '/project-management/legal')
    expect(screen.getByRole('link', { name: 'Start Legal Documentation' })).toHaveAttribute(
      'href',
      '/project-management/legal',
    )
    const row = screen.getByRole('link', { name: 'Start Legal Documentation' }).closest('li')!
    expect(row).toHaveAttribute('aria-current', 'step')
  })

  it('says what is still to do on the Area step from the real figures', () => {
    const area = setupSteps(FOUNDATION).find((step) => step.id === 'area')
    expect(area?.detail).toMatch(
      /1 tower still in draft · no flats set up yet · area lines to approve · building approvals still to come · floors to approve\./i,
    )
  })

  it('leads on to the first design step once the foundation is complete', async () => {
    server([tower()], undefined, {
      ...FOUNDATION,
      general: { status: 'complete', missing: [] },
      legal: { ...FOUNDATION.legal, status: 'complete' },
      approvals: { ...FOUNDATION.approvals, status: 'complete' },
    })
    renderAt('/project-management/setup')
    expect(await screen.findByText('4 of 16 steps complete')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /Continue with Area & Building Configuration/ }),
    ).toHaveAttribute('href', '/project-management/area')
  })

  it('is first in the sidebar for those who manage projects', async () => {
    server([tower()], undefined, FOUNDATION)
    renderAt('/project-management/area')
    const nav = await screen.findByRole('navigation', { name: 'Project setup navigation' })
    expect(within(nav).getAllByRole('link')[0]).toHaveAccessibleName('Setup progress')
  })

  it('lists the four foundation pages in their own section, above Design & Engineering', async () => {
    server([tower()], undefined, SUMMARY)
    renderAt('/project-management/land')
    const nav = await screen.findByRole('navigation', { name: 'Project setup navigation' })
    const foundation = within(nav).getByRole('button', { name: /Foundation/ })
    const design = within(nav).getByRole('button', { name: /Design & Engineering/ })
    expect(
      foundation.compareDocumentPosition(design) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    for (const [name, path] of [
      ['General Information', 'general'],
      ['Land & Ownership', 'land'],
      ['Legal Documentation', 'legal'],
      ['Liaisoning & Approvals', 'approvals'],
    ]) {
      expect(within(nav).getByRole('link', { name })).toHaveAttribute(
        'href',
        `/project-management/${path}`,
      )
    }
    expect(within(nav).getByRole('link', { name: 'Land & Ownership' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('lists the design and engineering steps in their own section, without a dot beside them', async () => {
    server([tower()], undefined, SUMMARY)
    renderAt('/project-management/area')
    const nav = await screen.findByRole('navigation', { name: 'Project setup navigation' })
    expect(within(nav).getByRole('button', { name: /Design & Engineering/ })).toBeInTheDocument()
    for (const name of [
      'Area & Building Configuration',
      'Design & Product Planning',
      'Technical Specifications',
      'Unit & Opening Schedules',
    ]) {
      expect(
        within(within(nav).getByRole('link', { name })).queryByRole('img'),
      ).not.toBeInTheDocument()
    }
  })

  it('is left out for people who only manage inventory, who open the Area page', async () => {
    signInWith(['inventory:manage'])
    server([tower()])
    renderAt('/project-management')
    expect(
      await screen.findByRole('heading', { name: 'Area & Building Configuration' }),
    ).toBeInTheDocument()
    expect(window.location.pathname).toBe('/project-management/area')
    expect(
      within(screen.getByRole('navigation', { name: 'Project setup navigation' })).queryByRole(
        'link',
        { name: 'Setup progress' },
      ),
    ).toBeNull()
  })
})

describe('Project management: the floors', () => {
  it('adds a floor to a building', async () => {
    const calls = server([tower()])
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('tab', { name: 'Floor configuration' }))
    fireEvent.click(await screen.findByRole('button', { name: /Add floor/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Save floor' }))
    expect(await screen.findByText('Select tower.')).toBeInTheDocument()
    expect(screen.getByText('Enter floor.')).toBeInTheDocument()
    expect(where(calls, 'POST', '/projects/p1/floor-configuration')).toHaveLength(0)

    fillIn(/Tower/, 'Tower A', 'dialog')
    fillIn(/^Floor\b(?!\s+(type|area|height|drawing))/, 'Ground floor', 'dialog')
    fillIn(/Floor type/, 'Parking', 'dialog')
    fillIn(/Floor area/, '1680', 'dialog')
    fillIn(/Flats on this floor/, '8', 'dialog')
    fireEvent.click(screen.getByRole('button', { name: 'Save floor' }))
    expect(await screen.findByText('Floor added')).toBeInTheDocument()
    expect(where(calls, 'POST', '/projects/p1/floor-configuration')[0].body).toMatchObject({
      tower_id: 't1',
      name: 'Ground floor',
      floor_type: 'parking',
      area_sqm: '1680',
      unit_count: '8',
      status: 'draft',
    })
  })

  it('lists every floor of a building from its design, set up or not', async () => {
    server(
      [
        tower({
          floors: 4,
          podium_levels: 1,
          commercial_floors: 0,
          service_floors: 1,
          refuge_floors: 0,
        }),
      ],
      undefined,
      SUMMARY,
      [
        {
          id: 'f2',
          code: 'FL-001',
          tower_id: 't1',
          name: 'Floor 2',
          floor_type: 'residential',
          area_sqm: '1450.00',
          height_m: null,
          unit_count: 5,
          status: 'approved',
        },
      ],
      [flat(1, 2, 'open'), flat(2, 2, 'open')],
    )
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('tab', { name: 'Floor configuration' }))
    expect(await screen.findByText('Floor 4')).toBeInTheDocument()
    // Floors with no record say what the design makes of them; the one entered shows its record.
    expect(screen.getByText('Podium (from the design)')).toBeInTheDocument()
    expect(screen.getByText('Service (from the design)')).toBeInTheDocument()
    expect(screen.getAllByText('Not set up')).toHaveLength(3)
    expect(screen.getByTestId('floor-summary')).toHaveTextContent(
      '1 of 4 floors set up · 1 approved',
    )
    // What does not add up: 5 flats recorded, 2 in the inventory; an area with no height.
    const notes = await screen.findByLabelText('What does not add up')
    expect(notes).toHaveTextContent(
      'Floor 2: the flats recorded differ from the flats in the inventory',
    )
    expect(notes).toHaveTextContent('1 floor has an area but no height')
  })

  it('makes the floors of a building from its design', async () => {
    const calls = server([tower({ floors: 3 })])
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('tab', { name: 'Floor configuration' }))
    expect(await screen.findAllByText('Not set up')).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: 'Make the floors' }))
    expect(await screen.findByText('3 floors made from the design of Tower A.')).toBeInTheDocument()
    expect(where(calls, 'POST', '/projects/p1/floor-configuration/generate')[0].body).toEqual({
      tower_id: 't1',
    })
    await waitFor(() => expect(screen.queryAllByText('Not set up')).toHaveLength(0))
    expect(screen.getByRole('button', { name: 'Make the missing floors' })).toBeDisabled()
  })

  it('shows the built-up area and the residential floors among the figures', async () => {
    server([tower()])
    renderAt('/project-management/area')
    expect(await screen.findByText('Residential floors')).toBeInTheDocument()
    expect(screen.getByText('12')).toBeInTheDocument()
    expect(screen.getByText('Built-up area')).toBeInTheDocument()
    expect(screen.getByText('3,361')).toBeInTheDocument()
  })

  it('is for people who can manage both the project and its structure', async () => {
    signInWith(['inventory:manage'])
    server([tower()])
    renderAt('/project-management/area')
    await screen.findByRole('table', { name: 'Tower configuration' })
    expect(screen.queryByRole('tab', { name: 'Floor configuration' })).toBeNull()
  })
})

describe('Project management: what it shares with the project foundation', () => {
  const facts = async () =>
    within(await screen.findByRole('list', { name: 'Linked to the project foundation' }))

  it('shows the land, the building approvals and the split of the flats', async () => {
    server([tower()], undefined, FOUNDATION)
    renderAt('/project-management/area')
    const list = await facts()
    expect(list.getByText(/records 18,500 sq m in/)).toBeInTheDocument()
    expect(list.getByRole('link', { name: 'Land & Ownership' })).toHaveAttribute(
      'href',
      '/project-management/land',
    )
    expect(list.getByText(/The built-up area is 0.18 times the land area/)).toBeInTheDocument()
    expect(list.getByText(/1 of 2 building approvals are approved in/)).toBeInTheDocument()
    expect(
      list.getByText(/Of the 98 flats, 39 are the landowner’s and 59 the developer’s/),
    ).toBeInTheDocument()
    expect(list.queryByText(/Gross plot area/)).toBeNull()
  })

  it('warns when the Gross plot area is not the land that was recorded', async () => {
    server([tower()], undefined, {
      ...FOUNDATION,
      area: { ...FOUNDATION.area, gross_plot_sqm: '17000.00' },
    })
    renderAt('/project-management/area')
    const list = await facts()
    expect(
      list.getByText(/Gross plot area \(17,000 sq m\) is not the land recorded \(18,500 sq m\)/),
    ).toBeInTheDocument()
  })

  it('says so when there is no land and no building approval yet', async () => {
    server([tower()], undefined, {
      ...SUMMARY,
      area: {
        ...SUMMARY.area,
        gross_plot_sqm: null,
        building_approvals: 0,
        building_approvals_approved: 0,
      },
    })
    renderAt('/project-management/area')
    const list = await facts()
    expect(list.getByText(/No land is recorded yet/)).toBeInTheDocument()
    expect(list.getByText(/No building approval is required or recorded yet/)).toBeInTheDocument()
  })

  it('does not stop work: the towers can be edited whatever the foundation says', async () => {
    const calls = server([tower()], undefined, { ...SUMMARY })
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('button', { name: 'View or edit Tower A' }))
    await screen.findByLabelText(/Phase/)
    fillIn(/Phase/, 'Phase 2')
    save()
    expect(await screen.findByText('Tower saved')).toBeInTheDocument()
    expect(where(calls, 'PATCH', '/projects/p1/towers/t1')).toHaveLength(1)
  })
})

describe('Project management: the 3D view', () => {
  it('shows the buildings of the project in 3D', async () => {
    server([tower(), tower({ id: 't2', name: 'Club', kind: 'clubhouse', floors: 2 })])
    renderAt('/project-management/area')
    const view = await screen.findByRole('img', { name: /3D view of 2 buildings: Club, Tower A/ })
    expect(within(view).getByRole('button', { name: 'Building Tower A' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '3D view' })).toBeInTheDocument()
    expect(screen.getByText('Residential')).toBeInTheDocument()
  })

  it('names a building when it is pointed at', async () => {
    server([tower({ phase: 'Phase 1', design_status: 'approved' })])
    renderAt('/project-management/area')
    const button = await screen.findByRole('button', { name: 'Building Tower A' })
    fireEvent.mouseEnter(button)
    const note = await screen.findByRole('status')
    expect(note).toHaveTextContent('Tower A')
    expect(note).toHaveTextContent('10 floors')
    expect(note).toHaveTextContent('Phase 1')
    expect(note).toHaveTextContent('Approved')
    fireEvent.mouseLeave(button)
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
  })

  it('opens the design of a building that is clicked', async () => {
    server([tower()])
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('button', { name: 'Building Tower A' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(await screen.findByLabelText(/Phase/)).toHaveValue('Phase 1')
  })

  it('organizes the buildings on a site plan and saves where each stands', async () => {
    const calls = server([tower({ id: 't1', name: 'A' }), tower({ id: 't2', name: 'B' })])
    renderAt('/project-management/area')
    expect(screen.queryByRole('button', { name: /Turn slowly/ })).not.toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: 'Organize' }))
    const plan = await screen.findByRole('group', { name: 'Site plan' })
    const a = within(plan).getByRole('button', { name: /^Tower A/ })
    // Nothing has moved yet, so there is nothing to save.
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    a.focus()
    fireEvent.keyDown(a, { key: 'ArrowRight' })
    fireEvent.keyDown(a, { key: 'ArrowRight' })
    expect(
      within(plan).getByRole('button', { name: /^Tower A.*at -?\d+ east/ }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Turn the selected building a quarter' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(where(calls, 'PUT', '/projects/p1/towers/layout')).toHaveLength(1))
    const sent = where(calls, 'PUT', '/projects/p1/towers/layout')[0].body as {
      towers: { tower_id: string; x_m: string; rotation: number }[]
    }
    expect(sent.towers.map((t) => t.tower_id)).toEqual(['t1', 't2'])
    expect(sent.towers[0].rotation).toBe(90)
    expect(Math.abs(Number(sent.towers[0].x_m) % 5)).toBe(0)
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Site plan' })).toBeNull())
  })

  it('will not save buildings that stand on one another', async () => {
    const calls = server([
      tower({ id: 't1', name: 'A', site_x_m: '0.00', site_y_m: '0.00' }),
      tower({ id: 't2', name: 'B', site_x_m: '40.00', site_y_m: '0.00' }),
    ])
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('button', { name: 'Organize' }))
    const plan = await screen.findByRole('group', { name: 'Site plan' })
    const b = within(plan).getByRole('button', { name: /^Tower B/ })
    b.focus()
    for (let i = 0; i < 8; i++) fireEvent.keyDown(b, { key: 'ArrowLeft' })
    expect(await screen.findByRole('alert')).toHaveTextContent(/overlap/)
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(where(calls, 'PUT', '/projects/p1/towers/layout')).toHaveLength(0)
  })

  it('lays a named road on the site plan and saves it with the buildings', async () => {
    const calls = server([tower({ id: 't1', name: 'A' })], undefined, undefined, [], [], {
      structure: { site_roads: [] },
    })
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('button', { name: 'Organize' }))
    const plan = await screen.findByRole('group', { name: 'Site plan' })
    fireEvent.click(screen.getByRole('button', { name: 'Add a road' }))
    const name = screen.getByLabelText('Road name')
    fireEvent.change(name, { target: { value: 'Project entrance & internal road' } })
    expect(within(plan).getByText('PROJECT ENTRANCE & INTERNAL ROAD')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Make the road longer' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(where(calls, 'PUT', '/projects/p1/towers/layout')).toHaveLength(1))
    const sent = where(calls, 'PUT', '/projects/p1/towers/layout')[0].body as {
      roads: { name: string; x1_m: string; x2_m: string; y1_m: string; width_m: string }[]
    }
    expect(sent.roads).toHaveLength(1)
    expect(sent.roads[0]).toMatchObject({
      name: 'Project entrance & internal road',
      x1_m: '-20.00',
      x2_m: '25.00',
      width_m: '6.00',
    })
  })

  it('shows the roads already on the site and can take one away', async () => {
    const road = {
      id: 'r1',
      name: 'Service lane',
      x1_m: '-30.00',
      y1_m: '40.00',
      x2_m: '30.00',
      y2_m: '40.00',
      width_m: '6.00',
    }
    const calls = server([tower({ id: 't1', name: 'A' })], undefined, undefined, [], [], {
      structure: { site_roads: [road] },
    })
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('button', { name: 'Organize' }))
    const plan = await screen.findByRole('group', { name: 'Site plan' })
    const band = within(plan).getByRole('button', { name: /^Road Service lane, across, 60 by 6 m/ })
    fireEvent.focus(band)
    expect(screen.getByLabelText('Road name')).toHaveValue('Service lane')
    fireEvent.click(screen.getByRole('button', { name: 'Delete the road' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(where(calls, 'PUT', '/projects/p1/towers/layout')).toHaveLength(1))
    expect(where(calls, 'PUT', '/projects/p1/towers/layout')[0].body).toMatchObject({ roads: [] })
  })

  it('will not save a road that runs over a building, or one with no name', async () => {
    const calls = server([tower({ id: 't1', name: 'A' })], undefined, undefined, [], [], {
      structure: { site_roads: [] },
    })
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('button', { name: 'Organize' }))
    const plan = await screen.findByRole('group', { name: 'Site plan' })
    fireEvent.click(screen.getByRole('button', { name: 'Add a road' }))
    const road = within(plan).getByRole('button', { name: /^Road Road/ })
    road.focus()
    for (let i = 0; i < 4; i++) fireEvent.keyDown(road, { key: 'ArrowUp' })
    expect(await screen.findByRole('alert')).toHaveTextContent(/stand on a road/)
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    for (let i = 0; i < 4; i++) fireEvent.keyDown(road, { key: 'ArrowDown' })
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    fireEvent.change(screen.getByLabelText('Road name'), { target: { value: '  ' } })
    expect(await screen.findByRole('alert')).toHaveTextContent(/needs a name/)
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(where(calls, 'PUT', '/projects/p1/towers/layout')).toHaveLength(0)
  })

  it('adds the boundary wall round the site and saves it with its corners', async () => {
    const calls = server([tower({ id: 't1', name: 'A' })], undefined, undefined, [], [], {
      structure: { site_roads: [], site_shapes: [] },
    })
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('button', { name: 'Organize' }))
    const plan = await screen.findByRole('group', { name: 'Site plan' })
    fireEvent.click(screen.getByRole('button', { name: 'Add the boundary wall' }))
    // It starts as a rectangle round the building, with a corner to drag at each end.
    expect(within(plan).getAllByRole('button', { name: /^Corner \d$/ })).toHaveLength(4)
    expect(screen.getByLabelText('Width in metres')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add the boundary wall' })).toBeNull()
    fireEvent.change(screen.getByLabelText('Width in metres'), { target: { value: '120' } })
    fireEvent.pointerDown(within(plan).getByRole('button', { name: 'Add a corner on side 1' }))
    expect(within(plan).getAllByRole('button', { name: /^Corner \d$/ })).toHaveLength(5)
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(where(calls, 'PUT', '/projects/p1/towers/layout')).toHaveLength(1))
    const sent = where(calls, 'PUT', '/projects/p1/towers/layout')[0].body as {
      shapes: { kind: string; name: string; points: string[][] }[]
    }
    expect(sent.shapes).toHaveLength(1)
    expect(sent.shapes[0]).toMatchObject({ kind: 'boundary', name: 'Site boundary' })
    expect(sent.shapes[0].points).toHaveLength(5)
    const xs = sent.shapes[0].points.map(([x]) => Number(x))
    expect(Math.max(...xs) - Math.min(...xs)).toBe(120)
  })

  it('shows an amenity with its real size and can set a court to its official size', async () => {
    const court = {
      id: 's1',
      kind: 'amenity',
      category: 'court',
      name: 'Basketball court',
      points: [
        ['30.00', '30.00'],
        ['50.00', '30.00'],
        ['50.00', '40.00'],
        ['30.00', '40.00'],
      ],
    }
    const calls = server([tower({ id: 't1', name: 'A' })], undefined, undefined, [], [], {
      structure: { site_roads: [], site_shapes: [court] },
    })
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('button', { name: 'Organize' }))
    const plan = await screen.findByRole('group', { name: 'Site plan' })
    const space = within(plan).getByRole('button', { name: 'Basketball court, 20 × 10 m' })
    fireEvent.focus(space)
    expect(screen.getByLabelText('Space name')).toHaveValue('Basketball court')
    expect(screen.getByText(/area 200 m²/)).toBeInTheDocument()
    fireEvent.click(
      screen.getByRole('button', { name: /Set to the standard Basketball court size/ }),
    )
    expect(screen.getByLabelText('Width in metres')).toHaveValue(28)
    expect(screen.getByLabelText('Depth in metres')).toHaveValue(15)
    expect(screen.getByText(/area 420 m²/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(where(calls, 'PUT', '/projects/p1/towers/layout')).toHaveLength(1))
    const sent = where(calls, 'PUT', '/projects/p1/towers/layout')[0].body as {
      shapes: { category: string; points: string[][] }[]
    }
    expect(sent.shapes[0].category).toBe('court')
    expect(sent.shapes[0].points[2]).toEqual(['58.00', '45.00'])
  })

  it('will not save a space nobody has named, and can take one away', async () => {
    const space = {
      id: 's1',
      kind: 'amenity',
      category: 'other',
      name: 'Garden',
      points: [
        ['30.00', '30.00'],
        ['50.00', '30.00'],
        ['50.00', '40.00'],
      ],
    }
    const calls = server([tower({ id: 't1', name: 'A' })], undefined, undefined, [], [], {
      structure: { site_roads: [], site_shapes: [space] },
    })
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('button', { name: 'Organize' }))
    const plan = await screen.findByRole('group', { name: 'Site plan' })
    fireEvent.focus(within(plan).getByRole('button', { name: /^Garden/ }))
    fireEvent.change(screen.getByLabelText('Space name'), { target: { value: ' ' } })
    expect(await screen.findByRole('alert')).toHaveTextContent(/Say what each space is/)
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Delete the space' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(where(calls, 'PUT', '/projects/p1/towers/layout')).toHaveLength(1))
    expect(where(calls, 'PUT', '/projects/p1/towers/layout')[0].body).toMatchObject({ shapes: [] })
  })

  it('does not offer roads until the site has loaded them', async () => {
    server([tower({ id: 't1', name: 'A' })])
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('button', { name: 'Organize' }))
    await screen.findByRole('group', { name: 'Site plan' })
    expect(screen.queryByRole('button', { name: 'Add a road' })).toBeNull()
  })

  it('colours the floors by use, by design status or by sales', async () => {
    const calls = server([tower()])
    renderAt('/project-management/area')
    const view = await screen.findByRole('img', { name: /3D view of 1 building/ })
    expect(view).toHaveAttribute('data-by', 'use')
    fireEvent.click(screen.getByRole('button', { name: 'Design status' }))
    expect(view).toHaveAttribute('data-by', 'design')
    expect(screen.getByLabelText('What the colours mean')).toHaveTextContent('Draft')
    expect(where(calls, 'GET', '/projects/p1/units').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Sales' }))
    expect(view).toHaveAttribute('data-by', 'sales')
    expect(screen.getByLabelText('What the colours mean')).toHaveTextContent('Booked')
    expect(screen.getByLabelText('What the colours mean')).toHaveTextContent(
      'Each block is one flat',
    )
  })

  it('stays still, and moves only when asked: camera buttons, floor numbers and flat text', async () => {
    server([tower()])
    renderAt('/project-management/area')
    const view = await screen.findByRole('img', { name: /3D view of 1 building/ })
    // It does not turn by itself, and shows the floor numbers and the status letters.
    expect(view).toHaveAttribute('data-spin', 'false')
    expect(view).toHaveAttribute('data-numbers', 'true')
    expect(view).toHaveAttribute('data-text', 'status')
    expect(view).toHaveAttribute('data-command', '')
    fireEvent.click(screen.getByRole('button', { name: 'Top' }))
    expect(view).toHaveAttribute('data-command', 'top:1')
    fireEvent.click(screen.getByRole('button', { name: 'Front' }))
    expect(view).toHaveAttribute('data-command', 'front:2')
    fireEvent.click(screen.getByRole('button', { name: /Reset view/ }))
    expect(view).toHaveAttribute('data-command', 'reset:3')
    expect(screen.queryByRole('button', { name: /Turn slowly|Pause turning/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Hide floor numbers' }))
    expect(view).toHaveAttribute('data-numbers', 'false')
    fireEvent.click(screen.getByRole('button', { name: 'Flat number' }))
    expect(view).toHaveAttribute('data-text', 'number')
    fireEvent.click(screen.getByRole('button', { name: 'No text' }))
    expect(view).toHaveAttribute('data-text', 'off')
  })

  it('tells the number, type, size, price and status of the flat pointed at', async () => {
    server([tower()], undefined, SUMMARY, [], [{ ...flat(1, 3, 'booked'), number: 'A-301' }])
    renderAt('/project-management/area')
    const button = await screen.findByRole('button', { name: 'Flat A-301' })
    fireEvent.mouseEnter(button)
    const note = await screen.findByRole('status')
    expect(note).toHaveTextContent('Flat A-301')
    expect(note).toHaveTextContent('Booked')
    expect(note).toHaveTextContent('facing')
    expect(note).toHaveTextContent('sq ft')
    expect(note).toHaveTextContent('₹')
  })

  it('sums the project up under the picture and names the flats of a building when pointed at', async () => {
    server(
      [tower(), tower({ id: 't2', name: 'Tower B', floors: 20, sort_order: 1 })],
      undefined,
      SUMMARY,
      [],
      [flat(1, 1, 'open'), flat(2, 1, 'open'), flat(1, 2, 'booked'), flat(1, 1, 'open', 't2')],
    )
    renderAt('/project-management/area')
    const figures = await screen.findByLabelText('The project at a glance')
    expect(figures).toHaveTextContent('Tallest')
    expect(figures).toHaveTextContent('Tower B')
    expect(figures).toHaveTextContent('Floors above ground30')
    expect(figures).toHaveTextContent('Basement levels4')
    await waitFor(() => expect(figures).toHaveTextContent('Flats4'))
    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Building Tower A' }))
    expect(await screen.findByRole('status')).toHaveTextContent('3 flats')
  })

  it('draws each floor as its flats, and says how many are on the floor pointed at', async () => {
    server(
      [tower()],
      undefined,
      SUMMARY,
      [],
      [flat(1, 3, 'booked'), flat(2, 3, 'open'), flat(3, 3, 'open'), flat(1, 4, 'registered')],
    )
    renderAt('/project-management/area')
    const view = await screen.findByRole('img', { name: /3D view of 1 building/ })
    expect(view).toHaveAttribute('data-flats', '4')
    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Building Tower A' }))
    const note = await screen.findByRole('status')
    expect(note).toHaveTextContent('Floor 3 · 3 flats (2 open, 1 booked)')
    expect(note).toHaveTextContent('4 flats')
  })

  it('draws a building at the floor area entered for it, and says when it could not', async () => {
    server([tower()], undefined, SUMMARY, [
      { id: 'f1', code: 'FL-001', tower_id: 't1', name: 'Typical floor', area_sqm: '1450.00' },
    ])
    renderAt('/project-management/area')
    const view = await screen.findByRole('img', { name: /3D view of 1 building/ })
    await waitFor(() => expect(view).toHaveAttribute('data-measured', 'true'))
    expect(screen.getByText(/drawn at that size/)).toBeInTheDocument()
  })

  it('says to add a tower when there are none', async () => {
    server([])
    renderAt('/project-management/area')
    expect(await screen.findByText('Add a tower to see the project in 3D.')).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /3D view of/ })).toBeNull()
  })

  it('follows a tower that is added', async () => {
    const calls = server([tower()])
    renderAt('/project-management/area')
    await screen.findByRole('img', { name: /3D view of 1 building: Tower A/ })
    fireEvent.click(await screen.findByRole('button', { name: /Add tower/ }))
    fillIn(/Tower name/, 'Tower B')
    fillIn(/^Floors/, '12')
    save('Save tower')
    expect(await screen.findByText('Tower added')).toBeInTheDocument()
    await waitFor(() =>
      expect(where(calls, 'GET', '/projects/p1/structure').length).toBeGreaterThan(2),
    )
  })

  it('is left out for people who cannot change the structure', async () => {
    signInWith(['roles:manage'])
    server([tower()])
    renderAt('/project-management/area')
    await screen.findByRole('heading', { name: 'Area & Building Configuration' })
    expect(screen.queryByRole('heading', { name: '3D view' })).toBeNull()
  })
})

describe('Project management: the other tabs', () => {
  it('adds a line to the area statement', async () => {
    const calls = server([tower()])
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('tab', { name: 'Area statement' }))
    fireEvent.click(await screen.findByRole('button', { name: /Add area line/ }))
    fillIn(/Area classification/, 'Gross plot area', 'dialog')
    fillIn(/Proposed area/, '18500', 'dialog')
    fireEvent.click(screen.getByRole('button', { name: 'Save area line' }))
    expect(await screen.findByText('Area line added')).toBeInTheDocument()
    expect(where(calls, 'POST', '/projects/p1/area-statement')[0].body).toMatchObject({
      name: 'Gross plot area',
      proposed_sqm: '18500',
      status: 'draft',
      approved_sqm: null,
    })
  })

  it('offers the structure setup that used to be in the CRM', async () => {
    server([tower()])
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('tab', { name: 'Structure & flats' }))
    expect(
      await screen.findByRole('button', { name: /Add flat types & towers/ }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Import flats/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Add flat types & towers/ }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('adds the next basement to a tower from the ground line, after asking', async () => {
    const calls = server([
      tower({ parking_levels: 2 }),
      tower({ id: 't2', name: 'Club', kind: 'clubhouse', parking_levels: 0 }),
    ])
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('tab', { name: 'Structure & flats' }))
    // One button, for the tower; a clubhouse has no basements.
    const plus = await screen.findByRole('button', { name: '+ Basement B3' })
    expect(screen.getAllByRole('button', { name: /^\+ Basement/ })).toHaveLength(1)
    fireEvent.click(plus)
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Add basement B3?')).toBeInTheDocument()
    expect(where(calls, 'PATCH', '/projects/p1/towers/t1')).toHaveLength(0)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add B3' }))
    await waitFor(() => expect(where(calls, 'PATCH', '/projects/p1/towers/t1')).toHaveLength(1))
    expect(where(calls, 'PATCH', '/projects/p1/towers/t1')[0].body).toEqual({ parking_levels: 3 })
  })

  it('does not offer a basement past the most a tower can have', async () => {
    server([tower({ parking_levels: 10 })])
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('tab', { name: 'Structure & flats' }))
    expect(await screen.findByRole('button', { name: '+ Basement B11' })).toBeDisabled()
  })

  it('shows the basements of each tower with the bays on every level', async () => {
    const bay = (n: number, status: string) => ({
      id: `b${n}`,
      area_id: 'a1',
      area_name: 'Tower A parking',
      bay_number: n,
      vehicle_type: 'car',
      level_code: 'B1',
      status,
      unit_id: null,
      unit_number: null,
      sale_price: null,
      version: 1,
    })
    server(
      [
        tower({ parking_levels: 2 }),
        tower({ id: 't2', name: 'Club', kind: 'clubhouse', parking_levels: 0 }),
      ],
      undefined,
      SUMMARY,
      [],
      [],
      {
        structure: {
          parking_areas: [{ id: 'a1', name: 'Tower A parking', tower_id: 't1', sort_order: 0 }],
          parking_summary: [
            {
              area_id: 'a1',
              tower_id: 't1',
              level_code: 'B1',
              total: 3,
              free: 2,
              allotted: 1,
              separate_sale: 0,
            },
          ],
        },
        slots: [bay(1, 'free'), bay(2, 'free'), bay(3, 'allotted')],
      },
    )
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('tab', { name: 'Parking' }))
    const glance = await screen.findByLabelText('Parking at a glance')
    expect(glance).toHaveTextContent('Basement levels2')
    expect(glance).toHaveTextContent('Bays3')
    expect(glance).toHaveTextContent('Free2')
    expect(glance).toHaveTextContent('Allotted1')
    // B1 has bays, B2 has none yet; the clubhouse is not listed.
    expect(await screen.findByText('B1 · 3 bays')).toBeInTheDocument()
    expect(screen.getByText('B2 · no bays yet')).toBeInTheDocument()
    expect(screen.getByText('1 basement level has no bays yet.')).toBeInTheDocument()
    expect(screen.queryByText('Club')).toBeNull()
  })

  it('adds a basement to a tower from the Parking tab', async () => {
    const calls = server([tower({ parking_levels: 2 })])
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('tab', { name: 'Parking' }))
    fireEvent.click(await screen.findByRole('button', { name: /Basement/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add B3' }))
    await waitFor(() => expect(where(calls, 'PATCH', '/projects/p1/towers/t1')).toHaveLength(1))
    expect(where(calls, 'PATCH', '/projects/p1/towers/t1')[0].body).toEqual({ parking_levels: 3 })
  })

  it('says so when there is no tower to put parking under', async () => {
    server([])
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('tab', { name: 'Parking' }))
    expect(await screen.findByText('No towers yet')).toBeInTheDocument()
  })

  it('offers the parking setup that used to be in the CRM', async () => {
    server([tower()])
    renderAt('/project-management/area')
    fireEvent.click(await screen.findByRole('tab', { name: 'Parking' }))
    for (const name of [/Add area/, /Add bay/, /Bulk import/]) {
      expect(await screen.findByRole('button', { name })).toBeInTheDocument()
    }
    fireEvent.click(screen.getByRole('button', { name: /Add area/ }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create area' })).toBeDisabled())
  })
})

function fillIn(label: RegExp | string, value: string, within_?: 'dialog') {
  const scope = within_ ? within(screen.getByRole('dialog')) : screen
  const field = scope.getByLabelText(label)
  fireEvent.change(field, { target: { value } })
}
function save(name = 'Save changes') {
  fireEvent.click(screen.getByRole('button', { name }))
}
