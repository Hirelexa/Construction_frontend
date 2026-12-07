import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Carousel from './Carousel'

const cards = ['CRM', 'HRMS', 'Finance', 'Procurement'].map((n) => <p key={n}>{n}</p>)

/** jsdom lays nothing out, so say how wide the track and its content are. */
function sizeTrack(track: HTMLElement, sizes: { scrollWidth: number; clientWidth: number }) {
  Object.defineProperty(track, 'scrollWidth', { configurable: true, value: sizes.scrollWidth })
  Object.defineProperty(track, 'clientWidth', { configurable: true, value: sizes.clientWidth })
}

describe('Carousel', () => {
  afterEach(() => vi.restoreAllMocks())

  it('keeps every card in one scrolling row, with an arrow on each side', () => {
    render(
      <Carousel noun="modules" itemClassName="basis-full">
        {cards}
      </Carousel>,
    )
    for (const name of ['CRM', 'HRMS', 'Finance', 'Procurement']) {
      expect(screen.getByText(name)).toBeInTheDocument()
    }
    expect(screen.getByRole('button', { name: 'Previous modules' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next modules' })).toBeInTheDocument()
  })

  it('moves one card at a time, and hides each arrow at its end', () => {
    const scrollBy = vi.fn()
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, value: 300 })
    const { container } = render(
      <Carousel noun="modules" itemClassName="basis-full">
        {cards}
      </Carousel>,
    )
    const track = container.querySelector('.overflow-x-auto') as HTMLElement
    track.scrollBy = scrollBy as unknown as typeof track.scrollBy
    sizeTrack(track, { scrollWidth: 1000, clientWidth: 616 })

    // At the start: nothing behind, more ahead.
    fireEvent.scroll(track)
    expect(screen.getByRole('button', { name: 'Previous modules' })).toHaveClass('invisible')
    expect(screen.getByRole('button', { name: 'Next modules' })).not.toHaveClass('invisible')

    fireEvent.click(screen.getByRole('button', { name: 'Next modules' }))
    expect(scrollBy).toHaveBeenCalledWith({ left: 316, behavior: 'smooth' })

    // Scrolled to the far end: more behind, nothing ahead.
    act(() => {
      track.scrollLeft = 384
      fireEvent.scroll(track)
    })
    expect(screen.getByRole('button', { name: 'Previous modules' })).not.toHaveClass('invisible')
    expect(screen.getByRole('button', { name: 'Next modules' })).toHaveClass('invisible')

    fireEvent.click(screen.getByRole('button', { name: 'Previous modules' }))
    expect(scrollBy).toHaveBeenLastCalledWith({ left: -316, behavior: 'smooth' })
    Reflect.deleteProperty(HTMLElement.prototype, 'offsetWidth')
  })

  it('hides both arrows when everything already fits', () => {
    const { container } = render(
      <Carousel noun="modules" itemClassName="basis-full">
        {cards.slice(0, 2)}
      </Carousel>,
    )
    const track = container.querySelector('.overflow-x-auto') as HTMLElement
    sizeTrack(track, { scrollWidth: 616, clientWidth: 616 })
    fireEvent.scroll(track)
    expect(screen.getByRole('button', { name: 'Previous modules' })).toHaveClass('invisible')
    expect(screen.getByRole('button', { name: 'Next modules' })).toHaveClass('invisible')
  })

  it('says which cards are showing out of how many there are', () => {
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, value: 300 })
    const { container } = render(
      <Carousel noun="modules" itemClassName="basis-full">
        {cards}
      </Carousel>,
    )
    const track = container.querySelector('.overflow-x-auto') as HTMLElement
    sizeTrack(track, { scrollWidth: 1264, clientWidth: 616 })
    fireEvent.scroll(track)
    expect(screen.getByText('1–2 of 4 modules')).toBeInTheDocument()

    act(() => {
      track.scrollLeft = 632
      fireEvent.scroll(track)
    })
    expect(screen.getByText('3–4 of 4 modules')).toBeInTheDocument()
    Reflect.deleteProperty(HTMLElement.prototype, 'offsetWidth')
  })

  it('names its arrows and its count after what the cards are', () => {
    render(
      <Carousel noun="projects" itemClassName="basis-full">
        {cards}
      </Carousel>,
    )
    expect(screen.getByRole('button', { name: 'Previous projects' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next projects' })).toBeInTheDocument()
    expect(screen.getByText(/of 4 projects$/)).toBeInTheDocument()
  })
})
