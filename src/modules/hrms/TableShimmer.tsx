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
export function TableShimmer({ columns, rows = 4, label = 'Loading table' }: TableShimmerProps) {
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

const SHIMMER_WIDTHS = ['w-2/5', 'w-4/5', 'w-3/5', 'w-1/2', 'w-5/6'] as const

/** Skeleton placeholder for full views or sections with optional KPI tiles. */
export function PageShimmer({
  label = 'Loading section',
  header = false,
  kpis = 0,
  rows = 4,
  variant = 'list',
}: {
  label?: string
  header?: boolean
  kpis?: number
  rows?: number
  variant?: 'list' | 'cards' | 'form'
}) {
  return (
    <div role="status" aria-label={label} className="space-y-4">
      <span className="sr-only">{label}</span>

      {header && (
        <div className="space-y-2">
          <div className="h-3 w-24 animate-pulse rounded bg-line/60" />
          <div className="h-7 w-56 animate-pulse rounded bg-neutral-soft" />
          <div className="h-3.5 w-80 max-w-full animate-pulse rounded bg-line/60" />
        </div>
      )}

      {kpis > 0 && (
        <div
          className={`grid gap-3 ${
            kpis === 2
              ? 'sm:grid-cols-2'
              : kpis >= 4
                ? 'sm:grid-cols-2 lg:grid-cols-4'
                : 'sm:grid-cols-3'
          }`}
        >
          {Array.from({ length: kpis }, (_, idx) => (
            <div key={idx} className="space-y-2 rounded-card border border-line bg-surface p-card">
              <div className="h-3 w-24 animate-pulse rounded bg-line/60" />
              <div className="h-7 w-20 animate-pulse rounded bg-neutral-soft" />
              <div className="h-3 w-32 animate-pulse rounded bg-line/60" />
            </div>
          ))}
        </div>
      )}

      {rows > 0 &&
        (variant === 'cards' ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {Array.from({ length: rows }, (_, idx) => (
              <div
                key={idx}
                className="space-y-2.5 rounded-card border border-line bg-surface p-card"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="h-4 w-36 animate-pulse rounded bg-neutral-soft" />
                  <div className="h-5 w-16 animate-pulse rounded-full bg-line/60" />
                </div>
                <div className="h-3 w-4/5 animate-pulse rounded bg-line/60" />
                <div className="h-3 w-2/3 animate-pulse rounded bg-line/60" />
              </div>
            ))}
          </div>
        ) : variant === 'form' ? (
          <div className="space-y-4 rounded-card border border-line bg-surface p-card">
            <div className="grid gap-4 sm:grid-cols-2">
              {Array.from({ length: rows }, (_, idx) => (
                <div key={idx} className="space-y-1.5">
                  <div className="h-3 w-24 animate-pulse rounded bg-line/60" />
                  <div className="h-10 w-full animate-pulse rounded-control bg-neutral-soft" />
                </div>
              ))}
            </div>
            <div className="h-9 w-32 animate-pulse rounded-full bg-neutral-soft" />
          </div>
        ) : (
          <div className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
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
        ))}
    </div>
  )
}

/** Compact multi-line skeleton for inline panels, drawers, dialogs and expandable rows. */
export function PanelShimmer({
  label = 'Loading content',
  lines = 4,
  bordered = true,
}: {
  label?: string
  lines?: number
  bordered?: boolean
}) {
  return (
    <div
      role="status"
      aria-label={label}
      className={
        bordered
          ? 'space-y-3 rounded-card border border-line bg-surface p-card'
          : 'space-y-2.5 px-4 py-3'
      }
    >
      <span className="sr-only">{label}</span>
      {Array.from({ length: lines }, (_, idx) => (
        <div
          key={idx}
          className={`h-3.5 animate-pulse rounded ${
            idx === 0 ? 'bg-neutral-soft' : 'bg-line/60'
          } ${SHIMMER_WIDTHS[idx % SHIMMER_WIDTHS.length]}`}
        />
      ))}
    </div>
  )
}
