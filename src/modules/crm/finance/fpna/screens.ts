/**
 * The 22 FP&A screens (RC4_Matrix.md). One table drives the navigation, the route guard and the
 * status document: `needs` is the minimum grant (any one of them opens the screen); `operations` is
 * what the screen calls.
 */
/** The finance navigation, grouped by business function. Each screen appears once. */
export type Group =
  | 'Financial overview'
  | 'Budgets'
  | 'Collections and payments'
  | 'Cash flow and forecasts'
  | 'Loans and financing'
  | 'Bank and transfers'
  | 'Approvals and insights'
  | 'Period closure and reports'
  | 'Configuration and access'
export type Screen = {
  id: string
  code: string
  title: string
  path: string
  group: Group
  needs: readonly string[]
  /** Grants that must ALL be held, besides one of `needs` (organization-wide views). */
  requires?: readonly string[]
  operations: readonly string[]
}

/**
 * Screens the server closes (403) to a person limited to some departments, because they mix departments
 * (RC4.3 permissions matrix): forecasts and their versions, bank, debt, revenue, transfers, closes and the
 * budget exceptions. They are not offered, and a link to one says why. The server refuses them regardless.
 */
export const CLOSED_TO_LIMITED: ReadonlySet<string> = new Set([
  'revenue',
  'facilities',
  'schedules',
  'fundtransfers',
  'matching',
  'reconciliation',
  'forecast',
  'consolidated',
  'scenarios',
  'close',
  'lenders',
  'forecasthistory',
])

/**
 * Routes the server opens to any one of several grants (`x-permission-any` in the RC4 final contract). A panel that calls one
 * of them is shown to a holder of any of these keys; the server's own check still applies.
 */
export const ANY_OF = {
  /** rc432ListBudgetPolicies, rc432GetBudgetPolicy. */
  budgetPolicies: ['fpna_budget:view', 'fpna_policy:view', 'fpna_policy:manage'],
  /** rc432ActBudgetPolicy: a preparer withdraws a draft, a budget approver activates, rejects or retires. */
  budgetPolicyActions: ['fpna_policy:manage', 'fpna_budget:act'],
  /** rc432ListAutomationRuns (RC4 final.2: the automation keys only). Insight content itself still needs fpna_insight:view. */
  automationRuns: ['fpna_automation:view', 'fpna_automation:run', 'fpna_automation:manage'],
  /** rc432RunAutomation: manage includes run. */
  automationRun: ['fpna_automation:run', 'fpna_automation:manage'],
  /** Approval policies and the budget policies on S29 (any of their own grants). */
  policies: ['fpna_policy:view', 'fpna_policy:manage', 'fpna_budget:view', 'fpna_budget:act'],
} as const
/** Whether a role holds any one of `keys`. */
export const canAny = (can: (key: string) => boolean, keys: readonly string[]): boolean =>
  keys.some(can)

/** Whether a role may open a screen: one of `needs`, every grant in `requires`, and not closed by a department limit. */
export const allowed = (s: Screen, can: (key: string) => boolean, limited = false): boolean =>
  s.needs.some(can) &&
  (s.requires ?? []).every(can) &&
  !(limited && CLOSED_TO_LIMITED.has(s.id)) &&
  // S29 opens to a department-limited person only as the read-only view of their departments' budget policies (RC4 final)
  // and, for an automation key holder, the rule runs (RC4 final.2).
  !(
    limited &&
    s.id === 'approvalpolicies' &&
    !canAny(can, ANY_OF.budgetPolicies) &&
    !canAny(can, ANY_OF.automationRuns)
  )

