import { authedFetch } from '@shared/auth/authedFetch'
import { createStore } from '@shared/data/createStore'
import { toApiKey, toUiKey, type ApiRole } from './api'

export type Permission = { id: string; label: string; hint: string }
export type ModuleGroup = 'crm' | 'hrms' | 'platform'
export type ModuleDef = {
  id: string
  label: string
  summary: string
  group: ModuleGroup
  permissions: Permission[]
}

export const MODULE_GROUPS: readonly { id: 'all' | ModuleGroup; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'crm', label: 'CRM' },
  { id: 'hrms', label: 'HRMS' },
  { id: 'platform', label: 'Platform' },
]

/**
 * What can be switched on or off. Add a module or permission here and the UI picks it up. Keep it in
 * step with the backend's list (`ALL_PERMISSIONS` in app/modules/auth/permissions.py, also served by
 * GET /admin/permissions): a permission missing here can never be given to a custom role.
 */
export const MODULES: ModuleDef[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    summary: 'Project overview and KPIs',
    group: 'crm',
    permissions: [{ id: 'view', label: 'View dashboard', hint: 'Sales, collections and funnel' }],
  },
  {
    id: 'marketing',
    label: 'Marketing',
    summary: 'Channels, lead sources and spend',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View marketing', hint: 'Channels, cost per lead, value map' },
      { id: 'spend', label: 'Record spend', hint: 'Add channel spend entries' },
      { id: 'campaign', label: 'Send campaigns', hint: 'Bulk messages to leads' },
      { id: 'connect', label: 'Connect channels', hint: 'Link social and ad accounts' },
    ],
  },
  {
    id: 'sales',
    label: 'Sales',
    summary: 'Leads, opportunities and bookings',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View leads and bookings', hint: 'Read-only access' },
      { id: 'edit', label: 'Create and edit leads', hint: 'Add leads, log calls and notes' },
      { id: 'convert', label: 'Convert to opportunity', hint: 'Move a lead into the pipeline' },
      { id: 'book', label: 'Create bookings', hint: 'Book a unit for a customer' },
      { id: 'delete', label: 'Delete records', hint: 'Remove leads and opportunities' },
      {
        id: 'view_all',
        label: "See everyone's leads",
        hint: 'Without it, only the leads and opportunities they own or created',
      },
      { id: 'assign', label: 'Assign owners', hint: 'Change who owns a lead' },
      { id: 'import', label: 'Import leads', hint: 'Upload a file of leads' },
      { id: 'export', label: 'Export leads', hint: 'Download leads as a file' },
      { id: 'sources', label: 'Manage lead sources', hint: 'Source rules and intake keys' },
      {
        id: 'manage_bookings',
        label: 'Manage bookings',
        hint: 'Reopen bookings and change their status',
      },
    ],
  },
  {
    id: 'inventory',
    label: 'Inventory',
    summary: 'Flats and parking',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View units', hint: 'Elevation, list and parking' },
      { id: 'open', label: 'Open for booking', hint: 'Release units for sale' },
      { id: 'hold', label: 'Hold and release units', hint: '48 hour holds' },
      { id: 'book', label: 'Book a flat', hint: 'Convert a hold into a booking' },
      {
        id: 'manage',
        label: 'Manage inventory',
        hint: 'Edit unit data, towers and parking, and extend holds',
      },
      {
        id: 'pricing',
        label: 'Manage price configuration',
        hint: 'Configure project/tower rate sheets and cost components',
      },
    ],
  },
  {
    id: 'finance',
    label: 'Finance',
    summary: 'Invoices, payments and reconciliation',
    group: 'crm',
    permissions: [
      {
        id: 'view',
        label: 'View finance',
        hint: 'Invoices, payments, cash flow and P&L',
      },
      { id: 'invoice', label: 'Raise invoices', hint: 'Raise, void and send reminders' },
      {
        id: 'payments',
        label: 'Record payments',
        hint: 'Mark money received, allocate, bounce or void',
      },
      {
        id: 'expenses',
        label: 'Record expenses and investments',
        hint: 'Money paid out or put in',
      },
      {
        id: 'manage',
        label: 'Manage finance setup',
        hint: 'Payment plans, milestones, bank accounts, settlements',
      },
      {
        id: 'reconcile',
        label: 'Reconcile bank statements',
        hint: 'Upload statements, match and resolve lines',
      },
      {
        id: 'close_period',
        label: 'Close and reopen months',
        hint: 'Lock a reconciled month',
      },
      {
        id: 'inflows',
        label: 'View inflow projections',
        hint: 'Forecast committed and expected cash inflows',
      },
    ],
  },
  {
    id: 'sales_planning',
    label: 'Sales planning',
    summary: 'Monthly sales plans, receipts they create and targets they publish',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View sales plans', hint: 'Plans, previews, performance and variance' },
      { id: 'create', label: 'Create plans', hint: 'Draft a plan or import one from Excel' },
      { id: 'edit', label: 'Edit draft plans', hint: 'Change the lines of a draft' },
      { id: 'action', label: 'Return and revise plans', hint: 'Withdraw, return, revise or close' },
      {
        id: 'submit',
        label: 'Submit plans for approval',
        hint: 'Send a draft to the approval workflow',
      },
      {
        id: 'approve',
        label: 'Approve plans',
        hint: 'Decide a submitted plan (keep apart from submit)',
      },
      {
        id: 'activate',
        label: 'Activate plans',
        hint: 'Publish the approved plan as monthly targets',
      },
    ],
  },
  {
    id: 'marketing_planning',
    label: 'Marketing projections',
    summary: 'Funnel assumptions, channel budgets and what they must deliver',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View projections', hint: 'Assumptions, results and performance' },
      { id: 'create', label: 'Create projections', hint: 'Draft assumptions and channel budgets' },
      { id: 'edit', label: 'Edit draft projections', hint: 'Change a draft' },
      { id: 'action', label: 'Return and revise', hint: 'Withdraw, return or revise a projection' },
      { id: 'submit', label: 'Submit for review', hint: 'Send a draft to the approval workflow' },
      { id: 'approve', label: 'Approve budgets', hint: 'Decide a submitted marketing budget' },
    ],
  },
  {
    id: 'billing_rules',
    label: 'Billing rules',
    summary: 'Which construction event makes each payment-plan line due',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View billing rules', hint: 'Payment-plan to milestone mappings' },
      { id: 'create', label: 'Create billing rules', hint: 'Add a mapping for future bookings' },
      {
        id: 'edit',
        label: 'Edit billing rules',
        hint: 'Change a mapping (accepted agreements keep theirs)',
      },
    ],
  },
  {
    id: 'billing',
    label: 'Milestone billing',
    summary: 'Batches that raise demands from a certified milestone',
    group: 'crm',
    permissions: [
      { id: 'action', label: 'Act on billing batches', hint: 'Return, cancel or retry a batch' },
      { id: 'submit', label: 'Submit batches', hint: 'Send a batch for approval' },
      {
        id: 'approve',
        label: 'Approve batches',
        hint: 'Decide a submitted batch (keep apart from submit)',
      },
      {
        id: 'issue',
        label: 'Issue demands',
        hint: 'Issue the invoices and demand letters of an approved batch',
      },
    ],
  },
  {
    id: 'payment_evidence',
    label: 'Payment evidence',
    summary: 'Proof of customer payments, verification and clearance',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View payment evidence', hint: 'Submissions, proof and bank evidence' },
      {
        id: 'create',
        label: 'Submit payment proof',
        hint: 'Send proof for checking (not a receipt)',
      },
      {
        id: 'action',
        label: 'Return and allocate',
        hint: 'Return, reject or allocate a submission',
      },
      { id: 'verify', label: 'Verify payments', hint: 'Check proof and record the receipt' },
      { id: 'confirm', label: 'Confirm clearance', hint: 'Confirm the bank has cleared the money' },
    ],
  },
  {
    id: 'collections',
    label: 'Collections',
    summary: 'Ageing, follow-ups, promises to pay and disputes',
    group: 'crm',
    permissions: [
      {
        id: 'view',
        label: 'View collections',
        hint: 'Ageing, follow-ups and collection forecasts',
      },
      { id: 'create', label: 'Start follow-ups', hint: 'Open a follow-up on a demand' },
      {
        id: 'action',
        label: 'Work follow-ups',
        hint: 'Record promises, snooze, dispute, escalate, resolve',
      },
      { id: 'assign', label: 'Assign collectors', hint: 'Choose who chases a demand' },
    ],
  },
  {
    id: 'loans',
    label: 'Customer loans',
    summary: 'Bank loans against bookings and their disbursements',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View loans', hint: 'Applications, sanctions and disbursements' },
      { id: 'create', label: 'Register loans', hint: 'Record an application against a booking' },
      {
        id: 'action',
        label: 'Update loans',
        hint: 'Review, sanction, request documents, reject, close',
      },
      {
        id: 'request',
        label: 'Request disbursements',
        hint: 'Ask the bank to release part of a loan',
      },
    ],
  },
  {
    id: 'refunds',
    label: 'Refunds',
    summary: 'Refunds from cancellation settlements',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View refunds', hint: 'Requests, approvals and settlements' },
      { id: 'create', label: 'Raise refund requests', hint: 'Request a refund from a settlement' },
      {
        id: 'action',
        label: 'Record settlements',
        hint: 'Record payout evidence and bank matching',
      },
      { id: 'approve', label: 'Approve refunds', hint: 'Decide a refund request' },
    ],
  },
  {
    id: 'forecast',
    label: 'Cash-flow forecast',
    summary: 'Rolling forecast, scenarios and funding needs',
    group: 'crm',
    permissions: [
      {
        id: 'view',
        label: 'View forecasts',
        hint: 'Forecast, scenarios, funding and financial health',
      },
      { id: 'create', label: 'Create scenarios', hint: 'Add a what-if scenario' },
      { id: 'edit', label: 'Edit scenarios', hint: 'Change a scenario that is not frozen' },
      { id: 'calculate', label: 'Recalculate', hint: 'Start a forecast calculation' },
    ],
  },
  {
    id: 'certification',
    label: 'Construction certificates',
    summary: 'Certificates that release billing',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View certificates', hint: 'Certified milestones and their versions' },
      {
        id: 'certify',
        label: 'Certify milestones',
        hint: 'Issue a certificate that releases billing',
      },
      { id: 'revoke', label: 'Revoke certificates', hint: 'Withdraw a certificate' },
      {
        id: 'adjust',
        label: 'Adjust for revisions',
        hint: 'Propose corrections for a revised certificate',
      },
    ],
  },
  {
    id: 'planning',
    label: 'Planning hub',
    summary: 'Import, export, approvals, audit and exceptions across planning',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View planning hub', hint: 'Access, configuration and exceptions' },
      { id: 'import', label: 'Import workbooks', hint: 'Preview and confirm an Excel import' },
      { id: 'export', label: 'Export', hint: 'Download plans, forecasts and statements' },
      { id: 'review', label: 'See approvals', hint: 'The planning approval queue' },
      { id: 'audit', label: 'View planning audit', hint: 'Who changed what, with reasons' },
      {
        id: 'resolve',
        label: 'Resolve exceptions',
        hint: 'Assign and resolve planning exceptions',
      },
      { id: 'configure', label: 'Configure planning', hint: 'Currency, reserve and default plan' },
      { id: 'upload', label: 'Upload files', hint: 'Attach proof, evidence and workbooks' },
      { id: 'download', label: 'Download files', hint: 'Open uploaded proof and evidence' },
    ],
  },
  {
    id: 'fpna_access',
    label: 'FP&A access',
    summary: 'Opening the financial planning area and its lookups (RC4)',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'Open FP&A', hint: 'Context, lookups and the area itself' },
      {
        id: 'organization',
        label: 'See organization totals',
        hint: 'Consolidated views across every project this person can access',
      },
      {
        id: 'all_departments',
        label: 'Never limited to departments',
        hint: 'Sees every department and the screens that combine them. Without this or an assigned department a person sees nothing departmental (RC4.3.1)',
      },
      {
        id: 'impact',
        label: 'Review access impact',
        hint: 'Read, per role, who keeps all departments and who is limited to assignments. Also needs Never limited to departments (RC4 final)',
      },
    ],
  },
  {
    id: 'fpna_fundtransfer',
    label: 'Transfers between projects',
    summary: 'Moving funds between two projects of the organization (RC4.2)',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View transfers', hint: 'The register, the two sides and the history' },
      { id: 'create', label: 'Prepare transfers', hint: 'Draft, submit and cancel a transfer' },
      { id: 'act', label: 'Decide transfers', hint: 'Approve, return or reject (never your own)' },
      {
        id: 'record',
        label: 'Record the bank movement',
        hint: 'Confirm that the bank moved the money',
      },
      {
        id: 'reverse',
        label: 'Reverse transfers',
        hint: 'Needs someone other than the maker and the recorder',
      },
    ],
  },
  {
    id: 'fpna_setup',
    label: 'FP&A setup',
    summary: 'Lenders and which budget line each financial source feeds (RC4.1)',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View setup', hint: 'Lenders, source completeness and mappings' },
      { id: 'manage', label: 'Manage setup', hint: 'Add or change lenders and source mappings' },
    ],
  },
  {
    id: 'fpna_dashboard',
    label: 'FP&A overview',
    summary: 'CFO overview figures',
    group: 'crm',
    permissions: [
      {
        id: 'view',
        label: 'View the overview',
        hint: 'Approved, consumed, collections, financing and cash',
      },
    ],
  },
  {
    id: 'fpna_budget',
    label: 'Budgets',
    summary: 'Annual budgets, allocations and utilisation',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View budgets', hint: 'Plans, allocations, utilisation and versions' },
      {
        id: 'edit',
        label: 'Draft and revise budgets',
        hint: 'Preview, create and revise a budget',
      },
      {
        id: 'submit',
        label: 'Submit budgets',
        hint: 'Send a prepared budget for approval, or withdraw it (separate from edit and from deciding)',
      },
      {
        id: 'act',
        label: 'Decide budgets',
        hint: 'Return, approve and activate (keep apart from edit)',
      },
    ],
  },
  {
    id: 'fpna_transfer',
    label: 'Budget movements',
    summary: 'Carry-forward, redistribution, transfers and supplements',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View movements', hint: 'Movements and their status' },
      { id: 'create', label: 'Propose movements', hint: 'Preview and save a movement draft' },
      {
        id: 'submit',
        label: 'Submit movements',
        hint: 'Send a prepared movement for approval, or withdraw it',
      },
      { id: 'act', label: 'Decide movements', hint: 'Approve or reject a movement' },
    ],
  },
  {
    id: 'fpna_revenue',
    label: 'Revenue planning',
    summary: 'Revenue plans and the revenue measures',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View revenue', hint: 'Revenue figures and plans' },
      { id: 'edit', label: 'Draft revenue plans', hint: 'Create an annual revenue plan' },
      { id: 'act', label: 'Decide revenue plans', hint: 'Approve or return a revenue plan' },
    ],
  },
  {
    id: 'fpna_cash',
    label: 'Cash registers',
    summary: 'Cash inflows and outflows by obligation',
    group: 'crm',
    permissions: [
      {
        id: 'view',
        label: 'View cash movements',
        hint: 'Inflow and outflow registers and their sources',
      },
    ],
  },
  {
    id: 'fpna_debt',
    label: 'Company facilities',
    summary: 'Company debt, schedules and debt events',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View facilities', hint: 'Facilities, schedules and events' },
      { id: 'create', label: 'Create facilities', hint: 'Record a sanctioned facility' },
      {
        id: 'record',
        label: 'Record debt events',
        hint: 'Draws, repayments, fees and reversals with evidence',
      },
      {
        id: 'act',
        label: 'Decide facilities and events',
        hint: 'Approve, activate or reject (a second person)',
      },
    ],
  },
  {
    id: 'fpna_automation',
    label: 'FP&A automation',
    summary: 'The scheduled FP&A rule runs, apart from the insights they produce (RC4 final.2)',
    group: 'crm',
    permissions: [
      {
        id: 'view',
        label: 'View automation runs',
        hint: 'Run history and status only; insights themselves need View insights',
      },
      { id: 'run', label: 'Run automation', hint: 'Start a run now; includes viewing the runs' },
      {
        id: 'manage',
        label: 'Manage automation',
        hint: 'Includes viewing and running; reserved for automation configuration',
      },
    ],
  },
  {
    id: 'fpna_policy',
    label: 'Approval policies',
    summary: 'Configurable amount-based approval policies and budget policies (RC4.3.2)',
    group: 'crm',
    permissions: [
      {
        id: 'view',
        label: 'View policies',
        hint: 'Read policies, their versions and simulate an approval path',
      },
      {
        id: 'manage',
        label: 'Manage policies',
        hint: 'Prepare, edit and withdraw policies. A budget policy is activated by a budget approver, never by the person who last changed it',
      },
    ],
  },
  {
    id: 'fpna_bank',
    label: 'Bank matching',
    summary: 'Matching bank rows to ERP records',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View bank matching', hint: 'Bank rows and matches' },
      {
        id: 'match',
        label: 'Propose matches',
        hint: 'Match a bank row to ERP records, and correct a draft or returned match',
      },
      {
        id: 'submit',
        label: 'Submit matches',
        hint: 'Send a prepared match for approval, or withdraw it (separate from deciding)',
      },
      {
        id: 'act',
        label: 'Decide matches',
        hint: 'Approve, return or reject a match so it clears cash; never your own',
      },
      {
        id: 'assign',
        label: 'Reassign matches',
        hint: 'Hand a draft or returned match to another preparer, with a reason (RC4.3.1)',
      },
    ],
  },
  {
    id: 'fpna_reconcile',
    label: 'Budget reconciliation',
    summary: 'Checks and exceptions',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View reconciliation', hint: 'Checks and exceptions' },
      {
        id: 'resolve',
        label: 'Resolve exceptions',
        hint: 'Assign, resolve or reopen an exception',
      },
    ],
  },
  {
    id: 'fpna_forecast',
    label: 'Rolling forecast',
    summary: 'Rolling cash flow and scenarios',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View forecasts', hint: 'Runs, results and scenarios' },
      { id: 'create', label: 'Create scenarios', hint: 'Save a what-if scenario' },
      { id: 'run', label: 'Run forecasts', hint: 'Start a forecast run' },
    ],
  },
  {
    id: 'fpna_insight',
    label: 'Financial insights',
    summary: 'Rule-based insights with evidence',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View insights', hint: 'Insights and their evidence' },
      { id: 'run', label: 'Run analyses', hint: 'Analyse a forecast' },
      { id: 'review', label: 'Review or dismiss', hint: 'Record a review; changes nothing' },
    ],
  },
  {
    id: 'fpna_close',
    label: 'Month close',
    summary: 'Preparing, approving and reopening a close',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View closes', hint: 'Closures, blockers and checks' },
      { id: 'prepare', label: 'Prepare a close', hint: 'Safe to repeat' },
      { id: 'act', label: 'Decide a close', hint: 'Approve and lock a month' },
      {
        id: 'reopen',
        label: 'Request reopening',
        hint: 'A separate request, decided by someone else',
      },
    ],
  },
  {
    id: 'fpna_approval',
    label: 'Financial approvals',
    summary: 'The FP&A approval queue',
    group: 'crm',
    permissions: [{ id: 'view', label: 'View approvals', hint: 'Decisions waiting at each level' }],
  },
  {
    id: 'fpna_audit',
    label: 'FP&A audit',
    summary: 'Audit trail of financial planning',
    group: 'crm',
    permissions: [{ id: 'view', label: 'View the audit trail', hint: 'Who changed what and why' }],
  },
  {
    id: 'fpna_report',
    label: 'FP&A reports',
    summary: 'Exports',
    group: 'crm',
    permissions: [
      { id: 'export', label: 'Export reports', hint: 'Prepare and download authorized reports' },
    ],
  },
  {
    id: 'owners',
    label: 'Owners',
    summary: 'Bookings, owner directory, KYC and contracts',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View bookings and owners', hint: 'Base columns, documents, contracts' },
      {
        id: 'view_extended',
        label: 'See extended booking fields',
        hint: 'Agreement, registration, loan and possession details',
      },
      {
        id: 'edit',
        label: 'Edit owners and bookings',
        hint: 'Add owners, buyers, documents; submit KYC',
      },
      { id: 'verify_kyc', label: 'Verify KYC', hint: 'Approve or reject submitted KYC' },
      { id: 'reveal_pan', label: 'Reveal full PAN', hint: 'Rate limited and audited' },
      { id: 'contracts', label: 'Generate contracts', hint: 'Printable copies and signed scan' },
      {
        id: 'manage_templates',
        label: 'Manage contract templates',
        hint: 'Also: regenerate signed contracts, erase personal data',
      },
      { id: 'notify', label: 'Send updates to owners', hint: 'Progress notices' },
      { id: 'snags', label: 'Manage snags & requests', hint: 'Log and track customer snags' },
      { id: 'handover', label: 'Manage key handover', hint: 'Complete possession checklists' },
    ],
  },
  {
    id: 'partners',
    label: 'Partners',
    summary: 'Channel partners, empanelment and commission rules',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View partners', hint: 'Partner list, profiles and rules' },
      { id: 'manage', label: 'Manage partners', hint: 'Add, edit, empanel, commission rules' },
      { id: 'approve', label: 'Approve partners', hint: 'Approve, suspend and terminate' },
      {
        id: 'commission_approve',
        label: 'Approve commissions',
        hint: 'Approve eligible installments',
      },
      { id: 'commission_pay', label: 'Pay commissions', hint: 'Record commission payouts' },
      { id: 'reveal_bank', label: 'Reveal PAN and bank', hint: 'Full values, audited each time' },
      {
        id: 'portal',
        label: 'Use the partner portal',
        hint: 'Own leads, bookings and commission only',
      },
    ],
  },
  {
    id: 'presales',
    label: 'Pre-Sales',
    summary: 'Telecalling, lead qualification, follow-ups and site visit scheduling',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View pre-sales workspace', hint: 'All, New, My and Qualified leads' },
      { id: 'edit', label: 'Edit pre-sales leads', hint: 'Log calls and follow-up tasks' },
      {
        id: 'qualify',
        label: 'Qualify leads',
        hint: 'Capture budget, configuration and loan readiness',
      },
      {
        id: 'schedule_visit',
        label: 'Schedule site visits',
        hint: 'Book visits and hand off to Sales',
      },
      { id: 'assign', label: 'Assign pre-sales owners', hint: 'Route leads across telecallers' },
    ],
  },
  {
    id: 'postsales',
    label: 'Post-Sales CRM',
    summary: '11-step bookings, Customer 360, agreements, handover and snags',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View post-sales CRM', hint: 'Bookings, Customer 360 and snags' },
      {
        id: 'edit',
        label: 'Manage bookings & agreements',
        hint: 'Edit booking steps and registration',
      },
      { id: 'verify_kyc', label: 'Verify customer KYC', hint: 'Approve or reject applicant KYC' },
      { id: 'handover', label: 'Complete key handover', hint: 'Sign off possession checklists' },
      { id: 'snags', label: 'Manage customer snags', hint: 'Log and assign post-sales defects' },
      {
        id: 'snags_resolve',
        label: 'Resolve snags',
        hint: 'Mark rectification done for customer verification',
      },
    ],
  },
  {
    id: 'milestones',
    label: 'Milestones',
    summary: 'Tower and unit construction milestone templates and verification queue',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View milestones', hint: 'Tower timelines and unit progress' },
      {
        id: 'manage',
        label: 'Manage milestone templates',
        hint: 'Configure slab and unit templates',
      },
      {
        id: 'submit',
        label: 'Submit completion',
        hint: 'Upload engineer/photo proof for verification',
      },
      { id: 'approve', label: 'Approve milestones', hint: 'Verify completion and unlock demands' },
    ],
  },
  {
    id: 'commhub',
    label: 'Communication Hub',
    summary: 'Manual calling, AI calling, email, WhatsApp, templates and automations',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View communication hub', hint: 'Unified outreach logs and templates' },
      { id: 'call', label: 'Place manual calls', hint: 'Click-to-call and log outcomes' },
      { id: 'ai_call', label: 'Trigger AI calls', hint: 'Launch automated AI voice calls' },
      { id: 'send', label: 'Send Email & WhatsApp', hint: 'Dispatch messages with consent checks' },
      {
        id: 'manage_templates',
        label: 'Manage templates',
        hint: 'Create and approve message templates',
      },
      {
        id: 'manage_automations',
        label: 'Manage automations',
        hint: 'Configure event-driven triggers',
      },
    ],
  },
  {
    id: 'reports',
    label: 'Reports & Admin',
    summary: 'Cross-module CRM reports and exports',
    group: 'crm',
    permissions: [
      {
        id: 'view',
        label: 'View CRM reports',
        hint: 'Funnel, aging, collections and partner reports',
      },
      { id: 'export', label: 'Export CRM reports', hint: 'Download CSV and Excel reports' },
    ],
  },
  {
    id: 'hrms',
    label: 'HRMS',
    summary: 'Employees, attendance, biometrics, contract labour, safety, shifts, leave & payroll',
    group: 'hrms',
    permissions: [
      {
        id: 'view',
        label: 'View HRMS',
        hint: 'Directory, departments, attendance, workforce ops and the dashboard',
      },
      {
        id: 'manage',
        label: 'Manage people',
        hint: 'Add and edit employees and departments, set up sites and QR codes',
      },
      { id: 'recruit', label: 'Run recruitment', hint: 'Positions, candidates and hiring' },
      {
        id: 'attendance',
        label: 'Correct attendance',
        hint: 'Add entries and fix check-in and check-out times',
      },
      {
        id: 'biometrics',
        label: 'Manage biometric devices',
        hint: 'Register devices, replace keys, enrol people',
      },
      {
        id: 'labour',
        label: 'Manage contract labour',
        hint: 'Add contractors, site deployments and daily muster rolls',
      },
      {
        id: 'safety',
        label: 'Manage safety & compliance',
        hint: 'Issue work permits, toolbox talks and resolve safety incidents',
      },
      {
        id: 'shifts',
        label: 'Manage shifts, rosters & timesheets',
        hint: 'Define shifts, assign site rosters and approve timesheets',
      },
      {
        id: 'leave',
        label: 'Manage leave',
        hint: 'Configure leave policies and approve or reject leave requests',
      },
      {
        id: 'payroll',
        label: 'Manage payroll & performance',
        hint: 'Set salary structures, run monthly payroll and complete appraisals',
      },
      {
        id: 'worker_initiate',
        label: 'Start worker registration',
        hint: 'Site Manager starts a the registration of a contract worker',
      },
      {
        id: 'worker_submit',
        label: 'Submit worker details',
        hint: 'Contractor submits the details and documents of their own workers',
      },
      {
        id: 'worker_verify',
        label: 'Verify workers',
        hint: 'HR approves or rejects a registered contract worker',
      },
      {
        id: 'allocation_manage',
        label: 'Manage worker allocation',
        hint: 'Allocate workers to work orders, sites and shifts',
      },
      {
        id: 'manpower_request',
        label: 'Request manpower and transfers',
        hint: 'Ask HR for more workers and to move a deployed worker to another site',
      },
      {
        id: 'manpower_plan',
        label: 'Plan manpower',
        hint: 'Plan headcount per trade and decide manpower requests and worker transfers',
      },
      {
        id: 'attendance_record',
        label: 'Record daily labour attendance',
        hint: 'Mark contract workers present, absent or half day',
      },
      {
        id: 'attendance_bulk',
        label: 'Bulk attendance',
        hint: 'Mark many contract workers at once',
      },
      {
        id: 'attendance_audit',
        label: 'Audit labour attendance',
        hint: 'Read every attendance record and its history',
      },
      {
        id: 'attendance_view_own',
        label: 'View own attendance',
        hint: 'See only your own attendance',
      },
      {
        id: 'overtime_approve',
        label: 'Approve overtime within limit',
        hint: 'Approve overtime up to the work order limit',
      },
      {
        id: 'overtime_verify',
        label: 'Verify overtime above limit',
        hint: 'HR verifies overtime above the limit',
      },
      {
        id: 'correction_initiate',
        label: 'Request attendance corrections',
        hint: 'Ask HR to change a submitted record',
      },
      {
        id: 'correction_dispute',
        label: 'Dispute attendance',
        hint: 'Contractor disputes a record of their workers',
      },
      {
        id: 'correction_approve',
        label: 'Approve attendance corrections',
        hint: 'Approve or reject correction requests',
      },
      {
        id: 'muster_generate',
        label: 'Generate and submit muster rolls',
        hint: 'Build a muster roll from attendance and submit it',
      },
      {
        id: 'muster_view',
        label: 'View muster rolls',
        hint: 'Read submitted muster rolls',
      },
      {
        id: 'muster_verify',
        label: 'Verify muster rolls',
        hint: 'HR verifies or returns a submitted muster roll',
      },
      {
        id: 'muster_lock',
        label: 'Lock muster rolls',
        hint: 'Lock a verified muster roll so it cannot be edited',
      },
      {
        id: 'wage_view',
        label: 'View wages',
        hint: 'See wage totals, not rates',
      },
      {
        id: 'wage_rate_view',
        label: 'View wage rates',
        hint: 'See daily and overtime rates',
      },
      {
        id: 'wage_manage',
        label: 'Manage wage registers',
        hint: 'Build and approve contractor wage registers',
      },
      {
        id: 'invoice_submit',
        label: 'Submit contractor invoices',
        hint: 'Contractor bills approved muster rolls',
      },
      {
        id: 'invoice_verify_manpower',
        label: 'Verify invoice manpower',
        hint: 'Site Manager confirms the manpower on an invoice',
      },
      {
        id: 'invoice_verify_records',
        label: 'Verify invoice records',
        hint: 'HR checks an invoice against locked muster rolls',
      },
      {
        id: 'payment_track',
        label: 'Track payments',
        hint: 'See payment status of invoices',
      },
      {
        id: 'payment_coordinate',
        label: 'Record contractor payments',
        hint: 'Record payments against approved invoices',
      },
      {
        id: 'sensitive_view',
        label: 'View masked sensitive data',
        hint: 'See masked PAN, ID and bank details',
      },
      {
        id: 'sensitive_reveal',
        label: 'Reveal sensitive data',
        hint: 'Full values, audited each time',
      },
      { id: 'leave_own', label: 'Request own leave', hint: 'Apply for and track your own leave' },
      {
        id: 'team_leave_approve',
        label: 'Approve team leave',
        hint: 'Decide leave for direct reports',
      },
      {
        id: 'timesheet_own',
        label: 'Fill own timesheet',
        hint: 'Record and submit your own timesheet',
      },
      {
        id: 'timesheet_approve',
        label: 'Approve timesheets',
        hint: 'Approve or return submitted timesheets',
      },
      {
        id: 'appraisal_own',
        label: 'Own appraisal',
        hint: 'See and respond to your own appraisal',
      },
      {
        id: 'safety_site',
        label: 'Site safety',
        hint: 'Safety checks and incidents on assigned sites',
      },
      {
        id: 'progress_record',
        label: 'Record daily progress',
        hint: 'Log work done per activity on assigned sites',
      },
      {
        id: 'handover_manage',
        label: 'Manage shift handovers',
        hint: 'Hand over and accept site shifts',
      },
      {
        id: 'clearance_manage',
        label: 'Manage clearances',
        hint: 'Workforce clearances and gate passes',
      },
      {
        id: 'access_manage',
        label: 'Manage HRMS access',
        hint: 'Give and change HRMS roles for people',
      },
    ],
  },
  // RC5 procurement and accounts payable: the exact keys of the 1.0.0-rc.5.1 contract (x-permission and x-action-permissions).
  {
    id: 'procurement_access',
    label: 'Procurement access',
    summary: 'Open the procurement and payables workspace for a project (RC5)',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'Open procurement', hint: 'Project context and lookups; each area below needs its own grant' },
    ],
  },
  {
    id: 'procurement_dashboard',
    label: 'Procurement overview',
    summary: 'P01 position at a cutoff',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View the overview', hint: 'Requested, committed, outstanding and overdue amounts for your scope' },
    ],
  },
  {
    id: 'procurement_setup',
    label: 'Procurement policies',
    summary: 'P02 policies, approval bindings and reference data',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View policies', hint: 'Read active and proposed policies and reference values' },
      { id: 'edit', label: 'Prepare policies', hint: 'Preview, draft and revise a policy' },
      { id: 'submit', label: 'Submit policies', hint: 'Send a policy draft for review' },
      { id: 'act', label: 'Decide policies', hint: 'Approve, return, reject or cancel (a person other than the preparer)' },
      { id: 'activate', label: 'Activate policies', hint: 'Make an approved policy effective' },
      { id: 'suspend', label: 'Suspend policies', hint: 'Suspend an active policy' },
      { id: 'manage', label: 'Manage reference data', hint: 'Add and version categories, units and tax codes' },
    ],
  },
  {
    id: 'procurement_vendor',
    label: 'Suppliers',
    summary: 'P03 supplier records',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View suppliers', hint: 'Profiles, registration and holds' },
      { id: 'edit', label: 'Prepare suppliers', hint: 'Create and revise supplier drafts' },
      { id: 'submit', label: 'Submit suppliers', hint: 'Send a supplier for verification' },
      { id: 'act', label: 'Decide suppliers', hint: 'Approve, return, reject or cancel' },
      { id: 'activate', label: 'Activate suppliers', hint: 'Make an approved supplier usable' },
      { id: 'suspend', label: 'Suspend suppliers', hint: 'Suspend a supplier; dependent payments are held' },
    ],
  },
  {
    id: 'procurement_beneficiary',
    label: 'Supplier bank details',
    summary: 'P03 beneficiary proposals; details are always masked',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View beneficiaries', hint: 'Masked account, bank and verification state' },
      { id: 'create', label: 'Propose bank details', hint: 'Enter a new or changed account with clean proof' },
      { id: 'submit', label: 'Submit bank details', hint: 'Send a proposal for verification' },
      { id: 'verify', label: 'Verify bank details', hint: 'Independent verification with evidence' },
      { id: 'act', label: 'Decide bank details', hint: 'Approve or reject (a third person)' },
      { id: 'suspend', label: 'Suspend bank details', hint: 'Stop using a beneficiary' },
    ],
  },
  {
    id: 'procurement_catalogue',
    label: 'Materials, services and stores',
    summary: 'P04 item, service and store masters',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View catalogue', hint: 'Items, services, units, stores and balances' },
      { id: 'edit', label: 'Prepare catalogue', hint: 'Create and revise masters' },
      { id: 'submit', label: 'Submit catalogue', hint: 'Send a master for approval' },
      { id: 'act', label: 'Decide catalogue', hint: 'Approve, return, reject or cancel' },
      { id: 'activate', label: 'Activate catalogue', hint: 'Make an approved master usable' },
      { id: 'suspend', label: 'Suspend catalogue', hint: 'Deactivate a master with no active dependency' },
    ],
  },
  {
    id: 'procurement_request',
    label: 'Purchase requisitions',
    summary: 'P05 and P06',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View requisitions', hint: 'Requests, availability and budget review' },
      { id: 'edit', label: 'Prepare requisitions', hint: 'Create and revise requests' },
      { id: 'submit', label: 'Submit requisitions', hint: 'Send a request for budget review' },
      { id: 'act', label: 'Decide requisitions', hint: 'Approve (earmark), return or reject' },
      { id: 'close', label: 'Close requisitions', hint: 'Close with a recorded residual disposition' },
    ],
  },
  {
    id: 'procurement_sourcing',
    label: 'RFQs and awards',
    summary: 'P07, P09 and supplier performance (P26)',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View sourcing', hint: 'RFQs, comparisons, awards and performance' },
      { id: 'edit', label: 'Prepare sourcing', hint: 'Create and revise RFQs and awards' },
      { id: 'submit', label: 'Submit sourcing', hint: 'Send an RFQ or award for approval' },
      { id: 'act', label: 'Decide sourcing', hint: 'Approve, return, reject or cancel' },
      { id: 'issue', label: 'Issue RFQs', hint: 'Issue internally; nothing is emailed' },
      { id: 'close', label: 'Close bidding', hint: 'Close an RFQ and lock its bids' },
    ],
  },
  {
    id: 'procurement_quote',
    label: 'Supplier quotations',
    summary: 'P08',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View quotations', hint: 'Only what your role may see of competing bids' },
      { id: 'edit', label: 'Capture quotations', hint: 'Enter and revise offers with evidence' },
      { id: 'submit', label: 'Submit quotations', hint: 'Send a quotation for review, or withdraw it' },
      { id: 'act', label: 'Decide quotations', hint: 'Approve, return, reject or cancel' },
    ],
  },
  {
    id: 'procurement_order',
    label: 'Purchase orders',
    summary: 'P10 and P11',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View orders', hint: 'Orders, revisions, delivery and residuals' },
      { id: 'edit', label: 'Prepare orders', hint: 'Create, revise and amend orders' },
      { id: 'submit', label: 'Submit orders', hint: 'Send for approval; request cancellation' },
      { id: 'act', label: 'Decide orders', hint: 'Approve (commits budget), return, reject or cancel' },
      { id: 'issue', label: 'Issue orders', hint: 'Issue an approved order internally' },
      { id: 'close', label: 'Close orders', hint: 'Close residual quantities' },
    ],
  },
  {
    id: 'procurement_receive',
    label: 'Receipts and returns',
    summary: 'P12, P13 and P15',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View receipts', hint: 'Goods receipts, service acceptance and returns' },
      { id: 'edit', label: 'Prepare receipts', hint: 'Record deliveries, acceptance and returns' },
      { id: 'submit', label: 'Submit receipts', hint: 'Send for approval; request reversal' },
      { id: 'act', label: 'Decide receipts', hint: 'Approve, return, reject, cancel or reverse' },
      { id: 'post', label: 'Post receipts', hint: 'Post a receipt or return' },
    ],
  },
  {
    id: 'procurement_quality',
    label: 'Quality inspection',
    summary: 'P14',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View inspections', hint: 'Pending, accepted, rejected and quarantined' },
      { id: 'edit', label: 'Prepare inspections', hint: 'Record inspection results' },
      { id: 'submit', label: 'Submit inspections', hint: 'Send for approval; request reversal' },
      { id: 'act', label: 'Decide inspections', hint: 'Approve, return, reject, cancel or reverse' },
      { id: 'post', label: 'Post inspections', hint: 'Post accepted and rejected quantities' },
    ],
  },
  {
    id: 'procurement_stock',
    label: 'Stock ledger',
    summary: 'P16 material stock (not flats or parking)',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View stock', hint: 'Balances and movements' },
      { id: 'edit', label: 'Prepare stock documents', hint: 'Opening, issue, transfer, site return and adjustment' },
      { id: 'submit', label: 'Submit stock documents', hint: 'Send for approval; request reversal' },
      { id: 'act', label: 'Decide stock documents', hint: 'Approve, return, reject, cancel or reverse' },
      { id: 'post', label: 'Post stock documents', hint: 'Post stock movements' },
    ],
  },
  {
    id: 'procurement_invoice',
    label: 'Supplier invoices',
    summary: 'P17 and P18',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View invoices', hint: 'Invoices and three-way match' },
      { id: 'edit', label: 'Capture invoices', hint: 'Enter and revise invoices with evidence' },
      { id: 'submit', label: 'Submit invoices', hint: 'Send for approval; request reversal' },
      { id: 'act', label: 'Decide invoices', hint: 'Approve, return, reject, cancel or reverse' },
      { id: 'post', label: 'Post invoices', hint: 'Post with the current match' },
      { id: 'dispute', label: 'Dispute invoices', hint: 'Freeze a disputed balance' },
      { id: 'resolve', label: 'Resolve disputes', hint: 'Resolve with evidence' },
    ],
  },
  {
    id: 'procurement_adjust',
    label: 'Credits, debits and retention',
    summary: 'P19',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View adjustments', hint: 'Notes, retention and withholding' },
      { id: 'edit', label: 'Prepare adjustments', hint: 'Record credit and debit notes' },
      { id: 'submit', label: 'Submit adjustments', hint: 'Send for approval; request reversal' },
      { id: 'act', label: 'Decide adjustments', hint: 'Approve, return, reject, cancel or reverse' },
      { id: 'post', label: 'Post adjustments', hint: 'Post a note' },
    ],
  },
  {
    id: 'procurement_payment',
    label: 'Advances and payment proposals',
    summary: 'P20 and P22; no money is sent',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View payments', hint: 'Advances and proposals' },
      { id: 'edit', label: 'Prepare payments', hint: 'Create and revise advances and proposals' },
      { id: 'submit', label: 'Submit payments', hint: 'Send for approval; request cancellation' },
      { id: 'act', label: 'Decide payments', hint: 'Approve, return, reject or cancel' },
      { id: 'schedule', label: 'Schedule payments', hint: 'Schedule an approved proposal' },
      { id: 'control', label: 'Hold and release', hint: 'Hold or release a proposal (release by another person)' },
    ],
  },
  {
    id: 'procurement_settle',
    label: 'Settlements',
    summary: 'P23 payments already made outside the system',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View settlements', hint: 'Recorded and cleared settlements' },
      { id: 'edit', label: 'Record settlements', hint: 'Record an executed payment with proof' },
      { id: 'submit', label: 'Submit settlements', hint: 'Send for approval; request reversal' },
      { id: 'act', label: 'Decide settlements', hint: 'Approve, return, reject, cancel or reverse' },
      { id: 'post', label: 'Post settlements', hint: 'Post as pending bank clearance' },
    ],
  },
  {
    id: 'procurement_ap',
    label: 'Payables and commitments',
    summary: 'P21, P24, P25 and P29',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View payables', hint: 'Ageing, statements, reconciliation trace and commitments' },
    ],
  },
  {
    id: 'procurement_approval',
    label: 'Procurement approvals',
    summary: 'P27',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View approval queue', hint: 'Reviews assigned to you; deciding needs the area’s decide grant' },
    ],
  },
  {
    id: 'procurement_exception',
    label: 'Procurement exceptions',
    summary: 'P28',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View exceptions', hint: 'Issues, reminders and history' },
      { id: 'act', label: 'Work exceptions', hint: 'Assign, resolve with a correction or reopen' },
    ],
  },
  {
    id: 'procurement_audit',
    label: 'Procurement audit',
    summary: 'P30 history',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View audit history', hint: 'Masked changes, actor, reason and time' },
    ],
  },
  {
    id: 'procurement_report',
    label: 'Procurement reports',
    summary: 'P30 exports',
    group: 'crm',
    permissions: [
      { id: 'export', label: 'Export reports', hint: 'Prepare and download reports your scope allows' },
    ],
  },
  {
    id: 'procurement_file',
    label: 'Procurement documents',
    summary: 'Evidence on every procurement and payables document',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View documents', hint: 'Open clean evidence' },
      { id: 'upload', label: 'Upload documents', hint: 'Attach evidence; files are scanned first' },
    ],
  },
  {
    id: 'users',
    label: 'Users',
    summary: 'People and invitations',
    group: 'platform',
    permissions: [
      { id: 'invite', label: 'Invite users', hint: 'Send, resend and revoke invitations' },
      { id: 'manage', label: 'Manage users', hint: 'Change roles, suspend and remove people' },
    ],
  },
  {
    id: 'roles',
    label: 'Roles',
    summary: 'Roles and permissions',
    group: 'platform',
    permissions: [{ id: 'manage', label: 'Manage roles', hint: 'Create and edit roles' }],
  },
  {
    id: 'audit',
    label: 'Audit log',
    summary: 'Who changed what',
    group: 'platform',
    permissions: [{ id: 'view', label: 'View audit log', hint: 'Read and export the log' }],
  },
]

