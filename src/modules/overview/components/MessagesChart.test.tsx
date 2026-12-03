import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import MessagesChart from './MessagesChart'

const BARS = [
  { dateKey: '2026-11-27', label: 'Fri', count: 4, height: 40 },
  { dateKey: '2026-11-28', label: 'Sat', count: 0, height: 4 },
  { dateKey: '2026-12-03', label: 'Thu', count: 12, height: 100 },
]

describe('MessagesChart', () => {
  it('names the day and its event count when the pointer is over a bar', () => {
    const { container } = render(<MessagesChart bars={BARS} hasData />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    const columns = container.querySelectorAll('.cursor-default')
    fireEvent.mouseMove(columns[2], { clientX: 40, clientY: 20 })
    const tip = screen.getByRole('status')
    expect(tip).toHaveTextContent('Thursday, 3 Dec')
    expect(tip).toHaveTextContent('Audit events')
    expect(tip).toHaveTextContent('12')

    // A day with no events is as easy to read as a busy one.
    fireEvent.mouseMove(columns[1], { clientX: 20, clientY: 20 })
    expect(screen.getByRole('status')).toHaveTextContent('Saturday, 28 Nov')
    expect(screen.getByRole('status')).toHaveTextContent('0')
  })

  it('hides the card when the pointer leaves the chart', () => {
    const { container } = render(<MessagesChart bars={BARS} hasData />)
    const columns = container.querySelectorAll('.cursor-default')
    fireEvent.mouseMove(columns[0], { clientX: 10, clientY: 10 })
    expect(screen.getByRole('status')).toBeInTheDocument()
    fireEvent.mouseLeave(columns[0].parentElement!.parentElement!)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
