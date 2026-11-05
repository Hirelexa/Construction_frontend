import { navGroups } from './navigation'
import { cn } from '../utils/cn'

type SidebarProps = {
  active?: string
}

function NavigationGroups({ active }: SidebarProps) {
  return (
    <nav aria-label="Main navigation">
      {navGroups.map((group) => (
        <div key={group.label}>
          <div className="mt-2 flex h-6 items-center px-[10px] text-eyebrow text-sidebar-muted">
            {group.label}
          </div>
          {group.items.map((item) => (
            <div
              key={item}
              aria-current={item === active ? 'page' : undefined}
              className={cn(
                'flex h-[36px] items-center rounded-control px-[10px] text-nav',
                item === active
                  ? 'bg-sidebar-active font-semibold text-white'
                  : 'text-sidebar-text',
              )}
            >
              {item}
            </div>
          ))}
        </div>
      ))}
    </nav>
  )
}

/** Static sidebar: items are plain text, only "Overview" is active. */
export default function Sidebar({ active = 'Overview' }: SidebarProps) {
  return (
    <>
      <aside className="no-scroll hidden h-screen w-[240px] shrink-0 overflow-y-auto bg-sidebar px-[14px] pt-[22px] pb-[24px] lg:sticky lg:top-0 lg:block">
        <div className="mb-[6px] px-[10px]">
          <div className="text-eyebrow text-sidebar-muted">PLATFORM</div>
          <div className="mt-[2px] text-brand-name text-white">Super admin</div>
        </div>
        <NavigationGroups active={active} />
      </aside>

      <header className="bg-sidebar px-4 py-3 text-white sm:px-6 lg:hidden">
        <div className="flex items-center justify-between gap-4">
          <div className="text-brand-name">Super admin</div>
          <details className="group relative">
            <summary className="cursor-pointer rounded-control border border-sidebar-muted px-3 py-2 text-nav">
              Menu
            </summary>
            <div className="absolute top-full right-0 z-10 mt-2 max-h-[70vh] w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-card border border-line bg-sidebar p-3 shadow-lg">
              <NavigationGroups active={active} />
            </div>
          </details>
        </div>
      </header>
    </>
  )
}
