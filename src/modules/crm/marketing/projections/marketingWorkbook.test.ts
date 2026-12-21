import { describe, expect, it } from 'vitest'
import { TEMPLATE_ROWS, parseMarketingRows } from './marketingWorkbook'

const sources = [
  { id: 'src-g', name: 'Google Ads' },
  { id: 'src-w', name: 'Walk-in' },
]

describe('marketing workbook', () => {
  it('reads its own template into an exact form patch', () => {
    const r = parseMarketingRows(TEMPLATE_ROWS, sources)
    expect(r.issues).toEqual([])
    expect(r.patch.target).toBe('9')
    expect(r.patch.rates?.qualification).toEqual({ numerator: '1', denominator: '5' })
    expect(r.patch.channels).toEqual([
      { channel_id: 'src-g', share: '60.00', cpl: '1200.00', paid: true },
      { channel_id: 'src-w', share: '40.00', cpl: '0.00', paid: false },
    ])
  })
  it('rejects a decimal rate, an unknown channel and a repeated channel, by row', () => {
    const rows = [
      ['qualification', 'x', '0.2'],
      [],
      ['Channel', 'Share %', 'Cost per lead', 'Paid'],
      ['Google Ads', '50', '10', 'yes'],
      ['google ads', '50', '10', 'yes'],
      ['Billboard', '10', '5', 'no'],
    ]
    const r = parseMarketingRows(rows, sources)
    expect(r.issues.map((i) => i.row)).toEqual([1, 6])
    expect(r.duplicates).toEqual([{ row: 5, name: 'google ads' }])
    expect(r.patch.channels).toHaveLength(1)
  })
})
