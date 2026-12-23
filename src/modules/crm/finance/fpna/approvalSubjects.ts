import { fpna, type rc4 } from '@shared/api/planning'

export type SubjectKind =
  'budget' | 'adjustment' | 'revenue_plan' | 'facility' | 'debt_event' | 'match' | 'closure'

/** Which kind of record an approval is for, from its subject's entity type. Unknown types return null. */
export function subjectKind(entityType: string): SubjectKind | null {
  const t = entityType.toLowerCase()
  // A fund transfer between projects is decided on the Fund transfers screen, from its source project.
  if (t.includes('fpna_transfer') || t.includes('fund_transfer')) return null
  if (t.includes('debt_event') || t.includes('loan_event')) return 'debt_event'
  if (t.includes('facility')) return 'facility'
  if (t.includes('revenue')) return 'revenue_plan'
  if (t.includes('adjustment') || t.includes('movement') || t.includes('transfer'))
    return 'adjustment'
  if (t.includes('match')) return 'match'
  if (t.includes('closure') || t.includes('close')) return 'closure'
  if (t.includes('budget')) return 'budget'
  return null
}

export const SUBJECT_TEXT: Record<
  SubjectKind,
  { noun: string; permission: string; submit?: string; screen: string }
> = {
  budget: {
    noun: 'budget',
    permission: 'fpna_budget:act',
    submit: 'fpna_budget:submit',
    screen: 'budgets',
  },
  adjustment: {
    noun: 'movement',
    permission: 'fpna_transfer:act',
    submit: 'fpna_transfer:submit',
    screen: 'transfers',
  },
  revenue_plan: { noun: 'revenue plan', permission: 'fpna_revenue:act', screen: 'revenue' },
  facility: { noun: 'facility', permission: 'fpna_debt:act', screen: 'facilities' },
  debt_event: { noun: 'debt event', permission: 'fpna_debt:act', screen: 'facilities' },
  match: { noun: 'bank match', permission: 'fpna_bank:act', screen: 'matching' },
  closure: { noun: 'month close', permission: 'fpna_close:act', screen: 'close' },
}

type Decidable = {
  id: string
  version: number
  status: string
  approval_id: string | null
  actions: string[]
}

/**
 * One detail operation and one action operation per subject type. The approval queue is only a
 * projection: it calls exactly one domain action with the subject's own ID, version and approval ID.
 */
export function subjectOps(projectId: string, kind: SubjectKind) {
  switch (kind) {
    case 'budget':
      return {
        get: (id: string): Promise<Decidable> => fpna.budgets.get(projectId, id),
        act: (key: string, id: string, b: rc4.Rc4Decision) =>
          fpna.budgets.act(projectId, key, id, b),
      }
    case 'adjustment':
      return {
        get: (id: string): Promise<Decidable> => fpna.adjustments.get(projectId, id),
        act: (key: string, id: string, b: rc4.Rc4Decision) =>
          fpna.adjustments.act(projectId, key, id, b),
      }
    case 'revenue_plan':
      return {
        get: (id: string): Promise<Decidable> => fpna.revenue.getPlan(projectId, id),
        act: (key: string, id: string, b: rc4.Rc4Decision) =>
          fpna.revenue.actPlan(projectId, key, id, b),
      }
    case 'facility':
      return {
        get: (id: string): Promise<Decidable> => fpna.facilities.get(projectId, id),
        act: (key: string, id: string, b: rc4.Rc4Decision) =>
          fpna.facilities.act(projectId, key, id, b),
      }
    case 'debt_event':
      return {
        get: (id: string): Promise<Decidable> => fpna.debtEvents.get(projectId, id),
        act: (key: string, id: string, b: rc4.Rc4Decision) =>
          fpna.debtEvents.act(projectId, key, id, b),
      }
    case 'match':
      return {
        get: (id: string): Promise<Decidable> => fpna.bank.getMatch(projectId, id),
        act: (key: string, id: string, b: rc4.Rc4Decision) => fpna.bank.act(projectId, key, id, b),
      }
    case 'closure':
      return {
        get: (id: string): Promise<Decidable> => fpna.closures.get(projectId, id),
        act: (key: string, id: string, b: rc4.Rc4Decision) =>
          fpna.closures.act(projectId, key, id, b),
      }
  }
}
