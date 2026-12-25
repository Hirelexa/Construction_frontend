import { call, type CallArgs } from './transport'
import type * as A from './additions'
import type * as T from './rc2.generated'
import type * as S from './rc3.generated'
import type * as R31 from './rc3_1.generated'
import type * as R4 from './rc4.generated'
import type * as R41 from './rc4_1.generated'
import type * as R42 from './rc4_2.generated'
import type * as R43 from './rc4_3.generated'
import type * as R431 from './rc4_3_1.generated'
import type * as R432 from './rc4_3_2.generated'
import type * as RF from './rc4_final.generated'
import type * as RF1 from './rc4_final_1.generated'
import type * as RF2 from './rc4_final_2.generated'
import type { PlanningOperationId } from './operations'

/**
 * Typed adapters for the 68 RC2 operations. Each takes the project ID first. Mutations take an
 * explicit idempotency key (one per command intent, reused on identical retries).
 * Every call is gated: an operation not yet verified rejects with PendingCapabilityError.
 */
type Common = Pick<CallArgs, 'signal'>
const today = (): string => new Date().toISOString().slice(0, 10)
type Page = { cursor?: string | null; limit?: number }
type Q<K extends string> = Page & { [P in K]?: string | number | boolean | null }
const get = <R>(
  id: PlanningOperationId,
  p: string,
  path?: Record<string, string>,
  query?: CallArgs['query'],
  c?: Common,
) => call<R>(id, { projectId: p, path, query, ...c })
const send = <R>(
  id: PlanningOperationId,
  p: string,
  key: string,
  body: unknown,
  path?: Record<string, string>,
  c?: Common,
) => call<R>(id, { projectId: p, path, body, idempotencyKey: key, ...c })

