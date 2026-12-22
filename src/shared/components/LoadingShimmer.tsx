import { cn } from '@shared/utils/cn'

function Shape({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('animate-pulse rounded-control bg-neutral-soft', className)}
    />
  )
}

export function InlineShimmer({
  label,
  className = 'h-4 w-20',
}: {
  label: string
  className?: string
}) {
  return (
    <span role="status" aria-label={label} className="inline-flex align-middle">
      <Shape className={className} />
    </span>
  )
}

export function SectionShimmer({ label, rows = 4 }: { label: string; rows?: number }) {
  return (
    <div
      role="status"
      aria-label={label}
      className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4"
    >
      <Shape className="h-4 w-1/3" />
      {Array.from({ length: rows }, (_, i) => (
        <Shape key={i} className={cn('h-4', i % 2 === 0 ? 'w-full' : 'w-4/5')} />
      ))}
    </div>
  )
}

export function TableShimmer({
  label,
  columns = 5,
  rows = 4,
}: {
  label: string
  columns?: number
  rows?: number
}) {
  const cells = (row: number) =>
    Array.from({ length: columns }, (_, column) => (
      <Shape
        key={column}
        className={cn('h-4', row === 0 ? 'w-3/4' : column % 2 === 0 ? 'w-4/5' : 'w-2/3')}
      />
    ))

  return (
    <div
      role="status"
      aria-label={label}
      className="overflow-hidden rounded-card border border-line bg-surface"
    >
      <div
        aria-hidden="true"
        className="grid gap-4 border-b border-line bg-neutral-soft px-4 py-3"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {cells(0)}
      </div>
      {Array.from({ length: rows }, (_, row) => (
        <div
          key={row}
          aria-hidden="true"
          className="grid gap-4 border-b border-line px-4 py-4 last:border-b-0"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {cells(row + 1)}
        </div>
      ))}
    </div>
  )
}

export function PageShimmer({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-4">
      <div aria-hidden="true" className="flex flex-col gap-2">
        <Shape className="h-7 w-56" />
        <Shape className="h-4 w-2/3" />
      </div>
      <div aria-hidden="true" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex flex-col gap-3 rounded-card border border-line p-4">
            <Shape className="h-4 w-1/2" />
            <Shape className="h-7 w-1/3" />
            <Shape className="h-3 w-4/5" />
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="flex flex-col gap-3 rounded-card border border-line p-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Shape key={i} className={cn('h-5', i % 2 === 0 ? 'w-full' : 'w-4/5')} />
        ))}
      </div>
    </div>
  )
}
