import { authedFetch } from '@shared/auth/authedFetch'
import { ApiError } from '../api/client'
import { PAGE_SIZE } from '../api/pagination'
import {
  certificates,
  everyPage,
  marketingPlans,
  planningLookups,
  salesPlans,
} from '../api/planning'
import { listLeadSources } from '../api/leadSources'
import type { PickOption } from './EntityPicker'

/**
 * Business-friendly lookups over existing (legacy) endpoints. They return {id,label,hint} so
 * screens show names while forms submit the backend ID. Where the backend has no suitable
 * endpoint the dependency is recorded in construction_docs/sales-planning/IMPLEMENTATION_STATUS.md.
 */
export type TowerRef = { id: string; name: string }
export type PaymentPlanRef = {
  id: string
  name: string
  is_default: boolean
  is_active: boolean
  tower_id: string | null
  milestones?: {
    seq: number
    name: string
    percent: string
    trigger: string
    due_in_days: number
  }[]
}

export const loadTowers = async (projectId: string): Promise<TowerRef[]> =>
  (await authedFetch<{ towers: TowerRef[] }>(`/projects/${projectId}/structure`)).towers

export const loadPaymentPlans = (projectId: string) =>
  authedFetch<PaymentPlanRef[]>(`/projects/${projectId}/payment-plans`)

const has = (text: string, q: string) => text.toLowerCase().includes(q.toLowerCase())
const qs = (o: Record<string, string | number | undefined>) => {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== '') p.set(k, String(v))
  const s = p.toString()
  return s ? `?${s}` : ''
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
/** A backend database identifier. A booking number, a display ID or a local seed ID is not one. */
export const isBackendId = (v: string | null | undefined): v is string => !!v && UUID.test(v)

export const bookingOptions =
  (projectId: string) =>
  async (q: string): Promise<PickOption[]> => {
    const rows = await authedFetch<
      {
        id: string
        booking_number: number
        buyer_name: string
        unit_number: string
        status: string
      }[]
    >(`/projects/${projectId}/finance/bookings${qs({ q, limit: 10 })}`)
    return rows.map((b) => ({
      id: b.id,
      label: `Booking #${b.booking_number} · ${b.buyer_name}`,
      hint: `Unit ${b.unit_number} · ${b.status}`,
    }))
  }

/** Cancelled bookings only: the picker above hides them, and a settlement or refund starts from one. */
export const cancelledBookingOptions =
  (projectId: string) =>
  async (q: string): Promise<PickOption[]> => {
    const rows = await authedFetch<
      {
        id: string
        booking_number: number
        buyer_name: string
        unit_number: string
        status: string
      }[]
    >(`/projects/${projectId}/finance/bookings${qs({ q, limit: 20, include_cancelled: 'true' })}`)
    return rows
      .filter((b) => b.status === 'cancelled')
      .map((b) => ({
        id: b.id,
        label: `Booking #${b.booking_number} · ${b.buyer_name}`,
        hint: `Unit ${b.unit_number} · cancelled`,
      }))
  }

export const customerOptions =
  (projectId: string) =>
  async (q: string): Promise<PickOption[]> => {
    const r = await authedFetch<{
      items: { id: string; full_name: string; phone: string | null; unit_numbers: string[] }[]
    }>(`/customers${qs({ project_id: projectId, q, limit: 10 })}`)
    return r.items.map((c) => ({
      id: c.id,
      label: c.full_name,
      hint: [c.phone, c.unit_numbers.length ? `Unit ${c.unit_numbers.join(', ')}` : '']
        .filter(Boolean)
        .join(' · '),
    }))
  }

export const unitOptions =
  (projectId: string, towerId?: string) =>
  async (q: string): Promise<PickOption[]> => {
    const r = await authedFetch<{
      items: { id: string; number: string; tower_name: string; status: string }[]
    }>(`/projects/${projectId}/units${qs({ q, tower_id: towerId, limit: 10 })}`)
    return r.items.map((u) => ({
      id: u.id,
      label: `Unit ${u.number}`,
      hint: `${u.tower_name} · ${u.status}`,
    }))
  }

export const towerOptions =
  (projectId: string) =>
  async (q: string): Promise<PickOption[]> =>
    (await loadTowers(projectId))
      .filter((t) => has(t.name, q))
      .map((t) => ({ id: t.id, label: t.name }))

export const paymentPlanOptions =
  (projectId: string) =>
  async (q: string): Promise<PickOption[]> =>
    (await loadPaymentPlans(projectId))
      .filter((p) => p.is_active && has(p.name, q))
      .map((p) => ({ id: p.id, label: p.name, hint: p.is_default ? 'Default plan' : undefined }))

export const bankAccountOptions =
  (projectId: string) =>
  async (q: string): Promise<PickOption[]> => {
    const rows = await authedFetch<
      { id: string; name: string; bank_name: string; account_last4: string; is_active: boolean }[]
    >(`/projects/${projectId}/bank-accounts`)
    return rows
      .filter((a) => a.is_active && has(`${a.name} ${a.bank_name}`, q))
      .map((a) => ({ id: a.id, label: a.name, hint: `${a.bank_name} · ••••${a.account_last4}` }))
  }

/** Employees need hrms:view; a refusal is reported by the picker, not worked around. */
export const employeeOptions =
  (projectId: string) =>
  async (q: string): Promise<PickOption[]> => {
    const r = await authedFetch<{
      items: { id: string; full_name: string; designation: string | null; employee_code: string }[]
    }>(`/hrms/employees${qs({ q, project_id: projectId, status: 'active', limit: 10 })}`)
    return r.items.map((e) => ({
      id: e.id,
      label: e.full_name,
      hint: [e.employee_code, e.designation].filter(Boolean).join(' · '),
    }))
  }