export const salesPlans = {
  list: (p: string, q: Q<'date_from' | 'date_to' | 'status' | 'scenario_id'> = {}, c?: Common) =>
    get<T.PlanPage>('listSalesPlans', p, undefined, q, c),
  create: (p: string, key: string, b: T.PlanDraft) => send<T.Plan>('createSalesPlan', p, key, b),
  get: (p: string, plan_id: string, c?: Common) =>
    get<T.Plan>('getSalesPlan', p, { plan_id }, undefined, c),
  update: (p: string, key: string, plan_id: string, b: T.PlanUpdate) =>
    send<T.Plan>('updateSalesPlan', p, key, b, { plan_id }),
  act: (p: string, key: string, plan_id: string, b: T.PlanAction) =>
    send<T.Plan>('actSalesPlan', p, key, b, { plan_id }),
  preview: (p: string, key: string, b: T.PlanDraft, c?: Common) =>
    send<T.PlanPreview>('previewSalesPlan', p, key, b, undefined, c),
  performance: (
    p: string,
    plan_id: string,
    q: Q<'tower_id' | 'month' | 'assignee_id' | 'channel_id'> = {},
    c?: Common,
  ) => get<T.PerformancePage>('salesPerformance', p, { plan_id }, q, c),
}
export const marketingPlans = {
  list: (p: string, q: Q<'sales_plan_id' | 'month' | 'status'> = {}, c?: Common) =>
    get<T.MarketingPlanPage>('listMarketingPlans', p, undefined, q, c),
  create: (p: string, key: string, b: T.MarketingDraft) =>
    send<T.MarketingPlan>('createMarketingPlan', p, key, b),
  get: (p: string, id: string, c?: Common) =>
    get<T.MarketingPlan>('getMarketingPlan', p, { id }, undefined, c),
  update: (p: string, key: string, id: string, b: T.MarketingUpdate) =>
    send<T.MarketingPlan>('updateMarketingPlan', p, key, b, { id }),
  act: (p: string, key: string, id: string, b: T.PlanAction) =>
    send<T.MarketingPlan>('actMarketingPlan', p, key, b, { id }),
  preview: (p: string, key: string, b: T.MarketingDraft, c?: Common) =>
    send<T.MarketingPlan>('previewMarketing', p, key, b, undefined, c),
  performance: (
    p: string,
    id: string,
    q: Q<'date_from' | 'date_to' | 'channel_id'> = {},
    c?: Common,
  ) => get<T.MarketingResultPage>('marketingPerformance', p, { id }, q, c),
}
export const paymentRules = {
  list: (p: string, q: Q<'payment_plan_id'> = {}, c?: Common) =>
    get<T.MappingPage>('listPaymentRules', p, undefined, q, c),
  create: (p: string, key: string, b: T.MappingDraft) =>
    send<T.Mapping>('createPaymentRule', p, key, b),
  get: (p: string, id: string, c?: Common) =>
    get<T.Mapping>('getPaymentRule', p, { id }, undefined, c),
  update: (p: string, key: string, id: string, b: T.MappingUpdate) =>
    send<T.Mapping>('updatePaymentRule', p, key, b, { id }),
  planVersion: (p: string, plan_id: string, c?: Common) =>
    get<T.PaymentPlanVersion>('getPaymentPlanVersion', p, { plan_id }, undefined, c),
}
export const billing = {
  list: (p: string, q: Q<'status'> = {}, c?: Common) =>
    get<A.BillingBatchPage>('listBillingBatches', p, undefined, q, c),
  preview: (p: string, key: string, b: T.BillingInput, c?: Common) =>
    send<T.BillingPreview>('previewBilling', p, key, b, undefined, c),
  create: (p: string, key: string, b: T.BatchCreate) =>
    send<T.BillingBatch>('createBillingBatch', p, key, b),
  get: (p: string, id: string, c?: Common) =>
    get<T.BillingBatch>('getBillingBatch', p, { id }, undefined, c),
  act: (p: string, key: string, id: string, b: T.BillingAction) =>
    send<T.BillingBatch>('actBilling', p, key, b, { id }),
}
export const submissions = {
  list: (p: string, q: Q<'booking_id' | 'payment_id'> = {}, c?: Common) =>
    get<T.SubmissionPage>('listPaymentSubmissions', p, undefined, q, c),
  create: (p: string, key: string, b: T.SubmissionCreate) =>
    send<T.Submission>('createPaymentSubmission', p, key, b),
  get: (p: string, id: string, c?: Common) =>
    get<T.Submission>('getPaymentSubmission', p, { id }, undefined, c),
  act: (p: string, key: string, id: string, b: T.SubmissionAction) =>
    send<T.Submission>('actPaymentSubmission', p, key, b, { id }),
  evidence: (p: string, id: string, c?: Common) =>
    call<Blob>('getEvidence', { projectId: p, path: { id }, responseAs: 'blob', ...c }),
}
export const receivables = {
  /** `as_of` is required by the server; it defaults to today. */
  position: (p: string, booking_id: string, as_of: string = today(), c?: Common) =>
    get<T.Position>('financialPosition', p, { booking_id }, { as_of }, c),
  statement: (p: string, booking_id: string, as_of: string = today(), c?: Common) =>
    get<T.Position>('getStatement', p, { booking_id }, { as_of }, c),
  ageing: (
    p: string,
    q: Q<'bucket' | 'tower_id' | 'booking_id' | 'collector_id' | 'disputed'> & {
      as_of?: string
    } = {},
    c?: Common,
  ) => get<T.ReceivablePage>('ageing', p, undefined, { ...q, as_of: q.as_of ?? today() }, c),
}
export const followups = {
  list: (p: string, q: Q<'invoice_id' | 'owner_id'> = {}, c?: Common) =>
    get<T.FollowupPage>('listFollowups', p, undefined, q, c),
  create: (p: string, key: string, b: T.FollowupCreate) =>
    send<T.Followup>('createFollowup', p, key, b),
  get: (p: string, id: string, c?: Common) =>
    get<T.Followup>('getFollowup', p, { id }, undefined, c),
  act: (p: string, key: string, id: string, b: T.FollowupAction) =>
    send<T.Followup>('actFollowup', p, key, b, { id }),
}
export const loans = {
  list: (p: string, q: Q<'booking_id'> = {}, c?: Common) =>
    get<T.LoanPage>('listLoans', p, undefined, q, c),
  create: (p: string, key: string, b: T.LoanCreate) => send<T.Loan>('createLoan', p, key, b),
  get: (p: string, id: string, c?: Common) => get<T.Loan>('getLoan', p, { id }, undefined, c),
  act: (p: string, key: string, id: string, b: T.LoanAction) =>
    send<T.Loan>('actLoan', p, key, b, { id }),
  requestDisbursement: (p: string, key: string, id: string, b: T.DisbursementCreate) =>
    send<T.Disbursement>('createDisbursement', p, key, b, { id }),
}
export const refunds = {
  list: (p: string, q: Q<'payment_id'> = {}, c?: Common) =>
    get<T.RefundPage>('listRefunds', p, undefined, q, c),
  create: (p: string, key: string, b: T.RefundCreate) => send<T.Refund>('createRefund', p, key, b),
  get: (p: string, id: string, c?: Common) => get<T.Refund>('getRefund', p, { id }, undefined, c),
  act: (p: string, key: string, id: string, b: T.RefundAction) =>
    send<T.Refund>('actRefund', p, key, b, { id }),
}
/** RC4.3: department limits and what the signed-in person is limited to. */
export const departmentScope = {
  /** RC4 final: also lists the person's department assignments with their coverage. */
  me: (p: string, c?: Common) => get<RF.Rc43MyScope>('rc43MyScope', p, undefined, undefined, c),
  list: (p: string, q: Q<'user_id'> = {}, c?: Common) =>
    get<R43.Rc43ScopePage>('rc43ListDepartmentScopes', p, undefined, q, c),
  create: (p: string, key: string, b: R43.Rc43ScopeInput) =>
    send<R43.Rc43Scope>('rc43CreateDepartmentScope', p, key, b),
  remove: (p: string, key: string, id: string) =>
    send<R43.Rc43Scope>('rc43DeleteDepartmentScope', p, key, undefined, { id }),
  /** RC4.3.1: one person's access on this project as the server applies it. */
  effective: (p: string, user_id: string, c?: Common) =>
    get<R431.Rc431Access>('rc431GetEffectiveAccess', p, undefined, { user_id }, c),
  /** RC4.3.1: who granted or revoked what, newest first. */
  changes: (p: string, q: { user_id?: string; limit?: number } = {}, c?: Common) =>
    get<R431.Rc431ChangePage>('rc431ListAccessChanges', p, undefined, q, c),
}
/** RC4 final (D-11): per role, who keeps all departments and who is limited to assignments. Role names and counts only. */
export const accessImpact = {
  list: (
    p: string,
    q: { role_id?: string; affected_only?: boolean; limit?: number; offset?: number } = {},
    c?: Common,
  ) => get<RF.Rc432AccessImpactPage>('rc432ListAccessImpact', p, undefined, q, c),
}

/** RC4.3: the history of forecast snapshots, how each was made, recalculation and comparison. */
export const forecastVersions = {
  list: (
    p: string,
    q: { kind?: 'planning' | 'collections'; cursor?: string; limit?: number } = {},
    c?: Common,
  ) => get<RF2.Rc43VersionPage>('rc43ListForecastVersions', p, undefined, q, c),
  get: (p: string, id: string, c?: Common) =>
    get<RF2.Rc43Version>('rc43GetForecastVersion', p, { id }, undefined, c),
  recalculate: (p: string, key: string, id: string) =>
    send<R43.Rc43Recalculation>('rc43RecalculateForecast', p, key, undefined, { id }),
  compare: (p: string, left: string, right: string, c?: Common) =>
    get<RF2.Rc43Comparison>('rc43CompareForecasts', p, undefined, { left, right }, c),
}

