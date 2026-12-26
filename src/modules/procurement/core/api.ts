import { call, operationOf, type PlanningOperationId, type rc5 } from '@shared/api/planning'

/**
 * The RC5 procurement and accounts-payable client (contract 1.0.0-rc.5.1, 118 operations under
 * /projects/{project_id}/procurement). Every call goes through the shared planning transport, so the API prefix, token renewal,
 * 403 access reload and request IDs are the app's own. Money, quantities and rates stay decimal strings end to end.
 */

export type Kind = rc5.Rc5Summary['kind']
export type Status = rc5.Rc5Summary['status']
export type LookupKind = Parameters<typeof lookups.list>[1]['kind']

/** The 18 document families that share preview → create/revise → act. Beneficiaries have their own flow. */
export type DocTypes = {
  policy: F<rc5.Rc5Policy, rc5.Rc5PolicyCheck, rc5.Rc5PolicyCreate, rc5.Rc5PolicyEdit, rc5.Rc5PolicyAction, rc5.Rc5PolicyRecord>
  vendor: F<rc5.Rc5Vendor, rc5.Rc5VendorCheck, rc5.Rc5VendorCreate, rc5.Rc5VendorEdit, rc5.Rc5VendorAction, rc5.Rc5VendorRecord>
  item: F<rc5.Rc5Item, rc5.Rc5ItemCheck, rc5.Rc5ItemCreate, rc5.Rc5ItemEdit, rc5.Rc5ItemAction, rc5.Rc5ItemRecord>
  store: F<rc5.Rc5Store, rc5.Rc5StoreCheck, rc5.Rc5StoreCreate, rc5.Rc5StoreEdit, rc5.Rc5StoreAction, rc5.Rc5StoreRecord>
  requisition: F<
    rc5.Rc5Requisition,
    rc5.Rc5RequisitionCheck,
    rc5.Rc5RequisitionCreate,
    rc5.Rc5RequisitionEdit,
    rc5.Rc5RequisitionAction,
    rc5.Rc5RequisitionRecord
  >
  rfq: F<rc5.Rc5Rfq, rc5.Rc5RfqCheck, rc5.Rc5RfqCreate, rc5.Rc5RfqEdit, rc5.Rc5RfqAction, rc5.Rc5RfqRecord>
  quote: F<rc5.Rc5Quote, rc5.Rc5QuoteCheck, rc5.Rc5QuoteCreate, rc5.Rc5QuoteEdit, rc5.Rc5QuoteAction, rc5.Rc5QuoteRecord>
  award: F<rc5.Rc5Award, rc5.Rc5AwardCheck, rc5.Rc5AwardCreate, rc5.Rc5AwardEdit, rc5.Rc5AwardAction, rc5.Rc5AwardRecord>
  order: F<rc5.Rc5Order, rc5.Rc5OrderCheck, rc5.Rc5OrderCreate, rc5.Rc5OrderEdit, rc5.Rc5OrderAction, rc5.Rc5OrderRecord>
  receipt: F<rc5.Rc5Receipt, rc5.Rc5ReceiptCheck, rc5.Rc5ReceiptCreate, rc5.Rc5ReceiptEdit, rc5.Rc5ReceiptAction, rc5.Rc5ReceiptRecord>
  inspection: F<
    rc5.Rc5Inspection,
    rc5.Rc5InspectionCheck,
    rc5.Rc5InspectionCreate,
    rc5.Rc5InspectionEdit,
    rc5.Rc5InspectionAction,
    rc5.Rc5InspectionRecord
  >
  return: F<rc5.Rc5Return, rc5.Rc5ReturnCheck, rc5.Rc5ReturnCreate, rc5.Rc5ReturnEdit, rc5.Rc5ReturnAction, rc5.Rc5ReturnRecord>
  stock: F<rc5.Rc5Stock, rc5.Rc5StockCheck, rc5.Rc5StockCreate, rc5.Rc5StockEdit, rc5.Rc5StockAction, rc5.Rc5StockRecord>
  invoice: F<rc5.Rc5Invoice, rc5.Rc5InvoiceCheck, rc5.Rc5InvoiceCreate, rc5.Rc5InvoiceEdit, rc5.Rc5InvoiceAction, rc5.Rc5InvoiceRecord>
  adjustment: F<
    rc5.Rc5Adjustment,
    rc5.Rc5AdjustmentCheck,
    rc5.Rc5AdjustmentCreate,
    rc5.Rc5AdjustmentEdit,
    rc5.Rc5AdjustmentAction,
    rc5.Rc5AdjustmentRecord
  >
  advance: F<rc5.Rc5Advance, rc5.Rc5AdvanceCheck, rc5.Rc5AdvanceCreate, rc5.Rc5AdvanceEdit, rc5.Rc5AdvanceAction, rc5.Rc5AdvanceRecord>
  payment: F<rc5.Rc5Payment, rc5.Rc5PaymentCheck, rc5.Rc5PaymentCreate, rc5.Rc5PaymentEdit, rc5.Rc5PaymentAction, rc5.Rc5PaymentRecord>
  settlement: F<
    rc5.Rc5Settlement,
    rc5.Rc5SettlementCheck,
    rc5.Rc5SettlementCreate,
    rc5.Rc5SettlementEdit,
    rc5.Rc5SettlementAction,
    rc5.Rc5SettlementRecord
  >
}
type F<D, C, N, E, A, R> = { data: D; check: C; create: N; edit: E; action: A; record: R }
export type DocKind = keyof DocTypes
export type DataOf<K extends DocKind> = DocTypes[K]['data']
export type RecordOf<K extends DocKind> = DocTypes[K]['record']
export type ActionBodyOf<K extends DocKind> = DocTypes[K]['action']
export type ActionOf<K extends DocKind> = ActionBodyOf<K>['action']

