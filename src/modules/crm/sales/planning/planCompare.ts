import type { Plan } from '@shared/api/planning'

export type CompareRow = {
  month: string
  tower_id: string
  before: number
  after: number
  delta: number
}
/** Quantity by month and tower in two plans; a missing line is 0 units, shown as such. */
export function comparePlans(before: Plan, after: Plan): CompareRow[] {
  const sum = (p: Plan) => {
    const m = new Map<string, number>()
    for (const l of p.lines)
      m.set(`${l.month}|${l.tower_id}`, (m.get(`${l.month}|${l.tower_id}`) ?? 0) + l.quantity)
    return m
  }
  const a = sum(before),
    b = sum(after)
  return [...new Set([...a.keys(), ...b.keys()])].sort().map((k) => {
    const [month, tower_id] = k.split('|')
    const x = a.get(k) ?? 0,
      y = b.get(k) ?? 0
    return { month, tower_id, before: x, after: y, delta: y - x }
  })
}