/** People of the project, from the planning lookup (readable without member-management rights). */
export const memberOptions =
  (projectId: string) =>
  async (q: string): Promise<PickOption[]> =>
    (await planningLookups.users(projectId, { q, limit: 20 })).items.map((u) => ({
      id: u.id,
      label: u.name,
    }))

export type UnitMilestoneRef = {
  id: string
  unit_id: string
  unit_number: string | null
  code: string
  name: string
  status: string
}

/** The milestones a payment rule or certificate can wait for. They belong to one unit each. */
export const loadUnitMilestones = (
  projectId: string,
  scope: { towerId?: string; unitId?: string } = {},
) =>
  authedFetch<UnitMilestoneRef[]>(
    `/projects/${projectId}/unit-milestones${qs({ tower_id: scope.towerId, unit_id: scope.unitId })}`,
  )

export const unitMilestoneLabel = (m: UnitMilestoneRef) =>
  `Unit ${m.unit_number ?? '—'} · ${m.code} · ${m.name}`

/** Unit milestones, not tower ones: the server accepts only these on a rule or a certificate. */
export const milestoneOptions =
  (projectId: string, opts: { towerId?: string; unitId?: string; approvedOnly?: boolean } = {}) =>
  async (q: string): Promise<PickOption[]> =>
    (await loadUnitMilestones(projectId, opts))
      .filter(
        (m) =>
          (!opts.approvedOnly || m.status === 'approved') && has(unitMilestoneLabel(m), q.trim()),
      )
      .slice(0, 20)
      .map((m) => ({
        id: m.id,
        label: unitMilestoneLabel(m),
        hint: m.status.replaceAll('_', ' '),
        meta: { unit_id: m.unit_id },
      }))

/** True when a lookup failed because this user may not browse it (as opposed to a fault). */
export const isRefused = (e: unknown): boolean => e instanceof ApiError && e.status === 403

export const salesPlanOptions =
  (projectId: string) =>
  async (q: string): Promise<PickOption[]> =>
    (await everyPage((cursor, limit) => salesPlans.list(projectId, { cursor, limit }))).items
      .filter((p) => has(p.name, q))
      .map((p) => ({
        id: p.id,
        label: p.name,
        hint: `${p.status.replaceAll('_', ' ')} · v${p.version}`,
      }))

/** Where a plan's owner is chosen: the project's people. Browsing them needs member access. */
export const OWNER_UNAVAILABLE =
  'The list of people could not be loaded. The plan is owned by you; it can be reassigned later.'

export const leadSourceOptions =
  () =>
  async (q: string): Promise<PickOption[]> =>
    (await listLeadSources())
      .filter((s) => s.isActive && has(s.name, q))
      .map((s) => ({ id: s.id, label: s.name, hint: s.kind.replaceAll('_', ' ') }))

export type BookingRef = { id: string; number: string; buyer: string; unit: string; tower: string }

/** Every booking of the project (for showing names where an RC2 row only carries a booking ID). */
export async function loadBookingIndex(projectId: string): Promise<Map<string, BookingRef>> {
  const out = new Map<string, BookingRef>()
  let cursor = ''
  for (let i = 0; i < 20; i += 1) {
    const page = await authedFetch<{
      items: {
        id: string
        booking_number: string | number
        buyer_name: string
        unit_number: string
        tower_name: string
      }[]
      next_cursor: string | null
    }>(`/projects/${projectId}/bookings${qs({ limit: PAGE_SIZE, cursor })}`)
    for (const b of page.items)
      out.set(b.id, {
        id: b.id,
        number: String(b.booking_number),
        buyer: b.buyer_name,
        unit: b.unit_number,
        tower: b.tower_name,
      })
    if (!page.next_cursor) break
    cursor = page.next_cursor
  }
  return out
}

export const bookingTitle = (b: BookingRef | undefined): string =>
  b ? (b.unit ? `${b.buyer} · ${b.unit}` : `${b.buyer} · #${b.number}`) : 'Booking not in your list'

/** Names of the project's people from the planning lookup (empty when it is refused). */
export async function loadUserNames(projectId: string): Promise<Map<string, string>> {
  try {
    const r = await everyPage((cursor, limit) =>
      planningLookups.users(projectId, { cursor, limit }),
    )
    return new Map(r.items.map((m) => [m.id, m.name]))
  } catch {
    return new Map()
  }
}

export const marketingPlanOptions =
  (projectId: string) =>
  async (q: string): Promise<PickOption[]> =>
    (await everyPage((cursor, limit) => marketingPlans.list(projectId, { cursor, limit }))).items
      .map((p) => ({
        id: p.id,
        label: `Marketing projection · ${p.month.slice(0, 7)}`,
        hint: `Target ${p.target} bookings · ${p.status.replaceAll('_', ' ')} · v${p.version}`,
      }))
      .filter((o) => has(`${o.label} ${o.hint}`, q))

/** Certificates (billing releases): reference and scope; the version is read from the chosen one. */
export const certificateOptions =
  (projectId: string) =>
  async (q: string): Promise<PickOption[]> =>
    (await everyPage((cursor, limit) => certificates.list(projectId, { cursor, limit }))).items
      .filter((c) => c.status === 'certified')
      .map((c) => ({
        id: c.id,
        label: `${c.reference ?? 'Certificate'} · v${c.version}`,
        hint: `${c.scope.kind} · certified ${c.certified_on}`,
        meta: {
          version: c.version,
          kind: c.scope.kind,
          tower_id: c.scope.tower_id ?? '',
          unit_id: c.scope.unit_id ?? '',
        },
      }))
      .filter((o) => has(`${o.label} ${o.hint}`, q))
