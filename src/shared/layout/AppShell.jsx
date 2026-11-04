import Sidebar from './Sidebar'

/** Page frame shared by every module: sidebar + fluid content area. */
export default function AppShell({ children }) {
  return (
    <div className="flex min-h-screen bg-canvas font-sans">
      <Sidebar />
      <main className="flex-1 min-w-0 px-[34px] pt-[28px] pb-[40px]">{children}</main>
    </div>
  )
}
