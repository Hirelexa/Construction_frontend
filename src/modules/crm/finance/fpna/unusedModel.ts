import { fromPaise, toPaise, type rc4 } from '@shared/api/planning'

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
      unpaid: fromPaise(add((r) => r.unpaid_in_consumed)),
      commitments: fromPaise(commitments),
      eligible: fromPaise(eligible),
      overrunMonths: rows.filter((r) => r.available.startsWith('-')).length,
      reconciles: revised - consumed - commitments === available,
    }
  })
}
