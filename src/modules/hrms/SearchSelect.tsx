import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { ChevronDown, Search } from 'lucide-react'
import { Badge } from '@shared/components'
import { cn } from '@shared/utils/cn'

/** ``badge`` is a short code shown beside the label, such as an employee code. */
export type SearchOption = { value: string; label: string; hint?: string; badge?: string }

/**
 * A pick-list you can type into: the options narrow to those whose label or hint contains what
 * was typed. Arrow keys move, Enter picks, Escape closes. For lists too long to scroll through.
 * With ``onQueryChange`` the caller can also fetch matches from the server as the person types.
 */
export default function SearchSelect({
  options,
  value,
  onChange,
  ariaLabel,
  placeholder = 'Type to search…',
  emptyText = 'No matches',
  onQueryChange,
}: {
  options: readonly SearchOption[]
  value: string
  onChange: (value: string) => void
  ariaLabel: string
  placeholder?: string
  emptyText?: string
  onQueryChange?: (query: string) => void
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
    ? options.filter((o) => `${o.label} ${o.badge ?? ''} ${o.hint ?? ''}`.toLowerCase().includes(q))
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

  const typed = (text: string) => {
    setQuery(text)
    onQueryChange?.(text)
  }
  const shownText = (option: SearchOption) =>
    option.badge ? `${option.label} · ${option.badge}` : option.label

  const choose = (option: SearchOption) => {
    onChange(option.value)
    setOpen(false)
    typed('')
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
      typed('')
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
        placeholder={selected ? shownText(selected) : placeholder}
        value={open ? query : selected ? shownText(selected) : ''}
        onFocus={() => {
          setOpen(true)
          typed('')
          setActive(
            Math.max(
              0,
              shown.findIndex((o) => o.value === value),
            ),
          )
        }}
        onClick={() => setOpen(true)}
        onChange={(event) => {
          typed(event.target.value)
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
                <span className="flex items-center gap-2">
                  {option.label}
                  {option.badge && <Badge tone="neutral">{option.badge}</Badge>}
                </span>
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
