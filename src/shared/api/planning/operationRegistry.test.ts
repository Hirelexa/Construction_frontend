import { describe, expect, it } from 'vitest'
import inventory from '../../../../construction_docs/fpna/contract/runtime-inventory.json'
import { RC2_OPERATIONS } from './rc2.generated'
import { RC3_OPERATIONS } from './rc3.generated'
import { RC3_1_OPERATIONS } from './rc3_1.generated'
import { RC4_OPERATIONS } from './rc4.generated'
import { RC4_1_OPERATIONS } from './rc4_1.generated'
import { RC4_2_OPERATIONS } from './rc4_2.generated'
import { RC4_3_OPERATIONS } from './rc4_3.generated'
import { RC4_3_1_OPERATIONS } from './rc4_3_1.generated'
import { RC4_3_2_OPERATIONS } from './rc4_3_2.generated'
import { isOperationVerified } from './capabilities'
import { operationOf } from './transport'
import type { PlanningOperationId } from './operations'

/**
 * The registry is checked against `construction_docs/fpna/contract/runtime-inventory.json`, which
 * `scripts/api-inventory.mjs` writes from the operation tables and the backend's runtime export. No count is typed
 * here: a new listing, a restated operation or a runtime operation nobody integrated changes the inventory, and
 * these tests then say which.
 */
const RELEASES = {
  RC2: RC2_OPERATIONS,
  RC3: RC3_OPERATIONS,
  'RC3.1': RC3_1_OPERATIONS,
  RC4: RC4_OPERATIONS,
  'RC4.1': RC4_1_OPERATIONS,
  'RC4.2': RC4_2_OPERATIONS,
  'RC4.3': RC4_3_OPERATIONS,
  'RC4.3.1': RC4_3_1_OPERATIONS,
  'RC4.3.2': RC4_3_2_OPERATIONS,
} as const
const all = Object.values(RELEASES).flat() as readonly {
  operationId: string
  path: string
  method: string
}[]
const ids = (list: readonly { operationId: string }[]) => list.map((o) => o.operationId)

describe('every published operation can be called', () => {
  it('resolves each operation id to its method and path', () => {
    for (const o of all) {
      const op = operationOf(o.operationId as PlanningOperationId)
      expect(op.path).toBe(o.path)
      expect(op.method).toBe(o.method)
    }
  })

  it('has a registry answer for every operation, so none can crash a permission or capability check', () => {
    for (const o of all) {
      expect(() => isOperationVerified(o.operationId as PlanningOperationId)).not.toThrow()
      expect(typeof isOperationVerified(o.operationId as PlanningOperationId)).toBe('boolean')
    }
  })

  it('names an operation the registry does not know with an error, not a silent blank', () => {
    expect(() => operationOf('rc999NotPublished' as PlanningOperationId)).toThrow(
      /Unknown RC2 operation/,
    )
  })
})

describe('the application against the backend runtime inventory', () => {
  const listed = Object.fromEntries(Object.entries(RELEASES).map(([r, l]) => [r, l.length]))

  it('lists the same operations per release as the inventory', () => {
    expect(listed).toEqual(inventory.counts.listings)
  })

  it('counts distinct operations once, however many releases restate them', () => {
    const distinct = new Set(ids(all))
    expect(distinct.size).toBe(inventory.counts.distinct)
    expect(all.length - distinct.size).toBe(inventory.restated.length)
    for (const r of inventory.restated) {
      const seen = Object.entries(RELEASES)
        .filter(([, l]) => ids(l).includes(r.id))
        .map(([k]) => k)
      expect(seen).toEqual(r.releases)
    }
  })

  it('integrates every operation the inventory lists, with the same method and path', () => {
    const registered = new Map(all.map((o) => [o.operationId, o]))
    for (const o of inventory.operations) {
      const reg = registered.get(o.id)
      expect(reg, `${o.id} is in the inventory but not registered`).toBeDefined()
      expect(reg?.method).toBe(o.method)
      expect(reg?.path).toBe(o.path)
    }
    expect(registered.size).toBe(inventory.operations.length)
  })

  it('has no operation the runtime lacks, renames or serves on another path', () => {
    expect(inventory.contract_not_at_runtime).toEqual([])
    // proposed operations are expected to be missing until the backend verifies them; every one must be a RC4.3.2 operation
    expect(
      (inventory.proposed_not_yet_at_runtime as { id: string }[]).every((p) =>
        p.id.startsWith('rc432'),
      ),
    ).toBe(true)
    expect(inventory.method_or_path_differs).toEqual([])
    expect(inventory.renamed_at_runtime).toEqual([])
  })

  it('has no FP&A operation on the server that the application does not integrate', () => {
    // A runtime operation under /fpna that no contract lists would fail here, naming it, instead of going unnoticed.
    expect(inventory.server_only.filter((s) => s.area === 'fpna')).toEqual([])
  })

  it('records only the six RC4.1 permission gaps in the contract (the runtime enforces them)', () => {
    expect(inventory.permission_differs.map((d) => d.id).sort()).toEqual(
      [
        'rc41CreateLender',
        'rc41GetCashState',
        'rc41ListBasisSnapshots',
        'rc41ListLenders',
        'rc41ListSources',
        'rc41UpdateLender',
      ].sort(),
    )
  })

  it('serves every RC4.3.2 operation at runtime; any still only proposed would be listed, never counted as served', () => {
    const proposed = (inventory.proposed_not_yet_at_runtime as { id: string }[])
      .map((p) => p.id)
      .sort()
    const all32 = ids(RC4_3_2_OPERATIONS).sort()
    // The runtime-verified RC4.3.2 contract has 34 operations (25, the carry-balances addendum and the final defect closure) and the live backend serves all of them.
    expect(all32).toHaveLength(34)
    expect(proposed).toEqual([])
    // Every RC4.3.2 operation is either proposed or served; when the backend verifies one it leaves this list.
    expect(all32.filter((i) => !proposed.includes(i))).toEqual(
      inventory.operations
        .filter((o) => o.release === 'RC4.3.2' && !proposed.includes(o.id))
        .map((o) => o.id)
        .sort(),
    )
  })

  it('keeps RC4.3.1 as four new operations on top of RC4.3', () => {
    expect(ids(RC4_3_1_OPERATIONS).sort()).toEqual([
      'rc431GetEffectiveAccess',
      'rc431ListAccessChanges',
      'rc431MatchHistory',
      'rc431ReassignMatch',
    ])
  })
})
