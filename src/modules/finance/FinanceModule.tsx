import { Navigate, Route, Routes } from 'react-router-dom'
import { ModuleTabs } from '@shared/components'
import CashFlowPage from './CashFlowPage'
import InvoicesPage from './InvoicesPage'
import ReconciliationPage from './ReconciliationPage'

const TABS = [
  ['Invoices & payments', '/finance/invoices'],
  ['Cash flow & P&L', '/finance/cash-flow'],
  ['Reconciliation', '/finance/reconciliation'],
] as const

/** Finance routes, mounted at /finance/* by the app. */
export default function FinanceModule() {
  return (
    <div className="flex flex-col gap-5">
      <ModuleTabs label="Finance sections" tabs={TABS} />
      <Routes>
        <Route index element={<Navigate to="invoices" replace />} />
        <Route path="invoices" element={<InvoicesPage />} />
        <Route path="cash-flow" element={<CashFlowPage />} />
        <Route path="reconciliation" element={<ReconciliationPage />} />
        <Route path="*" element={<Navigate to="invoices" replace />} />
      </Routes>
    </div>
  )
}
