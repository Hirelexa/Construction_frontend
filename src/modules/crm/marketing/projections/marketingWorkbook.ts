import type { MarketingForm } from './assumptions'

/**
 * A marketing assumptions + budget workbook, read in the browser into the projection form. The
 * server does not import marketing workbooks yet (it answers "not available"), so nothing is sent:
 * the person reviews the filled form and saves it through the normal draft flow.
 *
 * Layout: key/value rows (target, cycle_days, five conversion fractions, cancellation_percent,
 * the three existing-pipeline counts), then a "Channel" header row with Share %, Cost per lead and
 * Paid columns.
 */
export const ASSUMPTION_KEYS = [
  ['target', 'Target net bookings', '9'],
  ['cycle_days', 'Sales cycle (days)', '30'],
  ['qualification', 'Lead → qualified (fraction)', '1/5'],
  ['visit', 'Qualified → visit scheduled (fraction)', '1/2'],
  ['attendance', 'Visit → attended (fraction)', '1/2'],
  ['negotiation', 'Attended → negotiation (fraction)', '1/2'],
  ['closing', 'Negotiation → booking (fraction)', '1/5'],
  ['cancellation', 'Cancellation (%)', '0'],
  ['qualified', 'Existing qualified leads', '0'],
  ['completed_visits', 'Existing completed visits', '0'],
  ['negotiations', 'Existing negotiations', '0'],
] as const

export const TEMPLATE_ROWS: string[][] = [
  ['Assumption', 'Description', 'Value'],
  ...ASSUMPTION_KEYS.map(([k, d, v]) => [k, d, v]),
  [],
  ['Channel', 'Share %', 'Cost per lead', 'Paid (yes/no)'],
  ['Google Ads', '60.00', '1200.00', 'yes'],
  ['Walk-in', '40.00', '0.00', 'no'],
]

export type WorkbookIssue = { row: number; message: string }
export type ParsedMarketing = {
  patch: Partial<MarketingForm>
  issues: WorkbookIssue[]
  duplicates: { row: number; name: string }[]
  rowsRead: number
}

const ratio = (text: string): { numerator: string; denominator: string } | null => {
  const m = /^\s*(\d+)\s*[/:]\s*(\d+)\s*$/.exec(text)
  return m && Number(m[1]) > 0 && Number(m[2]) > 0 ? { numerator: m[1], denominator: m[2] } : null
}
const two = (t: string): string | null => {
  const n = t.replace(/,/g, '').trim()
  if (!/^\d+(\.\d{1,2})?$/.test(n)) return null
  const [w, f = ''] = n.split('.')
  return `${w}.${f.padEnd(2, '0')}`
}

export function parseMarketingRows(
  rows: readonly string[][],
  sources: readonly { id: string; name: string }[],
): ParsedMarketing {
  const patch: Partial<MarketingForm> = {
    rates: {} as MarketingForm['rates'],
    pipeline: {} as never,
  }
  const issues: WorkbookIssue[] = []
  const duplicates: ParsedMarketing['duplicates'] = []
  let read = 0
  let channelHeader = -1
  rows.forEach((r, i) => {
    if ((r[0] ?? '').trim().toLowerCase() === 'channel') channelHeader = i
  })
  const known = new Set<string>(ASSUMPTION_KEYS.map(([k]) => k))
  rows.forEach((r, i) => {
    const row = i + 1
    const key = (r[0] ?? '').trim().toLowerCase()
    if (!key || (channelHeader >= 0 && i >= channelHeader) || key === 'assumption') return
    if (!known.has(key))
      return (issues.push({ row, message: `"${r[0]}" is not a known assumption.` }), undefined)
    read += 1
    const value = (r[2] ?? r[1] ?? '').trim()
    if (['qualification', 'visit', 'attendance', 'negotiation', 'closing'].includes(key)) {
      const x = ratio(value)
      if (!x)
        issues.push({
          row,
          message: `${key}: write the rate as a fraction such as 1/5, not "${value}".`,
        })
      else if (Number(x.numerator) > Number(x.denominator))
        issues.push({ row, message: `${key}: the rate cannot exceed 100%.` })
      else patch.rates![key as keyof MarketingForm['rates']] = x
    } else if (key === 'cancellation') {
      if (!/^(100(\.0+)?|\d{1,2}(\.\d{1,8})?)$/.test(value))
        issues.push({ row, message: 'Cancellation is a percentage from 0 to 100.' })
      else patch.cancellation = value
    } else if (!/^\d+$/.test(value)) issues.push({ row, message: `${key}: whole numbers only.` })
    else if (key === 'target') patch.target = value
    else if (key === 'cycle_days') patch.cycle_days = value
    else (patch.pipeline as Record<string, string>)[key] = value
  })
  if (channelHeader >= 0) {
    const seen = new Map<string, number>()
    const channels: MarketingForm['channels'] = []
    rows.slice(channelHeader + 1).forEach((r, i) => {
      const row = channelHeader + 2 + i
      const name = (r[0] ?? '').trim()
      if (!name) return
      read += 1
      const src = sources.find((s) => s.name.toLowerCase() === name.toLowerCase())
      if (seen.has(name.toLowerCase())) return (duplicates.push({ row, name }), undefined)
      seen.set(name.toLowerCase(), row)
      if (!src)
        return (
          issues.push({ row, message: `"${name}" is not a lead source of this organization.` }),
          undefined
        )
      const share = two(r[1] ?? '')
      const cpl = two(r[2] ?? '')
      if (!share)
        return (
          issues.push({ row, message: `${name}: share needs a number such as 60.00.` }),
          undefined
        )
      if (!cpl)
        return (
          issues.push({ row, message: `${name}: cost per lead needs a number such as 1200.00.` }),
          undefined
        )
      channels.push({
        channel_id: src.id,
        share,
        cpl,
        paid: /^(y|yes|true|1)$/i.test((r[3] ?? '').trim()),
      })
    })
    patch.channels = channels
  } else issues.push({ row: rows.length, message: 'No "Channel" header row was found.' })
  return { patch, issues, duplicates, rowsRead: read }
}
