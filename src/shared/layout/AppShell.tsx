import type { PropsWithChildren } from 'react'
import Sidebar from './Sidebar'

/** Page frame shared by every module: sidebar + fluid content area. */
export default function AppShell({ children }: PropsWithChildren) {
  return (
    <div className="flex min-h-screen bg-canvas font-sans">
      <Sidebar />
      <main className="min-w-0 flex-1 px-page-x pt-page-y pb-[40px]">{children}</main>
    </div>
  )
}