export const SCREENS: readonly Screen[] = [
  {
    id: 'overview',
    code: 'S01',
    title: 'CFO overview',
    path: 'overview',
    group: 'Financial overview',
    needs: ['fpna_dashboard:view'],
    operations: ['rc4GetContext', 'rc4GetOverview', 'rc4ListInsights'],
  },
  {
    id: 'budgets',
    code: 'S02',
    title: 'Annual planner',
    path: 'budgets',
    group: 'Budgets',
    needs: ['fpna_budget:view'],
    operations: [
      'rc4ListLookups',
      'rc4ListBudgets',
      'rc4CreateBudget',
      'rc4PreviewBudget',
      'rc4GetBudget',
      'rc4ActBudget',
    ],
  },
  {
    id: 'departments',
    code: 'S03',
    title: 'Department allocations',
    path: 'departments',
    group: 'Budgets',
    needs: ['fpna_budget:view'],
    operations: ['rc4ListAllocations', 'rc4ListUtilization'],
  },
  {
    id: 'projects',
    code: 'S04',
    title: 'Project allocations',
    path: 'projects',
    group: 'Budgets',
    needs: ['fpna_budget:view'],
    operations: ['rc4ListAllocations', 'rc4ListUtilization'],
  },
  {
    id: 'monthly',
    code: 'S05',
    title: 'Twelve-month grid',
    path: 'monthly',
    group: 'Budgets',
    needs: ['fpna_budget:view'],
    operations: [
      'rc4ListLookups',
      'rc4PreviewBudget',
      'rc4CreateBudget',
      'rc4GetBudget',
      'rc4ListUtilization',
    ],
  },
  {
    id: 'utilization',
    code: 'S06',
    title: 'Budget utilisation',
    path: 'utilization',
    group: 'Budgets',
    needs: ['fpna_budget:view'],
    operations: ['rc4ListUtilization'],
  },
  {
    id: 'carry',
    code: 'S07',
    title: 'Carry-forward and redistribution',
    path: 'carry',
    group: 'Budgets',
    needs: ['fpna_transfer:view'],
    operations: [
      'rc4ListUtilization',
      'rc4PreviewAdjustment',
      'rc4CreateAdjustment',
      'rc4ListAdjustments',
      'rc4GetAdjustment',
      'rc4ActAdjustment',
    ],
  },
  {
    id: 'transfers',
    code: 'S08',
    title: 'Transfers and supplements',
    path: 'transfers',
    group: 'Budgets',
    needs: ['fpna_transfer:view'],
    operations: [
      'rc4ListUtilization',
      'rc4PreviewAdjustment',
      'rc4CreateAdjustment',
      'rc4ListAdjustments',
      'rc4GetAdjustment',
      'rc4ActAdjustment',
    ],
  },
  {
    id: 'revisions',
    code: 'S09',
    title: 'Revision history',
    path: 'revisions',
    group: 'Budgets',
    needs: ['fpna_budget:view'],
    operations: [
      'rc4GetBudget',
      'rc4ReviseBudget',
      'rc4ListVersions',
      'rc4ListAdjustments',
      'rc4ListAudit',
    ],
  },
  {
    id: 'revenue',
    code: 'S10',
    title: 'Revenue planning',
    path: 'revenue',
    group: 'Collections and payments',
    needs: ['fpna_revenue:view'],
    operations: [
      'rc4ListRevenue',
      'rc4CreateRevenuePlan',
      'rc4ListRevenuePlans',
      'rc4ActRevenuePlan',
      'rc4GetRevenuePlan',
    ],
  },
  {
    id: 'inflows',
    code: 'S11',
    title: 'Cash inflows',
    path: 'inflows',
    group: 'Collections and payments',
    needs: ['fpna_cash:view'],
    operations: ['rc4ListCash', 'rc4GetCash'],
  },
  {
    id: 'outflows',
    code: 'S12',
    title: 'Cash outflows',
    path: 'outflows',
    group: 'Collections and payments',
    needs: ['fpna_cash:view'],
    operations: ['rc4ListCash', 'rc4GetCash'],
  },
  {
    id: 'facilities',
    code: 'S13',
    title: 'Company facilities',
    path: 'facilities',
    group: 'Loans and financing',
    needs: ['fpna_debt:view'],
    operations: [
      'rc4ListLookups',
      'rc4ListFacilities',
      'rc4CreateFacility',
      'rc4GetFacility',
      'rc4ActFacility',
      'rc4CreateDebtEvent',
      'rc4ListDebtEvents',
      'rc4ActDebtEvent',
    ],
  },
  {
    id: 'schedules',
    code: 'S14',
    title: 'Debt schedule',
    path: 'schedules',
    group: 'Loans and financing',
    needs: ['fpna_debt:view'],
    operations: [
      'rc4GetFacility',
      'rc4SimulateDebt',
      'rc4GetSchedule',
      'rc4ListDebtEvents',
      'rc4GetDebtEvent',
    ],
  },
  {
    id: 'fundtransfers',
    code: 'S26',
    title: 'Fund transfers',
    path: 'fund-transfers',
    group: 'Bank and transfers',
    needs: ['fpna_fundtransfer:view'],
    operations: [
      'rc42ListTransfers',
      'rc42PreviewTransfer',
      'rc42CreateTransfer',
      'rc42GetTransfer',
      'rc42ActTransfer',
      'rc42RecordTransfer',
      'rc42ReconcileTransfer',
      'rc42ReverseTransfer',
      'rc42TransferHistory',
    ],
  },
  {
    id: 'matching',
    code: 'S15',
    title: 'Bank reconciliation',
    path: 'matching',
    group: 'Bank and transfers',
    needs: ['fpna_bank:view'],
    operations: [
      'rc4ListCash',
      'rc4GetCash',
      'rc4ListBankRows',
      'rc4ProposeMatch',
      'rc4ListMatches',
      'rc4ActMatch',
      'rc4ListChecks',
      'rc4GetMatch',
      'rc4ListExceptions',
      'rc4ActException',
    ],
  },
  {
    id: 'reconciliation',
    code: 'S16',
    title: 'Budget reconciliation',
    path: 'reconciliation',
    group: 'Period closure and reports',
    needs: ['fpna_reconcile:view'],
    operations: ['rc4ListChecks', 'rc4ListExceptions', 'rc4ActException'],
  },
  {
    id: 'forecast',
    code: 'S17',
    title: 'Rolling cash flow',
    path: 'forecast',
    group: 'Cash flow and forecasts',
    needs: ['fpna_forecast:view'],
    operations: [
      'rc4ListChecks',
      'rc4RunForecast',
      'rc4GetJob',
      'rc4ListForecasts',
      'rc4GetForecast',
      'rc4ListEntries',
      'rc4ListExceptions',
      'rc4ActException',
    ],
  },
  {
    id: 'consolidated',
    code: 'S17b',
    title: 'Consolidated forecast',
    path: 'consolidated',
    group: 'Cash flow and forecasts',
    needs: ['fpna_access:organization'],
    requires: ['fpna_forecast:view', 'fpna_cash:view'],
    operations: [
      'rc4RunForecast',
      'rc4GetJob',
      'rc4ListForecasts',
      'rc4GetForecast',
      'rc4ListEntries',
      'rc4ListUtilization',
      'rc4ListLookups',
    ],
  },
  {
    id: 'scenarios',
    code: 'S18',
    title: 'Scenarios',
    path: 'scenarios',
    group: 'Cash flow and forecasts',
    needs: ['fpna_forecast:view'],
    operations: [
      'rc4CreateScenario',
      'rc4ListScenarios',
      'rc4RunForecast',
      'rc4GetJob',
      'rc4ListForecasts',
      'rc4GetForecast',
      'rc4ListEntries',
    ],
  },
  {
    id: 'insights',
    code: 'S19',
    title: 'Financial insights',
    path: 'insights',
    group: 'Approvals and insights',
    needs: ['fpna_insight:view'],
    operations: [
      'rc4PreviewAdjustment',
      'rc4CreateAdjustment',
      'rc4Analyse',
      'rc4ListInsights',
      'rc4GetInsight',
      'rc4ReviewInsight',
    ],
  },
  {
    id: 'approvals',
    code: 'S20',
    title: 'Financial approvals',
    path: 'approvals',
    group: 'Approvals and insights',
    needs: ['fpna_approval:view'],
    operations: [
      'rc4ActBudget',
      'rc4GetAdjustment',
      'rc4ActAdjustment',
      'rc4ActRevenuePlan',
      'rc4ActFacility',
      'rc4ActDebtEvent',
      'rc4ActMatch',
      'rc4ActClosure',
      'rc4ListApprovals',
      'rc4ListAudit',
      'rc4GetRevenuePlan',
      'rc4GetMatch',
      'rc4GetDebtEvent',
      'rc4GetClosure',
    ],
  },
  {
    id: 'close',
    code: 'S21',
    title: 'Month close',
    path: 'close',
    group: 'Period closure and reports',
    needs: ['fpna_close:view'],
    operations: [
      'rc4ListChecks',
      'rc4ListClosures',
      'rc4PrepareClose',
      'rc4ActClosure',
      'rc4GetClosure',
      'rc4ListExceptions',
      'rc4ActException',
      'rc4RequestReopen',
    ],
  },
  {
    id: 'reports',
    code: 'S22',
    title: 'Audit and reports',
    path: 'reports',
    group: 'Period closure and reports',
    needs: ['fpna_audit:view', 'fpna_report:export'],
    operations: ['rc4ListChecks', 'rc4ListAudit', 'rc4CreateExport'],
  },
  {
    id: 'lenders',
    code: 'S24',
    title: 'Lenders',
    path: 'lenders',
    group: 'Loans and financing',
    needs: ['fpna_setup:view'],
    operations: ['rc41ListLenders', 'rc41CreateLender', 'rc41UpdateLender'],
  },
  {
    id: 'sources',
    code: 'S25',
    title: 'Financial sources',
    path: 'sources',
    group: 'Configuration and access',
    needs: ['fpna_setup:view'],
    operations: [
      'rc41ListSources',
      'rc41ListMappings',
      'rc41CreateMapping',
      'rc41UpdateMapping',
      'rc41DeleteMapping',
    ],
  },
  {
    id: 'departmentaccess',
    code: 'S27',
    title: 'Department financial access',
    path: 'department-access',
    group: 'Configuration and access',
    needs: ['fpna_setup:view'],
    operations: [
      'rc43MyScope',
      'rc43ListDepartmentScopes',
      'rc43CreateDepartmentScope',
      'rc43DeleteDepartmentScope',
      'rc432ListAccessImpact',
    ],
  },
  {
    id: 'forecasthistory',
    code: 'S28',
    title: 'Forecast history',
    path: 'forecast-history',
    group: 'Cash flow and forecasts',
    needs: ['fpna_forecast:view'],
    operations: [
      'rc43ListForecastVersions',
      'rc43GetForecastVersion',
      'rc43RecalculateForecast',
      'rc43CompareForecasts',
    ],
  },
  {
    id: 'approvalpolicies',
    code: 'S29',
    title: 'Approval policies',
    path: 'approval-policies',
    group: 'Configuration and access',
    // Approval policies need fpna_policy:view; the budget policies and the automation runs on this screen open to any of
    // their own grants (x-permission-any), so a policy preparer or a budget approver reaches them without it.
    // RC4 final.2: the automation runs live here too, so a holder of an automation key reaches them without any policy grant.
    needs: [
      'fpna_policy:view',
      'fpna_policy:manage',
      'fpna_budget:view',
      'fpna_budget:act',
      'fpna_automation:view',
      'fpna_automation:run',
      'fpna_automation:manage',
    ],
    operations: [
      'rc432ListApprovalPolicies',
      'rc432GetApprovalPolicy',
      'rc432CreateApprovalPolicy',
      'rc432UpdateApprovalPolicy',
      'rc432ValidateApprovalPolicy',
      'rc432SimulateApproval',
      'rc432ActApprovalPolicy',
      'rc432ListApprovalPolicyVersions',
      'rc432ListBudgetPolicies',
      'rc432GetBudgetPolicy',
      'rc432CreateBudgetPolicy',
      'rc432UpdateBudgetPolicy',
      'rc432ActBudgetPolicy',
      'rc432ListAutomationRuns',
      'rc432RunAutomation',
    ],
  },
] as const

export const GROUPS: readonly Group[] = [
  'Financial overview',
  'Budgets',
  'Collections and payments',
  'Cash flow and forecasts',
  'Loans and financing',
  'Bank and transfers',
  'Approvals and insights',
  'Period closure and reports',
  'Configuration and access',
]
export const BASE = '/crm/finance/fpna'
export const route = (id: string): string =>
  `${BASE}/${SCREENS.find((s) => s.id === id)?.path ?? id}`
