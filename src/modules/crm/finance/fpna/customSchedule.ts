import { fromPaise, moneyInput, toPaise, type rc4 } from '@shared/api/planning'

/**
 * Rows of a lender's custom repayment schedule, as typed. Everything is a string until it is turned
 * into the contract's instalment; the money is checked in integer paise. These checks only save a
 * round trip: the server's simulation is the authority and its answer is always shown.
 */
export type CustomRow = {
  due_on: string
  principal: string
  interest: string
  fees: string
  capitalized: string
}
export const blankRow = (): CustomRow => ({
  due_on: '',
  principal: '0.00',
  interest: '0.00',
  fees: '0.00',
  capitalized: '0.00',
})

const amount = (s: string): bigint | null => {
  const m = moneyInput(s)
  return m === null ? null : toPaise(m)
}

/**
 * Builds the contract rows: each opening is the previous closing, closing = opening + capitalized −
 * principal, due = principal + interest + fees. Returns null while any amount or date is unusable.
 */
export function toInstalments(
  rows: readonly CustomRow[],
  firstOpening: string,
): rc4.Rc4Instalment[] | null {
  const start = amount(firstOpening)
  if (start === null) return null
  let opening = start
  const out: rc4.Rc4Instalment[] = []
  for (const [i, r] of rows.entries()) {
    const p = amount(r.principal)
    const it = amount(r.interest)
    const f = amount(r.fees)
    const c = amount(r.capitalized)
    if (p === null || it === null || f === null || c === null || !r.due_on) return null
    const closing = opening + c - p
    out.push({
      sequence: i + 1,
      due_on: r.due_on,
      opening: fromPaise(opening),
      principal: fromPaise(p),
      interest: fromPaise(it),
      fees: fromPaise(f),
      capitalized: fromPaise(c),
      closing: fromPaise(closing),
      due: fromPaise(p + it + f),
      settled: '0.00',
    })
    opening = closing
  }
  return out
}

/** What is wrong with the rows, in words, before anything is sent. Empty when they can be simulated. */
export function problemsWith(rows: readonly CustomRow[], drawn: string): string[] {
  const out: string[] = []
  if (rows.length === 0) return ['Add at least one instalment.']
  const total = amount(drawn)
  const built = toInstalments(rows, drawn)
  if (total === null) out.push('Enter the amount drawn first: the rows start from it.')
  if (!built) out.push('Every row needs a due date and amounts with up to two decimals.')
  rows.forEach((r, i) => {
    if (i > 0 && r.due_on && rows[i - 1].due_on && r.due_on <= rows[i - 1].due_on)
      out.push(`Row ${i + 1} must fall after row ${i}.`)
  })
  if (built) {
    built.forEach((r) => {
      if (toPaise(r.closing) < 0n) out.push(`Row ${r.sequence} repays more than is outstanding.`)
    })
    const last = built[built.length - 1]
    if (toPaise(last.closing) !== 0n)
      out.push(`The schedule ends with ₹${last.closing} still outstanding; it must end at zero.`)
  }
  return [...new Set(out)]
}
