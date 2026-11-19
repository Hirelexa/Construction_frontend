import type { ReactNode } from 'react'

type PageHeaderProps = { eyebrow: string; title: string; subtitle?: string; actions?: ReactNode }

/** Eyebrow + big title + description on the left, page actions on the right. */
export default function PageHeader({ eyebrow, title, subtitle, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <div className="text-eyebrow uppercase text-foreground-muted">{eyebrow}</div>
        <h1 className="mt-[2px] text-title text-foreground-ink">{title}</h1>
        {subtitle && (
          <p className="mt-1 max-w-[640px] text-body text-foreground-muted">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}
