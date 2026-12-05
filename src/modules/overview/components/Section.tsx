import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { Text } from '@shared/components'

/** A titled block of the page: heading, one line saying what it is for, and an optional link. */
export default function Section({
  title,
  description,
  action,
  children,
  className,
}: {
  title: string
  description?: string
  action?: { label: string; to: string }
  children: ReactNode
  className?: string
}) {
  return (
    <section className={className}>
      <div className="mb-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <Text as="h2" variant="heading">
            {title}
          </Text>
          {description && (
            <Text variant="caption" tone="muted">
              {description}
            </Text>
          )}
        </div>
        {action && (
          <Link
            to={action.to}
            className="inline-flex shrink-0 items-center gap-1 rounded-control text-caption font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/35"
          >
            {action.label}
            <ArrowUpRight size={13} aria-hidden="true" />
          </Link>
        )}
      </div>
      {children}
    </section>
  )
}
