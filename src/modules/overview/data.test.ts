import { describe, expect, it } from 'vitest'
import {
  accessColumns,
  accessColumnWidths,
  accessRows,
  attention,
  messageBars,
  modules,
  stats,
  tools,
} from './data'

describe('overview data shapes', () => {
  it('has the expected counts', () => {
    expect(stats).toHaveLength(5)
    expect(modules).toHaveLength(13)
    expect(tools).toHaveLength(8)
    expect(messageBars).toHaveLength(7)
    expect(attention).toHaveLength(4)
  })
  it('module enabled counts are within 0..12', () => {
    for (const [, , , count] of modules) expect(count).toBeGreaterThanOrEqual(0)
    for (const [, , , count] of modules) expect(count).toBeLessThanOrEqual(12)
  })
  it('access table rows match the column list', () => {
    expect(accessColumnWidths).toHaveLength(accessColumns.length)
    for (const [, , flags] of accessRows) expect(flags).toHaveLength(accessColumns.length)
  })
})
