import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../utils/cn'
import { pageWindow } from '../utils/pageWindow'
import { Select } from './Field'

const pageBtn =
  'inline-flex h-8 min-w-8 cursor-pointer items-center justify-center rounded-control px-2 text-foreground-body transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent'

type PaginationProps = {
  page: number
  rows: number
  total: number
  onPage: (page: number) => void
  onRows: (rows: number) => void
  rowOptions?: readonly number[]
}

export default function Pagination({
  page,
  rows,
  total,
  onPage,
  onRows,
  rowOptions = [20, 50, 100],
}: PaginationProps) {
  const pages = Math.max(1, Math.ceil(total / rows))
  // With nothing to page through, every control is off.
  const empty = total === 0
  const from = total === 0 ? 0 : (page - 1) * rows + 1
  const to = Math.min(total, page * rows)
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-body text-foreground-muted">
      <span>
        Showing {from} to {to} of {total} results
      </span>
      <div className="flex items-center gap-3">
        <label className="flex items-center gap-2">
          Rows
          <Select
            aria-label="Rows"
            className="w-[76px]"
            options={rowOptions.map(String)}
            value={String(rows)}
            disabled={empty}
            onChange={(e) => onRows(Number(e.target.value))}
          />
        </label>
        <nav aria-label="Pagination" className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Previous page"
            disabled={empty || page <= 1}
            onClick={() => onPage(page - 1)}
            className={pageBtn}
          >
            <ChevronLeft size={16} />
          </button>
          {pageWindow(page, pages).map((n, i) =>
            n === '…' ? (
              <span key={`e${i}`} className="px-1 text-foreground-off">
                …
              </span>
            ) : (
              <button
                key={n}
                type="button"
                aria-current={n === page ? 'page' : undefined}
                disabled={empty}
                onClick={() => onPage(n)}
                className={cn(
                  pageBtn,
                  'tabular-nums',
                  n === page && 'bg-brand font-semibold text-white hover:bg-brand',
                )}
              >
                {n}
              </button>
            ),
          )}
          <button
            type="button"
            aria-label="Next page"
            disabled={empty || page >= pages}
            onClick={() => onPage(page + 1)}
            className={pageBtn}
          >
            <ChevronRight size={16} />
          </button>
        </nav>
      </div>
    </div>
  )
}
