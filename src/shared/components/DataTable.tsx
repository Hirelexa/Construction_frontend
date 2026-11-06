import { useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import { cn } from '../utils/cn'
import { Checkbox } from './Field'

export type Column<T> = {
  id: string
  header: string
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
}

/** Scrolls horizontally inside its container; header, checkbox and first column stay sticky. */
export default function DataTable<T>({
  columns,
  rows,
  rowKey,
  selected,
  onSelectedChange,
  emptyMessage = 'No results',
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
    <div className="thin-scroll min-h-0 overflow-auto rounded-card border border-line bg-surface">
      <table className="w-full border-collapse text-body">
        <thead className="sticky top-0 z-20 bg-surface text-left text-label uppercase text-foreground-muted">
          <tr className="border-b border-line">
            {selectable && (
              <th className="sticky left-0 z-30 w-[40px] bg-surface px-3 py-2">
                <Checkbox aria-label="Select page" checked={allOn} onChange={toggleAll} />
              </th>
            )}
            {columns.map((c, i) => (
              <th
                key={c.id}
                style={{ minWidth: widths[c.id] ?? c.width ?? 140, width: widths[c.id] }}
                className={cn(
                  'relative whitespace-nowrap px-3 py-2 font-medium',
                  i === 0 && 'sticky z-30 bg-surface',
                  i === 0 && (selectable ? 'left-[40px]' : 'left-0'),
                )}
              >
                {c.header}
                <span
                  role="separator"
                  aria-orientation="vertical"
                  aria-label={`Resize ${c.header}`}
                  title="Drag to resize"
                  onMouseDown={(e) => startResize(c.id, widths[c.id] ?? c.width ?? 140, e)}
                  className="absolute top-0 right-0 h-full w-[6px] cursor-col-resize hover:bg-line-input"
                />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const k = rowKey(row)
            return (
              <tr key={k} className="group border-b border-line last:border-0 hover:bg-hover">
                {selectable && (
                  <td className={cn(stickyBg, 'left-0 z-10 px-3 py-2')}>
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
                      'px-3 py-2 align-middle text-foreground-body',
                      i === 0 && stickyBg,
                      i === 0 && 'z-10',
                      i === 0 && (selectable ? 'left-[40px]' : 'left-0'),
                    )}
                  >
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            )
          })}
          {rows.length === 0 && (
            <tr>
              <td
                colSpan={columns.length + 1}
                className="px-3 py-8 text-center text-foreground-muted"
              >
                {emptyMessage}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
