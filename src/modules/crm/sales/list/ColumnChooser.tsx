import { useState } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { Badge, Button, Checkbox, Input, Popover } from '@shared/components'

type ColumnChooserProps = {
  all: readonly { id: string; header: string }[]
  /** ordered list of visible column ids */
  visible: readonly string[]
  onChange: (visible: string[]) => void
  onReset: () => void
}

/** Column visibility + ordering popover. */
export default function ColumnChooser({ all, visible, onChange, onReset }: ColumnChooserProps) {
  const [q, setQ] = useState('')
  const [drag, setDrag] = useState<string | null>(null)
  const hidden = all.length - visible.length
  const ordered = [...visible, ...all.map((c) => c.id).filter((id) => !visible.includes(id))]
  const label = (id: string) => all.find((c) => c.id === id)!.header

  const move = (id: string, dir: -1 | 1) => {
    const i = visible.indexOf(id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= visible.length) return
    const next = [...visible]
    ;[next[i], next[j]] = [next[j], next[i]]
    onChange(next)
  }
  const drop = (target: string) => {
    if (!drag || drag === target || !visible.includes(target)) return
    const next = visible.filter((v) => v !== drag)
    next.splice(
      next.indexOf(target) + (visible.indexOf(drag) < visible.indexOf(target) ? 1 : 0),
      0,
      drag,
    )
    onChange(next)
    setDrag(null)
  }
  const toggle = (id: string) =>
    onChange(visible.includes(id) ? visible.filter((v) => v !== id) : [...visible, id])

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
      {() => (
        <div className="flex flex-col gap-2">
          <Input
            placeholder="Search columns"
            aria-label="Search columns"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <ul className="thin-scroll flex max-h-[300px] flex-col overflow-y-auto">
            {ordered
              .filter((id) => label(id).toLowerCase().includes(q.toLowerCase()))
              .map((id) => (
                <li
                  key={id}
                  draggable={visible.includes(id)}
                  onDragStart={() => setDrag(id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => drop(id)}
                  className="flex items-center justify-between"
                >
                  <Checkbox
                    label={label(id)}
                    checked={visible.includes(id)}
                    onChange={() => toggle(id)}
                    className="py-1"
                  />
                  {visible.includes(id) && (
                    <span className="flex">
                      <button
                        type="button"
                        aria-label={`Move ${label(id)} up`}
                        onClick={() => move(id, -1)}
                      >
                        <ArrowUp size={14} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${label(id)} down`}
                        onClick={() => move(id, 1)}
                      >
                        <ArrowDown size={14} />
                      </button>
                    </span>
                  )}
                </li>
              ))}
          </ul>
          <button type="button" className="self-start text-body text-brand" onClick={onReset}>
            Reset
          </button>
        </div>
      )}
    </Popover>
  )
}