export const permissionKey = (moduleId: string, permissionId: string) =>
  `${moduleId}.${permissionId}`

export const ALL_KEYS = MODULES.flatMap((m) => m.permissions.map((p) => permissionKey(m.id, p.id)))

export type Role = {
  id: string
  name: string
  description: string
  /** System roles are locked: they always have every permission. */
  system?: boolean
  userCount?: number
  grants: Record<string, boolean>
}

export type SiteConfig = { roles: Role[] }

export const grantsFrom = (on: (key: string) => boolean): Record<string, boolean> =>
  Object.fromEntries(ALL_KEYS.map((k) => [k, on(k)]))

const fromApiRole = (r: ApiRole): Role => {
  const held = new Set(r.permissions.map(toUiKey))
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    system: r.is_system,
    userCount: r.user_count,
    grants: grantsFrom((k) => held.has(k)),
  }
}

const keysOf = (role: Role): string[] => ALL_KEYS.filter((k) => role.grants[k]).map(toApiKey)

/** The organization's roles, as the server has them. Edit a draft, then `saveSiteConfig`. */
export const siteConfig = createStore<SiteConfig>({ roles: [] })

export async function loadSiteConfig(): Promise<void> {
  const roles = await authedFetch<ApiRole[]>('/admin/roles')
  siteConfig.set({ roles: roles.map(fromApiRole) })
}

