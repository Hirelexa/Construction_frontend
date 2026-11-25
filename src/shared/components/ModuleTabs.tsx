import { NavLink } from 'react-router-dom'
import { cn } from '../utils/cn'

type ModuleTabsProps = { label: string; tabs: readonly (readonly [string, string])[] }

/** Section switcher shown at the top of a multi-page module (Sales, Finance, Owners). */
export default function ModuleTabs({ label, tabs }: ModuleTabsProps) {
  return (
    <nav aria-label={label} className="no-scroll -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <div className="inline-flex w-max gap-1 rounded-full bg-white/70 p-1 ring-1 ring-line backdrop-blur">
        {tabs.map(([text, to]) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                'rounded-full px-4 py-[7px] text-body font-medium whitespace-nowrap transition-colors',
                isActive
                  ? 'bg-foreground-ink text-white shadow-[0_2px_6px_-2px_rgb(16_40_34/0.4)]'
                  : 'text-foreground-muted hover:bg-white hover:text-foreground-ink',
              )
            }
          >
            {text}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
