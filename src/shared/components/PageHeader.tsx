import type { ReactNode } from 'react'
import { Info, type LucideIcon } from 'lucide-react'

export type HeaderKpi = {
  label: string
  value: string
  /** smaller text after the value, e.g. "/ 240" */
  suffix?: string
  note?: string
  /** optional info tooltip text shown via an `i` icon beside the label */
  info?: string
  /** small icon shown before the label */
  icon?: LucideIcon
  /** 0-100: draws a progress bar under the figure */
  progress?: number
  /** colour of the figure and its bar (CSS colour or var); defaults to the brand colour */
  tone?: string
}

type PageHeaderProps = {
  /** context line above the headline, e.g. "Saturday 19 November · Cedar, Finance" */
  eyebrow?: string
  title: string
  /** Keep the title for screen readers but do not show it, when the top bar already names the page. */
  hideTitle?: boolean
  subtitle?: ReactNode
  actions?: ReactNode
  /** up to three or four headline figures, shown in a card on the right */
  kpis?: readonly HeaderKpi[]
}

/**
 * Page header band: context line, headline and summary on the left, key figures in a card on
 * the right. Page actions sit under the summary when figures are shown, otherwise on the right.
 */
export default function PageHeader({
  eyebrow,
  title,
  hideTitle,
  subtitle,
  actions,
  kpis,
}: PageHeaderProps) {
  const hasKpis = !!kpis && kpis.length > 0
  return (
    <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
      <div className="min-w-0 lg:max-w-[760px]">
        {eyebrow && <div className="text-body font-medium text-foreground-muted">{eyebrow}</div>}
        <h1
          className={
            hideTitle
              ? 'sr-only'
              : 'mt-1 text-[20px] leading-[25px] font-semibold tracking-[-0.025em] text-foreground-ink sm:text-display'
          }
        >
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 max-w-[640px] text-body text-foreground-body">{subtitle}</p>
        )}
        {hasKpis && actions && (
          <div className="mt-4 flex flex-wrap items-center gap-2">{actions}</div>
        )}
      </div>
      {hasKpis ? (
        <dl
          className="grid w-fit max-w-full shrink-0 grid-cols-1 gap-x-10 gap-y-3 rounded-card border border-line bg-surface px-5 py-[10px] shadow-[0_1px_2px_rgb(30_60_140/0.05),0_12px_30px_-16px_rgb(30_60_140/0.22)] sm:[grid-template-columns:repeat(var(--kpi-cols),minmax(120px,max-content))]"
          style={{ ['--kpi-cols' as string]: kpis.length }}
        >
          {kpis.map((k, idx) => {
            const tone = k.tone ?? 'var(--color-brand)'
            const Icon = k.icon
            const tooltipAlign = idx === kpis.length - 1 ? 'right-0' : 'left-0'
            return (
              <div key={k.label} className="flex min-w-0 flex-col">
                <dt className="flex items-center gap-2 text-body text-foreground-body">
                  {Icon && (
                    <Icon
                      size={16}
                      aria-hidden="true"
                      className="shrink-0"
                      style={{ color: tone }}
                    />
                  )}
                  {k.label}
                  {k.info && (
                    <span className="group relative inline-flex items-center">
                      <span
                        role="img"
                        tabIndex={0}
                        aria-label={`${k.label}: ${k.info}`}
                        title={k.info}
                        className="inline-flex h-4 w-4 cursor-help items-center justify-center rounded-full text-foreground-muted hover:text-foreground-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                      >
                        <Info size={14} aria-hidden="true" />
                      </span>
                      <span
                        role="tooltip"
                        className={`pointer-events-none absolute top-full ${tooltipAlign} z-20 mt-1.5 hidden w-max max-w-[220px] rounded-control border border-line bg-surface px-2.5 py-1.5 text-caption font-normal text-foreground-body shadow-popover group-hover:block group-focus-within:block`}
                      >
                        {k.info}
                      </span>
                    </span>
                  )}
                </dt>
                <dd
                  className="mt-[2px] flex items-baseline text-[20px] leading-[24px] font-bold tracking-[-0.02em] tabular-nums"
                  style={{
                    color: `color-mix(in srgb, ${tone} 82%, var(--color-foreground-ink))`,
                    fontFamily: 'var(--font-heading)',
                  }}
                >
                  {k.value}
                  {k.suffix && (
                    <span className="ml-[5px] text-[13px] leading-none font-medium text-foreground-muted">
                      {k.suffix}
                    </span>
                  )}
                </dd>
                {k.progress !== undefined && (
                  <dd
                    className="mt-[5px] h-[4px] overflow-hidden rounded-full"
                    style={{
                      background: `color-mix(in srgb, ${tone} 14%, var(--color-neutral-soft))`,
                    }}
                    aria-hidden="true"
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(0, Math.min(100, k.progress))}%`,
                        background: tone,
                      }}
                    />
                  </dd>
                )}
                {k.note && (
                  <dd className="mt-[3px] text-caption text-foreground-muted">{k.note}</dd>
                )}
              </div>
            )
          })}
        </dl>
      ) : (
        actions && (
          <div className="flex shrink-0 flex-wrap items-center gap-2 xl:justify-end xl:pt-8">
            {actions}
          </div>
        )
      )}
    </header>
  )
}
