import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import { cn } from '@shared/utils/cn'
import BookingsPage from './BookingsPage'
import DirectoryPage from './DirectoryPage'

const TABS = [
  ['Bookings', '/owners/bookings'],
  ['Owner directory', '/owners/directory'],
] as const

/** Owners routes, mounted at /owners/* by the app. */
export default function OwnersModule() {
  return (
    <div className="flex flex-col gap-4">
      <nav
        aria-label="Owners sections"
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
      <Routes>
        <Route index element={<Navigate to="bookings" replace />} />
        <Route path="bookings" element={<BookingsPage />} />
        <Route path="directory" element={<DirectoryPage />} />
        <Route path="*" element={<Navigate to="bookings" replace />} />
      </Routes>
    </div>
  )
}
