import type { DocKind } from './api'

export type ScreenId =
  | 'P01' | 'P02' | 'P03' | 'P04' | 'P05' | 'P06' | 'P07' | 'P08' | 'P09' | 'P10'
  | 'P11' | 'P12' | 'P13' | 'P14' | 'P15' | 'P16' | 'P17' | 'P18' | 'P19' | 'P20'
  | 'P21' | 'P22' | 'P23' | 'P24' | 'P25' | 'P26' | 'P27' | 'P28' | 'P29' | 'P30'

export type NavGroup = 'Procurement' | 'Site & Stores' | 'Accounts Payable' | 'Approvals & Reporting'

export type Screen = {
  id: ScreenId
  title: string
  /** Canonical URL (RC5_Screens.md). A record opens at `${path}/${id}`. */
  path: string
  group: NavGroup
  /** Any one of these opens the screen; the server checks every request again. Never a pipe summary. */
  view: readonly string[]
  /** The family whose records open here, for deep links from approvals, exceptions and traces. */
  kind?: DocKind | 'beneficiary'
}

const P = '/procurement'
const AP = '/crm/finance/ap'

export const SCREENS: readonly Screen[] = [
  { id: 'P01', title: 'Procurement overview', path: `${P}/overview`, group: 'Procurement', view: ['procurement_dashboard:view'] },
  { id: 'P02', title: 'Policies and approval setup', path: `${P}/setup`, group: 'Procurement', view: ['procurement_setup:view'], kind: 'policy' },
  { id: 'P03', title: 'Suppliers and beneficiaries', path: `${P}/vendors`, group: 'Procurement', view: ['procurement_vendor:view'], kind: 'vendor' },
  { id: 'P04', title: 'Materials, services and stores', path: `${P}/catalogue`, group: 'Procurement', view: ['procurement_catalogue:view'], kind: 'item' },
  { id: 'P05', title: 'Purchase requisitions', path: `${P}/requests`, group: 'Procurement', view: ['procurement_request:view'], kind: 'requisition' },
  { id: 'P06', title: 'Budget and BOQ review', path: `${P}/budget-review`, group: 'Procurement', view: ['procurement_request:view'] },
  { id: 'P07', title: 'Requests for quotation', path: `${P}/rfqs`, group: 'Procurement', view: ['procurement_sourcing:view'], kind: 'rfq' },
  { id: 'P08', title: 'Supplier quotations', path: `${P}/quotes`, group: 'Procurement', view: ['procurement_quote:view'], kind: 'quote' },
  { id: 'P09', title: 'Comparison and award', path: `${P}/awards`, group: 'Procurement', view: ['procurement_sourcing:view'], kind: 'award' },
  { id: 'P10', title: 'Purchase orders', path: `${P}/orders`, group: 'Procurement', view: ['procurement_order:view'], kind: 'order' },
  { id: 'P11', title: 'Amendments and delivery tracking', path: `${P}/tracking`, group: 'Procurement', view: ['procurement_order:view'] },
  { id: 'P12', title: 'Goods receipt and gate entry', path: `${P}/receipts`, group: 'Site & Stores', view: ['procurement_receive:view'], kind: 'receipt' },
  { id: 'P13', title: 'Service acceptance', path: `${P}/services`, group: 'Site & Stores', view: ['procurement_receive:view'] },
  { id: 'P14', title: 'Quality inspection', path: `${P}/quality`, group: 'Site & Stores', view: ['procurement_quality:view'], kind: 'inspection' },
  { id: 'P15', title: 'Supplier returns', path: `${P}/returns`, group: 'Site & Stores', view: ['procurement_receive:view'], kind: 'return' },
  { id: 'P16', title: 'Stock ledger and site issues', path: `${P}/stock`, group: 'Site & Stores', view: ['procurement_stock:view'], kind: 'stock' },
  { id: 'P17', title: 'Supplier invoices', path: `${AP}/invoices`, group: 'Accounts Payable', view: ['procurement_invoice:view'], kind: 'invoice' },
  { id: 'P18', title: 'Three-way matching and disputes', path: `${AP}/matching`, group: 'Accounts Payable', view: ['procurement_invoice:view'] },
  { id: 'P19', title: 'Credits, debits and retention', path: `${AP}/adjustments`, group: 'Accounts Payable', view: ['procurement_adjust:view'], kind: 'adjustment' },
  { id: 'P20', title: 'Supplier advances', path: `${AP}/advances`, group: 'Accounts Payable', view: ['procurement_payment:view'], kind: 'advance' },
  { id: 'P21', title: 'AP ageing and due calendar', path: `${AP}/ageing`, group: 'Accounts Payable', view: ['procurement_ap:view'] },
  { id: 'P22', title: 'Payment proposals and holds', path: `${AP}/proposals`, group: 'Accounts Payable', view: ['procurement_payment:view'], kind: 'payment' },
  { id: 'P23', title: 'Settlement register', path: `${AP}/settlements`, group: 'Accounts Payable', view: ['procurement_settle:view'], kind: 'settlement' },
  { id: 'P24', title: 'Bank reconciliation', path: `${AP}/reconciliation`, group: 'Accounts Payable', view: ['procurement_ap:view'] },
  { id: 'P25', title: 'Supplier statement', path: `${AP}/statements`, group: 'Accounts Payable', view: ['procurement_ap:view'] },
  { id: 'P26', title: 'Supplier performance', path: `${P}/performance`, group: 'Approvals & Reporting', view: ['procurement_sourcing:view'] },
  { id: 'P27', title: 'Procurement and AP approvals', path: `${AP}/approvals`, group: 'Approvals & Reporting', view: ['procurement_approval:view'] },
  { id: 'P28', title: 'Exceptions and reminders', path: `${AP}/exceptions`, group: 'Approvals & Reporting', view: ['procurement_exception:view'] },
  { id: 'P29', title: 'Commitments and forecast bridge', path: `${AP}/commitments`, group: 'Approvals & Reporting', view: ['procurement_ap:view'] },
  { id: 'P30', title: 'Reports and audit', path: `${AP}/reports`, group: 'Approvals & Reporting', view: ['procurement_report:export', 'procurement_audit:view'] },
]

