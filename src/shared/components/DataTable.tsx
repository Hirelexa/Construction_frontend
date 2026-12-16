import { useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import { cn } from '../utils/cn'
import { Checkbox } from './Field'

export type Column<T> = {
  id: string
  header: ReactNode
  headerLabel?: string
  width?: number
  render: (row: T) => ReactNode
}

type DataTableProps<T> = {
  columns: readonly Column<T>[]
  rows: readonly T[]
  rowKey: (row: T) => string
  selected?: ReadonlySet<string>
  onSelectedChange?: (next: Set<string>) => void
  emptyMessage?: string
  embedded?: boolean
}

/** Scrolls horizontally inside its container; header, checkbox and first column stay sticky. */
export default function DataTable<T>({
  columns,
  rows,
  rowKey,
  selected,
  onSelectedChange,
  emptyMessage = 'No data available',
  embedded = false,
}: DataTableProps<T>) {
  const selectable = !!selected && !!onSelectedChange
  const keys = rows.map(rowKey)
  const allOn = keys.length > 0 && keys.every((k) => selected?.has(k))
  const toggleAll = () => onSelectedChange?.(allOn ? new Set() : new Set(keys))
  const toggle = (k: string) => {
    const next = new Set(selected)
    if (!next.delete(k)) next.add(k)
    onSelectedChange?.(next)
  }
  const [widths, setWidths] = useState<Record<string, number>>({})
  const startResize = (id: string, start: number, e: ReactMouseEvent) => {
    e.preventDefault()
    const x0 = e.clientX
    const onMove = (m: MouseEvent) =>
      setWidths((w) => ({ ...w, [id]: Math.max(80, start + m.clientX - x0) }))
    const onUp = () => {
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
    }
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
  }
  const stickyBg = 'sticky bg-surface group-hover:bg-hover'

  return (
    <div
      className={cn(
        'thin-scroll max-h-[70vh] overflow-auto bg-surface',
        embedded ? 'border-t border-line' : 'rounded-card border border-line',
      )}
    >
      <table className="w-full border-collapse text-body">
        <thead className="sticky top-0 z-20 bg-canvas text-left text-label text-foreground-muted shadow-[inset_0_-1px_0_var(--color-line)]">
          <tr>
            {selectable && (
              <th className="sticky left-0 z-30 w-[44px] bg-canvas px-4 py-3">
                <Checkbox aria-label="Select page" checked={allOn} onChange={toggleAll} />
              </th>
            )}
            {columns.map((c, i) => (
              <th
                key={c.id}
                style={{ minWidth: widths[c.id] ?? c.width ?? 140, width: widths[c.id] }}
                className={cn(
                  'relative whitespace-nowrap px-3 py-3 font-semibold tracking-[0.02em]',
                  i === 0 && 'sticky z-30 bg-canvas',
                  i === 0 && (selectable ? 'left-[44px]' : 'left-0'),
                )}
              >
                {c.header}
                <span
                  role="separator"
                  aria-orientation="vertical"
                  aria-label={`Resize ${c.headerLabel ?? (typeof c.header === 'string' ? c.header : c.id)}`}
                  title="Drag to resize"
                  onMouseDown={(e) => startResize(c.id, widths[c.id] ?? c.width ?? 140, e)}
                  className="absolute top-[25%] right-0 h-1/2 w-[5px] cursor-col-resize rounded-full transition-colors hover:bg-brand-light"
                />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const k = rowKey(row)
            const isOn = !!selected?.has(k)
            const cellBg = isOn ? 'sticky bg-pale' : stickyBg
            return (
              <tr
                key={k}
                className={cn(
                  'group border-b border-line transition-colors duration-100 last:border-0',
                  isOn ? 'bg-pale' : 'hover:bg-hover',
                )}
              >
                {selectable && (
                  <td className={cn(cellBg, 'left-0 z-10 px-4 py-3')}>
                    <Checkbox
                      aria-label={`Select row ${k}`}
                      checked={selected.has(k)}
                      onChange={() => toggle(k)}
                    />
                  </td>
                )}
                {columns.map((c, i) => (
                  <td
                    key={c.id}
                    className={cn(
                      'px-3 py-3 align-middle text-foreground-body',
                      i === 0 && cellBg,
                      i === 0 && 'z-10 font-medium text-foreground-ink',
                      i === 0 && (selectable ? 'left-[44px]' : 'left-0'),
                    )}
                  >
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
      {rows.length === 0 && (
        // Outside the table, and stuck to the left, so it shows in the middle of what is on screen
        // however wide the columns are.
        <div
          role="status"
          className="sticky left-0 w-full px-3 py-10 text-center text-foreground-muted"
        >
          {emptyMessage}
        </div>
      )}
    </div>
  )
}
