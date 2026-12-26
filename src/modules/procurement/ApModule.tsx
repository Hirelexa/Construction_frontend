import { Navigate, Route, Routes } from 'react-router-dom'
import { EmptyState } from '@shared/components'
import { ProcurementProvider, screen, type ScreenId } from './core'
import { ScreenGate } from './ProcurementModule'
import {
  AdjustmentsPage,
  AdvancesPage,
  AgeingPage,
  InvoicesPage,
  MatchingPage,
  ProposalsPage,
  ReconciliationPage,
  SettlementsPage,
  StatementsPage,
} from './payables'
import { ApprovalsPage } from './approvals'
import { ExceptionsPage } from './exceptions'
import { CommitmentsPage } from './commitments'
import { ReportsPage } from './reports'

const at = (id: ScreenId) => `${screen(id).path.replace('/crm/finance/ap/', '')}/*`

/**
 * /crm/finance/ap/*: accounts payable (P17–P25) and the approvals, exceptions, commitments and reports workspaces (P27–P30). It
 * sits beside Finance (/crm/finance/*) without changing it; bank matching itself stays in FP&A's reconciliation.
 */
export function ApModule() {
  return (
    <ProcurementProvider>
      <Routes>
        <Route index element={<Navigate to="invoices" replace />} />
        <Route path={at('P17')} element={<ScreenGate id="P17"><InvoicesPage /></ScreenGate>} />
        <Route path={at('P18')} element={<ScreenGate id="P18"><MatchingPage /></ScreenGate>} />
        <Route path={at('P19')} element={<ScreenGate id="P19"><AdjustmentsPage /></ScreenGate>} />
        <Route path={at('P20')} element={<ScreenGate id="P20"><AdvancesPage /></ScreenGate>} />
        <Route path={at('P21')} element={<ScreenGate id="P21"><AgeingPage /></ScreenGate>} />
        <Route path={at('P22')} element={<ScreenGate id="P22"><ProposalsPage /></ScreenGate>} />
        <Route path={at('P23')} element={<ScreenGate id="P23"><SettlementsPage /></ScreenGate>} />
        <Route path={at('P24')} element={<ScreenGate id="P24"><ReconciliationPage /></ScreenGate>} />
        <Route path={at('P25')} element={<ScreenGate id="P25"><StatementsPage /></ScreenGate>} />
        <Route path={at('P27')} element={<ScreenGate id="P27"><ApprovalsPage /></ScreenGate>} />
        <Route path={at('P28')} element={<ScreenGate id="P28"><ExceptionsPage /></ScreenGate>} />
        <Route path={at('P29')} element={<ScreenGate id="P29"><CommitmentsPage /></ScreenGate>} />
        <Route path={at('P30')} element={<ScreenGate id="P30"><ReportsPage /></ScreenGate>} />
        <Route path="*" element={<EmptyState title="Page not found" description="This accounts payable page does not exist." />} />
      </Routes>
    </ProcurementProvider>
  )
}
