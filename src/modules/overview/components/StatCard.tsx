import { Link } from 'react-router-dom'
import { Activity, Bell, Building2, Info, ShieldCheck, Users, type LucideIcon } from 'lucide-react'
import { Card, Text } from '@shared/components'
import { cn } from '@shared/utils/cn'
import type { Kpi } from '../data'
import Skeleton from './Skeleton'

const ICONS: Record<Kpi['key'], LucideIcon> = {
  projects: Building2,
  sites: Activity,
  users: Users,
  roles: ShieldCheck,
  alerts: Bell,
}

/** Each figure has its own hue (see --hue-1..6 in theme.css, lifted on dark pages). */
const HUE: Record<Kpi['key'], number> = { projects: 1, sites: 3, users: 2, roles: 4, alerts: 5 }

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
  const hue = `var(--hue-${HUE[kpi.key]})`
  const card = (
    <Card
      padded={false}
      className={cn(
        'flex h-full min-h-[104px] flex-col gap-2 p-[14px] sm:p-card',
        to && 'transition-colors hover:border-brand focus-visible:border-brand',
      )}
      style={{
        background: `linear-gradient(145deg, color-mix(in srgb, ${hue} 16%, var(--color-surface)) 0%, var(--color-surface) 75%)`,
        borderColor: `color-mix(in srgb, ${hue} 28%, var(--color-line))`,
      }}
    >
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[8px] text-white"
          style={{
            background: `linear-gradient(135deg, ${hue}, color-mix(in srgb, ${hue} 70%, black))`,
            boxShadow: `0 6px 12px -6px ${hue}`,
          }}
        >
          {(() => {
            const Icon = ICONS[kpi.key]
            return <Icon size={15} strokeWidth={2.1} />
          })()}
        </span>
        <Text variant="caption" tone="muted" className="truncate font-medium">
          {kpi.label}
        </Text>
        {kpi.info && !waiting && (
          <span className="group relative ml-auto inline-flex items-center">
            <span
              role="img"
              tabIndex={0}
              aria-label={`${kpi.label}: ${kpi.info}`}
              title={kpi.info}
              className="inline-flex h-4 w-4 cursor-help items-center justify-center rounded-full text-foreground-muted hover:text-foreground-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <Info size={14} aria-hidden="true" />
            </span>
            <span
              role="tooltip"
              className="pointer-events-none absolute top-full right-0 z-20 mt-1.5 hidden w-max max-w-[200px] rounded-control border border-line bg-surface px-2.5 py-1.5 text-caption font-normal text-foreground-body shadow-popover group-hover:block group-focus-within:block"
            >
              {kpi.info}
            </span>
          </span>
        )}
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
