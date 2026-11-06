import type { PropsWithChildren } from 'react'
import Sidebar from './Sidebar'

/** Page frame shared by every module: sidebar + fluid content area. */
export default function AppShell({ children }: PropsWithChildren) {
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-canvas font-sans lg:flex-row">
      <Sidebar />
      <main className="no-scroll min-h-0 min-w-0 flex-1 overflow-y-auto">{children}</main>
    </div>
  )
}
