import { describe, expect, it } from 'vitest'
import { subjectKind } from './approvalSubjects'

describe('which kind of record an approval is for', () => {
  it('sends budget movements to adjustments and bank matches to matches', () => {
    expect(subjectKind('fpna_adjustment')).toBe('adjustment')
    expect(subjectKind('fpna_match')).toBe('match')
  })
  it('leaves a fund transfer between projects to its own screen instead of treating it as a budget movement', () => {
    expect(subjectKind('fpna_transfer')).toBeNull()
  })
})
