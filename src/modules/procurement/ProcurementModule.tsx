import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { EmptyState } from '@shared/components'
import { useSession } from '@shared/auth/session'
import { hasPermission } from '@shared/auth/useCan'
import { ProcurementProvider, screen, type ScreenId } from './core'
import { OverviewPage } from './overview/OverviewPage'
import { SetupPage } from './setup'
import { VendorsPage } from './vendors'
import { CataloguePage } from './catalogue'
import { BudgetReviewPage, RequisitionsPage } from './requisitions'
import { AwardsPage, QuotesPage, RfqsPage } from './tenders'
import { OrdersPage, TrackingPage } from './orders'
import { ReceiptsPage, ServicesPage } from './receiving'
import { QualityPage } from './quality'
import { ReturnsPage } from './returns'
import { StockPage } from './stock'
import { PerformancePage } from './performance'

/**
 * One P screen behind its view grants (any of `screen(id).view`). This only decides what is offered: the server checks every
 * request, and an automation grant alone (fpna_automation:*) opens nothing here.
 */
export function ScreenGate({ id, children }: { id: ScreenId; children: ReactNode }) {
  const session = useSession()
  const s = screen(id)
  if (!s.view.some((p) => hasPermission(session, p)))
    return (
      <EmptyState
        title={`You cannot open ${s.title.toLowerCase()}`}
        description="Your role does not include this. Ask an administrator if you need it."
      />
    )
  return <>{children}</>
}

const at = (id: ScreenId) => `${screen(id).path.replace('/procurement/', '')}/*`

/** /procurement/*: the procurement and site-and-stores workspaces (P01–P16, P26). Each P screen has one canonical address. */
export function ProcurementModule() {
  return (
    <ProcurementProvider>
      <Routes>
        <Route index element={<Navigate to="overview" replace />} />
        <Route path="overview" element={<ScreenGate id="P01"><OverviewPage /></ScreenGate>} />
        <Route path={at('P02')} element={<ScreenGate id="P02"><SetupPage /></ScreenGate>} />
        <Route path={at('P03')} element={<ScreenGate id="P03"><VendorsPage /></ScreenGate>} />
        <Route path={at('P04')} element={<ScreenGate id="P04"><CataloguePage /></ScreenGate>} />
        <Route path={at('P05')} element={<ScreenGate id="P05"><RequisitionsPage /></ScreenGate>} />
        <Route path={at('P06')} element={<ScreenGate id="P06"><BudgetReviewPage /></ScreenGate>} />
        <Route path={at('P07')} element={<ScreenGate id="P07"><RfqsPage /></ScreenGate>} />
        <Route path={at('P08')} element={<ScreenGate id="P08"><QuotesPage /></ScreenGate>} />
        <Route path={at('P09')} element={<ScreenGate id="P09"><AwardsPage /></ScreenGate>} />
        <Route path={at('P10')} element={<ScreenGate id="P10"><OrdersPage /></ScreenGate>} />
        <Route path={at('P11')} element={<ScreenGate id="P11"><TrackingPage /></ScreenGate>} />
        <Route path={at('P12')} element={<ScreenGate id="P12"><ReceiptsPage /></ScreenGate>} />
        <Route path={at('P13')} element={<ScreenGate id="P13"><ServicesPage /></ScreenGate>} />
        <Route path={at('P14')} element={<ScreenGate id="P14"><QualityPage /></ScreenGate>} />
        <Route path={at('P15')} element={<ScreenGate id="P15"><ReturnsPage /></ScreenGate>} />
        <Route path={at('P16')} element={<ScreenGate id="P16"><StockPage /></ScreenGate>} />
        <Route path={at('P26')} element={<ScreenGate id="P26"><PerformancePage /></ScreenGate>} />
        <Route path="*" element={<EmptyState title="Page not found" description="This procurement page does not exist." />} />
      </Routes>
    </ProcurementProvider>
  )
}
