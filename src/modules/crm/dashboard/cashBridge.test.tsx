import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CashBridge } from './charts'

const fmt = (n: number) => `${n}`

/** The four bars of the chart, as the box each one occupies inside the 320 x 150 drawing. */
function boxes(props: { invested: number; inflow: number; outflow: number; cash: number }) {
  const { container } = render(<CashBridge {...props} fmt={fmt} />)
  return [...container.querySelectorAll('rect')].map((r) => ({
    y: Number(r.getAttribute('y')),
    height: Number(r.getAttribute('height')),
  }))
}

describe('CashBridge', () => {
  it('keeps every bar inside the chart when more went out than came in', () => {
    // Nothing invested or collected, 46.7 out: cash is negative.
    const bars = boxes({ invested: 0, inflow: 0, outflow: 46.7, cash: -46.7 })
    expect(bars).toHaveLength(4)
    for (const { y, height } of bars) {
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y + height).toBeLessThanOrEqual(150)
    }
    // The outflow and the cash really are drawn, not squashed to a sliver.
    expect(bars[2].height).toBeGreaterThan(20)
    expect(bars[3].height).toBeGreaterThan(20)
  })

  it('still draws a normal month as before', () => {
    const bars = boxes({ invested: 6, inflow: 1.36, outflow: 2.41, cash: 4.95 })
    for (const { y, height } of bars) {
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y + height).toBeLessThanOrEqual(118)
    }
  })
})