/**
 * Save a draft by sending only what changed: new roles are created, changed ones updated, removed
 * ones deleted. The server enforces every rule and writes the audit log. Throws the first error,
 * after reloading what the server actually holds.
 */
export async function saveSiteConfig(next: SiteConfig): Promise<void> {
  const saved = siteConfig.get().roles
  let failure: unknown
  const attempt = async (call: () => Promise<unknown>) => {
    try {
      await call()
    } catch (error) {
      failure ??= error
    }
  }
  for (const role of next.roles) {
    const old = saved.find((r) => r.id === role.id)
    if (!old) {
      await attempt(() =>
        authedFetch('/admin/roles', {
          method: 'POST',
          body: { name: role.name, description: role.description, permissions: keysOf(role) },
        }),
      )
    } else if (
      !old.system &&
      (old.name !== role.name ||
        old.description !== role.description ||
        keysOf(old).join() !== keysOf(role).join())
    ) {
      await attempt(() =>
        authedFetch(`/admin/roles/${role.id}`, {
          method: 'PATCH',
          body: { name: role.name, description: role.description, permissions: keysOf(role) },
        }),
      )
    }
  }
  for (const old of saved) {
    if (!next.roles.some((r) => r.id === old.id)) {
      await attempt(() => authedFetch(`/admin/roles/${old.id}`, { method: 'DELETE' }))
    }
  }
  await loadSiteConfig()
  if (failure) throw failure
}

export const countGranted = (role: Role) => ALL_KEYS.filter((k) => role.grants[k]).length
