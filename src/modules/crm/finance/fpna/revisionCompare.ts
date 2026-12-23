import { fromPaise, toPaise, type rc4 } from '@shared/api/planning'

type Row = {
  key: string
  dims: rc4.Rc4Dims | null
  before: string
  after: string
  delta: string
  changed: string[]
}
/** Lines of two versions matched by key; a line only in one version counts as zero in the other. */
export function compare(a: rc4.Rc4Plan, b: rc4.Rc4Plan): Row[] {
  const left = new Map(a.data.lines.map((l) => [l.key, l]))
  const right = new Map(b.data.lines.map((l) => [l.key, l]))
  return [...new Set([...left.keys(), ...right.keys()])].map((k) => {
    const x = left.get(k)
    const y = right.get(k)
    const changed = (y ?? x)!.months
      .filter((_m, i) => (x?.months[i]?.amount ?? '0.00') !== (y?.months[i]?.amount ?? '0.00'))
      .map((m) => m.month)
    return {
      key: k,
      dims: (y ?? x)!.dimensions,
      before: x?.annual ?? '0.00',
      after: y?.annual ?? '0.00',
      delta: fromPaise(toPaise(y?.annual ?? '0.00') - toPaise(x?.annual ?? '0.00')),
      changed,
    }
  })
}
