import { ApiError } from '@shared/api/client'
import { fromPaise, toPaise, type rc4, type rc4_3_2, type rc4_final, type rc4_final_1 } from '@shared/api/planning'
import type { QueryState } from '@shared/planning'
import { routeMissing } from './rc432Model'

/**
 * RC4 final, department-limited people (handoff update 3). A person is limited when the server says so, or when they
 * hold no role-level grant of every department and their access comes from department assignments. On a budget
 * that spans departments they get only their lines; its `total` is the sum of those lines and `actions` is empty;
 * versions, movements, revise, retain and the annual reconciliation of such a budget answer 404.
 */
type Limit = Pick<rc4_final.Rc43MyScope, 'limited' | 'all_departments_grant' | 'departments'> & {
  assignments?: rc4_final.Rc43MyAssignment[]
}
export type DeptView = { limited: boolean; names: string[] }
export function deptView(l: Limit): DeptView {
  const names = [
    ...new Set([
      ...l.departments.map((d) => d.name),
      ...(l.assignments ?? []).map((a) => a.department_name),
    ]),
  ]
  return { limited: l.limited || (!l.all_departments_grant && names.length > 0), names }
}

/**
 * What an unused-budget preview stands for (RC4 final.1). `label: "pool_release"` is authoritative; a final.1 server also sends the
 * deprecated `legacy_label: "surrender"` on that preview only. An earlier server labels the pool-release preview `surrender`, so the
 * operation that was called decides: a preview from the pool-release operation is never a surrender.
 */
export function previewKind(
  pv: Pick<rc4_final_1.Rc432UnusedPreview, 'label' | 'legacy_label'>,
  from: 'unused' | 'pool',
): NonNullable<rc4_final_1.Rc432UnusedPreview['label']> {
  if (pv.label === 'pool_release' || from === 'pool') return 'pool_release'
  return pv.label ?? 'retain'
}

export const SPANS_OTHERS = 'Not available for a budget that spans other departments.'

/** A 404 a limited person gets for a record of a budget that also holds other departments' lines. */
export const spansOthers = (e: unknown, limited: boolean): boolean =>
  limited && e instanceof ApiError && e.status === 404

export const querySpansOthers = (q: QueryState<unknown>, limited: boolean): boolean =>
  q.status === 'denied' && !routeMissing(q) && spansOthers(q.error, limited)

/**
 * Unused budget by line (department and category) over the months read, from the server's own utilisation rows. "Eligible
 * unused" is the sum of each month's server-calculated transferable amount where it is above zero: it already excludes
 * consumed cost, open commitments and amounts reserved by pending movements, so this view never works it out itself. An
 * overrun month contributes nothing and is counted apart.
 */
export type UnusedRow = {
  key: string
  department: string
  category: string
  months: number
  revised: string
  paid: string
  consumed: string
  unpaid: string
  commitments: string
  eligible: string
  overrunMonths: number
  /** revised − consumed − commitments, compared with the sum of the server's available figures. */
  reconciles: boolean
}

export function unusedByLine(
  items: readonly rc4.Rc4Use[],
  name: (id: string | null | undefined) => string,
): UnusedRow[] {
  const by = new Map<string, rc4.Rc4Use[]>()
  for (const r of items) {
    const k = `${r.dimensions.department_id}:${r.dimensions.category_id}`
    by.set(k, [...(by.get(k) ?? []), r])
  }
  return [...by.entries()].map(([key, rows]) => {
    const add = (f: (r: rc4.Rc4Use) => string) => rows.reduce((a, r) => a + toPaise(f(r)), 0n)
    const revised = add((r) => r.revised)
    const consumed = add((r) => r.consumed)
    const commitments = add((r) => r.open_commitments)
    const available = add((r) => r.available)
    const eligible = rows.reduce((a, r) => {
      const t = toPaise(r.transferable)
      return t > 0n ? a + t : a
    }, 0n)
    return {
      key,
      department: name(rows[0].dimensions.department_id),
      category: name(rows[0].dimensions.category_id),
      months: rows.length,
      revised: fromPaise(revised),
      paid: fromPaise(add((r) => r.cleared_cash)),
      consumed: fromPaise(consumed),
      unpaid: fromPaise(add((r) => r.unpaid_in_consumed)),
      commitments: fromPaise(commitments),
      eligible: fromPaise(eligible),
      overrunMonths: rows.filter((r) => r.available.startsWith('-')).length,
      reconciles: revised - consumed - commitments === available,
    }
  })
}

type Balance = rc4_3_2.Rc432CarryBalance

/** Whole days from today to a date (negative once it has passed). */
export function daysLeft(on: string, today = new Date()): number {
  const t = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  const [y, m, d] = on.split('-').map(Number)
  return Math.round((Date.UTC(y, m - 1, d) - t) / 86400000)
}

/**
 * The validity the person should act on. The server freezes an expired balance on its next automation run, so for a while its status
 * can still read valid or expiring soon after the last day has passed; the date is the authority (the server already refuses an
 * extension then), so a passed date is shown as expired and only surrender is offered.
 */
export function effectiveStatus(b: Balance, today = new Date()): Balance['expiry_status'] {
  return (b.expiry_status === 'active' || b.expiry_status === 'expiring_soon') &&
    daysLeft(b.expiry_date, today) < 0
    ? 'expired'
    : b.expiry_status
}
