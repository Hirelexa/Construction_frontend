import { describe, expect, it } from 'vitest'
import { RC2_OPERATIONS } from './rc2.generated'
import { RC3_OPERATIONS } from './rc3.generated'
import { RC3_1_OPERATIONS } from './rc3_1.generated'
import { RC4_OPERATIONS } from './rc4.generated'
import { RC4_1_OPERATIONS } from './rc4_1.generated'
import { RC4_2_OPERATIONS } from './rc4_2.generated'
import { RC4_3_OPERATIONS } from './rc4_3.generated'
import { operationOf } from './transport'
import type { PlanningOperationId } from './operations'

describe('every published operation can be called', () => {
  const all = [
    ...RC2_OPERATIONS,
    ...RC3_OPERATIONS,
    ...RC3_1_OPERATIONS,
    ...RC4_OPERATIONS,
    ...RC4_1_OPERATIONS,
    ...RC4_2_OPERATIONS,
    ...RC4_3_OPERATIONS,
  ]
  it('resolves each operation id to its method and path', () => {
    for (const o of all) expect(operationOf(o.operationId as PlanningOperationId).path).toBe(o.path)
  })
  it('has the published counts: RC4 61, RC4.1 11, RC4.2 17, RC4.3 10', () => {
    expect(RC4_OPERATIONS).toHaveLength(61)
    expect(RC4_1_OPERATIONS).toHaveLength(11)
    expect(RC4_2_OPERATIONS).toHaveLength(17)
    expect(RC4_3_OPERATIONS).toHaveLength(10)
  })
  it('has 188 distinct operations across RC2 to RC4.3 (94 in the RC4 family: five are restated by a later release)', () => {
    expect(new Set(all.map((o) => o.operationId)).size).toBe(188)
    const family = [
      ...RC4_OPERATIONS,
      ...RC4_1_OPERATIONS,
      ...RC4_2_OPERATIONS,
      ...RC4_3_OPERATIONS,
    ].map((o) => o.operationId)
    expect(family).toHaveLength(99)
    expect(new Set(family).size).toBe(94)
  })
})
