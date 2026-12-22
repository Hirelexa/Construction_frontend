import { call, type CallArgs } from './transport'
import type * as T from './rc2.generated'
import type * as S from './rc3.generated'
import type * as R31 from './rc3_1.generated'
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
export const forecasts = {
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
