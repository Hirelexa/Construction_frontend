import { lazy, Suspense } from 'react'
import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import { useSession } from '@shared/auth/session'
import { hasPermission } from '@shared/auth/useCan'
import { PermissionGate } from '@shared/planning'
import { cn } from '@shared/utils/cn'
import CashFlowPage from './CashFlowPage'
import FinanceAutomationPage from './FinanceAutomationPage'
import FinanceProject from './FinanceProject'
import InvoicesPage from './InvoicesPage'
import ReconciliationPage from './ReconciliationPage'
import CashReconciliationPage from './spcf/CashReconciliationPage'
import CollectionsPage from './spcf/CollectionsPage'
import ForecastPage from './spcf/ForecastPage'
import PaymentsPage from './spcf/PaymentsPage'
import ScenariosPage from './spcf/ScenariosPage'
import StatementPage from './spcf/StatementPage'

/** Any grant of the FP&A extension (RC4) opens its section. */
const FPNA_ANY = [
  'fpna_access:view',
  'fpna_dashboard:view',
  'fpna_budget:view',
  'fpna_transfer:view',
  'fpna_fundtransfer:view',
  'fpna_revenue:view',
  'fpna_cash:view',
  'fpna_debt:view',
  'fpna_bank:view',
  'fpna_reconcile:view',
  'fpna_forecast:view',
  'fpna_insight:view',
  'fpna_close:view',
  'fpna_approval:view',
  'fpna_audit:view',
  'fpna_report:export',
] as const

const FpnaModule = lazy(() => import('./fpna/FpnaModule'))

const PAYMENT_PERMISSIONS = [
  'payment_evidence:view',
  'collections:view',
  'loans:view',
  'refunds:view',
] as const

/** A tab with `needs` shows only to roles holding one of those permissions. */
const TABS: readonly { label: string; to: string; needs?: readonly string[] }[] = [
  { label: 'Invoices & payments', to: '/crm/finance/invoices' },
  { label: 'Customer payments', to: '/crm/finance/payments', needs: PAYMENT_PERMISSIONS },
  { label: 'Cash flow & P&L', to: '/crm/finance/cash-flow' },
  { label: 'Rolling forecast', to: '/crm/finance/forecast', needs: ['forecast:view'] },
  {
    label: 'Collection matrix',
    to: '/crm/finance/collections',
    needs: ['collections:view', 'forecast:view'],
  },
  { label: 'Scenarios', to: '/crm/finance/scenarios', needs: ['forecast:view'] },
  { label: 'Cash reconciliation', to: '/crm/finance/cash-reconciliation', needs: ['finance:view'] },
  { label: 'Reconciliation', to: '/crm/finance/reconciliation' },
  { label: 'Automation', to: '/crm/finance/automation' },
  { label: 'FP&A', to: '/crm/finance/fpna/overview', needs: FPNA_ANY },
]

/** Finance routes, mounted at /finance/* by the app. */
export default function FinanceModule() {
  const user = useSession()
  const tabs = TABS.filter((t) => !t.needs || t.needs.some((p) => hasPermission(user, p)))
  return (
    <div className="flex flex-col gap-4">
      <nav
        aria-label="Finance sections"
        className="no-scroll inline-flex max-w-full w-fit gap-1 overflow-x-auto rounded-full border border-line bg-surface p-[3px]"
      >
        {tabs.map(({ label, to }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                'whitespace-nowrap rounded-full px-[14px] py-[6px] text-caption font-medium',
                isActive ? 'bg-pale text-brand' : 'text-foreground-body',
              )
            }
          >
            {label}
          </NavLink>
        ))}
      </nav>
      <FinanceProject>
        <Routes>
          <Route index element={<Navigate to="invoices" replace />} />
          <Route path="invoices" element={<InvoicesPage />} />
          <Route path="cash-flow" element={<CashFlowPage />} />
          <Route
            path="payments"
            element={
              <PermissionGate any={PAYMENT_PERMISSIONS}>
                <PaymentsPage />
              </PermissionGate>
            }
          />
          <Route
            path="forecast"
            element={
              <PermissionGate any={['forecast:view']}>
                <ForecastPage />
              </PermissionGate>
            }
          />
          <Route
            path="collections"
            element={
              <PermissionGate any={['collections:view', 'forecast:view']}>
                <CollectionsPage />
              </PermissionGate>
            }
          />
          <Route
            path="scenarios"
            element={
              <PermissionGate any={['forecast:view']}>
                <ScenariosPage />
              </PermissionGate>
            }
          />
          <Route
            path="statements/:bookingId"
            element={
              <PermissionGate any={['finance:view']}>
                <StatementPage />
              </PermissionGate>
            }
          />
          <Route
            path="cash-reconciliation"
            element={
              <PermissionGate any={['finance:view']}>
                <CashReconciliationPage />
              </PermissionGate>
            }
          />
          <Route
            path="fpna/*"
            element={
              <PermissionGate any={FPNA_ANY}>
                <Suspense fallback={<p role="status">Loading…</p>}>
                  <FpnaModule />
                </Suspense>
              </PermissionGate>
            }
          />
          <Route path="reconciliation" element={<ReconciliationPage />} />
          <Route path="automation" element={<FinanceAutomationPage />} />
          <Route path="*" element={<Navigate to="/crm/finance/invoices" replace />} />
        </Routes>
      </FinanceProject>
    </div>
  )
}
