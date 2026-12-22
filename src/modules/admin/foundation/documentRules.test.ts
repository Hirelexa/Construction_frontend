import { describe, expect, it } from 'vitest'
import { documentProblem, kindOf } from './documentRules'

const file = (name: string, size = 10) => new File([new Uint8Array(size)], name)

describe('deliverable documents', () => {
  it('accepts PDF, images and Word files', () => {
    for (const name of ['a.pdf', 'b.PNG', 'c.jpeg', 'd.jpg', 'e.doc', 'f.docx']) {
      expect(documentProblem(file(name))).toBe('')
    }
  })
  it('refuses other kinds, empty and oversized files', () => {
    expect(documentProblem(file('run.exe'))).toMatch(/Choose a PDF/)
    expect(documentProblem(file('a.pdf', 0))).toMatch(/empty/)
    expect(documentProblem(file('a.pdf', 10 * 1024 * 1024 + 1))).toMatch(/10 MB/)
  })
  it('tells the kind from the name', () => {
    expect(kindOf('x.docx', '')).toBe('docx')
    expect(kindOf('x.doc', '')).toBe('doc')
    expect(kindOf('x.pdf', '')).toBe('pdf')
    expect(kindOf('x.png', 'image/png')).toBe('image')
  })
})
