import { Link } from 'react-router-dom'
import { Activity, Bell, Building2, ShieldCheck, Users, type LucideIcon } from 'lucide-react'
import { Card, IconTile, Text } from '@shared/components'
import { cn } from '@shared/utils/cn'
import type { Kpi } from '../data'
import Skeleton from './Skeleton'

const ICONS: Record<Kpi['key'], LucideIcon> = {
  projects: Building2,
  sites: Activity,
  users: Users,
  modules: ShieldCheck,
  alerts: Bell,
}

/** One organization figure: icon, number, and a line of real context when there is one. */
export default function StatCard({
  kpi,
  to,
  loading,
}: {
  kpi: Kpi
  to?: string
  /** True while the live figures are still on their way. */
  loading?: boolean
}) {
  const waiting = loading && kpi.value === '—'
  const card = (
    <Card
      padded={false}
      className={cn(
        'flex h-full min-h-[104px] flex-col gap-2 p-[14px] sm:p-card',
        to && 'transition-colors hover:border-brand focus-visible:border-brand',
        kpi.key === 'alerts' && kpi.tone === 'amber' && 'border-warning/30 bg-warning-soft/40',
      )}
    >
      <div className="flex items-center gap-2">
        <IconTile icon={ICONS[kpi.key]} size="sm" tone={kpi.tone} />
        <Text variant="caption" tone="muted" className="truncate font-medium">
          {kpi.label}
        </Text>
      </div>
      {waiting ? (
        <Skeleton className="mt-1 h-[28px] w-[56px]" />
      ) : (
        <Text variant="stat" className="tabular-nums">
          {kpi.value}
        </Text>
      )}
      {kpi.hint && !waiting && (
        <Text variant="caption" tone="muted" className="mt-auto">
          {kpi.hint}
        </Text>
      )}
    </Card>
  )
  if (!to) return card
  return (
    <Link
      to={to}
      aria-label={`${kpi.label}: ${kpi.value}`}
      className="block h-full rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/35"
    >
      {card}
    </Link>
  )
}
