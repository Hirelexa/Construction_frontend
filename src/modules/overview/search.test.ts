import { describe, expect, it } from 'vitest'
import { highlight, normalize, rank, scoreItem, tokenize } from './search'

const items = [
  { title: 'Finance', subtitle: 'Bills, running bills, budgets' },
  { title: 'Client billing', subtitle: 'Measurements, RA bills, receivables' },
  { title: 'Audit log', subtitle: 'Review security and change history' },
  { title: 'Cedar Heights', subtitle: 'cedar · Hyderabad', keywords: ['CED', 'Hyderabad'] },
  { title: 'Roles & permissions', subtitle: 'Configure what each role can do' },
]

describe('normalize and tokenize', () => {
  it('ignores case, accents and extra spaces', () => {
    expect(normalize('  Café   DEL  Mar ')).toBe('cafe del mar')
    expect(tokenize('  audit   LOG ')).toEqual(['audit', 'log'])
    expect(tokenize('   ')).toEqual([])
  })
})

describe('rank', () => {
  it('puts a name that starts with the word before one that only contains it', () => {
    // "bill" starts "Client billing"? no: it is inside it. It is only in Finance's description.
    expect(rank(items, 'bill').map((i) => i.title)).toEqual(['Client billing', 'Finance'])
    expect(rank(items, 'cl')[0].title).toBe('Client billing')
  })

  it('counts the start of any word in a name above the middle of a word', () => {
    const list = [{ title: 'Roles & permissions' }, { title: 'Controls' }]
    expect(rank(list, 'ro').map((i) => i.title)).toEqual(['Roles & permissions', 'Controls'])
    // Starting a word beats being somewhere inside one.
    expect(rank([{ title: 'Pedar' }, { title: 'Heights Cedar' }], 'ced')[0].title).toBe(
      'Heights Cedar',
    )
    expect(rank([{ title: 'Pedar' }, { title: 'Edar one' }], 'edar')[0].title).toBe('Edar one')
  })

  it('needs every word of the query to match, in any order', () => {
    expect(rank(items, 'log audit').map((i) => i.title)).toEqual(['Audit log'])
    expect(rank(items, 'audit nonsense')).toEqual([])
    expect(rank(items, 'hyderabad cedar').map((i) => i.title)).toEqual(['Cedar Heights'])
  })

  it('finds a thing by its code or city, and by its description', () => {
    expect(rank(items, 'ced').map((i) => i.title)).toEqual(['Cedar Heights'])
    expect(rank(items, 'hyd').map((i) => i.title)).toEqual(['Cedar Heights'])
    expect(rank(items, 'receivables').map((i) => i.title)).toEqual(['Client billing'])
  })

  it('keeps the given order for equal matches, and finds nothing for an empty query', () => {
    const same = [{ title: 'Alpha one' }, { title: 'Alpha two' }, { title: 'Alpha three' }]
    expect(rank(same, 'alpha').map((i) => i.title)).toEqual([
      'Alpha one',
      'Alpha two',
      'Alpha three',
    ])
    expect(rank(items, '   ')).toEqual([])
    expect(scoreItem(items[0], [])).toBe(0)
  })
})

describe('highlight', () => {
  it('marks every piece that matches a word, whatever its case', () => {
    expect(highlight('Cedar Heights', ['ced', 'heig'])).toEqual([
      { text: 'Ced', match: true },
      { text: 'ar ', match: false },
      { text: 'Heig', match: true },
      { text: 'hts', match: false },
    ])
  })

  it('returns the text whole when there is nothing to mark', () => {
    expect(highlight('Finance', [])).toEqual([{ text: 'Finance', match: false }])
    expect(highlight('Finance', ['zzz'])).toEqual([{ text: 'Finance', match: false }])
  })

  it('treats characters like brackets and dots as plain text', () => {
    expect(highlight('Roles (admin) v1.0', ['(admin)', '1.0'])).toEqual([
      { text: 'Roles ', match: false },
      { text: '(admin)', match: true },
      { text: ' v', match: false },
      { text: '1.0', match: true },
    ])
  })
})
