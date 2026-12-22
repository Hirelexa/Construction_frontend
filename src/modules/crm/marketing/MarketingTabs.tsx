import { NavLink } from 'react-router-dom'
import { useCan } from '@shared/auth/useCan'
import { cn } from '@shared/utils/cn'

/**
 * Marketing's two areas: physical and digital channels (the Marketing page) and channel partners
 * (the partner list, commission rules and reports). Without partner access there is one area
 * only, so no tabs are shown.
 */
export default function MarketingTabs() {
  const partners = useCan('partners:view')
  const projections = useCan('marketing_planning:view')
  const tabs = [
    ['Physical & digital marketing', '/crm/marketing', true],
    ...(projections ? ([['Projections', '/crm/marketing/projections', false]] as const) : []),
    ...(partners ? ([['Channel partners', '/crm/marketing/partners', false]] as const) : []),
  ] as const
  return (
    <nav
      aria-label="Marketing areas"
      className="flex w-full gap-6 border-b border-line text-body font-medium"
    >
      {tabs.map(([label, to, end]) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            cn(
              '-mb-px border-b-2 pb-2',
              isActive
                ? 'border-brand text-brand'
                : 'border-transparent text-foreground-body hover:text-foreground',
            )
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  )
}
