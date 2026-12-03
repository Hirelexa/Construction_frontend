import { Navigate, Route, Routes } from 'react-router-dom'
import { ToastProvider } from '@shared/components'
import SalesLayout from './SalesLayout'
import EntityDetailPage from './detail/EntityDetailPage'
import BookingDetailPage from './pages/BookingDetailPage'
import BookingsPage from './pages/BookingsPage'
import LeadsPage from './pages/LeadsPage'
import OpportunitiesPage from './pages/OpportunitiesPage'
import SiteVisitsPage from './pages/SiteVisitsPage'
import TargetsPage from './pages/TargetsPage'

/** All Sales routes, mounted at /sales/* by the app. */
export default function SalesModule() {
  return (
    <ToastProvider>
      <Routes>
        <Route element={<SalesLayout />}>
          <Route index element={<Navigate to="leads" replace />} />
          <Route path="leads" element={<LeadsPage />} />
          <Route path="leads/:leadId" element={<EntityDetailPage kind="lead" />} />
          <Route path="qualified-leads" element={<OpportunitiesPage />} />
          <Route path="qualified-leads/:oppId" element={<EntityDetailPage kind="opportunity" />} />
          <Route path="opportunities" element={<OpportunitiesPage />} />
          <Route path="opportunities/:oppId" element={<EntityDetailPage kind="opportunity" />} />
          <Route path="site-visits" element={<SiteVisitsPage />} />
          <Route path="targets" element={<TargetsPage />} />
          <Route path="bookings" element={<BookingsPage />} />
          <Route path="bookings/:bookingId" element={<BookingDetailPage />} />
          <Route path="documents" element={<Navigate to="/crm/bookings/documents" replace />} />
          <Route path="*" element={<Navigate to="leads" replace />} />
        </Route>
      </Routes>
    </ToastProvider>
  )
}