type Cur = { cursor?: string; limit?: number }
/**
 * RC4.3.2 (PROPOSED contract; the operations answer 404 until the backend serves them, which the screens show as "not available").
 * Approval policies, access requests and the employee register, collections with original dates, classified cash, the export
 * register, retain and surrender, budget policies and recommendations, annual reconciliation and the automation runs.
 */
export const approvalPolicies = {
  list: (p: string, q: { transaction_type?: string; status?: string } & Cur = {}, c?: Common) =>
    get<R432.Rc432PolicyPage>('rc432ListApprovalPolicies', p, undefined, q, c),
  get: (p: string, id: string, c?: Common) =>
    get<R432.Rc432Policy>('rc432GetApprovalPolicy', p, { id }, undefined, c),
  create: (p: string, key: string, b: R432.Rc432PolicyInput) =>
    send<R432.Rc432Policy>('rc432CreateApprovalPolicy', p, key, b),
  update: (p: string, key: string, id: string, b: R432.Rc432PolicyInput) =>
    send<R432.Rc432Policy>('rc432UpdateApprovalPolicy', p, key, b, { id }),
  validate: (p: string, key: string, b: R432.Rc432PolicyInput) =>
    send<R432.Rc432Validation>('rc432ValidateApprovalPolicy', p, key, b),
  simulate: (p: string, key: string, b: R432.Rc432SimulationInput) =>
    send<R432.Rc432Simulation>('rc432SimulateApproval', p, key, b),
  act: (p: string, key: string, id: string, b: R432.Rc432PolicyAction) =>
    send<R432.Rc432Policy>('rc432ActApprovalPolicy', p, key, b, { id }),
  versions: (p: string, id: string, q: Cur = {}, c?: Common) =>
    get<R432.Rc432PolicyPage>('rc432ListApprovalPolicyVersions', p, { id }, q, c),
}
export const accessDirectory = {
  people: (
    p: string,
    q: { search?: string; department_id?: string; user_id?: string } & Cur = {},
    c?: Common,
  ) => get<R432.Rc432PersonPage>('rc432SearchPeople', p, undefined, q, c),
  requests: (p: string, q: { status?: string; user_id?: string } & Cur = {}, c?: Common) =>
    get<R432.Rc432AccessRequestPage>('rc432ListAccessRequests', p, undefined, q, c),
  request: (p: string, key: string, b: R432.Rc432AccessRequestInput) =>
    send<R432.Rc432AccessRequest>('rc432RequestAccess', p, key, b),
  decide: (p: string, key: string, id: string, b: R432.Rc432AccessDecision) =>
    send<R432.Rc432AccessRequest>('rc432DecideAccessRequest', p, key, b, { id }),
}
export const collections432 = {
  list: (
    p: string,
    q: { as_of?: string; status?: string; scope?: string } & Cur = {},
    c?: Common,
  ) => get<R432.Rc432CollectionPage>('rc432ListCollections', p, undefined, q, c),
}
export const classifiedCash = {
  list: (
    p: string,
    q: {
      start?: string
      end?: string
      scope?: string
      direction?: string
      classification?: string
      include_internal?: boolean
    } & Cur = {},
    c?: Common,
  ) => get<R432.Rc432ClassifiedCashPage>('rc432ListClassifiedCash', p, undefined, q, c),
}
export const exportRegister = {
  list: (p: string, q: { status?: string } & Cur = {}, c?: Common) =>
    get<RF2.Rc432ExportPage>('rc432ListExports', p, undefined, q, c),
}
export const unusedActions = {
  preview: (p: string, key: string, b: R432.Rc432UnusedInput) =>
    send<RF1.Rc432UnusedPreview>('rc432PreviewUnusedAction', p, key, b),
  /** A retain is a record, not a movement: it has no adjustment to approve. */
  retain: (p: string, key: string, b: R432.Rc432UnusedInput) =>
    send<R432.Rc432LedgerEntry>('rc432RetainUnused', p, key, b),
}
export const budgetPool = {
  get: (p: string, q: Cur = {}, c?: Common) =>
    get<R432.Rc432BudgetPool>('rc432GetBudgetPool', p, undefined, q, c),
  releasePreview: (p: string, key: string, b: R432.Rc432PoolReleaseInput) =>
    send<RF1.Rc432UnusedPreview>('rc432PreviewPoolRelease', p, key, b),
}
export const carryExtensions = {
  request: (p: string, key: string, balance_id: string, b: R432.Rc432ExtensionRequest) =>
    send<R432.Rc432CarryExtension>('rc432RequestCarryExtension', p, key, b, { balance_id }),
  decide: (p: string, key: string, extension_id: string, b: R432.Rc432ExtensionDecision) =>
    send<R432.Rc432CarryExtension>('rc432DecideCarryExtension', p, key, b, { extension_id }),
}
export const policyApprovers = {
  list: (
    p: string,
    q: { transaction_type: string; kind?: string; search?: string } & Cur,
    c?: Common,
  ) => get<R432.Rc432ApproverPage>('rc432ListPolicyApprovers', p, undefined, q, c),
}
export const releaseRules = {
  list: (p: string, q: Cur = {}, c?: Common) =>
    get<RF2.Rc432ReleaseRulePage>('rc432ListReleaseRules', p, undefined, q, c),
  set: (p: string, key: string, id: string, b: R432.Rc432ReleaseConditionInput) =>
    send<RF2.Rc432ReleaseRule>('rc432SetReleaseCondition', p, key, b, { id }),
}
export const budgetPolicies = {
  list: (p: string, q: { status?: string } & Cur = {}, c?: Common) =>
    get<RF2.Rc432BudgetPolicyPage>('rc432ListBudgetPolicies', p, undefined, q, c),
  /** RC4 final. */
  get: (p: string, id: string, c?: Common) =>
    get<RF2.Rc432BudgetPolicy>('rc432GetBudgetPolicy', p, { id }, undefined, c),
  create: (p: string, key: string, b: R432.Rc432BudgetPolicyInput) =>
    send<R432.Rc432BudgetPolicy>('rc432CreateBudgetPolicy', p, key, b),
  update: (p: string, key: string, id: string, b: R432.Rc432BudgetPolicyInput) =>
    send<R432.Rc432BudgetPolicy>('rc432UpdateBudgetPolicy', p, key, b, { id }),
  act: (p: string, key: string, id: string, b: R432.Rc432PolicyAction) =>
    send<R432.Rc432BudgetPolicy>('rc432ActBudgetPolicy', p, key, b, { id }),
}
export const recommendations = {
  list: (p: string, q: { status?: string; month?: string } & Cur = {}, c?: Common) =>
    get<R432.Rc432RecommendationPage>('rc432ListBudgetRecommendations', p, undefined, q, c),
  act: (p: string, key: string, id: string, b: R432.Rc432RecommendationAction) =>
    send<R432.Rc432Recommendation>('rc432ActBudgetRecommendation', p, key, b, { id }),
}
export const carryBalances = {
  list: (p: string, q: { status?: string; month?: string } & Cur = {}, c?: Common) =>
    get<R432.Rc432CarryBalancePage>('rc432ListCarryBalances', p, undefined, q, c),
}
export const annualReconciliation = {
  get: (p: string, id: string, c?: Common) =>
    get<R432.Rc432Reconciliation>('rc432GetAnnualReconciliation', p, { id }, undefined, c),
}
export const automation = {
  runs: (p: string, q: { rule?: string } & Cur = {}, c?: Common) =>
    get<RF2.Rc432AutomationRunPage>('rc432ListAutomationRuns', p, undefined, q, c),
  run: (p: string, key: string, b: R432.Rc432AutomationInput) =>
    send<RF2.Rc432AutomationRunPage>('rc432RunAutomation', p, key, b),
}

