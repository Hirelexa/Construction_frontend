import { Navigate, Route, Routes } from 'react-router-dom'
import { ToastProvider } from '@shared/components'
import CrmLayout from './CrmLayout'
import EntityDetailPage from './detail/EntityDetailPage'
import BookingDetailPage from './pages/BookingDetailPage'
import BookingsPage from './pages/BookingsPage'
import DocumentsPage from './pages/DocumentsPage'
import LeadsPage from './pages/LeadsPage'
import OpportunitiesPage from './pages/OpportunitiesPage'

/** All CRM routes, mounted at /crm/* by the app. */
export default function CrmModule() {
  return (
    <ToastProvider>
      <div className="h-full overflow-hidden">
        <Routes>
          <Route element={<CrmLayout />}>
            <Route index element={<Navigate to="leads" replace />} />
            <Route path="leads" element={<LeadsPage />} />
            <Route path="leads/:leadId" element={<EntityDetailPage kind="lead" />} />
            <Route path="opportunities" element={<OpportunitiesPage />} />
            <Route path="opportunities/:oppId" element={<EntityDetailPage kind="opportunity" />} />
            <Route path="bookings" element={<BookingsPage />} />
            <Route path="bookings/:bookingId" element={<BookingDetailPage />} />
            <Route path="documents" element={<DocumentsPage />} />
            <Route path="*" element={<Navigate to="leads" replace />} />
          </Route>
        </Routes>
      </div>
    </ToastProvider>
  )
}
