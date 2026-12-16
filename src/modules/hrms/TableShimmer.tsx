export type ShimmerColumn = {
  id: string
  header: string
  width?: number
  variant?: 'bar' | 'pill' | 'double' | 'icon'
}

type TableShimmerProps = {
  columns: readonly ShimmerColumn[]
  rows?: number
  label?: string
}

/** Skeleton placeholder mirroring DataTable geometry while initial data loads. */
export function TableShimmer({
  columns,
  rows = 4,
  label = 'Loading table',
}: TableShimmerProps) {
  return (
    <div
      role="status"
      aria-label={label}
      className="overflow-hidden rounded-card border border-line bg-surface"
    >
      <span className="sr-only">{label}</span>
      <table className="w-full border-collapse text-body">
        <thead className="bg-canvas text-left text-label text-foreground-muted shadow-[inset_0_-1px_0_var(--color-line)]">
          <tr>
            {columns.map((col) => (
              <th
                key={col.id}
                style={{ minWidth: col.width ?? 100 }}
                className="whitespace-nowrap px-3 py-3 font-semibold tracking-[0.02em]"
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, rowIndex) => (
            <tr key={rowIndex} className="border-b border-line last:border-0">
              {columns.map((col) => (
                <td key={col.id} className="px-3 py-3.5 align-middle">
                  {col.variant === 'pill' ? (
                    <div className="h-5 w-16 animate-pulse rounded-full bg-neutral-soft" />
                  ) : col.variant === 'double' ? (
                    <div className="space-y-1.5">
                      <div className="h-4 w-28 animate-pulse rounded bg-neutral-soft" />
                      <div className="h-3 w-20 animate-pulse rounded bg-line/60" />
                    </div>
                  ) : col.variant === 'icon' ? (
                    <div className="ml-auto h-7 w-7 animate-pulse rounded-control bg-neutral-soft" />
                  ) : (
                    <div className="h-4 w-20 animate-pulse rounded bg-neutral-soft" />
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function ListShimmer({
  rows = 3,
  label = 'Loading list',
}: {
  rows?: number
  label?: string
}) {
  return (
    <div
      role="status"
      aria-label={label}
      className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface"
    >
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, idx) => (
        <div key={idx} className="flex items-center justify-between gap-4 p-card">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="h-4 w-32 animate-pulse rounded bg-neutral-soft" />
              <div className="h-5 w-16 animate-pulse rounded-full bg-line/60" />
            </div>
            <div className="h-3 w-52 animate-pulse rounded bg-line/60" />
          </div>
          <div className="h-8 w-24 animate-pulse rounded-full bg-neutral-soft" />
        </div>
      ))}
    </div>
  )
}