/** The operationId stem of each family: rc5Preview{Stem}, rc5Create{Stem}, rc5Get{Stem}, rc5Revise{Stem}, rc5Act{Stem}. */
const STEM: Record<DocKind, string> = {
  policy: 'Policy',
  vendor: 'Vendor',
  item: 'Item',
  store: 'Store',
  requisition: 'Requisition',
  rfq: 'Rfq',
  quote: 'Quote',
  award: 'Award',
  order: 'Order',
  receipt: 'Receipt',
  inspection: 'Inspection',
  return: 'Return',
  stock: 'Stock',
  invoice: 'Invoice',
  adjustment: 'Adjustment',
  advance: 'Advance',
  payment: 'Payment',
  settlement: 'Settlement',
}
export const DOC_KINDS = Object.keys(STEM) as DocKind[]
export const isDocKind = (k: string): k is DocKind => k in STEM

const opId = (verb: 'Preview' | 'Create' | 'Get' | 'Revise' | 'Act', kind: DocKind) =>
  `rc5${verb}${STEM[kind]}` as PlanningOperationId
export const operationIds = (kind: DocKind) => ({
  preview: opId('Preview', kind),
  create: opId('Create', kind),
  get: opId('Get', kind),
  revise: opId('Revise', kind),
  act: opId('Act', kind),
})

/**
 * The exact grant for one action of a family (x-action-permissions). The pipe-delimited x-permission summary is never used to
 * grant anything; an action the contract does not list has no key and is therefore never offered.
 */
export function actionPermission(kind: DocKind | 'beneficiary', action: string): string | null {
  const id = kind === 'beneficiary' ? 'rc5ActBeneficiary' : opId('Act', kind)
  return operationOf(id as PlanningOperationId).actionPermissions?.[action] ?? null
}
/** The grant to read a family's detail and the one to prepare it (x-permission of get and create). */
export const viewPermission = (kind: DocKind) => operationOf(opId('Get', kind)).permission ?? ''
export const editPermission = (kind: DocKind) => operationOf(opId('Create', kind)).permission ?? ''

type Opts = { signal?: AbortSignal }

