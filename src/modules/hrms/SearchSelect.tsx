import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { ChevronDown, Search } from 'lucide-react'
import { cn } from '@shared/utils/cn'

export type SearchOption = { value: string; label: string; hint?: string }

/**
 * A pick-list you can type into: the options narrow to those whose label or hint contains what
 * was typed. Arrow keys move, Enter picks, Escape closes. For lists too long to scroll through.
 */
export default function SearchSelect({
  options,
  value,
  onChange,
  ariaLabel,
  placeholder = 'Type to search…',
  emptyText = 'No matches',
}: {
  options: readonly SearchOption[]
  value: string
  onChange: (value: string) => void
  ariaLabel: string
  placeholder?: string
  emptyText?: string
}) {
  const listId = useId()
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const selected = options.find((o) => o.value === value)
  const q = query.trim().toLowerCase()
  const shown = q
    ? options.filter((o) => `${o.label} ${o.hint ?? ''}`.toLowerCase().includes(q))
    : options

  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  useEffect(() => {
    list.current?.children[active]?.scrollIntoView?.({ block: 'nearest' })
  }, [active])

  const choose = (option: SearchOption) => {
    onChange(option.value)
    setOpen(false)
    setQuery('')
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setOpen(true)
      setActive((i) => Math.min(i + 1, shown.length - 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((i) => Math.max(i - 1, 0))
    } else if (event.key === 'Enter') {
      if (open && shown[active]) {
        event.preventDefault()
        choose(shown[active])
      }
    } else if (event.key === 'Escape' && open) {
      event.stopPropagation()
      setOpen(false)
      setQuery('')
    }
  }

  return (
    <div ref={box} className="relative">
      <Search
        size={15}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-foreground-muted"
      />
      <input
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        className="h-[38px] w-full rounded-control border border-line-input bg-surface pr-9 pl-9 text-input text-foreground-ink shadow-xs outline-none placeholder:text-foreground-muted hover:border-brand-light focus:border-brand focus:ring-3 focus:ring-brand/15"
        placeholder={selected ? selected.label : placeholder}
        value={open ? query : (selected?.label ?? '')}
        onFocus={() => {
          setOpen(true)
          setQuery('')
          setActive(
            Math.max(
              0,
              shown.findIndex((o) => o.value === value),
            ),
          )
        }}
        onClick={() => setOpen(true)}
        onChange={(event) => {
          setQuery(event.target.value)
          setOpen(true)
          setActive(0)
        }}
        onKeyDown={onKeyDown}
      />
      <ChevronDown
        size={16}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-foreground-muted"
      />
      {open && (
        <ul
          ref={list}
          id={listId}
          role="listbox"
          aria-label={ariaLabel}
          className="thin-scroll absolute z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-control border border-line bg-surface py-1 shadow-lg"
        >
          {shown.length === 0 ? (
            <li className="px-3 py-2 text-caption text-foreground-muted">{emptyText}</li>
          ) : (
            shown.map((option, index) => (
              <li
                key={option.value}
                role="option"
                aria-selected={option.value === value}
                onMouseDown={(event) => {
                  event.preventDefault()
                  choose(option)
                }}
                onMouseEnter={() => setActive(index)}
                className={cn(
                  'flex cursor-pointer flex-col px-3 py-2',
                  index === active && 'bg-hover',
                  option.value === value && 'font-medium text-brand',
                )}
              >
                <span>{option.label}</span>
                {option.hint && (
                  <span className="text-caption text-foreground-muted">{option.hint}</span>
                )}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}
