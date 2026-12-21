import type { MarketingDraft, Percent, Ratio } from '@shared/api/planning'

export type RatioText = { numerator: string; denominator: string }
export type ChannelText = { channel_id: string; share: string; cpl: string; paid: boolean }
export type MarketingForm = {
  sales_plan_id: string
  month: string
  target: string
  cycle_days: string
  rates: Record<'qualification' | 'visit' | 'attendance' | 'negotiation' | 'closing', RatioText>
  cancellation: string
  pipeline: { qualified: string; completed_visits: string; negotiations: string }
  channels: ChannelText[]
}
export const RATE_LABELS = {
  qualification: 'Lead → qualified',
  visit: 'Qualified → visit scheduled',
  attendance: 'Visit → attended',
  negotiation: 'Attended → negotiation',
  closing: 'Negotiation → booking',
} as const

export const emptyForm = (month: string): MarketingForm => ({
  sales_plan_id: '',
  month,
  target: '',
  cycle_days: '0',
  cancellation: '0',
  rates: Object.fromEntries(
    Object.keys(RATE_LABELS).map((k) => [k, { numerator: '', denominator: '' }]),
  ) as MarketingForm['rates'],
  pipeline: { qualified: '0', completed_visits: '0', negotiations: '0' },
  channels: [],
})

const posInt = (s: string) => /^[1-9]\d*$/.test(s)
const nonNeg = (s: string) => /^\d+$/.test(s)
export type Problem = { field: string; message: string }
/** Invalid assumptions are surfaced, never silently fixed. Ratios stay as numerator/denominator. */
export function validate(f: MarketingForm): Problem[] {
  const out: Problem[] = []
  if (!f.sales_plan_id)
    out.push({ field: 'sales_plan_id', message: 'Choose the sales plan this supports.' })
  if (!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(f.month))
    out.push({ field: 'month', message: 'Pick the booking month.' })
  if (!nonNeg(f.target))
    out.push({ field: 'target', message: 'Target net bookings must be a whole number.' })
  if (!nonNeg(f.cycle_days))
    out.push({ field: 'cycle_days', message: 'Sales cycle is a whole number of days.' })
  for (const [k, r] of Object.entries(f.rates)) {
    if (!posInt(r.numerator) || !posInt(r.denominator))
      out.push({
        field: k,
        message: `${RATE_LABELS[k as keyof typeof RATE_LABELS]}: enter whole numbers above zero (for one third, 1 and 3).`,
      })
    else if (Number(r.numerator) > Number(r.denominator))
      out.push({
        field: k,
        message: `${RATE_LABELS[k as keyof typeof RATE_LABELS]}: the rate cannot exceed 100%.`,
      })
  }
  if (!/^(100(\.0{1,8})?|[0-9]{1,2}(\.[0-9]{1,8})?)$/.test(f.cancellation))
    out.push({ field: 'cancellation', message: 'Cancellation is a percentage from 0 to 100.' })
  for (const [k, v] of Object.entries(f.pipeline))
    if (!nonNeg(v)) out.push({ field: k, message: 'Existing pipeline counts are whole numbers.' })
  if (f.channels.length === 0) out.push({ field: 'channels', message: 'Add at least one channel.' })
  else if (sharePoints(f.channels) !== 10000n)
    out.push({ field: 'channels', message: 'Channel shares must total exactly 100%.' })
  f.channels.forEach((c, i) => {
    if (!c.channel_id)
      out.push({ field: `channel-${i}`, message: `Channel ${i + 1}: choose a source.` })
    if (!/^\d+\.\d{2}$/.test(c.cpl))
      out.push({
        field: `channel-${i}`,
        message: `Channel ${i + 1}: cost per lead needs two decimals.`,
      })
  })
  return out
}
/** Sum of shares in hundredths of a percent (exact). */
export function sharePoints(channels: readonly ChannelText[]): bigint {
  let t = 0n
  for (const c of channels) {
    const m = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(c.share.trim())
    if (!m) return -1n
    t += BigInt(m[1]) * 100n + BigInt((m[2] ?? '').padEnd(2, '0') || '0')
  }
  return t
}
export function toDraft(f: MarketingForm, currency = 'INR'): MarketingDraft {
  const ratio = (r: RatioText): Ratio => ({
    numerator: Number(r.numerator),
    denominator: Number(r.denominator),
  })
  return {
    sales_plan_id: f.sales_plan_id,
    month: f.month,
    currency,
    target: Number(f.target),
    rates: {
      qualification: ratio(f.rates.qualification),
      visit: ratio(f.rates.visit),
      attendance: ratio(f.rates.attendance),
      negotiation: ratio(f.rates.negotiation),
      closing: ratio(f.rates.closing),
      cancellation: f.cancellation as Percent,
    },
    pipeline: {
      qualified: Number(f.pipeline.qualified),
      completed_visits: Number(f.pipeline.completed_visits),
      negotiations: Number(f.pipeline.negotiations),
    },
    cycle_days: Number(f.cycle_days),
    channels: f.channels.map((c) => ({
      channel_id: c.channel_id,
      share: c.share as Percent,
      cpl: c.cpl,
      paid: c.paid,
    })),
  }
}
