import { useState } from 'react'
import { Checkbox, Input } from './Field'

type MultiSelectProps = {
  options: readonly string[]
  value: readonly string[]
  onChange: (value: string[]) => void
  /** single: only one value may be selected */
  single?: boolean
  searchPlaceholder?: string
  showSelectAll?: boolean
}

/** Searchable checklist with optional "Select All". */
export default function MultiSelect({
  options,
  value,
  onChange,
  single,
  searchPlaceholder = 'Search',
  showSelectAll = true,
}: MultiSelectProps) {
  const [q, setQ] = useState('')
  const shown = options.filter((o) => o.toLowerCase().includes(q.toLowerCase()))
  const allSelected = shown.length > 0 && shown.every((o) => value.includes(o))

  const toggle = (o: string) => {
    if (single) return onChange(value.includes(o) ? [] : [o])
    onChange(value.includes(o) ? value.filter((v) => v !== o) : [...value, o])
  }
  const toggleAll = () =>
    onChange(
      allSelected ? value.filter((v) => !shown.includes(v)) : [...new Set([...value, ...shown])],
    )

  return (
    <div className="flex flex-col gap-2">
      <Input
        placeholder={searchPlaceholder}
        aria-label={searchPlaceholder}
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <div className="thin-scroll flex max-h-[240px] flex-col gap-[2px] overflow-y-auto">
        {!single && showSelectAll && (
          <Checkbox
            label="Select All"
            checked={allSelected}
            onChange={toggleAll}
            className="py-1"
          />
        )}
        {shown.map((o) => (
          <Checkbox
            key={o}
            label={o}
            checked={value.includes(o)}
            onChange={() => toggle(o)}
            className="py-1"
          />
        ))}
        {shown.length === 0 && (
          <span className="py-2 text-caption text-foreground-muted">No results</span>
        )}
      </div>
    </div>
  )
}
