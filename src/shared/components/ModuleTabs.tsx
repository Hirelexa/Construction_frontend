import { NavLink } from 'react-router-dom'
import { cn } from '../utils/cn'

type ModuleTabsProps = { label: string; tabs: readonly (readonly [string, string])[] }

/** Section tabs shown at the top of a multi-page module (Sales, Finance, Owners). */
export default function ModuleTabs({ label, tabs }: ModuleTabsProps) {
  return (
    <nav aria-label={label} className="no-scroll overflow-x-auto border-b border-line">
      <div className="flex w-max gap-2">
        {tabs.map(([text, to]) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                '-mb-px border-b-2 px-3 pt-1 pb-[10px] text-body font-medium whitespace-nowrap transition-colors',
                isActive
                  ? 'border-brand text-brand'
                  : 'border-transparent text-foreground-muted hover:text-foreground-ink',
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