/** Preview → create (or revise) → act for the 18 families; types follow the kind. */
export const docs = {
  list: (projectId: string, query: ListQuery, o: Opts = {}) =>
    call<rc5.Rc5SummaryPage>('rc5ListDocuments', { projectId, query, signal: o.signal }),
  preview: <K extends DocKind>(kind: K, projectId: string, key: string, body: DocTypes[K]['check']) =>
    call<rc5.Rc5Preview>(opId('Preview', kind), { projectId, body, idempotencyKey: key }),
  create: <K extends DocKind>(kind: K, projectId: string, key: string, body: DocTypes[K]['create']) =>
    call<RecordOf<K>>(opId('Create', kind), { projectId, body, idempotencyKey: key }),
  get: <K extends DocKind>(kind: K, projectId: string, id: string, o: Opts = {}) =>
    call<RecordOf<K>>(opId('Get', kind), { projectId, path: { id }, signal: o.signal }),
  revise: <K extends DocKind>(kind: K, projectId: string, key: string, id: string, body: DocTypes[K]['edit']) =>
    call<RecordOf<K>>(opId('Revise', kind), { projectId, path: { id }, body, idempotencyKey: key }),
  act: <K extends DocKind>(kind: K, projectId: string, key: string, id: string, body: ActionBodyOf<K>) =>
    call<RecordOf<K>>(opId('Act', kind), { projectId, path: { id }, body, idempotencyKey: key }),
}

export type ListQuery = {
  kind: Kind
  status?: Status
  search?: string
  start?: string
  end?: string
  vendor_id?: string
  source_id?: string
  item_id?: string
  store_id?: string
  cursor?: string | null
  limit?: number
}

export const context = (projectId: string, o: Opts = {}) =>
  call<rc5.Rc5Context>('rc5GetContext', { projectId, signal: o.signal })
export const dashboard = (projectId: string, query: { as_of: string; vendor_id?: string }, o: Opts = {}) =>
  call<rc5.Rc5Dashboard>('rc5GetDashboard', { projectId, query, signal: o.signal })

/** Named options for selectors (rc5ListOptions). Only what the server returns is offered; ids stay internal. */
export const lookups = {
  list: (
    projectId: string,
    query: {
      kind:
        | 'vendor'
        | 'beneficiary'
        | 'item'
        | 'category'
        | 'store'
        | 'uom'
        | 'user'
        | 'workflow'
        | 'department'
        | 'cost_code'
        | 'cost_center'
        | 'budget_plan'
        | 'budget_line'
        | 'wbs'
        | 'boq_line'
        | 'bank_account'
        | 'tax_code'
      search?: string
      parent_id?: string
      cursor?: string | null
      limit?: number
    },
    o: Opts = {},
  ) => call<rc5.Rc5OptionPage>('rc5ListOptions', { projectId, query, signal: o.signal }),
}

export const references = {
  list: (projectId: string, query: { kind?: rc5.Rc5Register['kind']; cursor?: string | null; limit?: number }) =>
    call<rc5.Rc5RegisterRowPage>('rc5ListReferences', { projectId, query }),
  create: (projectId: string, key: string, body: rc5.Rc5Register) =>
    call<rc5.Rc5RegisterRow>('rc5CreateReference', { projectId, body, idempotencyKey: key }),
  update: (projectId: string, key: string, id: string, body: rc5.Rc5RegisterUpdate) =>
    call<rc5.Rc5RegisterRow>('rc5UpdateReference', { projectId, path: { id }, body, idempotencyKey: key }),
}

export const sourcing = {
  compare: (projectId: string, rfqId: string, query: { cursor?: string | null; limit?: number } = {}) =>
    call<rc5.Rc5ComparisonPage>('rc5CompareQuotes', { projectId, path: { id: rfqId }, query }),
  performance: (
    projectId: string,
    query: { start: string; end: string; vendor_id?: string; cursor?: string | null; limit?: number },
  ) => call<rc5.Rc5MetricPage>('rc5ListPerformance', { projectId, query }),
}

export const stock = {
  balances: (
    projectId: string,
    query: { as_of: string; store_id?: string; item_id?: string; cursor?: string | null; limit?: number },
    o: Opts = {},
  ) => call<rc5.Rc5BalancePage>('rc5ListStockBalances', { projectId, query, signal: o.signal }),
  movements: (
    projectId: string,
    query: { start: string; end: string; store_id?: string; item_id?: string; cursor?: string | null; limit?: number },
  ) => call<rc5.Rc5MovementPage>('rc5ListStockMovements', { projectId, query }),
}