export const forecasts = {
  /** Forecast against what was actually received, month by month (RC4.2). */
  compare: (p: string, forecast_id: string, c?: Common) =>
    get<R42.Rc42Comparison>('rc42CompareForecast', p, undefined, { forecast_id }, c),
  scenarios: {
    list: (p: string, q: Q<'sales_plan_id'> = {}, c?: Common) =>
      get<T.ScenarioPage>('listScenarios', p, undefined, q, c),
    create: (p: string, key: string, b: T.ScenarioDraft) =>
      send<T.Scenario>('createScenario', p, key, b),
    get: (p: string, id: string, c?: Common) =>
      get<T.Scenario>('getScenario', p, { id }, undefined, c),
    update: (p: string, key: string, id: string, b: T.ScenarioUpdate) =>
      send<T.Scenario>('updateScenario', p, key, b, { id }),
    compare: (p: string, key: string, b: T.ComparisonInput, c?: Common) =>
      send<T.Comparison>('compareScenarios', p, key, b, undefined, c),
  },
  recalculate: (p: string, key: string, b: T.Recalculate) =>
    send<T.JobAccepted>('recalculate', p, key, b),
  job: (p: string, job_id: string, c?: Common) =>
    get<T.Job>('getForecastJob', p, { job_id }, undefined, c),
  get: (p: string, id: string, c?: Common) =>
    get<T.Forecast>('getForecast', p, { id }, undefined, c),
  entries: (
    p: string,
    id: string,
    q: Q<'period' | 'stage' | 'source_type' | 'source_id' | 'direction'> = {},
    c?: Common,
  ) => get<T.EntryPage>('listForecastEntries', p, { id }, q, c),
  collections: (
    p: string,
    q: Q<'tower_id' | 'booking_id' | 'stage' | 'cohort'> & { forecast_id: string },
    c?: Common,
  ) => get<T.EntryPage>('collections', p, undefined, q, c),
  funding: (p: string, forecast_id: string, c?: Common) =>
    get<T.Funding>('funding', p, undefined, { forecast_id }, c),
  health: (p: string, forecast_id: string, c?: Common) =>
    get<T.Health>('financialHealth', p, undefined, { forecast_id }, c),
}
export const planning = {
  access: (p: string, c?: Common) => get<T.Access>('getPlanningAccess', p, undefined, undefined, c),
  configuration: (p: string, c?: Common) =>
    get<T.Configuration>('getPlanningConfiguration', p, undefined, undefined, c),
  updateConfiguration: (p: string, key: string, b: T.ConfigurationUpdate) =>
    send<T.Configuration>('updatePlanningConfiguration', p, key, b),
  approvals: (p: string, q: Q<'source_id'> = {}, c?: Common) =>
    get<T.ApprovalPage>('listPlanningApprovals', p, undefined, q, c),
  audit: (p: string, q: Q<never> & { source_id: string }, c?: Common) =>
    get<T.AuditPage>('listPlanningAudit', p, undefined, q, c),
  exceptions: (p: string, q: Q<'owner_id'> = {}, c?: Common) =>
    get<T.ExceptionItemPage>('listExceptions', p, undefined, q, c),
  actException: (p: string, key: string, id: string, b: T.ExceptionAction) =>
    send<T.ExceptionItem>('actException', p, key, b, { id }),
  previewImport: (p: string, key: string, b: T.ImportInput, c?: Common) =>
    send<T.ImportPreview>('previewImport', p, key, b, undefined, c),
  confirmImport: (p: string, key: string, b: T.BatchCreate) =>
    send<T.ImportResult>('confirmImport', p, key, b),
  createExport: (p: string, key: string, b: T.ExportInput) =>
    send<T.Document>('createExport', p, key, b),
  /** Multipart: FormData with `purpose` and `file`; never set Content-Type by hand. */
  upload: (p: string, key: string, purpose: string, file: File) => {
    const form = new FormData()
    form.append('purpose', purpose)
    form.append('file', file)
    return send<T.Document>('uploadPlanningFile', p, key, form)
  },
  download: (p: string, document_id: string, c?: Common) =>
    call<Blob>('downloadPlanningFile', {
      projectId: p,
      path: { document_id },
      responseAs: 'blob',
      ...c,
    }),
}

