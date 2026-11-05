import type { ReactNode } from 'react'

type EmptyStateProps = { icon?: ReactNode; title: string; description?: string; action?: ReactNode }

export default function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-card border border-dashed border-line-input bg-surface px-4 py-10 text-center">
      {icon && <div className="text-foreground-muted">{icon}</div>}
      <h3 className="text-subheading text-foreground-ink">{title}</h3>
      {description && (
        <p className="max-w-[420px] text-desc text-foreground-muted">{description}</p>
      )}
      {action}
    </div>
  )
}
