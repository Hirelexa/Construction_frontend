import { Navigate, Route, Routes } from 'react-router-dom'
import { ModuleTabs } from '@shared/components'
import BookingsPage from './BookingsPage'
import DirectoryPage from './DirectoryPage'

const TABS = [
  ['Bookings', '/owners/bookings'],
  ['Owner directory', '/owners/directory'],
] as const

/** Owners routes, mounted at /owners/* by the app. */
export default function OwnersModule() {
  return (
    <div className="flex flex-col gap-5">
      <ModuleTabs label="Owners sections" tabs={TABS} />
      <Routes>
        <Route index element={<Navigate to="bookings" replace />} />
        <Route path="bookings" element={<BookingsPage />} />
        <Route path="directory" element={<DirectoryPage />} />
        <Route path="*" element={<Navigate to="bookings" replace />} />
      </Routes>
    </div>
  )
}