/** Supplement 1 (additive to RC2): certificates, adjustments, cash reconciliation, lookups. */
export const certificates = {
  list: (p: string, q: Q<never> = {}, c?: Common) =>
    get<S.CertificatePage>('listCertificates', p, undefined, q, c),
  preview: (p: string, key: string, b: S.CertificateDraft, c?: Common) =>
    send<S.CertificateImpact>('previewCertificate', p, key, b, undefined, c),
  create: (p: string, key: string, b: S.CertificateDraft) =>
    send<S.Certificate>('createCertificate', p, key, b),
  get: (p: string, id: string, c?: Common) =>
    get<S.Certificate>('getCertificate', p, { id }, undefined, c),
  act: (p: string, key: string, id: string, b: S.CertificateAction) =>
    send<S.Certificate>('actCertificate', p, key, b, { id }),
  impact: (p: string, id: string, c?: Common) =>
    get<S.CertificateImpact>('certificateImpact', p, { id }, undefined, c),
}
export const adjustments = {
  list: (p: string, q: Q<'status'> = {}, c?: Common) =>
    get<S.AdjustmentPage>('listAdjustments', p, undefined, q, c),
  act: (p: string, key: string, id: string, b: S.AdjustmentAction) =>
    send<S.Adjustment>('actAdjustment', p, key, b, { id }),
}
export const cashReconciliation = (
  p: string,
  q: { date_from: string; date_to: string; opening_source_id?: string },
  c?: Common,
) => get<S.CashReconciliation>('cashReconciliation', p, undefined, q, c)
export const planningLookups = {
  users: (p: string, q: Q<'q'> = {}, c?: Common) =>
    get<S.LookupPage>('lookupPlanningUsers', p, undefined, q, c),
  permissionCatalogue: (p: string, c?: Common) =>
    get<S.PermissionCatalogue>('planningPermissionCatalogue', p, undefined, undefined, c),
}

/** RC3 gap operations (backend 2026-12-21): plan allocations, exclusions, revisions, dispute documents… */
export const planExtras = {
  allocations: (p: string, plan_id: string, c?: Common) =>
    get<S.PlanAllocations>('getPlanAllocations', p, { plan_id }, undefined, c),
  setAllocations: (p: string, key: string, plan_id: string, b: S.AllocationSet) =>
    send<S.PlanAllocations>('setPlanAllocations', p, key, b, { plan_id }),
  exclusions: (p: string, plan_id: string, c?: Common) =>
    get<S.PlanExclusions>('getPlanExclusions', p, { plan_id }, undefined, c),
  setExclusions: (p: string, key: string, plan_id: string, b: S.ExclusionSet) =>
    send<S.PlanExclusions>('setPlanExclusions', p, key, b, { plan_id }),
  revisions: (p: string, plan_id: string, q: Q<never> = {}, c?: Common) =>
    get<S.RevisionHistory>('listPlanRevisions', p, { plan_id }, q, c),
}
export const latestForecast = (p: string, scenario_id?: string, c?: Common) =>
  get<T.Forecast>('getLatestForecast', p, undefined, { scenario_id }, c)
export const refundLinks = {
  list: (p: string, q: Q<'refund_id' | 'booking_id' | 'payment_id'> = {}, c?: Common) =>
    get<S.RefundLinkPage>('listRefundLinks', p, undefined, q, c),
}
export const disputeDocuments = {
  list: (p: string, followup_id: string, c?: Common) =>
    get<S.DisputeDocumentPage>('listDisputeDocuments', p, { followup_id }, undefined, c),
  upload: (p: string, key: string, followup_id: string, file: File) => {
    const form = new FormData()
    form.append('file', file)
    return send<S.DisputeDocument>('uploadDisputeDocument', p, key, form, { followup_id })
  },
}

/**
 * RC3.1 (outflows): what the forecast reads from the ERP, its runs and its settings. The organization-wide
 * consolidated forecast (getConsolidatedForecast) is not project-scoped and has no screen yet.
 */
export const outflows = {
  summary: (p: string, id: string, c?: Common) =>
    get<R31.OutflowSummary>('getOutflowSummary', p, { id }, undefined, c),
  entries: (
    p: string,
    id: string,
    q: Q<'source_type' | 'source_id' | 'category' | 'basis'> = {},
    c?: Common,
  ) => get<R31.OutflowEntryPage>('listOutflowEntries', p, { id }, q, c),
  runs: (p: string, q: Q<'scenario_id'> = {}, c?: Common) =>
    get<R31.ForecastRunPage>('listForecastRuns', p, undefined, q, c),
  settings: (p: string, c?: Common) =>
    get<R31.ForecastSettingsOut>('getForecastSettings', p, undefined, undefined, c),
  updateSettings: (p: string, key: string, b: R31.ForecastSettingsPatch) =>
    send<R31.ForecastSettingsOut>('updateForecastSettings', p, key, b),
}

/**
 * RC4 (FP&A and treasury). One typed method per operation of Bonsai_RC4_OpenAPI.json (sha256 9113bc79…).
 * Every call is gated: an operation the backend has not been verified to serve rejects with
 * PendingCapabilityError before any network I/O.
 */
