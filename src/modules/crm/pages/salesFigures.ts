import { TODAY } from '../constants'
import type { Db } from '../seed'

/** Pipeline figures used by the Sales headline and the overview cards. */
export function salesFigures(db: Db) {
  const leads = db.leads.length
  const qualified = db.leads.filter((l) => l.qualificationStatus === 'Qualified').length
  const opps = db.opportunities.length
  const won = db.opportunities.filter((o) => o.status === 'Won').length
  const open = db.opportunities.filter((o) => o.status === 'Open')
  const overdue = open.filter((o) => o.nextFollowUpAt && o.nextFollowUpAt < TODAY).length
  return { leads, qualified, opps, won, open: open.length, overdue }
}

/** Headline for the Sales pages, e.g. "30 opportunities are open and every one is overdue". */
export function salesHeadline(f: ReturnType<typeof salesFigures>): string {
  if (f.open === 0) return `${f.won} bookings won from ${f.opps} opportunities`
  const noun = f.open === 1 ? 'opportunity is' : 'opportunities are'
  if (f.overdue === f.open) return `${f.open} ${noun} open and every one is overdue`
  if (f.overdue > 0) return `${f.open} ${noun} open, ${f.overdue} past their follow-up date`
  return `${f.open} ${noun} open and on schedule`
}
