import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react'
import { Checkbox } from '@shared/components'
import { monthLabel, type PaymentPlanRef, type TowerRef } from '@shared/planning'
import { parsePaste, type GridLine, type LineProblem } from './planDraft'

const FIELDS = [
  'quantity',
  'area_per_unit_sqft',
  'rate_per_sqft',
  'premium_per_unit',
  'discount_per_unit',
] as const
const HEAD: Record<(typeof FIELDS)[number], string> = {
  quantity: 'Qty',
  area_per_unit_sqft: 'Area (sq ft)',
  rate_per_sqft: 'Rate / sq ft',
  premium_per_unit: 'Premium',
  discount_per_unit: 'Discount',
}
const CELL =
  'h-9 w-full min-w-[84px] border-0 bg-transparent px-2 text-right text-input tabular-nums outline-none focus:bg-pale aria-[invalid=true]:bg-danger-soft'

/**
 * The monthly tower grid. Keyboard: arrows/Enter move between cells, Tab as usual; pasting tab-
 * separated cells from a spreadsheet fills from the focused cell and reports bad cells by row.
 * The first column and header stay put while scrolling.
 */
export default function PlanGrid({
  lines,
  towers,
  plans,
  problems,
  selected,
  onSelected,
  onChange,
  onPaste,
  readOnly,
}: {
  lines: GridLine[]
  towers: TowerRef[]
  plans: PaymentPlanRef[]
  problems: LineProblem[]
  selected: ReadonlySet<string>
  onSelected: (next: Set<string>) => void
  onChange: (key: string, field: keyof GridLine, value: string) => void
  onPaste: (
    updates: { index: number; field: string; value: string }[],
    errors: { row: number; message: string }[],
  ) => void
  readOnly?: boolean
}) {
  const grid = useRef<HTMLTableElement>(null)
  const bad = (key: string, f: keyof GridLine) =>
    problems.find((p) => p.key === key && p.field === f)
  const focusCell = (row: number, col: number) =>
    grid.current?.querySelector<HTMLInputElement>(`input[data-cell="${row}:${col}"]`)?.focus()
  const onKey = (e: KeyboardEvent<HTMLInputElement>, row: number, col: number) => {
    const move =
      { ArrowDown: [1, 0], Enter: [1, 0], ArrowUp: [-1, 0] }[e.key] ??
      { ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]
    if (!move) return
    const el = e.currentTarget
    // Left/right only leave the cell at its text edge, so the caret still moves inside a value.
    if (e.key === 'ArrowLeft' && el.selectionStart !== 0) return
    if (e.key === 'ArrowRight' && el.selectionEnd !== el.value.length) return
    e.preventDefault()
    focusCell(row + move[0], col + move[1])
  }
  const paste = (e: ClipboardEvent<HTMLInputElement>, row: number, col: number) => {
    const text = e.clipboardData.getData('text')
    if (!text.includes('\t') && !text.includes('\n')) return
    e.preventDefault()
    const { updates, errors } = parsePaste(text, row, col, lines.length)
    onPaste(updates, errors)
  }
  const sel = (key: string) => {
    const next = new Set(selected)
    if (!next.delete(key)) next.add(key)
    onSelected(next)
  }
  return (
    <div className="thin-scroll max-h-[60vh] overflow-auto rounded-card border border-line bg-surface">
      <table
        ref={grid}
        className="w-full border-collapse text-input"
        aria-label="Plan lines by month and tower"
      >
        <thead className="sticky top-0 z-10 bg-canvas text-label text-foreground-body">
          <tr>
            <th className="sticky left-0 z-20 w-9 bg-canvas px-2">
              <span className="sr-only">Select</span>
            </th>
            <th className="sticky left-9 z-20 bg-canvas px-2 text-left">Month · Tower</th>
            {FIELDS.map((f) => (
              <th key={f} scope="col" className="px-2 text-right">
                {HEAD[f]}
              </th>
            ))}
            <th className="px-2 text-left">Payment plan</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, row) => (
            <tr key={l.key} className="border-t border-line">
              <td className="sticky left-0 bg-surface px-2">
                <Checkbox
                  aria-label={`Select line ${row + 1}`}
                  checked={selected.has(l.key)}
                  onChange={() => sel(l.key)}
                />
              </td>
              <td className="sticky left-9 whitespace-nowrap bg-surface px-2">
                <span className="text-foreground-ink">{monthLabel(l.month)}</span>
                <span className="text-foreground-muted">
                  {' '}
                  · {towers.find((t) => t.id === l.tower_id)?.name ?? '—'}
                </span>
              </td>
              {FIELDS.map((f, col) => {
                const p = bad(l.key, f)
                return (
                  <td key={f} className="border-l border-line p-0">
                    <input
                      className={CELL}
                      data-cell={`${row}:${col}`}
                      inputMode="decimal"
                      readOnly={readOnly}
                      value={l[f]}
                      aria-label={`${HEAD[f]}, line ${row + 1}`}
                      aria-invalid={p ? true : undefined}
                      title={p?.message}
                      onChange={(e) => onChange(l.key, f, e.target.value.trim())}
                      onKeyDown={(e) => onKey(e, row, col)}
                      onPaste={(e) => paste(e, row, col)}
                    />
                  </td>
                )
              })}
              <td className="border-l border-line px-1">
                <select
                  className="h-9 w-full bg-transparent text-input"
                  aria-label={`Payment plan, line ${row + 1}`}
                  disabled={readOnly}
                  value={l.payment_plan_id}
                  onChange={(e) => onChange(l.key, 'payment_plan_id', e.target.value)}
                >
                  <option value="">Choose…</option>
                  {plans
                    .filter((p) => p.is_active)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
