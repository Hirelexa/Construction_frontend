import { Handshake } from 'lucide-react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { useCan } from '@shared/auth/useCan'
import { EmptyState } from '@shared/components'
import { cn } from '@shared/utils/cn'
import MarketingTabs from '../MarketingTabs'
import CommissionRulesPage from './CommissionRulesPage'
import PartnerCommissionsPage from './PartnerCommissionsPage'
import PartnerDetailPage from './PartnerDetailPage'
import PartnerListPage from './PartnerListPage'
import PartnersReportPage from './PartnersReportPage'

const SECTIONS = [
  ['Partner list', '/crm/partners', true],
  ['Commission rules', '/crm/partners/commission-rules', false],
  ['Commissions ledger', '/crm/partners/commissions', false],
  ['Reports', '/crm/partners/reports', false],
] as const

/**
 * Channel partners, the third group of Marketing: mounted at /crm/marketing/partners/* by the app.
 * Partners belong to the organization, not to the selected project.
 */
export default function PartnersModule() {
  if (!useCan('partners:view')) {
    return (
      <EmptyState
        icon={<Handshake size={28} />}
        title="You do not have access to partners"
        description="Ask an administrator for the View partners permission."
      />
    )
  }
  return (
    <div className="flex flex-col gap-4">
      <MarketingTabs />
      <nav
        aria-label="Partners sections"
        className="inline-flex w-fit gap-1 rounded-full border border-line bg-surface p-[3px]"
      >
        {SECTIONS.map(([label, to, end]) => (
          <NavLink
            key={to}
            to={to}
            end={end}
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
        <Route index element={<PartnerListPage />} />
        <Route path="commission-rules" element={<CommissionRulesPage />} />
        <Route path="commissions" element={<PartnerCommissionsPage />} />
        <Route path="reports" element={<PartnersReportPage />} />
        <Route path=":partnerId" element={<PartnerDetailPage />} />
        <Route path="*" element={<Navigate to="/crm/partners" replace />} />
      </Routes>
    </div>
  )
}
