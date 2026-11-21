import type { ReactNode } from 'react'
import FlipNumber from './FlipNumber'

export type HeaderKpi = {
  label: string
  value: string
  note?: string
  /** 0-100: draws a thin progress bar under the counter */
  progress?: number
  /** bar colour (CSS colour or var), defaults to the brand colour */
  tone?: string
}

type PageHeaderProps = {
  /** context line above the headline, e.g. "Saturday 19 November · Cedar, Finance" */
  eyebrow?: string
  title: string
  subtitle?: ReactNode
  actions?: ReactNode
  /** up to three headline figures, shown as flip counters on the right */
  kpis?: readonly HeaderKpi[]
}

/**
 * Page header band: context line, headline and summary on the left, flip-counter KPIs on
 * the right. Page actions sit under the summary when KPIs are shown, otherwise on the right.
 */
export default function PageHeader({ eyebrow, title, subtitle, actions, kpis }: PageHeaderProps) {
  const hasKpis = !!kpis && kpis.length > 0
  return (
    <header className="flex flex-col gap-6 pt-1 xl:flex-row xl:items-start xl:justify-between">
      <div className="min-w-0 xl:max-w-[860px]">
        {eyebrow && <div className="text-body font-medium text-foreground-muted">{eyebrow}</div>}
        <h1 className="mt-1 text-[30px] leading-[36px] font-semibold tracking-[-0.025em] text-foreground-ink sm:text-display">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-2 max-w-[640px] text-[14px] leading-[21px] text-foreground-body">
            {subtitle}
          </p>
        )}
        {hasKpis && actions && (
          <div className="mt-5 flex flex-wrap items-center gap-2">{actions}</div>
        )}
      </div>
      {hasKpis ? (
        <dl className="flex flex-wrap gap-x-8 gap-y-5 xl:justify-end xl:pt-1">
          {kpis.map((k) => (
            <div key={k.label} className="flex flex-col gap-[6px]">
              <dt className="text-caption font-medium text-foreground-muted">{k.label}</dt>
              <dd>
                <FlipNumber value={k.value} />
              </dd>
              {k.progress !== undefined && (
                <dd
                  className="h-[5px] overflow-hidden rounded-full bg-[rgb(16_40_34/0.1)]"
                  aria-hidden="true"
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(0, Math.min(100, k.progress))}%`,
                      background: k.tone ?? 'var(--color-brand)',
                    }}
                  />
                </dd>
              )}
              {k.note && <dd className="text-caption text-foreground-muted">{k.note}</dd>}
            </div>
          ))}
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
