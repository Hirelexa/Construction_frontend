import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { GripVertical } from 'lucide-react'
import { Badge, Button, Checkbox, Input, Popover } from '@shared/components'

type ColumnInfo = { id: string; header: string; defaultVisible?: boolean }

type ColumnChooserProps = {
  all: readonly ColumnInfo[]
  /** ordered list of visible column ids */
  visible: readonly string[]
  /** called only when Apply is pressed, with the ordered ids to show */
  onChange: (visible: string[]) => void
  /** the column that is always shown, first, and cannot be moved (default: "name") */
  pinned?: string
}

type Row = { id: string; on: boolean }

/** Every column once: the shown ones in their order, then the hidden ones. */
function startingRows(all: readonly ColumnInfo[], visible: readonly string[], pinned?: string) {
  const known = new Set(all.map((c) => c.id))
  const shown = visible.filter((id) => known.has(id) && id !== pinned)
  const rest = all.map((c) => c.id).filter((id) => id !== pinned && !shown.includes(id))
  return [...shown.map((id) => ({ id, on: true })), ...rest.map((id) => ({ id, on: false }))]
}

/** Move `id` to the place `target` has in the list. */
function moveTo(rows: Row[], id: string, target: string): Row[] {
  const from = rows.findIndex((r) => r.id === id)
  const to = rows.findIndex((r) => r.id === target)
  if (from < 0 || to < 0 || from === to) return rows
  const next = [...rows]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

function Panel({
  all,
  visible,
  pinned,
  onApply,
  close,
}: {
  all: readonly ColumnInfo[]
  visible: readonly string[]
  pinned?: string
  onApply: (visible: string[]) => void
  close: () => void
}) {
  // What is shown here is a draft: nothing changes in the list until Apply.
  const [rows, setRows] = useState<Row[]>(() => startingRows(all, visible, pinned))
  const [q, setQ] = useState('')
  const [dragging, setDragging] = useState<string | null>(null)
  const [said, setSaid] = useState('')
  const list = useRef<HTMLUListElement>(null)
  const label = (id: string) => all.find((c) => c.id === id)?.header ?? id
  const matches = (id: string) => label(id).toLowerCase().includes(q.trim().toLowerCase())
  const pinnedInfo = all.find((c) => c.id === pinned)
  // What Apply would give, against what is applied now: the button waits for a real difference.
  const lead = pinnedInfo ? [pinned!] : []
  const draftIds = [...lead, ...rows.filter((r) => r.on).map((r) => r.id)]
  const appliedIds = [
    ...lead,
    ...startingRows(all, visible, pinned)
      .filter((r) => r.on)
      .map((r) => r.id),
  ]
  const changed = draftIds.join('|') !== appliedIds.join('|')

  const announce = (next: Row[], id: string) =>
    setSaid(
      `${label(id)} moved to position ${next.findIndex((r) => r.id === id) + 1} of ${next.length}`,
    )

  const step = (id: string, by: -1 | 1) => {
    const at = rows.findIndex((r) => r.id === id)
    const target = rows[at + by]
    if (!target) return
    const next = moveTo(rows, id, target.id)
    setRows(next)
    announce(next, id)
  }

  const onHandleKey = (id: string) => (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
    e.preventDefault()
    step(id, e.key === 'ArrowUp' ? -1 : 1)
  }

  // Pointer events (mouse, pen and touch alike): while the handle is held, the row under the
  // pointer is where the dragged row goes.
  const onPointerDown = (id: string) => (e: PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setDragging(id)
  }
  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (!dragging) return
    const under = document.elementFromPoint?.(e.clientX, e.clientY)?.closest('[data-column]')
    const over = under?.getAttribute('data-column')
    if (!over || over === dragging) return
    if (!rows.some((r) => r.id === over)) return
    setRows((now) => {
      const next = moveTo(now, dragging, over)
      if (next !== now) announce(next, dragging)
      return next
    })
  }
  const endDrag = () => setDragging(null)

  const reset = () => {
    const defaults = all.filter((c) => c.defaultVisible !== false).map((c) => c.id)
    setRows(startingRows(all, defaults, pinned))
    setSaid('Columns set back to the defaults. Press Apply to keep them.')
  }
  const toggle = (id: string) => setRows(rows.map((r) => (r.id === id ? { ...r, on: !r.on } : r)))

  return (
    <div className="flex flex-col gap-2">
      <p className="text-caption text-foreground-muted">Tick to show, drag to reorder.</p>
      <Input
        placeholder="Search columns"
        aria-label="Search columns"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {pinnedInfo && matches(pinnedInfo.id) && (
        <div className="flex items-center gap-2 border-b border-line pb-2 pl-[26px]">
          <Checkbox label={pinnedInfo.header} checked disabled readOnly className="py-1" />
        </div>
      )}
      <ul
        ref={list}
        aria-label="Columns"
        className="thin-scroll flex max-h-[300px] flex-col overflow-y-auto"
      >
        {rows
          .filter((r) => matches(r.id))
          .map((r) => (
            <li
              key={r.id}
              data-column={r.id}
              className={`flex items-center gap-2 rounded-control ${dragging === r.id ? 'bg-hover' : ''}`}
            >
              <button
                type="button"
                aria-label={`Reorder ${label(r.id)}`}
                title="Drag to reorder, or press Alt + Arrow up or down"
                onPointerDown={onPointerDown(r.id)}
                onPointerMove={onPointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                onKeyDown={onHandleKey(r.id)}
                className="flex h-[24px] w-[18px] shrink-0 cursor-grab touch-none items-center justify-center text-foreground-muted active:cursor-grabbing"
              >
                <GripVertical size={16} aria-hidden="true" />
              </button>
              <Checkbox
                label={label(r.id)}
                checked={r.on}
                onChange={() => toggle(r.id)}
                className="min-w-0 flex-1 py-1"
              />
            </li>
          ))}
        {rows.filter((r) => matches(r.id)).length === 0 && (
          <li className="py-2 text-caption text-foreground-muted">No columns match.</li>
        )}
      </ul>
      <p role="status" aria-live="polite" className="sr-only">
        {said}
      </p>
      <div className="flex items-center gap-2 border-t border-line pt-2">
        <button type="button" className="mr-auto text-body text-brand" onClick={reset}>
          Reset
        </button>
        {changed && (
          <span className="text-caption font-semibold text-warning">Unapplied changes</span>
        )}
        <Button onClick={close}>Cancel</Button>
        <Button
          variant="primary"
          disabled={!changed}
          onClick={() => {
            onApply(draftIds)
            close()
          }}
        >
          Apply changes
        </Button>
      </div>
    </div>
  )
}

/** Columns popover: tick to show, drag (or Alt + arrow keys) to reorder; changes wait for Apply. */
export default function ColumnChooser({
  all,
  visible,
  onChange,
  pinned = 'name',
}: ColumnChooserProps) {
  const pin = all.some((c) => c.id === pinned) ? pinned : undefined
  const shown = visible.filter((id) => all.some((c) => c.id === id)).length
  const hidden = all.length - shown
  return (
    <Popover
      align="right"
      className="w-[300px]"
      trigger={({ toggle: t }) => (
        <Button onClick={t}>
          Columns <Badge className="ml-2">{hidden} hidden</Badge>
        </Button>
      )}
    >
      {(close) => (
        // Mounted fresh each time the popover opens, so an unapplied draft is always thrown away.
        <Panel all={all} visible={visible} pinned={pin} onApply={onChange} close={close} />
      )}
    </Popover>
  )
}
