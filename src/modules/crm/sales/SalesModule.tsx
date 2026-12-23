import { Navigate, Route, Routes } from 'react-router-dom'
import { ToastProvider } from '@shared/components'
import SalesLayout from './SalesLayout'
import EntityDetailPage from './detail/EntityDetailPage'
import BookingDetailPage from './pages/BookingDetailPage'
import BookingRequestsPage from './pages/BookingRequestsPage'
import BookingsPage from './pages/BookingsPage'
import LeadsPage from './pages/LeadsPage'
import NegotiationsPage from './pages/NegotiationsPage'
import OpportunitiesPage from './pages/OpportunitiesPage'
import SalesCostSheetsPage from './pages/SalesCostSheetsPage'
import SiteVisitsPage from './pages/SiteVisitsPage'
import TargetsPage from './pages/TargetsPage'
import { PermissionGate } from '@shared/planning'
import PlanComparePage from './planning/PlanComparePage'
import PlanDetailPage from './planning/PlanDetailPage'
import PlanWizardPage from './planning/PlanWizardPage'
import PlanningListPage from './planning/PlanningListPage'
import PlanningTransferPage from './planning/transfer/PlanningTransferPage'
import TemperatureLeadsPage from './pages/TemperatureLeadsPage'

/** All Sales routes, mounted at /sales/* by the app. */
export default function SalesModule() {
  return (
    <ToastProvider>
      <Routes>
        <Route element={<SalesLayout />}>
          <Route index element={<Navigate to="opportunities" replace />} />
          <Route path="leads" element={<LeadsPage />} />
          <Route path="leads/:leadId" element={<EntityDetailPage kind="lead" />} />
          <Route path="qualified-leads" element={<OpportunitiesPage />} />
          <Route path="qualified-leads/:oppId" element={<EntityDetailPage kind="opportunity" />} />
          <Route path="opportunities" element={<OpportunitiesPage />} />
          <Route path="opportunities/:oppId" element={<EntityDetailPage kind="opportunity" />} />
          <Route path="site-visits" element={<SiteVisitsPage />} />
          <Route path="temperature" element={<TemperatureLeadsPage />} />
          <Route path="negotiations" element={<NegotiationsPage />} />
          <Route path="cost-sheets" element={<SalesCostSheetsPage />} />
          <Route path="booking-requests" element={<BookingRequestsPage />} />
          <Route path="targets" element={<TargetsPage />} />
          <Route
            path="planning"
            element={
              <PermissionGate any={['sales_planning:view']}>
                <PlanningListPage />
              </PermissionGate>
            }
          />
          <Route
            path="planning/new"
            element={
              <PermissionGate any={['sales_planning:create']}>
                <PlanWizardPage />
              </PermissionGate>
            }
          />
          <Route
            path="planning/transfer"
            element={
              <PermissionGate any={['planning:import', 'planning:export']}>
                <PlanningTransferPage />
              </PermissionGate>
            }
          />
          <Route
            path="planning/:planId"
            element={
              <PermissionGate any={['sales_planning:view']}>
                <PlanDetailPage />
              </PermissionGate>
            }
          />
          <Route
            path="planning/:planId/compare"
            element={
              <PermissionGate any={['sales_planning:view']}>
                <PlanComparePage />
              </PermissionGate>
            }
          />
          <Route path="bookings" element={<BookingsPage />} />
          <Route path="bookings/:bookingId" element={<BookingDetailPage />} />
          <Route path="documents" element={<Navigate to="/crm/bookings/documents" replace />} />
          <Route path="*" element={<Navigate to="/crm/sales/leads" replace />} />
        </Route>
      </Routes>
    </ToastProvider>
  )
}
