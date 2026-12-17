import { beforeEach, describe, expect, it } from 'vitest'
import { startSession } from '../../../shared/auth/session'
import { mockApi } from '../../../test/mockApi'
import { listMedia } from './mediaApi'

const P = '/projects/pid/inventory-media'
const file = (id: string) => ({
  id,
  doc_type: 'media_other',
  file_name: `${id}.png`,
  content_type: 'image/png',
  size_bytes: 2048,
  scan_status: 'clean',
  unit_id: null,
  description: null,
  created_at: '2026-12-01T10:00:00Z',
})

beforeEach(() => {
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions: ['inventory:view'],
    },
    'tok',
    600,
  )
})

describe('inventory media', () => {
  it('asks for 20 files at a time and follows the cursor to the last page', async () => {
    const { calls } = mockApi({
      [`${P}?kind=media_other&limit=20`]: {
        body: { items: [file('m1'), file('m2')], next_cursor: 'c2' },
      },
      [`${P}?kind=media_other&limit=20&cursor=c2`]: {
        body: { items: [file('m3')], next_cursor: null },
      },
    })
    const files = await listMedia('pid', 'media_other')
    expect(files.map((f) => f.id)).toEqual(['m1', 'm2', 'm3'])
    expect(calls.map((c) => c.url.replace(/^.*\/inventory-media/, ''))).toEqual([
      '?kind=media_other&limit=20',
      '?kind=media_other&limit=20&cursor=c2',
    ])
  })
})