export const screen = (id: ScreenId): Screen => SCREENS.find((s) => s.id === id) as Screen

/** Families whose records open on a screen other than their first match (stores on the catalogue's Stores tab, services on P13). */
const KIND_HOME: Record<DocKind | 'beneficiary', ScreenId> = {
  policy: 'P02',
  vendor: 'P03',
  beneficiary: 'P03',
  item: 'P04',
  store: 'P04',
  requisition: 'P05',
  rfq: 'P07',
  quote: 'P08',
  award: 'P09',
  order: 'P10',
  receipt: 'P12',
  inspection: 'P14',
  return: 'P15',
  stock: 'P16',
  invoice: 'P17',
  adjustment: 'P19',
  advance: 'P20',
  payment: 'P22',
  settlement: 'P23',
}

/**
 * The canonical address of one record: its owner screen with the id as the last segment. `from` is the list (with its filters)
 * to return to; the detail's breadcrumb uses it.
 */
export function docPath(kind: DocKind | 'beneficiary', id: string, from?: string): string {
  const s = screen(KIND_HOME[kind])
  const base = kind === 'store' ? `${s.path}/stores/${id}` : kind === 'beneficiary' ? `${s.path}/beneficiaries/${id}` : `${s.path}/${id}`
  return from ? `${base}?from=${encodeURIComponent(from)}` : base
}
export const homeOf = (kind: DocKind | 'beneficiary'): Screen => screen(KIND_HOME[kind])
/** All view grants of the workspace, for the module switcher and the CRM link into it. */
export const ANY_PROCUREMENT_VIEW: readonly string[] = [...new Set(SCREENS.flatMap((s) => s.view))]
