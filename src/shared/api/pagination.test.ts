import { describe, expect, it, vi } from 'vitest'
import { PAGE_SIZE, everyPage, walkPages } from './pagination'

const rows = Array.from({ length: PAGE_SIZE }, (_, id) => ({ id }))

describe('page loaders always stop', () => {
  it('stops after one page when an offset list sends no total', async () => {
    const fetchPage = vi.fn(async () => ({ items: rows }) as { items: unknown[]; total: number })
    await walkPages(fetchPage)
    expect(fetchPage).toHaveBeenCalledTimes(1)
  })

  it('stops when a cursor list repeats its cursor', async () => {
    const fetchPage = vi.fn(async () => ({ items: rows, next_cursor: 'same' }))
    await everyPage(fetchPage)
    expect(fetchPage).toHaveBeenCalledTimes(2)
  })

  it('stops when a cursor list sends an empty page', async () => {
    const fetchPage = vi.fn(async () => ({ items: [], next_cursor: 'more' }))
    await everyPage(fetchPage)
    expect(fetchPage).toHaveBeenCalledTimes(1)
  })
})