type Page4 = Q<'cursor' | 'limit'>
export const fpna = {
  /** Department limits (RC4.3). */
  scope: departmentScope,
  accessImpact,
  /** Forecast snapshot history (RC4.3). */
  versions: forecastVersions,
  policies: approvalPolicies,
  directory: accessDirectory,
  collections: collections432,
  classified: classifiedCash,
  exportRegister,
  unused: unusedActions,
  budgetPolicies,
  recommendations,
  reconciliation: annualReconciliation,
  carryBalances,
  budgetPool,
  carryExtensions,
  policyApprovers,
  releaseRules,
  automation,
  context: (p: string, c?: Common) =>
    get<R4.Rc4Context>('rc4GetContext', p, undefined, undefined, c),
  lookups: (p: string, q: { kind: string; search?: string } & Page4, c?: Common) =>
    get<R4.Rc4OptionPage>('rc4ListLookups', p, undefined, q, c),
  overview: (
    p: string,
    q: { start: string; end: string; scope: string; as_of: string } & Q<
      'department_id' | 'cost_center_id' | 'category_id' | 'campaign_id'
    >,
    c?: Common,
  ) => get<R4.Rc4Overview>('rc4GetOverview', p, undefined, q, c),
  budgets: {
    list: (p: string, q: { fiscal_start: string } & Q<'status'>, c?: Common) =>
      get<R4.Rc4PlanPage>('rc4ListBudgets', p, undefined, q, c),
    preview: (p: string, key: string, b: R4.Rc4PlanInput, c?: Common) =>
      send<R4.Rc4Preview>('rc4PreviewBudget', p, key, b, undefined, c),
    create: (p: string, key: string, b: R4.Rc4Create) =>
      send<R4.Rc4Plan>('rc4CreateBudget', p, key, b),
    get: (p: string, id: string, c?: Common) =>
      get<R4.Rc4Plan>('rc4GetBudget', p, { id }, undefined, c),
    revise: (p: string, key: string, id: string, b: R4.Rc4Revise) =>
      send<R4.Rc4Plan>('rc4ReviseBudget', p, key, b, { id }),
    versions: (p: string, id: string, q: Page4 = {}, c?: Common) =>
      get<R4.Rc4PlanPage>('rc4ListVersions', p, { id }, q, c),
    act: (p: string, key: string, id: string, b: R4.Rc4Decision) =>
      send<R4.Rc4Plan>('rc4ActBudget', p, key, b, { id }),
  },
  allocations: (
    p: string,
    q: { scope: string; fiscal_start: string; group: string } & Page4,
    c?: Common,
  ) => get<R4.Rc4GroupPage>('rc4ListAllocations', p, undefined, q, c),
  utilization: (
    p: string,
    q: { start: string; end: string; scope: string } & Q<
      'plan_id' | 'department_id' | 'cost_center_id' | 'category_id' | 'campaign_id'
    >,
    c?: Common,
  ) => get<R4.Rc4UsePage>('rc4ListUtilization', p, undefined, q, c),
  adjustments: {
    preview: (p: string, key: string, b: R4.Rc4MoveInput, c?: Common) =>
      send<R4.Rc4MovePreview>('rc4PreviewAdjustment', p, key, b, undefined, c),
    create: (p: string, key: string, b: R4.Rc4MoveCreate) =>
      send<R4.Rc4Move>('rc4CreateAdjustment', p, key, b),
    list: (p: string, q: Q<'plan_id' | 'month' | 'status'> = {}, c?: Common) =>
      get<R4.Rc4MovePage>('rc4ListAdjustments', p, undefined, q, c),
    get: (p: string, id: string, c?: Common) =>
      get<R4.Rc4Move>('rc4GetAdjustment', p, { id }, undefined, c),
    act: (p: string, key: string, id: string, b: R4.Rc4Decision) =>
      send<R4.Rc4Move>('rc4ActAdjustment', p, key, b, { id }),
  },
  revenue: {
    list: (
      p: string,
      q: { start: string; end: string; scope: string } & Q<
        'department_id' | 'cost_center_id' | 'category_id' | 'campaign_id'
      >,
      c?: Common,
    ) => get<R4.Rc4RevenuePage>('rc4ListRevenue', p, undefined, q, c),
    plans: (p: string, q: { fiscal_start: string } & Page4, c?: Common) =>
      get<R4.Rc4RevenuePlanPage>('rc4ListRevenuePlans', p, undefined, q, c),
    createPlan: (p: string, key: string, b: R4.Rc4RevenueInput) =>
      send<R4.Rc4RevenuePlan>('rc4CreateRevenuePlan', p, key, b),
    getPlan: (p: string, id: string, c?: Common) =>
      get<R4.Rc4RevenuePlan>('rc4GetRevenuePlan', p, { id }, undefined, c),
    actPlan: (p: string, key: string, id: string, b: R4.Rc4Decision) =>
      send<R4.Rc4RevenuePlan>('rc4ActRevenuePlan', p, key, b, { id }),
  },
  cash: {
    list: (
      p: string,
      q: { start: string; end: string; scope: string; direction: string } & Q<
        | 'source_module'
        | 'stage'
        | 'department_id'
        | 'cost_center_id'
        | 'category_id'
        | 'campaign_id'
      >,
      c?: Common,
    ) => get<R4.Rc4CashPage>('rc4ListCash', p, undefined, q, c),
    get: (p: string, id: string, c?: Common) =>
      get<R4.Rc4Cash>('rc4GetCash', p, { id }, undefined, c),
  },
  /** RC4.1: lender master, financial sources and their mappings, allocation basis snapshots. */
  setup: {
    lenders: {
      list: (p: string, q: Q<'active'> = {}, c?: Common) =>
        get<R41.Rc41LenderPage>('rc41ListLenders', p, undefined, q, c),
      create: (p: string, key: string, b: R41.Rc41LenderInput) =>
        send<R41.Rc41Lender>('rc41CreateLender', p, key, b),
      update: (p: string, key: string, id: string, b: R41.Rc41LenderPatch) =>
        send<R41.Rc41Lender>('rc41UpdateLender', p, key, b, { id }),
    },
    sources: (p: string, c?: Common) =>
      get<R41.Rc41FinancialSourcePage>('rc41ListSources', p, undefined, undefined, c),
    mappings: {
      list: (p: string, q: Q<'module'> = {}, c?: Common) =>
        get<R42.Rc41MappingPage>('rc41ListMappings', p, undefined, q, c),
      create: (p: string, key: string, b: R42.Rc41MappingInput) =>
        send<R42.Rc41Mapping>('rc41CreateMapping', p, key, b),
      update: (p: string, key: string, id: string, b: R42.Rc41MappingChange) =>
        send<R42.Rc41Mapping>('rc41UpdateMapping', p, key, b, { id }),
      /** The server requires the version being removed, as a query parameter. */
      remove: (p: string, key: string, id: string, expected_version: number) =>
        call<null>('rc41DeleteMapping', {
          projectId: p,
          path: { id },
          query: { expected_version },
          idempotencyKey: key,
        }),
    },
    basis: (p: string, q: { method: string; fiscal_start: string }, c?: Common) =>
      get<R41.Rc41BasisPage>('rc41ListBasisSnapshots', p, undefined, q, c),
    /** Names of people a record of this project names (1 to 100 ids); needs only `fpna_access:view`. */
    people: (p: string, ids: readonly string[], c?: Common) =>
      get<R42.Rc41PersonPage>('rc41ResolvePeople', p, undefined, { ids }, c),
    /** Whether a forecast is stale, and the refresh job that is bringing it up to date. */
    freshness: (p: string, id: string, c?: Common) =>
      get<R42.Rc41Freshness>('rc41GetForecastFreshness', p, { id }, undefined, c),
    cashState: (p: string, id: string, c?: Common) =>
      get<R41.Rc41CashState>('rc41GetCashState', p, { id }, undefined, c),
    uploadEvidence: (p: string, key: string, id: string, file: File) => {
      const form = new FormData()
      form.append('file', file)
      return send<R42.Document>('rc41UploadDebtEvidence', p, key, form, { id })
    },
  },
  /** RC4.2: transfers of funds between two projects of one organization. Nothing here instructs a bank. */
  transfers: {
    list: (p: string, q: Q<'direction' | 'status'> = {}, c?: Common) =>
      get<RF2.Rc42TransferPage>('rc42ListTransfers', p, undefined, q, c),
    get: (p: string, id: string, c?: Common) =>
      get<RF2.Rc42Transfer>('rc42GetTransfer', p, { id }, undefined, c),
    history: (p: string, id: string, c?: Common) =>
      get<R42.Rc42History>('rc42TransferHistory', p, { id }, undefined, c),
    preview: (p: string, key: string, b: R42.Rc42TransferInput, c?: Common) =>
      send<R42.Rc42Preview>('rc42PreviewTransfer', p, key, b, undefined, c),
    create: (p: string, key: string, b: R42.Rc42TransferInput) =>
      send<RF2.Rc42Transfer>('rc42CreateTransfer', p, key, b),
    act: (p: string, key: string, id: string, b: R4.Rc4Decision) =>
      send<RF2.Rc42Transfer>('rc42ActTransfer', p, key, b, { id }),
    record: (p: string, key: string, id: string, b: R42.Rc42Record) =>
      send<RF2.Rc42Transfer>('rc42RecordTransfer', p, key, b, { id }),
    reconcile: (p: string, key: string, id: string, b: R42.Rc42Reconcile) =>
      send<RF2.Rc42Reconciled>('rc42ReconcileTransfer', p, key, b, { id }),
    reverse: (p: string, key: string, id: string, b: R42.Rc42Reverse) =>
      send<RF2.Rc42Transfer>('rc42ReverseTransfer', p, key, b, { id }),
  },
  facilities: {
    list: (p: string, q: Q<'status'> = {}, c?: Common) =>
      get<R4.Rc4FacilityPage>('rc4ListFacilities', p, undefined, q, c),
    create: (p: string, key: string, b: R4.Rc4FacilityInput) =>
      send<R4.Rc4Facility>('rc4CreateFacility', p, key, b),
    get: (p: string, id: string, c?: Common) =>
      get<R4.Rc4Facility>('rc4GetFacility', p, { id }, undefined, c),
    act: (p: string, key: string, id: string, b: R4.Rc4Decision) =>
      send<R4.Rc4Facility>('rc4ActFacility', p, key, b, { id }),
    simulate: (p: string, key: string, b: R4.Rc4Simulation, c?: Common) =>
      send<R4.Rc4Schedule>('rc4SimulateDebt', p, key, b, undefined, c),
    schedule: (p: string, id: string, as_of: string, c?: Common) =>
      get<R4.Rc4Schedule>('rc4GetSchedule', p, { id }, { as_of }, c),
    createEvent: (p: string, key: string, id: string, b: R4.Rc4LoanEventInput) =>
      send<R4.Rc4LoanEvent>('rc4CreateDebtEvent', p, key, b, { id }),
    events: (p: string, id: string, q: Page4 = {}, c?: Common) =>
      get<R4.Rc4LoanEventPage>('rc4ListDebtEvents', p, { id }, q, c),
  },
  debtEvents: {
    get: (p: string, id: string, c?: Common) =>
      get<R4.Rc4LoanEvent>('rc4GetDebtEvent', p, { id }, undefined, c),
    act: (p: string, key: string, id: string, b: R4.Rc4Decision) =>
      send<R4.Rc4LoanEvent>('rc4ActDebtEvent', p, key, b, { id }),
  },
  bank: {
    rows: (
      p: string,
      q: { start: string; end: string; account_id: string } & Q<'unmatched_only'> & Page4,
      c?: Common,
    ) => get<R4.Rc4BankRowPage>('rc4ListBankRows', p, undefined, q, c),
    propose: (p: string, key: string, b: R4.Rc4MatchInput) =>
      send<R4.Rc4Match>('rc4ProposeMatch', p, key, b),
    /** Corrects a draft or returned match (RC4.3); not while it waits for a decision. */
    update: (p: string, key: string, id: string, b: R43.Rc43MatchEdit) =>
      send<R4.Rc4Match>('rc43UpdateMatch', p, key, b, { id }),
    matches: (
      p: string,
      q: { start: string; end: string; account_id: string } & Page4,
      c?: Common,
    ) => get<R4.Rc4MatchPage>('rc4ListMatches', p, undefined, q, c),
    getMatch: (p: string, id: string, c?: Common) =>
      get<R4.Rc4Match>('rc4GetMatch', p, { id }, undefined, c),
    /** RC4.3.1: owner, creator, sender and the append-only ownership and decision history. */
    history: (p: string, id: string, c?: Common) =>
      get<R431.Rc431History>('rc431MatchHistory', p, { id }, undefined, c),
    /** RC4.3.1: a supervisor hands a draft or returned match to another preparer; the reason is mandatory. */
    reassign: (p: string, key: string, id: string, b: R431.Rc431Reassign) =>
      send<R431.Rc431History>('rc431ReassignMatch', p, key, b, { id }),
    act: (p: string, key: string, id: string, b: R4.Rc4Decision) =>
      send<R4.Rc4Match>('rc4ActMatch', p, key, b, { id }),
  },
  checks: (
    p: string,
    q: { start: string; end: string; kind: string } & Q<'forecast_id'> & Page4,
    c?: Common,
  ) => get<R4.Rc4CheckPage>('rc4ListChecks', p, undefined, q, c),
  exceptions: {
    list: (p: string, q: { start: string; end: string } & Q<'kind'> & Page4, c?: Common) =>
      get<R4.Rc4ExceptionPage>('rc4ListExceptions', p, undefined, q, c),
    act: (p: string, key: string, id: string, b: R4.Rc4Resolution) =>
      send<R4.Rc4Exception>('rc4ActException', p, key, b, { id }),
  },
  scenarios: {
    list: (p: string, q: Page4 = {}, c?: Common) =>
      get<R4.Rc4ScenarioPage>('rc4ListScenarios', p, undefined, q, c),
    create: (p: string, key: string, b: R4.Rc4ScenarioInput) =>
      send<R4.Rc4Scenario>('rc4CreateScenario', p, key, b),
  },
  forecasts: {
    run: (p: string, key: string, b: R4.Rc4Run) => send<R4.Rc4Job>('rc4RunForecast', p, key, b),
    job: (p: string, id: string, c?: Common) =>
      get<R4.Rc4Job>('rc4GetJob', p, { id }, undefined, c),
    list: (p: string, q: { scope: string } & Q<'scenario_id' | 'as_of'> & Page4, c?: Common) =>
      get<R4.Rc4ForecastPage>('rc4ListForecasts', p, undefined, q, c),
    get: (p: string, id: string, c?: Common) =>
      get<R4.Rc4Forecast>('rc4GetForecast', p, { id }, undefined, c),
    entries: (
      p: string,
      id: string,
      q: { start: string; end: string } & Q<'direction'> & Page4,
      c?: Common,
    ) => get<R4.Rc4CashPage>('rc4ListEntries', p, { id }, q, c),
  },
  insights: {
    analyse: (p: string, key: string, b: R4.Rc4Analyse) =>
      send<R4.Rc4InsightPage>('rc4Analyse', p, key, b),
    list: (p: string, q: Q<'forecast_id' | 'month'> & Page4 = {}, c?: Common) =>
      get<R4.Rc4InsightPage>('rc4ListInsights', p, undefined, q, c),
    get: (p: string, id: string, c?: Common) =>
      get<R4.Rc4Insight>('rc4GetInsight', p, { id }, undefined, c),
    review: (p: string, key: string, id: string, b: R4.Rc4Review) =>
      send<R4.Rc4Insight>('rc4ReviewInsight', p, key, b, { id }),
  },
  closures: {
    list: (p: string, q: { start: string; end: string } & Page4, c?: Common) =>
      get<R4.Rc4ClosurePage>('rc4ListClosures', p, undefined, q, c),
    prepare: (p: string, key: string, b: R4.Rc4CloseInput) =>
      send<R4.Rc4Closure>('rc4PrepareClose', p, key, b),
    get: (p: string, id: string, c?: Common) =>
      get<R4.Rc4Closure>('rc4GetClosure', p, { id }, undefined, c),
    act: (p: string, key: string, id: string, b: R4.Rc4Decision) =>
      send<R4.Rc4Closure>('rc4ActClosure', p, key, b, { id }),
    reopen: (p: string, key: string, id: string, b: R4.Rc4Reopen) =>
      send<R4.Rc4Closure>('rc4RequestReopen', p, key, b, { id }),
  },
  approvals: (p: string, q: Q<'mine' | 'status'> = {}, c?: Common) =>
    get<R4.Rc4ApprovalPage>('rc4ListApprovals', p, undefined, q, c),
  audit: (
    p: string,
    q: { start: string; end: string } & Q<'subject_id' | 'actor_id'> & Page4,
    c?: Common,
  ) => get<R4.Rc4AuditPage>('rc4ListAudit', p, undefined, q, c),
  exportReport: (p: string, key: string, b: R4.Rc4Export) =>
    send<R4.Rc4File>('rc4CreateExport', p, key, b),
}
