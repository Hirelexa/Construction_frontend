import { describe, expect, it } from 'vitest'
import type { rc4_2 } from '@shared/api/planning'
import { availableActions, inputProblems, isEliminated } from './transferModel'

const t = (
  status: rc4_2.Rc42Transfer['status'],
  rec: rc4_2.Rc42Transfer['reconciliation_status'] = 'not_applicable',
) => ({ status, reconciliation_status: rec }) as rc4_2.Rc42Transfer
const grants =
  (...k: string[]) =>
  (key: string) =>
    k.includes(key)

describe('transfer actions', () => {
  it('offers no decision from the receiving project, because the server decides only from the source', () => {
    const sent = { ...t('submitted'), source_project_id: 'a', destination_project_id: 'b' }
    expect(availableActions(sent, grants('fpna_fundtransfer:act'), 'a')).toEqual([
      'approve',
      'return',
      'reject',
    ])
    expect(availableActions(sent, grants('fpna_fundtransfer:act'), 'b')).toEqual([])
  })

  it("offers the maker submit and cancel on a draft, and nothing on someone else's decision", () => {
    expect(availableActions(t('draft'), grants('fpna_fundtransfer:create'))).toEqual([
      'submit',
      'cancel',
    ])
    expect(availableActions(t('submitted'), grants('fpna_fundtransfer:create'))).toEqual([])
    expect(availableActions(t('submitted'), grants('fpna_fundtransfer:act'))).toEqual([
      'approve',
      'return',
      'reject',
    ])
  })
  it('records only after approval, reconciles only with the bank-match grant, reverses only when recorded', () => {
    expect(availableActions(t('approved'), grants('fpna_fundtransfer:record'))).toEqual(['record'])
    expect(
      availableActions(t('recorded', 'not_reconciled'), grants('fpna_fundtransfer:view')),
    ).toEqual([])
    expect(
      availableActions(
        t('recorded', 'not_reconciled'),
        grants('fpna_fundtransfer:view', 'fpna_bank:match'),
      ),
    ).toEqual(['reconcile'])
    expect(
      availableActions(
        t('recorded', 'reconciled'),
        grants('fpna_fundtransfer:view', 'fpna_bank:match', 'fpna_fundtransfer:reverse'),
      ),
    ).toEqual(['reverse'])
    expect(
      availableActions(
        t('reversed'),
        grants('fpna_fundtransfer:reverse', 'fpna_fundtransfer:view', 'fpna_bank:match'),
      ),
    ).toEqual([])
  })
  it('treats a transfer as eliminated only when both legs are matched', () => {
    expect(isEliminated(t('recorded', 'reconciled'))).toBe(true)
    expect(isEliminated(t('recorded', 'partially_reconciled'))).toBe(false)
  })
  it('names what is missing before the server is asked', () => {
    const ok = {
      destination: 'd',
      source_account: 'a',
      destination_account: 'b',
      amount: '1.00',
      date: '2026-12-23',
      reference: 'TR-1',
      reason: 'Fund works',
    }
    expect(inputProblems(ok)).toEqual([])
    expect(inputProblems({ ...ok, reference: 'x' })[0]).toMatch(/reference is 3 to 100/)
    expect(inputProblems({ ...ok, amount: null })[0]).toMatch(/amount/)
    expect(inputProblems({ ...ok, destination: '' })[0]).toMatch(/destination project/)
  })
})
