import type { ReactNode } from 'react'

type PageHeaderProps = {
  eyebrow?: string
  title: string
  subtitle?: ReactNode
  actions?: ReactNode
}

/** Eyebrow + big title + description on the left, page actions on the right. */
export default function PageHeader({ eyebrow, title, subtitle, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
      <div className="min-w-0">
        {eyebrow && (
          <div className="mb-1 text-eyebrow uppercase text-foreground-muted">{eyebrow}</div>
        )}
        <h1 className="text-title text-foreground-ink">{title}</h1>
        {subtitle && (
          <p className="mt-1 max-w-[680px] text-body text-foreground-muted">{subtitle}</p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 md:justify-end">{actions}</div>
      )}
    </header>
  )
}
