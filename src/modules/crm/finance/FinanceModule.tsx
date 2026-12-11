import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import { cn } from '@shared/utils/cn'
import CashFlowPage from './CashFlowPage'
import FinanceAutomationPage from './FinanceAutomationPage'
import FinanceProject from './FinanceProject'
import InvoicesPage from './InvoicesPage'
import ReconciliationPage from './ReconciliationPage'

const TABS = [
  ['Invoices & payments', '/crm/finance/invoices'],
  ['Cash flow & P&L', '/crm/finance/cash-flow'],
  ['Reconciliation', '/crm/finance/reconciliation'],
] as const

/** Finance routes, mounted at /finance/* by the app. */
export default function FinanceModule() {
  return (
    <div className="flex flex-col gap-4">
      <nav
        aria-label="Finance sections"
        className="inline-flex w-fit gap-1 rounded-full border border-line bg-surface p-[3px]"
      >
        {TABS.map(([label, to]) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                'rounded-full px-[14px] py-[6px] text-caption font-medium',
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
          <Route path="reconciliation" element={<ReconciliationPage />} />
          <Route path="automation" element={<FinanceAutomationPage />} />
          <Route path="*" element={<Navigate to="invoices" replace />} />
        </Routes>
      </FinanceProject>
    </div>
  )
}
