import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../utils/cn'
import { pageWindow } from '../utils/pageWindow'
import { Select } from './Field'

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
            onChange={(e) => onRows(Number(e.target.value))}
          />
        </label>
        <nav aria-label="Pagination" className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Previous page"
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
          >
            <ChevronLeft size={16} />
          </button>
          {pageWindow(page, pages).map((n, i) =>
            n === '…' ? (
              <span key={`e${i}`}>…</span>
            ) : (
              <button
                key={n}
                type="button"
                aria-current={n === page ? 'page' : undefined}
                onClick={() => onPage(n)}
                className={cn(
                  'h-7 min-w-7 rounded-control px-2',
                  n === page && 'bg-sidebar text-white',
                )}
              >
                {n}
              </button>
            ),
          )}
          <button
            type="button"
            aria-label="Next page"
            disabled={page >= pages}
            onClick={() => onPage(page + 1)}
          >
            <ChevronRight size={16} />
          </button>
        </nav>
      </div>
    </div>
  )
}