export const payables = {
  match: (projectId: string, invoiceId: string) =>
    call<rc5.Rc5Match>('rc5GetInvoiceMatch', { projectId, path: { id: invoiceId } }),
  openItems: (
    projectId: string,
    query: {
      as_of: string
      vendor_id?: string
      overdue_only?: boolean
      disputed?: boolean
      cursor?: string | null
      limit?: number
    },
  ) => call<rc5.Rc5OpenItemPage>('rc5ListPayables', { projectId, query }),
  statement: (projectId: string, vendorId: string, query: { start: string; end: string }) =>
    call<rc5.Rc5Statement>('rc5GetStatement', { projectId, path: { id: vendorId }, query }),
  obligations: (
    projectId: string,
    query: {
      as_of: string
      vendor_id?: string
      source_id?: string
      budget_line_key?: string
      cursor?: string | null
      limit?: number
    },
  ) => call<rc5.Rc5TracePage>('rc5ListObligations', { projectId, query }),
  /** Hold or release an approved proposal. Release needs a person other than the one who held it (server-checked). */
  hold: (projectId: string, key: string, paymentId: string, body: rc5.Rc5Hold) =>
    call<rc5.Rc5PaymentRecord>('rc5HoldPayment', { projectId, path: { id: paymentId }, body, idempotencyKey: key }),
}

export const beneficiaries = {
  /** Private inputs (routing code, account number) go only in this body: never in state that outlives the dialog. */
  propose: (projectId: string, key: string, body: rc5.Rc5BeneficiaryInput) =>
    call<rc5.Rc5Beneficiary>('rc5ProposeBeneficiary', { projectId, body, idempotencyKey: key }),
  get: (projectId: string, id: string) => call<rc5.Rc5Beneficiary>('rc5GetBeneficiary', { projectId, path: { id } }),
  act: (projectId: string, key: string, id: string, body: rc5.Rc5BeneficiaryAction) =>
    call<rc5.Rc5Beneficiary>('rc5ActBeneficiary', { projectId, path: { id }, body, idempotencyKey: key }),
}

export const reviews = {
  approvals: (
    projectId: string,
    query: { mine?: boolean; kind?: Kind; cursor?: string | null; limit?: number },
  ) => call<rc5.Rc5ApprovalPage>('rc5ListApprovals', { projectId, query }),
  exceptions: (
    projectId: string,
    query: { status?: rc5.Rc5Issue['status']; source_id?: string; cursor?: string | null; limit?: number },
  ) => call<rc5.Rc5IssuePage>('rc5ListExceptions', { projectId, query }),
  actException: (projectId: string, key: string, id: string, body: rc5.Rc5Fix) =>
    call<rc5.Rc5Issue>('rc5ActException', { projectId, path: { id }, body, idempotencyKey: key }),
  audit: (
    projectId: string,
    query: { start: string; end: string; subject_id?: string; actor_id?: string; cursor?: string | null; limit?: number },
  ) => call<rc5.Rc5AuditPage>('rc5ListAudit', { projectId, query }),
}

export const exportsApi = {
  request: (projectId: string, key: string, body: rc5.Rc5Report) =>
    call<rc5.Rc5Task>('rc5RequestExport', { projectId, body, idempotencyKey: key }),
  get: (projectId: string, id: string, o: Opts = {}) =>
    call<rc5.Rc5Task>('rc5GetExport', { projectId, path: { id }, signal: o.signal }),
}

export const files = {
  /** Multipart upload; the key covers the bytes, so a retry of the same file reuses it. */
  upload: (projectId: string, key: string, purpose: rc5.Rc5Upload['purpose'], file: File) => {
    const form = new FormData()
    form.append('purpose', purpose)
    form.append('file', file)
    return call<rc5.Rc5Evidence>('rc5UploadFile', { projectId, body: form, idempotencyKey: key })
  },
  get: (projectId: string, id: string) => call<rc5.Rc5Evidence>('rc5GetFile', { projectId, path: { id } }),
  /** The bytes, read through the authenticated client: never a raw storage URL. Only a clean file is offered. */
  download: (projectId: string, id: string) =>
    call<Blob>('rc5DownloadFile', { projectId, path: { id }, responseAs: 'blob' }),
}
