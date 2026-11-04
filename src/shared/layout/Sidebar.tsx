import { navGroups } from './navigation'
import { cn } from '../utils/cn'

type SidebarProps = {
  active?: string
}

/** Static sidebar: items are plain text, only "Overview" is active. */
export default function Sidebar({ active = 'Overview' }: SidebarProps) {
  return (
    <aside className="no-scroll w-[240px] shrink-0 bg-sidebar h-screen sticky top-0 overflow-y-auto px-[14px] pt-[22px] pb-[24px]">
      <div className="px-[10px] mb-[6px]">
        <div className="text-eyebrow text-sidebar-muted">PLATFORM</div>
        <div className="text-brand-name text-white mt-[2px]">Super admin</div>
      </div>
      {navGroups.map((group) => (
        <div key={group.label}>
          <div className="px-[10px] mt-[7px] h-[24px] flex items-center text-eyebrow text-sidebar-muted">
            {group.label}
          </div>
          {group.items.map((item) => (
            <div
              key={item}
              className={cn(
                'h-[35.6px] px-[10px] flex items-center rounded-control text-nav',
                item === active
                  ? 'bg-sidebar-active text-white font-semibold'
                  : 'text-sidebar-text',
              )}
            >
              {item}
            </div>
          ))}
        </div>
      ))}
    </aside>
  )
}
