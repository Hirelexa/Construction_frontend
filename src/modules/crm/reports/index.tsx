import { Link } from 'react-router-dom'
import { BarChart3, Building2, Handshake, TrendingUp, Wallet } from 'lucide-react'
import { findProjectId } from '@shared/api/projects'
import { useAsync } from '@shared/api/useAsync'
import { useSession } from '@shared/auth/session'
import { hasAdminPermission, hasPermission } from '@shared/auth/useCan'
import { Button, Card, EmptyState, PageHeader } from '@shared/components'
import { useProject } from '@shared/project/project'
import CommandCentreStrip from '../dashboard/CommandCentreStrip'

// Each report is a page of another module, so only people who may open that module see its card.
const REPORT_CARDS = [
  {
    title: 'Campaign & Attribution Analytics',
    description: '90-day conversion funnel, source ROI, and weekly lead trends.',
    to: '/crm/campaign/analytics',
    permission: 'marketing:view',
    icon: BarChart3,
  },
  {
    title: 'Channel Partners Performance',
    description: 'Partner-wise leads, site visits, bookings, and commission ledger.',
    to: '/crm/partners/reports',
    permission: 'partners:view',
    icon: Handshake,
  },
  {
    title: 'Cash Flow & P&L',
    description: 'Collections vs expenses, project inflows, and reconciliation.',
    to: '/crm/finance/cash-flow',
    permission: 'finance:view',
    icon: Wallet,
  },
  {
    title: 'Inflow Projections & Reminders',
    description: '6-month dynamic cash inflow forecast and milestone demand letters.',
    to: '/crm/finance/automation',
    permission: 'finance:view',
    icon: TrendingUp,
  },
  {
    title: 'Post-Sales & Snags SLA',
    description: '11-step booking lifecycle, AOS/handover, and SLA-tracked customer snags.',
    to: '/crm/owners/workflow',
    permission: 'owners:view',
    icon: Building2,
  },
] as const

export default function ReportsModule() {
  const session = useSession()
  const canAdminister = hasAdminPermission(session?.permissions)
  const cards = REPORT_CARDS.filter((card) => hasPermission(session, card.permission))
  const project = useProject()
  const resolved = useAsync(`reports:project:${project.name}`, () => findProjectId(project.name))

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="CRM"
        title="Reports & Admin"
        subtitle="Cross-module analytics, partner performance, collections, and organization controls."
        actions={
          canAdminister ? (
            <Link to="/admin">
              <Button>Open Admin Settings</Button>
            </Link>
          ) : undefined
        }
      />

      {resolved.data && <CommandCentreStrip projectId={resolved.data} />}

      {cards.length === 0 && (
        <EmptyState
          title="No reports to open yet"
          description="Each report belongs to a module. Ask an administrator to give your role access to the modules you need."
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon
          return (
            <Link key={card.to} to={card.to} className="group block">
              <Card className="h-full transition-colors group-hover:border-brand/50">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-pale text-brand">
                    <Icon size={18} />
                  </div>
                  <div>
                    <div className="text-subheading font-semibold text-foreground-ink group-hover:text-brand">
                      {card.title}
                    </div>
                    <p className="mt-1 text-caption text-foreground-muted">{card.description}</p>
                  </div>
                </div>
              </Card>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
