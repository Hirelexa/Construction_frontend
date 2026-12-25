import { ApiError, errorMessage } from '@shared/api/client'
import { fromPaise, moneyInput, toPaise, type rc4 } from '@shared/api/planning'
import { splitEven } from './money'
import { SPANS_OTHERS, spansOthers } from './unusedModel'

export type Kind = rc4.Rc4MoveInput['kind']
/**
 * What the person picks. `release` is a reserve movement the other way round: it puts authority held in this budget's
 * reserve back into a month (positive legs only, the reserve falls). The server receives it as kind `reserve`.
 */
export type Choice = Kind | 'release'
export const CARRY_KINDS: Choice[] = [
  'carry_next',
  'spread',
  'defer',
  'reserve',
  'release',
  'lapse',
]
export const TRANSFER_KINDS: Choice[] = ['transfer', 'supplement']
/** The server kind a choice is sent as. */
export const kindOf = (c: Choice): Kind => (c === 'release' ? 'reserve' : c)

export const KIND_TEXT: Record<Choice, string> = {
  carry_next: 'Carry to next month',
  spread: 'Spread over the remaining months',
  defer: 'Defer to a chosen month',
  reserve: 'Hold in the reserve (takes authority out of the month)',
  release: 'Release from the reserve (puts authority back into a month)',
  lapse: 'Let it lapse',
  transfer: 'Transfer between departments',
  supplement: 'Supplement (adds authority)',
}

/** A budget line in one month, as the person picks it. */
export type Cell = { plan_id: string; line_key: string; month: string; transferable: string }
export type Dest = { cell: Cell | null; amount: string }

export type Built = {
  legs: rc4.Rc4Leg[]
  reserve_delta: string
  authority_delta: string
  problems: string[]
}

const leg = (c: Cell, delta: string, version: number): rc4.Rc4Leg => ({
  plan_id: c.plan_id,
  line_key: c.line_key,
  month: c.month,
  delta,
  expected_version: version,
})
const neg = (p: bigint) => fromPaise(-p)

/**
 * The signed legs of a movement, exactly as the server will check them: every leg carries the plan's
 * version, a carry or transfer takes from a source and gives the same total to destinations (net
 * zero), a reserve return keeps the reserve in step, a lapse reduces authority, and only a
 * supplement adds it. Nothing is carried into the next fiscal year: that is a problem, not a default.
 */
export function buildMove(
  kind: Choice,
  src: Cell | null,
  amountText: string,
  dests: readonly Dest[],
  fiscalMonths: readonly string[],
  version: number,
): Built {
  const problems: string[] = []
  const amt = moneyInput(amountText)
  if (!amt || toPaise(amt) <= 0n)
    problems.push('Enter an amount above zero (two decimals at most).')
  const out: Built = { legs: [], reserve_delta: '0.00', authority_delta: '0.00', problems }
  if (!amt || toPaise(amt) <= 0n) return out
  const p = toPaise(amt)
  if (kind !== 'supplement' && kind !== 'release') {
    if (!src) {
      problems.push('Choose the line and month the money comes from.')
      return out
    }
    if (p > toPaise(src.transferable))
      problems.push(`Only ${fromPaise(toPaise(src.transferable))} is transferable from that month.`)
  }
  const monthIdx = src ? fiscalMonths.indexOf(src.month) : -1
  const next = (m: number) => (monthIdx >= 0 ? fiscalMonths[monthIdx + m] : undefined)
  const give = (c: Cell, a: string) => leg(c, a, version)
  switch (kind) {
    case 'carry_next': {
      const to = next(1)
      if (!to)
        problems.push(
          'There is no next month in this fiscal year. Nothing is carried into the next year automatically.',
        )
      else if (src) out.legs = [give(src, neg(p)), give({ ...src, month: to }, amt)]
      break
    }
    case 'spread': {
      const rest = monthIdx >= 0 ? fiscalMonths.slice(monthIdx + 1) : []
      if (!rest.length) problems.push('There are no remaining months to spread over.')
      else if (src) {
        const shares = splitEven(amt, rest.length)
        out.legs = [give(src, neg(p)), ...rest.map((m, i) => give({ ...src, month: m }, shares[i]))]
      }
      break
    }
    case 'defer': {
      const to = dests[0]?.cell?.month
      if (!to || !src || to <= src.month) problems.push('Choose a later month to defer to.')
      else if (!fiscalMonths.includes(to)) problems.push('The month is outside this fiscal year.')
      else out.legs = [give(src, neg(p)), give({ ...src, month: to }, amt)]
      break
    }
    case 'reserve':
      if (src) {
        out.legs = [give(src, neg(p))]
        out.reserve_delta = amt
      }
      break
    case 'release': {
      // Positive legs only; the server refuses more than the approved reserve still held (409 over_allocated).
      const to = dests[0]?.cell
      if (!to) problems.push('Choose the line and month the reserve goes back to.')
      else {
        out.legs = [give(to, amt)]
        out.reserve_delta = neg(p)
      }
      break
    }
    case 'lapse':
      if (src) {
        out.legs = [give(src, neg(p))]
        out.authority_delta = neg(p)
      }
      break
    case 'transfer': {
      const ok = dests.filter(
        (d) => d.cell && moneyInput(d.amount) && toPaise(moneyInput(d.amount)!) > 0n,
      )
      if (!ok.length) problems.push('Add at least one destination with an amount.')
      const total = ok.reduce((a, d) => a + toPaise(moneyInput(d.amount)!), 0n)
      if (ok.length && total !== p)
        problems.push('The destinations must add up to exactly the amount taken.')
      if (ok.some((d) => src && d.cell!.line_key === src.line_key && d.cell!.month === src.month))
        problems.push('A destination cannot be the same line and month as the source.')
      if (!problems.length && src)
        out.legs = [give(src, neg(p)), ...ok.map((d) => give(d.cell!, moneyInput(d.amount)!))]
      break
    }
    case 'supplement': {
      const to = dests[0]?.cell
      if (!to) problems.push('Choose the line and month that gets the supplement.')
      else {
        out.legs = [give(to, amt)]
        out.authority_delta = amt
      }
      break
    }
  }
  return out
}

/** Net of all legs, reserve and authority: zero for a pure movement. */
export function net(b: Pick<Built, 'legs' | 'reserve_delta' | 'authority_delta'>): string {
  const legs = b.legs.reduce((a, l) => a + toPaise(l.delta), 0n)
  // Legs + reserve returned − authority change must be zero: money leaving lines goes to the
  // reserve or out of authority, and money entering lines comes from a supplement.
  return fromPaise(legs + toPaise(b.reserve_delta) - toPaise(b.authority_delta))
}

/**
 * A refused movement in plain words. Holding in reserve (a retain) only takes authority out and a release only puts it
 * back: the wrong direction is a 422. Releasing more than the reserve holds, or asking for more than is free, is a 409
 * `over_allocated`. The server's own sentence, with its figures, follows.
 */
export function movementError(e: unknown, limited: boolean): string {
  if (spansOthers(e, limited)) return SPANS_OTHERS
  if (e instanceof ApiError && e.status === 409 && e.code === 'over_allocated')
    return `More than is available: ${e.message}`
  if (e instanceof ApiError && e.status === 422 && /months only/i.test(e.message))
    return `Wrong direction: ${e.message}`
  return errorMessage(e)
}
