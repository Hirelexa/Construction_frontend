import type { PropsWithChildren } from 'react'
import Sidebar from './Sidebar'

/** Page frame shared by every module: sidebar + fluid content area. */
export default function AppShell({ children }: PropsWithChildren) {
  return (
    <div className="min-h-screen bg-canvas font-sans lg:flex">
      <Sidebar />
      <main className="min-w-0 flex-1 px-4 pt-5 pb-8 sm:px-6 sm:pt-7 lg:px-page-x lg:pt-page-y lg:pb-[40px]">
        {children}
      </main>
    </div>
  )
}
